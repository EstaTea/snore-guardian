import { motion } from "framer-motion";
import { Clock, TrendingUp, Moon, AlertTriangle, CheckCircle } from "lucide-react";
import { SleepData, SleepStage } from "@/types/sleep";

interface Props {
  data: SleepData;
}

const IDEAL_SLEEP_HOURS = 8;

const stageColors: Record<SleepStage, string> = {
  n4: "bg-sleep-n4",
  n3: "bg-sleep-n3",
  n2: "bg-sleep-n2",
  n1: "bg-sleep-n1",
  rem: "bg-sleep-rem",
  awake: "bg-sleep-awake",
};

const stageLabels: Record<SleepStage, string> = {
  n4: "N4 深睡",
  n3: "N3 深睡",
  n2: "N2 浅睡",
  n1: "N1 入睡",
  rem: "REM",
  awake: "清醒",
};

const SleepAnalysisTab = ({ data }: Props) => {
  const hours = Math.floor(data.duration / 3600);
  const minutes = Math.floor((data.duration % 3600) / 60);
  const sleepHours = data.duration / 3600;
  const sleepDebt = IDEAL_SLEEP_HOURS - sleepHours;

  const total = data.cycles.length || 1;
  const stageCounts: Record<SleepStage, number> = { awake: 0, n1: 0, n2: 0, n3: 0, n4: 0, rem: 0 };
  data.cycles.forEach((c) => { stageCounts[c.stage]++; });
  const stagePcts: Record<SleepStage, number> = {} as any;
  (Object.keys(stageCounts) as SleepStage[]).forEach((s) => {
    stagePcts[s] = Math.round((stageCounts[s] / total) * 100);
  });

  const deepPct = stagePcts.n3 + stagePcts.n4;

  const sleepScore = Math.min(100, Math.max(0, Math.round(
    (deepPct > 20 ? 30 : deepPct * 1.5) +
    (stagePcts.rem > 20 ? 25 : stagePcts.rem * 1.25) +
    (sleepHours >= 7 ? 30 : sleepHours * 4.3) +
    (data.snoreCount < 10 ? 15 : Math.max(0, 15 - data.snoreCount * 0.3))
  )));

  const startDate = new Date(data.startTime);
  const endDate = new Date(data.endTime);
  const formatT = (d: Date) => d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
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

      {/* Duration & Debt */}
      <div className="grid grid-cols-2 gap-3">
        <StatCard icon={<Clock className="w-5 h-5 text-primary" />} label="睡眠时长" value={`${hours}h ${minutes}m`} />
        <StatCard
          icon={<TrendingUp className="w-5 h-5" style={{ color: sleepDebt > 0 ? "hsl(var(--snore))" : "hsl(var(--sleep-n3))" }} />}
          label="睡眠债务"
          value={sleepDebt > 0 ? `${sleepDebt.toFixed(1)}h` : "无"}
          highlight={sleepDebt > 0}
        />
      </div>

      {/* Sleep Stages Timeline */}
      <div className="glass rounded-3xl p-5 space-y-3">
        <h3 className="font-semibold text-foreground">睡眠阶段 (NREM 4期)</h3>
        <div className="flex rounded-full overflow-hidden h-4">
          {data.cycles.length > 0 ? (
            data.cycles.map((c, i) => (
              <div key={i} className={`${stageColors[c.stage]} flex-1`} />
            ))
          ) : (
            <div className="bg-muted flex-1" />
          )}
        </div>
        <div className="grid grid-cols-3 gap-2 text-xs">
          {(["n4", "n3", "n2", "n1", "rem", "awake"] as SleepStage[]).map((stage) => (
            <div key={stage} className="flex items-center gap-1.5">
              <div className={`w-2.5 h-2.5 rounded-full ${stageColors[stage]}`} />
              <span className="text-muted-foreground">
                {stageLabels[stage]} {stagePcts[stage]}%
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Sleep stage explanation */}
      <div className="glass rounded-3xl p-5 space-y-3">
        <h3 className="font-semibold text-foreground text-sm">阶段说明</h3>
        <div className="space-y-2 text-xs text-muted-foreground">
          <p><span className="text-sleep-n1 font-medium">N1 入睡期</span> — 半梦半醒，容易被唤醒，呼吸不规律</p>
          <p><span className="text-sleep-n2 font-medium">N2 浅睡期</span> — 心率变慢，体温下降，占总睡眠约50%</p>
          <p><span className="text-sleep-n3 font-medium">N3 深睡期</span> — 身体修复，免疫系统增强，难以被唤醒</p>
          <p><span className="text-sleep-n4 font-medium">N4 极深期</span> — 最深层睡眠，生长激素分泌高峰</p>
          <p><span className="text-sleep-rem font-medium">REM 快眼期</span> — 做梦阶段，大脑活跃，记忆巩固</p>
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
        {deepPct < 15 && (
          <Tip
            icon={<Moon className="w-4 h-4 text-sleep-n3" />}
            title="增加深度睡眠"
            text="深度睡眠(N3+N4)不足。建议增加日间运动、睡前避免蓝光、保持卧室温度在18-20°C。"
          />
        )}
        {sleepScore >= 80 && data.snoreCount <= 5 && (
          <Tip
            icon={<CheckCircle className="w-4 h-4 text-sleep-n3" />}
            title="表现优秀"
            text="您的睡眠质量很好！继续保持良好的作息习惯。"
          />
        )}
      </div>
    </motion.div>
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

export default SleepAnalysisTab;
