import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Moon, Square, AlarmClock, Bell, BellOff, Volume2, VolumeX, CloudRain, Waves, TreePine, Wind, Music } from "lucide-react";
import SoundWave from "./SoundWave";
import { Slider } from "@/components/ui/slider";
import { SleepData, SleepCyclePoint, SnoreEvent, SleepStage } from "@/types/sleep";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface SleepTrackerProps {
  onStop: (data: SleepData) => void;
}

interface SnoreDetectionState {
  isSnoring: boolean;
  snoreStartTime: number;
  snoreDbs: number[];
  recentPeaks: number[];
  silenceFrames: number;
}

interface AlarmConfig {
  enabled: boolean;
  targetHour: number;
  targetMinute: number;
  windowMinutes: number; // wake window before alarm (e.g. 30 = wake anytime in last 30min before alarm if light sleep)
}

type AmbientSound = "none" | "whiteNoise" | "rain" | "ocean" | "forest" | "wind";

const AMBIENT_SOUNDS: { id: AmbientSound; label: string; icon: React.ReactNode }[] = [
  { id: "whiteNoise", label: "白噪音", icon: <Music className="w-5 h-5" /> },
  { id: "rain", label: "雨声", icon: <CloudRain className="w-5 h-5" /> },
  { id: "ocean", label: "海浪", icon: <Waves className="w-5 h-5" /> },
  { id: "forest", label: "森林", icon: <TreePine className="w-5 h-5" /> },
  { id: "wind", label: "微风", icon: <Wind className="w-5 h-5" /> },
];

const SleepTracker = ({ onStop }: SleepTrackerProps) => {
  const [isTracking, setIsTracking] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [soundLevel, setSoundLevel] = useState(0);
  const [currentDb, setCurrentDb] = useState(0);
  const [snoreCount, setSnoreCount] = useState(0);
  const [batteryDialog, setBatteryDialog] = useState<{ open: boolean; message: string }>({ open: false, message: "" });
  const [alarmRinging, setAlarmRinging] = useState(false);

  // Ambient sound state
  const [ambientSound, setAmbientSound] = useState<AmbientSound>("none");
  const [ambientVolume, setAmbientVolume] = useState(0.5);
  const [ambientTimer, setAmbientTimer] = useState(0); // 0 = no timer, minutes

  // Alarm settings
  const [alarm, setAlarm] = useState<AlarmConfig>(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return { enabled: false, targetHour: 7, targetMinute: 0, windowMinutes: 30 };
  });
  const [showAlarmSetup, setShowAlarmSetup] = useState(false);

  const startTimeRef = useRef<number>(0);
  const cyclesRef = useRef<SleepCyclePoint[]>([]);
  const snoreEventsRef = useRef<SnoreEvent[]>([]);
  const snoreDetRef = useRef<SnoreDetectionState>({ isSnoring: false, snoreStartTime: 0, snoreDbs: [], recentPeaks: [], silenceFrames: 0 });
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const noiseHistoryRef = useRef<number[]>([]);
  const alarmAudioRef = useRef<AudioContext | null>(null);
  const ambientCtxRef = useRef<AudioContext | null>(null);
  const ambientGainRef = useRef<GainNode | null>(null);
  const ambientNodesRef = useRef<AudioScheduledSourceNode[]>([]);
  const ambientTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alarmTriggeredRef = useRef(false);

  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const getDbFromLevel = (level: number) => Math.round(20 + level * 60);

  // --- Snore detection (unchanged) ---
  const detectSnore = useCallback((freqData: Uint8Array, sampleRate: number, db: number) => {
    const det = snoreDetRef.current;
    const now = Date.now();
    const binCount = freqData.length;
    const freqPerBin = (sampleRate / 2) / binCount;
    const snoreLowBin = Math.floor(100 / freqPerBin);
    const snoreHighBin = Math.min(Math.ceil(500 / freqPerBin), binCount - 1);
    const snoreBand = freqData.slice(snoreLowBin, snoreHighBin + 1);
    const snoreBandAvg = snoreBand.reduce((a, b) => a + b, 0) / snoreBand.length;
    const highBin = Math.floor(2000 / freqPerBin);
    const highBand = freqData.slice(highBin);
    const highBandAvg = highBand.length > 0 ? highBand.reduce((a, b) => a + b, 0) / highBand.length : 0;
    let peakCount = 0;
    for (let i = 1; i < snoreBand.length - 1; i++) {
      if (snoreBand[i] > snoreBand[i - 1] && snoreBand[i] > snoreBand[i + 1] && snoreBand[i] > 40) peakCount++;
    }
    const hasHarmonics = peakCount >= 2;
    const freqRatio = highBandAvg > 0 ? snoreBandAvg / highBandAvg : snoreBandAvg;
    const isSnoreFrame = db > 35 && snoreBandAvg > 30 && freqRatio > 1.8 && hasHarmonics;
    if (isSnoreFrame) {
      det.silenceFrames = 0;
      if (!det.isSnoring) { det.isSnoring = true; det.snoreStartTime = now; det.snoreDbs = [db]; }
      else { det.snoreDbs.push(db); }
    } else {
      det.silenceFrames++;
      if (det.isSnoring && det.silenceFrames > 10) {
        const durationMs = now - det.snoreStartTime;
        if (durationMs >= 300 && durationMs <= 4000 && det.snoreDbs.length > 3) {
          const avgDb = Math.round(det.snoreDbs.reduce((a, b) => a + b, 0) / det.snoreDbs.length);
          const maxDb = Math.max(...det.snoreDbs);
          const recentSnoreTime = det.recentPeaks[det.recentPeaks.length - 1];
          const timeSinceLast = recentSnoreTime ? now - recentSnoreTime : Infinity;
          const isPeriodic = !recentSnoreTime || (timeSinceLast > 2000 && timeSinceLast < 10000);
          if (isPeriodic || det.recentPeaks.length === 0) {
            const type: SnoreEvent["type"] = maxDb > 60 ? "severe" : maxDb > 45 ? "moderate" : "mild";
            snoreEventsRef.current.push({ time: det.snoreStartTime, durationMs, avgDb, maxDb, type });
            setSnoreCount((prev) => prev + 1);
            det.recentPeaks.push(now);
            if (det.recentPeaks.length > 10) det.recentPeaks.shift();
          }
        }
        det.isSnoring = false;
        det.snoreDbs = [];
      }
    }
  }, []);

  // --- Sleep stage inference (unchanged) ---
  const inferSleepStage = useCallback((normalized: number, _db: number): SleepStage => {
    const history = noiseHistoryRef.current;
    history.push(normalized);
    if (history.length > 60) history.shift();
    const recent = history.slice(-20);
    const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
    const variance = recent.reduce((a, b) => a + (b - mean) ** 2, 0) / recent.length;
    const elapsed = (Date.now() - startTimeRef.current) / 1000 / 60;
    if (normalized > 0.4 || variance > 0.02) return "awake";
    if (normalized > 0.2 || variance > 0.01) return "n1";
    if (elapsed > 15) {
      if (normalized < 0.03 && variance < 0.001) return "n4";
      if (normalized < 0.06 && variance < 0.002) return "n3";
    }
    if (variance > 0.003 && normalized < 0.15) return "rem";
    return "n2";
  }, []);

  // --- Smart alarm: play gentle rising tone ---
  const playAlarmSound = useCallback(() => {
    const ctx = new AudioContext();
    alarmAudioRef.current = ctx;
    const playTone = (startTime: number, freq: number, dur: number, vol: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime + startTime);
      gain.gain.setValueAtTime(0, ctx.currentTime + startTime);
      gain.gain.linearRampToValueAtTime(vol, ctx.currentTime + startTime + 0.3);
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + startTime + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + startTime);
      osc.stop(ctx.currentTime + startTime + dur);
    };
    // Gentle melody pattern that repeats, gradually louder
    const melody = [523, 659, 784, 659, 523]; // C5 E5 G5 E5 C5
    for (let round = 0; round < 6; round++) {
      const vol = Math.min(0.5, 0.05 + round * 0.08);
      melody.forEach((freq, i) => {
        playTone(round * 4 + i * 0.7, freq, 0.6, vol);
      });
    }
  }, []);

  const stopAlarm = useCallback(() => {
    setAlarmRinging(false);
    if (alarmAudioRef.current) {
      alarmAudioRef.current.close();
      alarmAudioRef.current = null;
    }
  }, []);

  // --- Smart alarm check: within window + light sleep stage ---
  const checkAlarm = useCallback(() => {
    if (!alarm.enabled || alarmTriggeredRef.current) return;
    const now = new Date();
    const alarmTime = new Date();
    alarmTime.setHours(alarm.targetHour, alarm.targetMinute, 0, 0);
    // If alarm time already passed today, it's for tomorrow
    if (alarmTime.getTime() < startTimeRef.current) {
      alarmTime.setDate(alarmTime.getDate() + 1);
    }
    const msUntilAlarm = alarmTime.getTime() - now.getTime();
    const windowMs = alarm.windowMinutes * 60 * 1000;

    // Past the alarm time → force ring
    if (msUntilAlarm <= 0) {
      alarmTriggeredRef.current = true;
      setAlarmRinging(true);
      playAlarmSound();
      return;
    }

    // Within the smart wake window
    if (msUntilAlarm <= windowMs) {
      const lastCycle = cyclesRef.current[cyclesRef.current.length - 1];
      const isLightSleep = lastCycle && (lastCycle.stage === "n1" || lastCycle.stage === "n2" || lastCycle.stage === "rem");
      if (isLightSleep) {
        alarmTriggeredRef.current = true;
        setAlarmRinging(true);
        playAlarmSound();
      }
    }
  }, [alarm, playAlarmSound]);

  const processAudio = useCallback(() => {
    if (!analyserRef.current) return;
    const data = new Uint8Array(analyserRef.current.frequencyBinCount);
    analyserRef.current.getByteFrequencyData(data);
    const avg = data.reduce((a, b) => a + b, 0) / data.length;
    const normalized = Math.min(avg / 128, 1);
    setSoundLevel(normalized);
    const db = getDbFromLevel(normalized);
    setCurrentDb(db);
    const sampleRate = analyserRef.current.context.sampleRate;
    detectSnore(data, sampleRate, db);
    const now = Date.now();
    const lastPoint = cyclesRef.current[cyclesRef.current.length - 1];
    if (!lastPoint || now - lastPoint.time > 30000) {
      const stage = inferSleepStage(normalized, db);
      cyclesRef.current.push({ time: now, stage, db });
    }
    rafRef.current = requestAnimationFrame(processAudio);
  }, [detectSnore, inferSleepStage]);

  // Check alarm every 10 seconds while tracking
  useEffect(() => {
    if (!isTracking || !alarm.enabled) return;
    const interval = setInterval(checkAlarm, 10000);
    return () => clearInterval(interval);
  }, [isTracking, alarm.enabled, checkAlarm]);

  const doStartTracking = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      analyserRef.current = analyser;
      startTimeRef.current = Date.now();
      cyclesRef.current = [];
      snoreEventsRef.current = [];
      snoreDetRef.current = { isSnoring: false, snoreStartTime: 0, snoreDbs: [], recentPeaks: [], silenceFrames: 0 };
      noiseHistoryRef.current = [];
      alarmTriggeredRef.current = false;
      setIsTracking(true);
      setSnoreCount(0);
      setAlarmRinging(false);
      rafRef.current = requestAnimationFrame(processAudio);
    } catch {
      alert("请允许麦克风访问权限以开始睡眠监测");
    }
  };

  const startTracking = async () => {
    try {
      const battery = await (navigator as any).getBattery?.();
      if (battery) {
        const level = battery.level * 100;
        const charging = battery.charging;
        if (!charging && level <= 20) {
          setBatteryDialog({ open: true, message: `手机电量仅剩 ${Math.round(level)}%，电量过低可能导致监测中断，是否继续？` });
          return;
        }
        if (!charging) {
          setBatteryDialog({ open: true, message: "手机未充电，长时间睡眠监测可能耗尽电量，是否继续？" });
          return;
        }
      }
    } catch { /* Battery API not supported */ }
    doStartTracking();
  };

  const stopTracking = () => {
    setIsTracking(false);
    stopAlarm();
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    cancelAnimationFrame(rafRef.current);
    const duration = Math.floor((Date.now() - startTimeRef.current) / 1000);
    const allSnoreDbs = snoreEventsRef.current.map((e) => e.avgDb);
    const avgSnoreDb = allSnoreDbs.length > 0 ? Math.round(allSnoreDbs.reduce((a, b) => a + b, 0) / allSnoreDbs.length) : 0;
    onStop({
      startTime: startTimeRef.current, endTime: Date.now(), duration,
      cycles: cyclesRef.current, snoreEvents: snoreEventsRef.current,
      snoreCount: snoreEventsRef.current.length, avgSnoreDb,
      maxSnoreDb: allSnoreDbs.length > 0 ? Math.max(...allSnoreDbs) : 0,
    });
  };

  useEffect(() => {
    if (!isTracking) return;
    const interval = setInterval(() => setElapsed(Math.floor((Date.now() - startTimeRef.current) / 1000)), 1000);
    return () => clearInterval(interval);
  }, [isTracking]);

  const alarmTimeStr = `${alarm.targetHour.toString().padStart(2, "0")}:${alarm.targetMinute.toString().padStart(2, "0")}`;

  return (
    <div className="flex flex-col items-center justify-center min-h-screen px-6 py-12 gap-8">
      {!isTracking ? (
        <motion.div className="flex flex-col items-center gap-6" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <Moon className="w-16 h-16 text-primary" />
          <h1 className="text-3xl font-bold text-foreground">睡眠监测</h1>
          <p className="text-muted-foreground text-center max-w-xs">
            将手机放在枕边，开始监测您的睡眠质量和鼾声
          </p>

          {/* Smart Alarm Card */}
          <div className="glass rounded-3xl p-5 w-full max-w-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlarmClock className="w-5 h-5 text-primary" />
                <span className="font-semibold text-foreground text-sm">智能闹钟</span>
              </div>
              <button
                onClick={() => setAlarm((a) => ({ ...a, enabled: !a.enabled }))}
                className={`w-11 h-6 rounded-full transition-colors relative ${alarm.enabled ? "bg-primary" : "bg-muted"}`}
              >
                <motion.div
                  className="w-5 h-5 bg-foreground rounded-full absolute top-0.5"
                  animate={{ left: alarm.enabled ? 22 : 2 }}
                  transition={{ type: "spring", stiffness: 500, damping: 30 }}
                />
              </button>
            </div>

            <AnimatePresence>
              {alarm.enabled && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden space-y-3">
                  {/* Time Picker */}
                  <div className="flex items-center justify-center gap-2">
                    <select
                      value={alarm.targetHour}
                      onChange={(e) => setAlarm((a) => ({ ...a, targetHour: +e.target.value }))}
                      className="bg-muted text-foreground text-2xl font-light text-center rounded-xl px-3 py-2 appearance-none"
                    >
                      {Array.from({ length: 24 }, (_, i) => (
                        <option key={i} value={i}>{i.toString().padStart(2, "0")}</option>
                      ))}
                    </select>
                    <span className="text-2xl text-muted-foreground font-light">:</span>
                    <select
                      value={alarm.targetMinute}
                      onChange={(e) => setAlarm((a) => ({ ...a, targetMinute: +e.target.value }))}
                      className="bg-muted text-foreground text-2xl font-light text-center rounded-xl px-3 py-2 appearance-none"
                    >
                      {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map((m) => (
                        <option key={m} value={m}>{m.toString().padStart(2, "0")}</option>
                      ))}
                    </select>
                  </div>

                  {/* Smart Window */}
                  <div>
                    <p className="text-xs text-muted-foreground mb-2">智能唤醒窗口</p>
                    <div className="flex gap-2">
                      {[15, 30, 45].map((w) => (
                        <button
                          key={w}
                          onClick={() => setAlarm((a) => ({ ...a, windowMinutes: w }))}
                          className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                            alarm.windowMinutes === w ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {w}分钟
                        </button>
                      ))}
                    </div>
                  </div>

                  <p className="text-[10px] text-muted-foreground leading-relaxed">
                    闹钟将在 {alarmTimeStr} 前 {alarm.windowMinutes} 分钟内，检测到浅睡眠（N1/N2/REM）时轻柔唤醒您，让您在最佳时刻自然醒来。
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <motion.button
            onClick={startTracking}
            className="w-40 h-40 rounded-full flex items-center justify-center text-primary-foreground text-lg font-semibold glow-pulse"
            style={{ background: "var(--gradient-primary)" }}
            whileTap={{ scale: 0.95 }}
            whileHover={{ scale: 1.05 }}
          >
            开始睡眠
          </motion.button>
        </motion.div>
      ) : (
        <motion.div className="flex flex-col items-center gap-6 w-full max-w-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          {/* Alarm ringing overlay */}
          <AnimatePresence>
            {alarmRinging && (
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background/95 backdrop-blur-lg"
              >
                <motion.div
                  animate={{ rotate: [0, -15, 15, -15, 15, 0] }}
                  transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
                >
                  <Bell className="w-20 h-20 text-primary" />
                </motion.div>
                <h2 className="text-3xl font-bold text-foreground mt-6">早安！</h2>
                <p className="text-muted-foreground mt-2">
                  检测到浅睡眠，现在是最佳起床时刻
                </p>
                <p className="text-primary text-lg font-mono mt-1">
                  {new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}
                </p>
                <motion.button
                  onClick={() => { stopAlarm(); stopTracking(); }}
                  className="mt-10 px-10 py-4 rounded-full text-primary-foreground text-lg font-semibold"
                  style={{ background: "var(--gradient-primary)" }}
                  whileTap={{ scale: 0.95 }}
                >
                  关闭闹钟 · 查看报告
                </motion.button>
                <button onClick={stopAlarm} className="mt-4 text-muted-foreground text-sm underline">
                  仅关闭闹钟，继续监测
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <p className="text-muted-foreground text-sm">正在监测中…</p>
          <p className="text-5xl font-light text-foreground tracking-wider font-mono">{formatTime(elapsed)}</p>

          {/* Alarm indicator */}
          {alarm.enabled && !alarmTriggeredRef.current && (
            <div className="flex items-center gap-2 glass rounded-full px-4 py-1.5">
              <AlarmClock className="w-4 h-4 text-primary" />
              <span className="text-xs text-muted-foreground">闹钟 {alarmTimeStr}</span>
              <span className="text-[10px] text-primary">智能唤醒</span>
            </div>
          )}

          <SoundWave isActive={isTracking} level={soundLevel} />

          <div className="flex gap-6 text-center">
            <div className="glass rounded-2xl px-5 py-3">
              <p className="text-2xl font-bold text-foreground">{currentDb}</p>
              <p className="text-xs text-muted-foreground">分贝 dB</p>
            </div>
            <div className="glass rounded-2xl px-5 py-3">
              <p className="text-2xl font-bold text-snore">{snoreCount}</p>
              <p className="text-xs text-muted-foreground">鼾声次数</p>
            </div>
          </div>

          <motion.button onClick={stopTracking} className="mt-8 w-20 h-20 rounded-full bg-destructive flex items-center justify-center" whileTap={{ scale: 0.9 }}>
            <Square className="w-8 h-8 text-destructive-foreground" fill="currentColor" />
          </motion.button>
          <p className="text-muted-foreground text-sm">点击停止</p>
        </motion.div>
      )}

      <AlertDialog open={batteryDialog.open} onOpenChange={(open) => setBatteryDialog((prev) => ({ ...prev, open }))}>
        <AlertDialogContent className="glass border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-foreground">电量提醒</AlertDialogTitle>
            <AlertDialogDescription className="text-muted-foreground">{batteryDialog.message}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={() => { setBatteryDialog({ open: false, message: "" }); doStartTracking(); }}>继续检测</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default SleepTracker;
