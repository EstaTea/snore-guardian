import { useState, useEffect, useRef, useCallback } from "react";
import { motion } from "framer-motion";
import { Moon, Square } from "lucide-react";
import SoundWave from "./SoundWave";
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

// Snore detection state
interface SnoreDetectionState {
  isSnoring: boolean;
  snoreStartTime: number;
  snoreDbs: number[];
  // Ring buffer for periodicity detection
  recentPeaks: number[]; // timestamps of recent sound peaks
  silenceFrames: number; // consecutive quiet frames
}

const SleepTracker = ({ onStop }: SleepTrackerProps) => {
  const [isTracking, setIsTracking] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [soundLevel, setSoundLevel] = useState(0);
  const [currentDb, setCurrentDb] = useState(0);
  const [snoreCount, setSnoreCount] = useState(0);
  const [batteryDialog, setBatteryDialog] = useState<{ open: boolean; message: string }>({ open: false, message: "" });
  const startTimeRef = useRef<number>(0);
  const cyclesRef = useRef<SleepCyclePoint[]>([]);
  const snoreEventsRef = useRef<SnoreEvent[]>([]);
  const snoreDetRef = useRef<SnoreDetectionState>({
    isSnoring: false,
    snoreStartTime: 0,
    snoreDbs: [],
    recentPeaks: [],
    silenceFrames: 0,
  });
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  // Smoothed noise history for sleep staging
  const noiseHistoryRef = useRef<number[]>([]);

  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const getDbFromLevel = (level: number) => {
    return Math.round(20 + level * 60);
  };

  /**
   * Snore detection using spectral analysis:
   * 1. Fundamental frequency 100-500Hz (human snoring range)
   * 2. Harmonic structure (snoring produces harmonics, noise doesn't)
   * 3. Periodicity (snoring follows breathing cycle 3-6 seconds)
   * 4. Duration (individual snore 0.5-3 seconds)
   */
  const detectSnore = useCallback((freqData: Uint8Array, sampleRate: number, db: number) => {
    const det = snoreDetRef.current;
    const now = Date.now();
    const binCount = freqData.length;
    const freqPerBin = (sampleRate / 2) / binCount;

    // 1. Extract snore frequency band (100-500Hz)
    const snoreLowBin = Math.floor(100 / freqPerBin);
    const snoreHighBin = Math.min(Math.ceil(500 / freqPerBin), binCount - 1);
    const snoreBand = freqData.slice(snoreLowBin, snoreHighBin + 1);
    const snoreBandAvg = snoreBand.reduce((a, b) => a + b, 0) / snoreBand.length;

    // 2. Compare with high frequency band (2000Hz+) - snoring has low freq dominance
    const highBin = Math.floor(2000 / freqPerBin);
    const highBand = freqData.slice(highBin);
    const highBandAvg = highBand.length > 0 ? highBand.reduce((a, b) => a + b, 0) / highBand.length : 0;

    // 3. Check for harmonic structure in snore band
    // Find peaks in the snore frequency range
    let peakCount = 0;
    for (let i = 1; i < snoreBand.length - 1; i++) {
      if (snoreBand[i] > snoreBand[i - 1] && snoreBand[i] > snoreBand[i + 1] && snoreBand[i] > 40) {
        peakCount++;
      }
    }
    const hasHarmonics = peakCount >= 2;

    // 4. Low-to-high frequency ratio (snoring > 2.0)
    const freqRatio = highBandAvg > 0 ? snoreBandAvg / highBandAvg : snoreBandAvg;

    // 5. Is this frame snore-like?
    const isSnoreFrame = db > 35 && snoreBandAvg > 30 && freqRatio > 1.8 && hasHarmonics;

    if (isSnoreFrame) {
      det.silenceFrames = 0;
      if (!det.isSnoring) {
        det.isSnoring = true;
        det.snoreStartTime = now;
        det.snoreDbs = [db];
      } else {
        det.snoreDbs.push(db);
      }
    } else {
      det.silenceFrames++;
      // If we were snoring and now 10+ quiet frames (~170ms), end the snore event
      if (det.isSnoring && det.silenceFrames > 10) {
        const durationMs = now - det.snoreStartTime;
        // Valid snore: 0.3-4 seconds
        if (durationMs >= 300 && durationMs <= 4000 && det.snoreDbs.length > 3) {
          const avgDb = Math.round(det.snoreDbs.reduce((a, b) => a + b, 0) / det.snoreDbs.length);
          const maxDb = Math.max(...det.snoreDbs);

          // 6. Periodicity check: was there a recent snore event within breathing cycle (3-8s)?
          const recentSnoreTime = det.recentPeaks[det.recentPeaks.length - 1];
          const timeSinceLast = recentSnoreTime ? now - recentSnoreTime : Infinity;
          // First snore or within breathing cycle range
          const isPeriodic = !recentSnoreTime || (timeSinceLast > 2000 && timeSinceLast < 10000);

          if (isPeriodic || det.recentPeaks.length === 0) {
            const type: SnoreEvent["type"] = maxDb > 60 ? "severe" : maxDb > 45 ? "moderate" : "mild";
            snoreEventsRef.current.push({ time: det.snoreStartTime, durationMs, avgDb, maxDb, type });
            setSnoreCount((prev) => prev + 1);
            det.recentPeaks.push(now);
            // Keep last 10 peaks
            if (det.recentPeaks.length > 10) det.recentPeaks.shift();
          }
        }
        det.isSnoring = false;
        det.snoreDbs = [];
      }
    }
  }, []);

  /**
   * Sleep stage inference from ambient sound patterns:
   * - N1 (drowsy): Irregular sound, occasional movements, moderate level
   * - N2 (light sleep): Regular low sound, occasional brief peaks
   * - N3 (deep sleep): Very quiet, minimal variation
   * - N4 (deepest): Near silence, lowest variance
   * - REM: Slightly more irregular than N3/N4, occasional twitches
   * - Awake: High/irregular sound levels
   */
  const inferSleepStage = useCallback((normalized: number, db: number): SleepStage => {
    const history = noiseHistoryRef.current;
    history.push(normalized);
    // Keep last 60 samples (~1 minute at 1/sec effective rate via 30s cycle points)
    if (history.length > 60) history.shift();

    // Calculate variance over recent history
    const recent = history.slice(-20);
    const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
    const variance = recent.reduce((a, b) => a + (b - mean) ** 2, 0) / recent.length;

    // Time since start (deeper stages come later)
    const elapsed = (Date.now() - startTimeRef.current) / 1000 / 60; // minutes

    if (normalized > 0.4 || variance > 0.02) return "awake";
    if (normalized > 0.2 || variance > 0.01) return "n1";

    // After 15+ minutes, can enter deeper stages
    if (elapsed > 15) {
      if (normalized < 0.03 && variance < 0.001) return "n4";
      if (normalized < 0.06 && variance < 0.002) return "n3";
    }

    // REM: low level but slightly more variable than deep sleep
    if (variance > 0.003 && normalized < 0.15) return "rem";

    // Default to N2 for moderate quietness
    return "n2";
  }, []);

  const processAudio = useCallback(() => {
    if (!analyserRef.current) return;
    const data = new Uint8Array(analyserRef.current.frequencyBinCount);
    analyserRef.current.getByteFrequencyData(data);
    const avg = data.reduce((a, b) => a + b, 0) / data.length;
    const normalized = Math.min(avg / 128, 1);
    setSoundLevel(normalized);
    const db = getDbFromLevel(normalized);
    setCurrentDb(db);

    // Snore detection with spectral analysis
    const sampleRate = analyserRef.current.context.sampleRate;
    detectSnore(data, sampleRate, db);

    // Record sleep cycle point every 30 seconds
    const now = Date.now();
    const lastPoint = cyclesRef.current[cyclesRef.current.length - 1];
    if (!lastPoint || now - lastPoint.time > 30000) {
      const stage = inferSleepStage(normalized, db);
      cyclesRef.current.push({ time: now, stage, db });
    }

    rafRef.current = requestAnimationFrame(processAudio);
  }, [detectSnore, inferSleepStage]);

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
      setIsTracking(true);
      setSnoreCount(0);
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
    } catch {
      // Battery API not supported, proceed directly
    }
    doStartTracking();
  };

  const stopTracking = () => {
    setIsTracking(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
    }
    cancelAnimationFrame(rafRef.current);

    const duration = Math.floor((Date.now() - startTimeRef.current) / 1000);
    const allSnoreDbs = snoreEventsRef.current.map((e) => e.avgDb);
    const avgSnoreDb = allSnoreDbs.length > 0
      ? Math.round(allSnoreDbs.reduce((a, b) => a + b, 0) / allSnoreDbs.length)
      : 0;

    onStop({
      startTime: startTimeRef.current,
      endTime: Date.now(),
      duration,
      cycles: cyclesRef.current,
      snoreEvents: snoreEventsRef.current,
      snoreCount: snoreEventsRef.current.length,
      avgSnoreDb,
      maxSnoreDb: allSnoreDbs.length > 0 ? Math.max(...allSnoreDbs) : 0,
    });
  };

  useEffect(() => {
    if (!isTracking) return;
    const interval = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [isTracking]);

  return (
    <div className="flex flex-col items-center justify-center min-h-screen px-6 py-12 gap-8">
      {!isTracking ? (
        <motion.div
          className="flex flex-col items-center gap-8"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <Moon className="w-16 h-16 text-primary" />
          <h1 className="text-3xl font-bold text-foreground">睡眠监测</h1>
          <p className="text-muted-foreground text-center max-w-xs">
            将手机放在枕边，开始监测您的睡眠质量和鼾声
          </p>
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
        <motion.div
          className="flex flex-col items-center gap-6 w-full max-w-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <p className="text-muted-foreground text-sm">正在监测中…</p>
          <p className="text-5xl font-light text-foreground tracking-wider font-mono">
            {formatTime(elapsed)}
          </p>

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

          <motion.button
            onClick={stopTracking}
            className="mt-8 w-20 h-20 rounded-full bg-destructive flex items-center justify-center"
            whileTap={{ scale: 0.9 }}
          >
            <Square className="w-8 h-8 text-destructive-foreground" fill="currentColor" />
          </motion.button>
          <p className="text-muted-foreground text-sm">点击停止</p>
        </motion.div>
      )}
      <AlertDialog open={batteryDialog.open} onOpenChange={(open) => setBatteryDialog((prev) => ({ ...prev, open }))}>
        <AlertDialogContent className="glass border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-foreground">电量提醒</AlertDialogTitle>
            <AlertDialogDescription className="text-muted-foreground">
              {batteryDialog.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={() => { setBatteryDialog({ open: false, message: "" }); doStartTracking(); }}>
              继续检测
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default SleepTracker;
