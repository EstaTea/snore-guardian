import { motion } from "framer-motion";
import { Moon, Clock, Volume2, TrendingUp, ArrowLeft, AlertTriangle, CheckCircle } from "lucide-react";
import { SleepData } from "@/types/sleep";

interface SleepReportProps {
  data: SleepData;
  onBack: () => void;
}

const IDEAL_SLEEP_HOURS = 8;

const SleepReport = ({ data, onBack }: SleepReportProps) => {
  const hours = Math.floor(data.duration / 3600);
  const minutes = Math.floor((data.duration % 3600) / 60);
  const sleepHours = data.duration / 3600;
  const sleepDebt = IDEAL_SLEEP_HOURS - sleepHours;

  const deepCount = data.cycles.filter((c) => c.stage === "deep").length;
  const lightCount = data.cycles.filter((c) => c.stage === "light").length;
  const remCount = data.cycles.filter((c) => c.stage === "rem").length;
  const awakeCount = data.cycles.filter((c) => c.stage === "awake").length;
  const total = data.cycles.length || 1;

  const deepPct = Math.round((deepCount / total) * 100);
  const lightPct = Math.round((lightCount / total) * 100);
  const remPct = Math.round((remCount / total) * 100);
  const awakePct = Math.round((awakeCount / total) * 100);

  const sleepScore = Math.min(100, Math.max(0, Math.round(
    (deepPct > 15 ? 30 : deepPct * 2) +
    (remPct > 20 ? 25 : remPct * 1.25) +
    (sleepHours >= 7 ? 30 : sleepHours * 4.3) +
    (data.snoreCount < 10 ? 15 : Math.max(0, 15 - data.snoreCount * 0.3))
  )));

  const startDate = new Date(data.startTime);
  const endDate = new Date(data.endTime);
  const formatT = (d: Date) => d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });

  const stageColors: Record<string, string> = {
    deep: "bg-sleep-deep",
    light: "bg-sleep-light",
    rem: "bg-sleep-rem",
    awake: "bg-sleep-awake",
  };
  const stageLabels: Record<string, string> = {
    deep: "深睡",
    light: "浅睡",
    rem: "REM",
    awake: "清醒",
  };

  return (
    <div className="min-h-screen px-5 py-8 max-w-md mx-auto">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="text-muted-foreground hover:text-foreground transition">
            <ArrowLeft className="w-6 h-6" />
          </button>
          <h1 className="text-2xl font-bold text-foreground">睡眠报告</h1>
        </div>

        {/* Score */}
        <div className="glass rounded-3xl p-6 text-center">
          <div className="relative w-32 h-32 mx-auto mb-4">
            <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
              <circle cx="60" cy="60" r="52" fill="none" stroke="hsl(var(--border))" strokeWidth="8" />
              <motion.circle
                cx="60" cy="60" r="52" fill="none"
                stroke="hsl(var(--primary))"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={`${sleepScore * 3.27} 327`}
                initial={{ strokeDasharray: "0 327" }}
                animate={{ strokeDasharray: `${sleepScore * 3.27} 327` }}
                transition={{ duration: 1.5, ease: "easeOut" }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-4xl font-bold text-foreground">{sleepScore}</span>
              <span className="text-xs text-muted-foreground">睡眠评分</span>
            </div>
          </div>
          <p className="text-muted-foreground text-sm">
            {formatT(startDate)} — {formatT(endDate)}
          </p>
        </div>

        {/* Duration & Stats */}
        <div className="grid grid-cols-2 gap-3">
          <StatCard icon={<Clock className="w-5 h-5 text-primary" />} label="睡眠时长" value={`${hours}h ${minutes}m`} />
          <StatCard
            icon={<TrendingUp className="w-5 h-5" style={{ color: sleepDebt > 0 ? "hsl(var(--snore))" : "hsl(var(--sleep-deep))" }} />}
            label="睡眠债务"
            value={sleepDebt > 0 ? `${sleepDebt.toFixed(1)}h` : "无"}
            highlight={sleepDebt > 0}
          />
          <StatCard icon={<Volume2 className="w-5 h-5 text-snore" />} label="鼾声次数" value={`${data.snoreCount} 次`} />
          <StatCard icon={<Volume2 className="w-5 h-5 text-snore" />} label="平均鼾声" value={data.avgSnoreDb > 0 ? `${data.avgSnoreDb} dB` : "—"} />
        </div>

        {/* Sleep Stages Bar */}
        <div className="glass rounded-3xl p-5 space-y-3">
          <h3 className="font-semibold text-foreground">睡眠阶段</h3>
          <div className="flex rounded-full overflow-hidden h-4">
            {data.cycles.length > 0 ? (
              data.cycles.map((c, i) => (
                <div key={i} className={`${stageColors[c.stage]} flex-1`} />
              ))
            ) : (
              <div className="bg-muted flex-1" />
            )}
          </div>
          <div className="flex flex-wrap gap-3 text-xs">
            {(["deep", "light", "rem", "awake"] as const).map((stage) => (
              <div key={stage} className="flex items-center gap-1.5">
                <div className={`w-2.5 h-2.5 rounded-full ${stageColors[stage]}`} />
                <span className="text-muted-foreground">
                  {stageLabels[stage]} {stage === "deep" ? deepPct : stage === "light" ? lightPct : stage === "rem" ? remPct : awakePct}%
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Recommendations */}
        <div className="glass rounded-3xl p-5 space-y-4">
          <h3 className="font-semibold text-foreground flex items-center gap-2">
            <Moon className="w-5 h-5 text-primary" /> 改善建议
          </h3>
          {sleepDebt > 0 && (
            <Tip
              icon={<AlertTriangle className="w-4 h-4 text-accent" />}
              title="弥补睡眠债务"
              text={`您缺少 ${sleepDebt.toFixed(1)} 小时睡眠。建议接下来几天每晚提前 ${Math.min(60, Math.round(sleepDebt * 15))} 分钟入睡，或午休 20-30 分钟来逐步弥补。`}
            />
          )}
          {sleepDebt <= -1 && (
            <Tip
              icon={<AlertTriangle className="w-4 h-4 text-accent" />}
              title="睡眠过量"
              text="过多睡眠可能导致疲倦感。建议保持规律作息，每天7-9小时为宜。"
            />
          )}
          {data.snoreCount > 5 && (
            <Tip
              icon={<Volume2 className="w-4 h-4 text-snore" />}
              title="改善打鼾"
              text="建议侧卧睡眠、保持房间湿度、避免睡前饮酒。若持续严重打鼾请咨询医生排除睡眠呼吸暂停。"
            />
          )}
          {deepPct < 15 && (
            <Tip
              icon={<Moon className="w-4 h-4 text-sleep-deep" />}
              title="增加深度睡眠"
              text="深度睡眠不足。建议增加日间运动、睡前避免蓝光、保持卧室温度在18-20°C。"
            />
          )}
          {sleepScore >= 80 && data.snoreCount <= 5 && (
            <Tip
              icon={<CheckCircle className="w-4 h-4 text-sleep-deep" />}
              title="表现优秀"
              text="您的睡眠质量很好！继续保持良好的作息习惯。"
            />
          )}
        </div>
      </motion.div>
    </div>
  );
};

const StatCard = ({ icon, label, value, highlight }: { icon: React.ReactNode; label: string; value: string; highlight?: boolean }) => (
  <div className={`glass rounded-2xl p-4 ${highlight ? "border-snore/30" : ""}`}>
    <div className="flex items-center gap-2 mb-1">{icon}<span className="text-xs text-muted-foreground">{label}</span></div>
    <p className="text-xl font-bold text-foreground">{value}</p>
  </div>
);

const Tip = ({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) => (
  <div className="flex gap-3">
    <div className="mt-0.5 shrink-0">{icon}</div>
    <div>
      <p className="text-sm font-medium text-foreground">{title}</p>
      <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">{text}</p>
    </div>
  </div>
);

export default SleepReport;
