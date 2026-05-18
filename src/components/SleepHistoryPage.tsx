import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { Moon, Trash2, ChevronRight, TrendingDown, TrendingUp, CalendarClock, GitCompare, Sparkles, ArrowUp, ArrowDown, Minus } from "lucide-react";
import { SleepRecord, SleepData } from "@/types/sleep";
import { getRecords, deleteRecord } from "@/lib/sleepStorage";
import {
  AreaChart, Area, BarChart, Bar, LineChart, Line, ComposedChart,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, Legend,
} from "recharts";

interface Props {
  onViewReport: (data: SleepData) => void;
}

type Period = "day" | "week" | "month" | "year" | "all";
const periodLabels: Record<Period, string> = { day: "日", week: "周", month: "月", year: "年", all: "全部" };
const IDEAL_HOURS = 8;

const SleepHistoryPage = ({ onViewReport }: Props) => {
  const [records, setRecords] = useState<SleepRecord[]>(() => getRecords().sort((a, b) => b.data.startTime - a.data.startTime));
  const [period, setPeriod] = useState<Period>("week");

  const handleDelete = (id: string) => {
    deleteRecord(id);
    setRecords((prev) => prev.filter((r) => r.id !== id));
  };

  const allSorted = useMemo(() => [...records].sort((a, b) => a.data.startTime - b.data.startTime), [records]);

  const filtered = useMemo(() => {
    const now = Date.now();
    const cutoffs: Record<Period, number> = {
      day: now - 86400000,
      week: now - 7 * 86400000,
      month: now - 30 * 86400000,
      year: now - 365 * 86400000,
      all: 0,
    };
    return allSorted.filter((r) => r.data.startTime >= cutoffs[period]);
  }, [allSorted, period]);

  const chartData = useMemo(() => {
    return filtered.map((r) => {
      const hours = r.data.duration / 3600;
      return {
        date: formatDate(r.data.startTime, period),
        hours: +hours.toFixed(1),
        score: calcScore(r.data),
        deepPct: calcDeepPct(r.data),
        debt: +(IDEAL_HOURS - hours).toFixed(1),
      };
    });
  }, [filtered, period]);

  // Cumulative sleep debt history
  const debtHistory = useMemo(() => {
    let cumDebt = 0;
    return allSorted.map((r) => {
      const hours = r.data.duration / 3600;
      cumDebt += IDEAL_HOURS - hours;
      cumDebt = Math.max(0, cumDebt); // debt can't go below 0
      return {
        date: formatDate(r.data.startTime, "week"),
        debt: +cumDebt.toFixed(1),
      };
    });
  }, [allSorted]);

  const currentDebt = debtHistory.length > 0 ? debtHistory[debtHistory.length - 1].debt : 0;

  // Prediction: how many days to clear debt by sleeping extra each night
  const debtPlan = useMemo(() => {
    if (currentDebt <= 0) return null;
    const extraPerNight = 1; // sleep 1 hour extra per night
    const daysNeeded = Math.ceil(currentDebt / extraPerNight);
    const plan: { day: string; remaining: number; sleep: number }[] = [];
    let remaining = currentDebt;
    for (let i = 1; i <= daysNeeded; i++) {
      remaining = Math.max(0, +(remaining - extraPerNight).toFixed(1));
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + i);
      plan.push({
        day: futureDate.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" }),
        remaining,
        sleep: IDEAL_HOURS + extraPerNight,
      });
    }
    return { daysNeeded, extraPerNight, plan };
  }, [currentDebt]);

  // Comparison: latest vs previous record
  const comparison = useMemo(() => {
    if (allSorted.length < 2) return null;
    const latest = allSorted[allSorted.length - 1].data;
    const prev = allSorted[allSorted.length - 2].data;
    const mk = (cur: number, p: number, unit = "", digits = 1) => ({
      cur: +cur.toFixed(digits), prev: +p.toFixed(digits), delta: +(cur - p).toFixed(digits), unit,
    });
    return {
      hours: mk(latest.duration / 3600, prev.duration / 3600, "h"),
      score: mk(calcScore(latest), calcScore(prev), "", 0),
      deepPct: mk(calcDeepPct(latest), calcDeepPct(prev), "%", 0),
      snore: mk(latest.snoreCount, prev.snoreCount, "次", 0),
    };
  }, [allSorted]);

  // Forecast next 7 days using linear regression on score & hours
  const forecast = useMemo(() => {
    if (chartData.length < 2) return null;
    const hoursReg = linearRegression(chartData.map((d, i) => [i, d.hours]));
    const scoreReg = linearRegression(chartData.map((d, i) => [i, d.score]));
    const startIdx = chartData.length;
    const points = [];
    for (let i = 0; i < 7; i++) {
      const x = startIdx + i;
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + i + 1);
      points.push({
        date: futureDate.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" }),
        hours: +Math.max(0, Math.min(12, hoursReg.slope * x + hoursReg.intercept)).toFixed(1),
        score: Math.round(Math.max(0, Math.min(100, scoreReg.slope * x + scoreReg.intercept))),
      });
    }
    const combined = [
      ...chartData.map((d) => ({ date: d.date, hoursActual: d.hours, scoreActual: d.score })),
      ...points.map((p) => ({ date: p.date, hoursForecast: p.hours, scoreForecast: p.score })),
    ];
    return { points, combined, hoursTrend: hoursReg.slope, scoreTrend: scoreReg.slope };
  }, [chartData]);

  const tooltipStyle = {
    contentStyle: { background: "hsl(230, 50%, 10%)", border: "1px solid hsl(230, 35%, 20%)", borderRadius: 12, fontSize: 12 },
    labelStyle: { color: "hsl(220, 30%, 90%)" },
  };

  if (records.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-6">
        <Moon className="w-16 h-16 text-muted-foreground/30 mb-4" />
        <p className="text-muted-foreground">暂无睡眠记录</p>
        <p className="text-muted-foreground/60 text-sm mt-1">开始您的第一次睡眠监测吧</p>
      </div>
    );
  }

  return (
    <div className="px-5 pt-8 pb-24 max-w-md mx-auto space-y-5">
      <h1 className="text-2xl font-bold text-foreground">睡眠历史</h1>

      {/* Period Selector */}
      <div className="flex gap-2">
        {(Object.keys(periodLabels) as Period[]).map((p) => (
          <button
            key={p}
            onClick={() => setPeriod(p)}
            className={`flex-1 py-2 rounded-xl text-xs font-medium transition-colors ${
              period === p ? "bg-primary text-primary-foreground" : "glass text-muted-foreground hover:text-foreground"
            }`}
          >
            {periodLabels[p]}
          </button>
        ))}
      </div>

      {/* Latest vs Previous Comparison */}
      {comparison && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-3xl p-5 space-y-3">
          <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
            <GitCompare className="w-4 h-4 text-primary" /> 最近两次睡眠对比
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <CompareCell label="睡眠时长" {...comparison.hours} better="up" />
            <CompareCell label="睡眠评分" {...comparison.score} better="up" />
            <CompareCell label="深睡占比" {...comparison.deepPct} better="up" />
            <CompareCell label="鼾声次数" {...comparison.snore} better="down" />
          </div>
        </motion.div>
      )}

      {/* Sleep Trend + Forecast */}
      {forecast && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-3xl p-5 space-y-3">
          <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" /> 睡眠趋势与未来7天预测
          </h3>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={forecast.combined}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(230, 35%, 18%)" />
                <XAxis dataKey="date" tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 10 }} axisLine={false} tickLine={false} domain={[0, 12]} unit="h" />
                <Tooltip {...tooltipStyle} />
                <ReferenceLine y={IDEAL_HOURS} stroke="hsl(150, 70%, 50%)" strokeDasharray="5 5" strokeOpacity={0.5} />
                <Line type="monotone" dataKey="hoursActual" name="实际时长" stroke="hsl(233, 90%, 65%)" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                <Line type="monotone" dataKey="hoursForecast" name="预测时长" stroke="hsl(280, 70%, 65%)" strokeWidth={2} strokeDasharray="5 5" dot={{ r: 3 }} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="flex gap-4 justify-center text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-primary inline-block rounded" /> 实际</span>
            <span className="flex items-center gap-1"><span className="w-3 h-0.5 inline-block rounded" style={{ background: "hsl(280, 70%, 65%)" }} /> 预测</span>
          </div>
          <div className="glass rounded-2xl p-3 text-xs text-foreground">
            {forecast.scoreTrend > 0.5 ? (
              <p>📈 睡眠评分呈<span className="text-sleep-n3 font-semibold">上升趋势</span>，继续保持当前作息！</p>
            ) : forecast.scoreTrend < -0.5 ? (
              <p>📉 睡眠评分呈<span className="text-snore font-semibold">下降趋势</span>，建议调整作息、减少咖啡因摄入。</p>
            ) : (
              <p>➡️ 睡眠评分基本平稳，可尝试增加深睡眠以提升整体质量。</p>
            )}
            <p className="text-muted-foreground mt-1">
              预测7天后平均时长 {forecast.points[6]?.hours}h，评分 {forecast.points[6]?.score} 分。
            </p>
          </div>
        </motion.div>
      )}

      {/* Sleep Duration Chart */}
      {chartData.length >= 1 && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-3xl p-5 space-y-3">
          <h3 className="font-semibold text-foreground text-sm">睡眠时长</h3>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <defs>
                  <linearGradient id="sleepBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(233, 90%, 73%)" />
                    <stop offset="100%" stopColor="hsl(233, 90%, 50%)" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(230, 35%, 18%)" />
                <XAxis dataKey="date" tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 10 }} axisLine={false} tickLine={false} domain={[0, 12]} unit="h" />
                <Tooltip {...tooltipStyle} formatter={(value: number) => [`${value}h`, "睡眠时长"]} />
                <ReferenceLine y={IDEAL_HOURS} stroke="hsl(150, 70%, 50%)" strokeDasharray="5 5" strokeOpacity={0.6} />
                <Bar dataKey="hours" fill="url(#sleepBarGrad)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[10px] text-muted-foreground text-center">虚线为理想睡眠 {IDEAL_HOURS} 小时</p>
        </motion.div>
      )}

      {/* Score Trend */}
      {chartData.length >= 2 && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-3xl p-5 space-y-3">
          <h3 className="font-semibold text-foreground text-sm">睡眠评分趋势</h3>
          <div className="h-36">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(150, 70%, 50%)" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="hsl(150, 70%, 50%)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(230, 35%, 18%)" />
                <XAxis dataKey="date" tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 10 }} axisLine={false} tickLine={false} domain={[0, 100]} />
                <Tooltip {...tooltipStyle} formatter={(value: number) => [value, "评分"]} />
                <Area type="monotone" dataKey="score" stroke="hsl(150, 70%, 50%)" fill="url(#scoreGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      )}

      {/* Deep Sleep % Trend */}
      {chartData.length >= 2 && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-3xl p-5 space-y-3">
          <h3 className="font-semibold text-foreground text-sm">深度睡眠占比趋势</h3>
          <div className="h-36">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="deepGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(250, 80%, 55%)" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="hsl(250, 80%, 55%)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(230, 35%, 18%)" />
                <XAxis dataKey="date" tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 10 }} axisLine={false} tickLine={false} domain={[0, 50]} unit="%" />
                <Tooltip {...tooltipStyle} formatter={(value: number) => [`${value}%`, "深睡占比"]} />
                <ReferenceLine y={20} stroke="hsl(250, 80%, 55%)" strokeDasharray="5 5" strokeOpacity={0.5} />
                <Area type="monotone" dataKey="deepPct" stroke="hsl(250, 80%, 55%)" fill="url(#deepGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[10px] text-muted-foreground text-center">虚线为理想深睡占比 20%</p>
        </motion.div>
      )}

      {/* Sleep Debt History */}
      {debtHistory.length >= 1 && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-3xl p-5 space-y-3">
          <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
            <TrendingDown className="w-4 h-4 text-snore" /> 累计睡眠债务
          </h3>
          <div className="text-center mb-2">
            <span className={`text-3xl font-bold ${currentDebt > 0 ? "text-snore" : "text-sleep-n3"}`}>
              {currentDebt > 0 ? `${currentDebt}h` : "无"}
            </span>
            <p className="text-xs text-muted-foreground mt-1">
              {currentDebt > 0 ? "当前累计睡眠不足" : "恭喜，没有睡眠债务！"}
            </p>
          </div>
          <div className="h-36">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={debtHistory}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(230, 35%, 18%)" />
                <XAxis dataKey="date" tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 10 }} axisLine={false} tickLine={false} unit="h" />
                <Tooltip {...tooltipStyle} formatter={(value: number) => [`${value}h`, "累计债务"]} />
                <Line type="monotone" dataKey="debt" stroke="hsl(0, 75%, 55%)" strokeWidth={2} dot={{ r: 3, fill: "hsl(0, 75%, 55%)" }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      )}

      {/* Debt Recovery Plan */}
      {debtPlan && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-3xl p-5 space-y-3">
          <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-primary" /> 债务消除计划
          </h3>
          <div className="glass rounded-2xl p-4 space-y-2">
            <p className="text-sm text-foreground">
              如果每晚睡 <span className="text-primary font-bold">{debtPlan.plan[0]?.sleep}h</span>（比理想多{debtPlan.extraPerNight}小时），
              预计 <span className="text-primary font-bold">{debtPlan.daysNeeded}天</span> 可消除全部睡眠债务。
            </p>
            <p className="text-xs text-muted-foreground">
              建议每晚提前 {debtPlan.extraPerNight * 60} 分钟上床，循序渐进恢复。
            </p>
          </div>

          {/* Prediction Chart */}
          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={[{ day: "今天", remaining: currentDebt, sleep: IDEAL_HOURS }, ...debtPlan.plan]}>
                <defs>
                  <linearGradient id="debtPlanGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(0, 75%, 55%)" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="hsl(0, 75%, 55%)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(230, 35%, 18%)" />
                <XAxis dataKey="day" tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 10 }} axisLine={false} tickLine={false} unit="h" />
                <Tooltip {...tooltipStyle} formatter={(value: number) => [`${value}h`, "剩余债务"]} />
                <Area type="monotone" dataKey="remaining" stroke="hsl(0, 75%, 55%)" fill="url(#debtPlanGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Recovery Tips */}
          <div className="space-y-2 text-xs text-muted-foreground">
            <p>💡 <span className="text-foreground font-medium">循序渐进</span> — 每天只提前15-30分钟入睡，避免突然大幅改变作息</p>
            <p>💡 <span className="text-foreground font-medium">午休补充</span> — 中午12-14点小睡20分钟可有效缓解债务，但不要超过30分钟</p>
            <p>💡 <span className="text-foreground font-medium">周末补觉</span> — 周末可多睡1-2小时，但不建议超过平时2小时以上</p>
            <p>💡 <span className="text-foreground font-medium">规律作息</span> — 固定的睡觉和起床时间比总时长更重要</p>
          </div>
        </motion.div>
      )}

      {/* Record List */}
      <h3 className="font-semibold text-foreground text-sm pt-2">所有记录</h3>
      <div className="space-y-3">
        {records.map((record) => {
          const d = record.data;
          const h = Math.floor(d.duration / 3600);
          const m = Math.floor((d.duration % 3600) / 60);
          const score = calcScore(d);
          const startDate = new Date(d.startTime);
          return (
            <motion.div
              key={record.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass rounded-2xl p-4 flex items-center gap-3"
            >
              <div className="flex-1 min-w-0 cursor-pointer" onClick={() => onViewReport(d)}>
                <p className="text-foreground font-medium text-sm">
                  {startDate.toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "short" })}
                </p>
                <p className="text-muted-foreground text-xs mt-0.5">
                  {h}h {m}m · 评分 {score} · 鼾声 {d.snoreCount}次
                </p>
              </div>
              <button onClick={() => handleDelete(record.id)} className="text-muted-foreground hover:text-snore transition p-1">
                <Trash2 className="w-4 h-4" />
              </button>
              <button onClick={() => onViewReport(d)} className="text-muted-foreground hover:text-primary transition p-1">
                <ChevronRight className="w-5 h-5" />
              </button>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};

function formatDate(timestamp: number, period: Period): string {
  const d = new Date(timestamp);
  if (period === "day") return d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
  if (period === "year" || period === "all") return d.toLocaleDateString("zh-CN", { month: "short" });
  return d.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" });
}

function calcDeepPct(data: SleepData): number {
  if (data.cycles.length === 0) return 0;
  const deep = data.cycles.filter((c) => c.stage === "n3" || c.stage === "n4").length;
  return Math.round((deep / data.cycles.length) * 100);
}

function calcScore(data: SleepData): number {
  const sleepHours = data.duration / 3600;
  const total = data.cycles.length || 1;
  const deepPct = data.cycles.filter((c) => c.stage === "n3" || c.stage === "n4").length / total * 100;
  const remPct = data.cycles.filter((c) => c.stage === "rem").length / total * 100;
  return Math.min(100, Math.max(0, Math.round(
    (deepPct > 20 ? 30 : deepPct * 1.5) +
    (remPct > 20 ? 25 : remPct * 1.25) +
    (sleepHours >= 7 ? 30 : sleepHours * 4.3) +
    (data.snoreCount < 10 ? 15 : Math.max(0, 15 - data.snoreCount * 0.3))
  )));
}

function linearRegression(points: number[][]): { slope: number; intercept: number } {
  const n = points.length;
  if (n < 2) return { slope: 0, intercept: points[0]?.[1] ?? 0 };
  const sumX = points.reduce((a, p) => a + p[0], 0);
  const sumY = points.reduce((a, p) => a + p[1], 0);
  const sumXY = points.reduce((a, p) => a + p[0] * p[1], 0);
  const sumX2 = points.reduce((a, p) => a + p[0] * p[0], 0);
  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX || 1);
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

interface CompareCellProps { label: string; cur: number; prev: number; delta: number; unit?: string; better: "up" | "down"; }
function CompareCell({ label, cur, prev, delta, unit = "", better }: CompareCellProps) {
  const isUp = delta > 0;
  const isFlat = delta === 0;
  const good = isFlat ? false : (better === "up" ? isUp : !isUp);
  const color = isFlat ? "text-muted-foreground" : good ? "text-sleep-n3" : "text-snore";
  const Icon = isFlat ? Minus : isUp ? ArrowUp : ArrowDown;
  return (
    <div className="glass rounded-2xl p-3">
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <div className="flex items-baseline gap-1 mt-1">
        <span className="text-lg font-bold text-foreground">{cur}{unit}</span>
        <span className={`text-xs flex items-center gap-0.5 ${color}`}>
          <Icon className="w-3 h-3" />{Math.abs(delta)}{unit}
        </span>
      </div>
      <p className="text-[10px] text-muted-foreground mt-0.5">上次 {prev}{unit}</p>
    </div>
  );
}

export default SleepHistoryPage;
