import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Moon, Square, AlarmClock, Bell, BellOff, Volume2, VolumeX, CloudRain, Waves, TreePine, Wind, Music, Timer, History, Star } from "lucide-react";
import SoundWave from "./SoundWave";
import { Slider } from "@/components/ui/slider";
import { SleepData, SleepCyclePoint, SnoreEvent, SleepStage, SleepRecord } from "@/types/sleep";
import { getRecords } from "@/lib/sleepStorage";
import { acquireMonitoringResources } from "@/lib/monitoringResources";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { toast } from "sonner";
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
  windowMinutes: number;
}

type AmbientSound = "none" | "whiteNoise" | "rain" | "ocean" | "forest" | "wind";

const AMBIENT_SOUNDS: { id: AmbientSound; label: string; icon: React.ReactNode }[] = [
  { id: "whiteNoise", label: "白噪音", icon: <Music className="w-5 h-5" /> },
  { id: "rain", label: "雨声", icon: <CloudRain className="w-5 h-5" /> },
  { id: "ocean", label: "海浪", icon: <Waves className="w-5 h-5" /> },
  { id: "forest", label: "森林", icon: <TreePine className="w-5 h-5" /> },
  { id: "wind", label: "微风", icon: <Wind className="w-5 h-5" /> },
];

const TIMER_OPTIONS = [
  { value: 0, label: "不限时" },
  { value: 15, label: "15分钟" },
  { value: 30, label: "30分钟" },
  { value: 45, label: "45分钟" },
  { value: 60, label: "1小时" },
];

const calculateSleepScore = (data: SleepData): number => {
  const total = data.cycles.length || 1;
  const stageCounts: Record<SleepStage, number> = { awake: 0, n1: 0, n2: 0, n3: 0, n4: 0, rem: 0 };
  data.cycles.forEach((c) => { stageCounts[c.stage]++; });
  const stagePcts: Record<SleepStage, number> = {} as any;
  (Object.keys(stageCounts) as SleepStage[]).forEach((s) => {
    stagePcts[s] = Math.round((stageCounts[s] / total) * 100);
  });
  const deepPct = stagePcts.n3 + stagePcts.n4;
  const sleepHours = data.duration / 3600;
  return Math.min(100, Math.max(0, Math.round(
    (deepPct > 20 ? 30 : deepPct * 1.5) +
    (stagePcts.rem > 20 ? 25 : stagePcts.rem * 1.25) +
    (sleepHours >= 7 ? 30 : sleepHours * 4.3) +
    (data.snoreCount < 10 ? 15 : Math.max(0, 15 - data.snoreCount * 0.3))
  )));
};

const calculateSnoreSeverity = (data: SleepData): { label: string; colorClass: string } => {
  if (data.snoreCount === 0) return { label: "无打鼾", colorClass: "text-sleep-n3" };
  const mildCount = data.snoreEvents.filter((e) => e.type === "mild").length;
  const moderateCount = data.snoreEvents.filter((e) => e.type === "moderate").length;
  const severeCount = data.snoreEvents.filter((e) => e.type === "severe").length;
  const totalDurationMin = data.snoreEvents.reduce((a, e) => a + e.durationMs, 0) / 60000;
  const sleepDurationMin = data.duration / 60;
  const snorePct = sleepDurationMin > 0 ? Math.round((totalDurationMin / sleepDurationMin) * 100) : 0;
  const severityScore = Math.min(10, Math.round((severeCount * 3 + moderateCount * 1.5 + mildCount * 0.5) / Math.max(1, data.snoreCount) * 3 + snorePct * 0.1));
  if (severityScore <= 3) return { label: "轻微", colorClass: "text-sleep-n2" };
  if (severityScore <= 6) return { label: "中等", colorClass: "text-accent" };
  return { label: "严重", colorClass: "text-snore" };
};

const LastSleepCard = () => {
  const records = getRecords();
  const lastRecord: SleepRecord | undefined = records[records.length - 1];

  if (!lastRecord) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass rounded-3xl p-5 w-full max-w-xs text-center"
      >
        <History className="w-6 h-6 text-muted-foreground mx-auto mb-2" />
        <p className="text-sm text-muted-foreground">暂无睡眠记录</p>
        <p className="text-xs text-muted-foreground mt-1">开始您的第一次睡眠监测吧</p>
      </motion.div>
    );
  }

  const data = lastRecord.data;
  const score = calculateSleepScore(data);
  const severity = calculateSnoreSeverity(data);
  const hours = Math.floor(data.duration / 3600);
  const minutes = Math.floor((data.duration % 3600) / 60);
  const dateStr = new Date(data.endTime).toLocaleDateString("zh-CN", { month: "short", day: "numeric" });

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 }}
      className="glass rounded-3xl p-5 w-full max-w-xs space-y-4"
    >
      <div className="flex items-center gap-2">
        <History className="w-4 h-4 text-primary" />
        <span className="text-xs font-medium text-muted-foreground">上一次睡眠 · {dateStr}</span>
      </div>

      <div className="flex items-center gap-4">
        {/* Score Ring */}
        <div className="relative w-16 h-16 shrink-0">
          <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
            <circle cx="60" cy="60" r="52" fill="none" stroke="hsl(var(--border))" strokeWidth="10" />
            <circle
              cx="60" cy="60" r="52" fill="none"
              stroke="hsl(var(--primary))"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={`${score * 3.27} 327`}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-lg font-bold text-foreground leading-none">{score}</span>
          </div>
        </div>

        <div className="flex-1 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">睡眠质量</span>
            <div className="flex items-center gap-1">
              <Star className="w-3 h-3 text-primary" />
              <span className="text-sm font-semibold text-foreground">{score >= 80 ? "优秀" : score >= 60 ? "良好" : "一般"}</span>
            </div>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">打鼾强度</span>
            <span className={`text-sm font-semibold ${severity.colorClass}`}>{severity.label}</span>
          </div>
        </div>
      </div>

      <div className="flex gap-3">
        <div className="flex-1 bg-muted/50 rounded-xl px-3 py-2 text-center">
          <p className="text-sm font-bold text-foreground">{hours}h {minutes}m</p>
          <p className="text-[10px] text-muted-foreground">睡眠时长</p>
        </div>
        <div className="flex-1 bg-muted/50 rounded-xl px-3 py-2 text-center">
          <p className="text-sm font-bold text-foreground">{data.snoreCount} 次</p>
          <p className="text-[10px] text-muted-foreground">鼾声次数</p>
        </div>
      </div>
    </motion.div>
  );
};

const SleepTracker = ({ onStop }: SleepTrackerProps) => {
  const [isTracking, setIsTracking] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [screenAwake, setScreenAwake] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [soundLevel, setSoundLevel] = useState(0);
  const [currentDb, setCurrentDb] = useState(0);
  const [snoreCount, setSnoreCount] = useState(0);
  const [batteryDialog, setBatteryDialog] = useState<{ open: boolean; message: string }>({ open: false, message: "" });
  const [alarmRinging, setAlarmRinging] = useState(false);

  // Ambient sound state
  const [ambientSound, setAmbientSound] = useState<AmbientSound>("none");
  const [ambientVolume, setAmbientVolume] = useState(0.5);
  const [ambientTimer, setAmbientTimer] = useState(0);

  // Alarm settings
  const [alarm, setAlarm] = useState<AlarmConfig>(() => {
    return { enabled: false, targetHour: 7, targetMinute: 0, windowMinutes: 30 };
  });

  const startTimeRef = useRef<number>(0);
  const cyclesRef = useRef<SleepCyclePoint[]>([]);
  const snoreEventsRef = useRef<SnoreEvent[]>([]);
  const snoreDetRef = useRef<SnoreDetectionState>({ isSnoring: false, snoreStartTime: 0, snoreDbs: [], recentPeaks: [], silenceFrames: 0 });
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const monitoringCtxRef = useRef<AudioContext | null>(null);
  const releaseResourcesRef = useRef<(() => void) | null>(null);
  const startControllerRef = useRef<AbortController | null>(null);
  const rafRef = useRef<number>(0);
  const noiseHistoryRef = useRef<number[]>([]);
  const alarmAudioRef = useRef<AudioContext | null>(null);
  const ambientCtxRef = useRef<AudioContext | null>(null);
  const ambientGainRef = useRef<GainNode | null>(null);
  const ambientNodesRef = useRef<AudioScheduledSourceNode[]>([]);
  const ambientTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alarmTriggeredRef = useRef(false);

  const releaseMonitoring = useCallback(() => {
    startControllerRef.current?.abort();
    releaseResourcesRef.current?.();
    releaseResourcesRef.current = null;
    streamRef.current = null;
    cancelAnimationFrame(rafRef.current);
    analyserRef.current = null;
    const ctx = monitoringCtxRef.current;
    monitoringCtxRef.current = null;
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => undefined);
  }, []);

  useEffect(() => () => {
    releaseMonitoring();
    const ctx = alarmAudioRef.current;
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => undefined);
  }, [releaseMonitoring]);

  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const getDbFromLevel = (level: number) => Math.round(20 + level * 60);

  // --- Ambient sound engine ---
  const stopAmbientSound = useCallback(() => {
    ambientNodesRef.current.forEach((n) => { try { n.stop(); } catch {} });
    ambientNodesRef.current = [];
    if (ambientCtxRef.current) { ambientCtxRef.current.close(); ambientCtxRef.current = null; }
    ambientGainRef.current = null;
    if (ambientTimerRef.current) { clearTimeout(ambientTimerRef.current); ambientTimerRef.current = null; }
  }, []);

  const createWhiteNoise = (ctx: AudioContext, gain: GainNode) => {
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const d = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) d[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 4000;
    source.connect(filter).connect(gain);
    source.start();
    return [source];
  };

  const createRain = (ctx: AudioContext, gain: GainNode) => {
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const d = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      d[i] = last * 3.5 + (Math.random() > 0.997 ? (Math.random() - 0.5) * 0.3 : 0);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 2500;
    filter.Q.value = 0.5;
    source.connect(filter).connect(gain);
    source.start();
    return [source];
  };

  const createOcean = (ctx: AudioContext, gain: GainNode) => {
    const bufferSize = ctx.sampleRate * 6;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const d = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const t = i / ctx.sampleRate;
      const wave = Math.sin(t * 0.4 * Math.PI * 2) * 0.5 + 0.5;
      d[i] = (Math.random() * 2 - 1) * wave;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1200;
    source.connect(filter).connect(gain);
    source.start();
    return [source];
  };

  const createForest = (ctx: AudioContext, gain: GainNode) => {
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const d = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      d[i] = (b0 + b1 + b2 + white * 0.5362) * 0.11;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain);
    source.start();
    const nodes: AudioScheduledSourceNode[] = [source];
    const birdGain = ctx.createGain();
    birdGain.gain.value = 0.06;
    birdGain.connect(gain);
    for (let j = 0; j < 3; j++) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = 2000 + j * 800;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 3 + j;
      const lfoG = ctx.createGain();
      lfoG.gain.value = 200;
      lfo.connect(lfoG).connect(osc.frequency);
      const envG = ctx.createGain();
      envG.gain.value = 0;
      const now = ctx.currentTime;
      for (let k = 0; k < 30; k++) {
        const st = now + k * (4 + j * 2) + j;
        envG.gain.setValueAtTime(0, st);
        envG.gain.linearRampToValueAtTime(1, st + 0.1);
        envG.gain.linearRampToValueAtTime(0, st + 0.3);
      }
      osc.connect(envG).connect(birdGain);
      osc.start();
      lfo.start();
      nodes.push(osc, lfo);
    }
    return nodes;
  };

  const createWind = (ctx: AudioContext, gain: GainNode) => {
    const bufferSize = ctx.sampleRate * 5;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const d = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const t = i / ctx.sampleRate;
      const mod = Math.sin(t * 0.2 * Math.PI * 2) * 0.3 + 0.7;
      d[i] = (Math.random() * 2 - 1) * mod;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 800;
    filter.Q.value = 0.3;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.15;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 400;
    lfo.connect(lfoG).connect(filter.frequency);
    source.connect(filter).connect(gain);
    source.start();
    lfo.start();
    return [source, lfo];
  };

  const playAmbientSound = useCallback((sound: AmbientSound, volume: number, timerMin: number) => {
    stopAmbientSound();
    if (sound === "none") return;
    const ctx = new AudioContext();
    ambientCtxRef.current = ctx;
    const masterGain = ctx.createGain();
    masterGain.gain.value = volume * 0.6;
    masterGain.connect(ctx.destination);
    ambientGainRef.current = masterGain;
    let nodes: AudioScheduledSourceNode[] = [];
    switch (sound) {
      case "whiteNoise": nodes = createWhiteNoise(ctx, masterGain); break;
      case "rain": nodes = createRain(ctx, masterGain); break;
      case "ocean": nodes = createOcean(ctx, masterGain); break;
      case "forest": nodes = createForest(ctx, masterGain); break;
      case "wind": nodes = createWind(ctx, masterGain); break;
    }
    ambientNodesRef.current = nodes;
    if (timerMin > 0) {
      ambientTimerRef.current = setTimeout(() => {
        if (ambientGainRef.current && ambientCtxRef.current) {
          ambientGainRef.current.gain.linearRampToValueAtTime(0, ambientCtxRef.current.currentTime + 10);
          setTimeout(() => { stopAmbientSound(); setAmbientSound("none"); }, 11000);
        }
      }, timerMin * 60 * 1000);
    }
  }, [stopAmbientSound]);

  // Update volume in real-time
  useEffect(() => {
    if (ambientGainRef.current) ambientGainRef.current.gain.value = ambientVolume * 0.6;
  }, [ambientVolume]);

  // Handle sound/timer changes
  useEffect(() => {
    if (ambientSound !== "none") playAmbientSound(ambientSound, ambientVolume, ambientTimer);
    else stopAmbientSound();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ambientSound, ambientTimer]);

  // Cleanup on unmount
  useEffect(() => () => stopAmbientSound(), [stopAmbientSound]);

  // --- Snore detection ---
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

  // --- Sleep stage inference ---
  const inferSleepStage = useCallback((normalized: number, _db: number): SleepStage => {
    const history = noiseHistoryRef.current;
    history.push(normalized);
    if (history.length > 60) history.shift();
    const recent = history.slice(-20);
    const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
    const variance = recent.reduce((a, b) => a + (b - mean) ** 2, 0) / recent.length;
    const elapsedMin = (Date.now() - startTimeRef.current) / 1000 / 60;
    if (normalized > 0.4 || variance > 0.02) return "awake";
    if (normalized > 0.2 || variance > 0.01) return "n1";
    if (elapsedMin > 15) {
      if (normalized < 0.03 && variance < 0.001) return "n4";
      if (normalized < 0.06 && variance < 0.002) return "n3";
    }
    if (variance > 0.003 && normalized < 0.15) return "rem";
    return "n2";
  }, []);

  // --- Smart alarm ---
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
    const melody = [523, 659, 784, 659, 523];
    for (let round = 0; round < 6; round++) {
      const vol = Math.min(0.5, 0.05 + round * 0.08);
      melody.forEach((freq, i) => {
        playTone(round * 4 + i * 0.7, freq, 0.6, vol);
      });
    }
  }, []);

  const stopAlarm = useCallback(() => {
    setAlarmRinging(false);
    if (alarmAudioRef.current) { alarmAudioRef.current.close(); alarmAudioRef.current = null; }
  }, []);

  const checkAlarm = useCallback(() => {
    if (!alarm.enabled || alarmTriggeredRef.current) return;
    const now = new Date();
    const alarmTime = new Date();
    alarmTime.setHours(alarm.targetHour, alarm.targetMinute, 0, 0);
    if (alarmTime.getTime() < startTimeRef.current) alarmTime.setDate(alarmTime.getDate() + 1);
    const msUntilAlarm = alarmTime.getTime() - now.getTime();
    const windowMs = alarm.windowMinutes * 60 * 1000;
    if (msUntilAlarm <= 0) {
      alarmTriggeredRef.current = true;
      setAlarmRinging(true);
      playAlarmSound();
      return;
    }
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

  useEffect(() => {
    if (!isTracking || !alarm.enabled) return;
    const interval = setInterval(checkAlarm, 10000);
    return () => clearInterval(interval);
  }, [isTracking, alarm.enabled, checkAlarm]);

  const doStartTracking = async () => {
    if (startControllerRef.current && !startControllerRef.current.signal.aborted) return;
    const controller = new AbortController();
    startControllerRef.current = controller;
    setIsStarting(true);
    try {
      const resources = await acquireMonitoringResources(controller.signal);
      const { stream } = resources;
      releaseResourcesRef.current = resources.release;
      streamRef.current = stream;
      const ctx = new AudioContext();
      monitoringCtxRef.current = ctx;
      await ctx.resume();
      if (controller.signal.aborted) { releaseMonitoring(); return; }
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
      setScreenAwake(resources.screenAwake);
      setElapsed(0);
      if (resources.native && !resources.screenAwake) toast.warning("屏幕常亮未启用，请避免锁屏并连接充电器。");
      setSnoreCount(0);
      setAlarmRinging(false);
      rafRef.current = requestAnimationFrame(processAudio);
    } catch (error) {
      const cancelled = controller.signal.aborted;
      releaseMonitoring();
      if (!cancelled) {
        const name = error instanceof Error ? error.name : "";
        toast.error(name === "NotAllowedError"
          ? "麦克风权限未开启，请在系统或浏览器设置中允许访问后重试。"
          : "无法启动麦克风，请确认设备支持声音采集且麦克风未被其他应用占用。");
      }
    } finally {
      if (!controller.signal.aborted) setIsStarting(false);
    }
  };

  const startTracking = async () => {
    if (isStarting || isTracking) return;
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
    stopAmbientSound();
    setAmbientSound("none");
    releaseMonitoring();
    setScreenAwake(false);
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

  // --- Ambient Sound UI Card (shared between pre-tracking and tracking) ---
  const AmbientSoundCard = () => (
    <div className="glass rounded-3xl p-5 w-full max-w-xs space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {ambientSound !== "none" ? (
            <Volume2 className="w-5 h-5 text-primary" />
          ) : (
            <VolumeX className="w-5 h-5 text-muted-foreground" />
          )}
          <span className="font-semibold text-foreground text-sm">助眠音效</span>
        </div>
        {ambientSound !== "none" && (
          <button
            onClick={() => setAmbientSound("none")}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            关闭
          </button>
        )}
      </div>

      {/* Sound Selection Grid */}
      <div className="grid grid-cols-5 gap-2">
        {AMBIENT_SOUNDS.map((s) => (
          <button
            key={s.id}
            onClick={() => setAmbientSound(ambientSound === s.id ? "none" : s.id)}
            className={`flex flex-col items-center gap-1.5 py-2.5 rounded-xl transition-all ${
              ambientSound === s.id
                ? "bg-primary/20 text-primary ring-1 ring-primary/30"
                : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            {s.icon}
            <span className="text-[10px] font-medium">{s.label}</span>
          </button>
        ))}
      </div>

      {/* Volume & Timer (shown when a sound is active) */}
      <AnimatePresence>
        {ambientSound !== "none" && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden space-y-3"
          >
            {/* Volume Slider */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">音量</span>
                <span className="text-xs text-foreground font-mono">{Math.round(ambientVolume * 100)}%</span>
              </div>
              <Slider
                value={[ambientVolume]}
                onValueChange={([v]) => setAmbientVolume(v)}
                min={0}
                max={1}
                step={0.05}
                className="w-full"
              />
            </div>

            {/* Auto-stop Timer */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <Timer className="w-3.5 h-3.5 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">定时关闭</span>
              </div>
              <div className="flex gap-1.5 flex-wrap">
                {TIMER_OPTIONS.map((t) => (
                  <button
                    key={t.value}
                    onClick={() => setAmbientTimer(t.value)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-medium transition-colors ${
                      ambientTimer === t.value
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[10px] text-muted-foreground leading-relaxed">
              助眠音效会在入睡后{ambientTimer > 0 ? ` ${ambientTimer} 分钟自动渐弱关闭` : "持续播放"}，不影响鼾声监测。
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  return (
    <div className="flex flex-col items-center justify-center min-h-screen px-6 pt-12 pb-28 gap-8">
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
                    闹钟将在 {alarmTimeStr} 前 {alarm.windowMinutes} 分钟内，检测到浅睡眠时轻柔唤醒您。
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Ambient Sound Card */}
          <AmbientSoundCard />

          <Button
            onClick={startTracking}
            disabled={isStarting}
            className="w-40 h-40 rounded-full text-lg font-semibold glow-pulse"
          >
            {isStarting ? "正在开启…" : "开始睡眠"}
          </Button>

          {/* Last Sleep Summary */}
          <LastSleepCard />
          <Button asChild variant="link" size="sm"><Link to="/privacy">隐私政策</Link></Button>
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
                <p className="text-muted-foreground mt-2">检测到浅睡眠，现在是最佳起床时刻</p>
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
          {screenAwake && <p className="text-xs text-primary">屏幕常亮已开启</p>}
          <p className="text-5xl font-light text-foreground tracking-wider font-mono">{formatTime(elapsed)}</p>

          {/* Alarm indicator */}
          {alarm.enabled && !alarmTriggeredRef.current && (
            <div className="flex items-center gap-2 glass rounded-full px-4 py-1.5">
              <AlarmClock className="w-4 h-4 text-primary" />
              <span className="text-xs text-muted-foreground">闹钟 {alarmTimeStr}</span>
              <span className="text-[10px] text-primary">智能唤醒</span>
            </div>
          )}

          {/* Ambient sound mini control during tracking */}
          {ambientSound !== "none" && (
            <div className="flex items-center gap-3 glass rounded-full px-4 py-2">
              <Volume2 className="w-4 h-4 text-primary" />
              <span className="text-xs text-muted-foreground">
                {AMBIENT_SOUNDS.find((s) => s.id === ambientSound)?.label}
              </span>
              <Slider
                value={[ambientVolume]}
                onValueChange={([v]) => setAmbientVolume(v)}
                min={0}
                max={1}
                step={0.05}
                className="w-20"
              />
              <button onClick={() => { stopAmbientSound(); setAmbientSound("none"); }}>
                <VolumeX className="w-4 h-4 text-muted-foreground hover:text-foreground transition-colors" />
              </button>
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

          <Button aria-label="停止睡眠监测" variant="destructive" onClick={stopTracking} className="mt-8 w-20 h-20 rounded-full">
            <Square className="w-8 h-8 text-destructive-foreground" fill="currentColor" />
          </Button>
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
