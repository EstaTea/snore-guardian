import { motion } from "framer-motion";
import { Volume2, AlertTriangle, CheckCircle, Activity } from "lucide-react";
import { SleepData } from "@/types/sleep";

interface Props {
  data: SleepData;
}

const SnoreAnalysisTab = ({ data }: Props) => {
  const { snoreEvents, snoreCount, avgSnoreDb, maxSnoreDb } = data;

  const mildCount = snoreEvents.filter((e) => e.type === "mild").length;
  const moderateCount = snoreEvents.filter((e) => e.type === "moderate").length;
  const severeCount = snoreEvents.filter((e) => e.type === "severe").length;

  const totalDurationMin = snoreEvents.reduce((a, e) => a + e.durationMs, 0) / 60000;
  const sleepDurationMin = data.duration / 60;
  const snorePct = sleepDurationMin > 0 ? Math.round((totalDurationMin / sleepDurationMin) * 100) : 0;

  // Snore severity rating
  const severityScore = snoreCount === 0 ? 0 :
    Math.min(10, Math.round((severeCount * 3 + moderateCount * 1.5 + mildCount * 0.5) / Math.max(1, snoreCount) * 3 + snorePct * 0.1));

  const severityLabel = severityScore === 0 ? "无打鼾" :
    severityScore <= 3 ? "轻微" : severityScore <= 6 ? "中等" : "严重";
  const severityColor = severityScore === 0 ? "text-sleep-n3" :
    severityScore <= 3 ? "text-sleep-n2" : severityScore <= 6 ? "text-accent" : "text-snore";

  // Timeline of snore events
  const timelineEvents = snoreEvents.slice(-20); // last 20

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
      {/* Severity Overview */}
      <div className="glass rounded-3xl p-6 text-center">
        <Volume2 className={`w-12 h-12 mx-auto mb-3 ${severityColor}`} />
        <p className={`text-3xl font-bold ${severityColor}`}>{severityLabel}</p>
        <p className="text-muted-foreground text-sm mt-1">打鼾严重程度</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-3">
        <StatCard label="鼾声次数" value={`${snoreCount} 次`} />
        <StatCard label="打鼾占比" value={`${snorePct}%`} />
        <StatCard label="平均分贝" value={avgSnoreDb > 0 ? `${avgSnoreDb} dB` : "—"} />
        <StatCard label="最大分贝" value={maxSnoreDb > 0 ? `${maxSnoreDb} dB` : "—"} />
      </div>

      {/* Snore Type Distribution */}
      <div className="glass rounded-3xl p-5 space-y-3">
        <h3 className="font-semibold text-foreground">鼾声类型分布</h3>
        <div className="space-y-2">
          <SnoreBar label="轻微 (< 45 dB)" count={mildCount} total={snoreCount} color="bg-sleep-n2" />
          <SnoreBar label="中等 (45-60 dB)" count={moderateCount} total={snoreCount} color="bg-accent" />
          <SnoreBar label="严重 (> 60 dB)" count={severeCount} total={snoreCount} color="bg-snore" />
        </div>
      </div>

      {/* Recent Snore Events */}
      {timelineEvents.length > 0 && (
        <div className="glass rounded-3xl p-5 space-y-3">
          <h3 className="font-semibold text-foreground flex items-center gap-2">
            <Activity className="w-4 h-4 text-snore" /> 鼾声事件记录
          </h3>
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {timelineEvents.map((event, i) => {
              const time = new Date(event.time);
              const typeColor = event.type === "severe" ? "text-snore" : event.type === "moderate" ? "text-accent" : "text-sleep-n2";
              return (
                <div key={i} className="flex items-center justify-between text-xs py-1 border-b border-border/30 last:border-0">
                  <span className="text-muted-foreground">
                    {time.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                  </span>
                  <span className="text-muted-foreground">{(event.durationMs / 1000).toFixed(1)}秒</span>
                  <span className={`font-medium ${typeColor}`}>{event.maxDb} dB</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Snore Detection Explanation */}
      <div className="glass rounded-3xl p-5 space-y-3">
        <h3 className="font-semibold text-foreground text-sm">检测原理</h3>
        <div className="space-y-2 text-xs text-muted-foreground leading-relaxed">
          <p>本应用通过以下特征区分鼾声与环境噪音：</p>
          <p>🔹 <span className="text-foreground">频率特征</span> — 鼾声主要集中在100-500Hz，与环境噪音的宽频分布不同</p>
          <p>🔹 <span className="text-foreground">谐波结构</span> — 喉咙振动产生的鼾声包含多个谐波峰值</p>
          <p>🔹 <span className="text-foreground">周期性</span> — 鼾声跟随呼吸节律，约每3-6秒重复一次</p>
          <p>🔹 <span className="text-foreground">持续时间</span> — 单次鼾声持续0.3-4秒，区别于突发噪音</p>
        </div>
      </div>

      {/* Recommendations */}
      <div className="glass rounded-3xl p-5 space-y-4">
        <h3 className="font-semibold text-foreground flex items-center gap-2">
          <Volume2 className="w-5 h-5 text-snore" /> 改善建议
        </h3>
        {snoreCount === 0 && (
          <Tip icon={<CheckCircle className="w-4 h-4 text-sleep-n3" />} title="未检测到鼾声" text="很棒！本次睡眠没有检测到明显鼾声。" />
        )}
        {severeCount > 0 && (
          <Tip
            icon={<AlertTriangle className="w-4 h-4 text-snore" />}
            title="存在严重打鼾"
            text="检测到超过60分贝的鼾声，可能影响睡眠质量和同伴休息。建议就医检查是否存在睡眠呼吸暂停综合征(OSA)。"
          />
        )}
        {snoreCount > 5 && (
          <Tip
            icon={<Volume2 className="w-4 h-4 text-accent" />}
            title="生活方式调整"
            text="建议：侧卧睡眠可减少60%鼾声；保持健康体重；睡前3小时避免饮酒；保持卧室湿度40-60%；抬高枕头15度。"
          />
        )}
        {moderateCount > 3 && (
          <Tip
            icon={<Activity className="w-4 h-4 text-accent" />}
            title="锻炼口咽肌肉"
            text="口咽肌肉松弛是打鼾主因之一。建议每天练习：用力吞咽、舌头抵上颚、嘴巴张合运动各20次。"
          />
        )}
      </div>
    </motion.div>
  );
};

const StatCard = ({ label, value }: { label: string; value: string }) => (
  <div className="glass rounded-2xl p-4">
    <p className="text-xs text-muted-foreground mb-1">{label}</p>
    <p className="text-xl font-bold text-foreground">{value}</p>
  </div>
);

const SnoreBar = ({ label, count, total, color }: { label: string; count: number; total: number; color: string }) => {
  const pct = total > 0 ? (count / total) * 100 : 0;
  return (
    <div>
      <div className="flex justify-between text-xs mb-1">
        <span className="text-muted-foreground">{label}</span>
        <span className="text-foreground font-medium">{count} 次</span>
      </div>
      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <motion.div
          className={`h-full rounded-full ${color}`}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.8, ease: "easeOut" }}
        />
      </div>
    </div>
  );
};

const Tip = ({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) => (
  <div className="flex gap-3">
    <div className="mt-0.5 shrink-0">{icon}</div>
    <div>
      <p className="text-sm font-medium text-foreground">{title}</p>
      <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">{text}</p>
    </div>
  </div>
);

export default SnoreAnalysisTab;
