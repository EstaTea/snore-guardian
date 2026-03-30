import { motion } from "framer-motion";

const MoonIcon = ({ size = 120, className = "" }: { size?: number; className?: string }) => (
  <motion.svg
    width={size}
    height={size}
    viewBox="0 0 120 120"
    className={className}
    initial={{ opacity: 0, scale: 0.8 }}
    animate={{ opacity: 1, scale: 1 }}
    transition={{ duration: 1, ease: "easeOut" }}
  >
    <defs>
      <radialGradient id="moonGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="hsl(233, 90%, 73%)" stopOpacity="0.3" />
        <stop offset="100%" stopColor="hsl(233, 90%, 73%)" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="moonFill" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="hsl(220, 30%, 85%)" />
        <stop offset="100%" stopColor="hsl(230, 20%, 70%)" />
      </linearGradient>
    </defs>
    <circle cx="60" cy="60" r="55" fill="url(#moonGlow)" />
    <circle cx="55" cy="55" r="28" fill="url(#moonFill)" />
    <circle cx="42" cy="55" r="22" fill="hsl(230, 60%, 7%)" />
    {/* Stars */}
    {[
      { x: 95, y: 20, r: 1.5 },
      { x: 105, y: 40, r: 1 },
      { x: 15, y: 25, r: 1.2 },
      { x: 85, y: 85, r: 1 },
      { x: 20, y: 90, r: 1.5 },
    ].map((star, i) => (
      <motion.circle
        key={i}
        cx={star.x}
        cy={star.y}
        r={star.r}
        fill="hsl(220, 30%, 85%)"
        animate={{ opacity: [0.3, 1, 0.3] }}
        transition={{ duration: 2 + i * 0.5, repeat: Infinity, ease: "easeInOut" }}
      />
    ))}
  </motion.svg>
);

export default MoonIcon;
