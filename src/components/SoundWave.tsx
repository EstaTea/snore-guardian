import { motion } from "framer-motion";

interface SoundWaveProps {
  isActive: boolean;
  level: number; // 0-1
  barCount?: number;
}

const SoundWave = ({ isActive, level, barCount = 40 }: SoundWaveProps) => {
  return (
    <div className="flex items-center justify-center gap-[2px] h-24">
      {Array.from({ length: barCount }).map((_, i) => {
        const center = barCount / 2;
        const dist = Math.abs(i - center) / center;
        const maxH = (1 - dist * 0.6) * level;
        const h = isActive ? Math.max(4, maxH * 96) : 4;

        return (
          <motion.div
            key={i}
            className="w-[3px] rounded-full bg-primary"
            style={{ opacity: isActive ? 0.4 + level * 0.6 : 0.2 }}
            animate={{ height: h }}
            transition={{
              duration: 0.15,
              ease: "easeOut",
            }}
          />
        );
      })}
    </div>
  );
};

export default SoundWave;
