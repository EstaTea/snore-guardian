import { useState, useEffect, useRef, useCallback } from "react";
import { motion } from "framer-motion";
import { Moon, Square } from "lucide-react";
import SoundWave from "./SoundWave";
import { SleepData, SleepCyclePoint } from "@/types/sleep";

interface SleepTrackerProps {
  onStop: (data: SleepData) => void;
}

const SleepTracker = ({ onStop }: SleepTrackerProps) => {
  const [isTracking, setIsTracking] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [soundLevel, setSoundLevel] = useState(0);
  const [currentDb, setCurrentDb] = useState(0);
  const [snoreCount, setSnoreCount] = useState(0);
  const startTimeRef = useRef<number>(0);
  const cyclesRef = useRef<SleepCyclePoint[]>([]);
  const snoreDbsRef = useRef<number[]>([]);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);

  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const getDbFromLevel = (level: number) => {
    // Map 0-1 level to roughly 20-80 dB range
    return Math.round(20 + level * 60);
  };

  const processAudio = useCallback(() => {
    if (!analyserRef.current) return;
    const data = new Uint8Array(analyserRef.current.frequencyBinCount);
    analyserRef.current.getByteFrequencyData(data);
    const avg = data.reduce((a, b) => a + b, 0) / data.length;
    const normalized = Math.min(avg / 128, 1);
    setSoundLevel(normalized);
    const db = getDbFromLevel(normalized);
    setCurrentDb(db);

    // Snore detection: sustained sound above 40dB with low frequency emphasis
    if (db > 40) {
      // Check low frequency dominance (snoring signature)
      const lowFreq = data.slice(0, Math.floor(data.length * 0.15));
      const lowAvg = lowFreq.reduce((a, b) => a + b, 0) / lowFreq.length;
      const highFreq = data.slice(Math.floor(data.length * 0.5));
      const highAvg = highFreq.reduce((a, b) => a + b, 0) / highFreq.length;
      if (lowAvg > highAvg * 1.5 && db > 35) {
        snoreDbsRef.current.push(db);
        setSnoreCount((prev) => prev + 1);
      }
    }

    // Record sleep cycle point every 30 seconds
    const now = Date.now();
    const lastPoint = cyclesRef.current[cyclesRef.current.length - 1];
    if (!lastPoint || now - lastPoint.time > 30000) {
      // Infer sleep stage from noise level
      let stage: "awake" | "light" | "deep" | "rem";
      if (normalized > 0.5) stage = "awake";
      else if (normalized > 0.2) stage = "light";
      else if (normalized > 0.08) stage = "rem";
      else stage = "deep";

      cyclesRef.current.push({ time: now, stage, db });
    }

    rafRef.current = requestAnimationFrame(processAudio);
  }, []);

  const startTracking = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;
      startTimeRef.current = Date.now();
      cyclesRef.current = [];
      snoreDbsRef.current = [];
      setIsTracking(true);
      setSnoreCount(0);
      rafRef.current = requestAnimationFrame(processAudio);
    } catch {
      alert("请允许麦克风访问权限以开始睡眠监测");
    }
  };

  const stopTracking = () => {
    setIsTracking(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
    }
    cancelAnimationFrame(rafRef.current);

    const duration = Math.floor((Date.now() - startTimeRef.current) / 1000);
    const avgSnoreDb =
      snoreDbsRef.current.length > 0
        ? Math.round(snoreDbsRef.current.reduce((a, b) => a + b, 0) / snoreDbsRef.current.length)
        : 0;

    onStop({
      startTime: startTimeRef.current,
      endTime: Date.now(),
      duration,
      cycles: cyclesRef.current,
      snoreCount,
      avgSnoreDb,
      maxSnoreDb: snoreDbsRef.current.length > 0 ? Math.max(...snoreDbsRef.current) : 0,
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
    </div>
  );
};

export default SleepTracker;
