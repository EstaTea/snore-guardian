import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { Volume2, GitCompare, Sparkles, ArrowUp, ArrowDown, Minus } from "lucide-react";
import { SleepRecord } from "@/types/sleep";
import { getRecords } from "@/lib/sleepStorage";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, ReferenceLine } from "recharts";

type Period = "day" | "week" | "month" | "year" | "all";

const periodLabels: Record<Period, string> = {
  day: "日",
  week: "周",
  month: "月",
  year: "年",
  all: "全部",
};

const SnoreHistoryPage = () => {
  const [period, setPeriod] = useState<Period>("week");
  const allRecords = useMemo(() => getRecords().sort((a, b) => a.data.startTime - b.data.startTime), []);

  const filteredRecords = useMemo(() => {
    const now = Date.now();
    const cutoffs: Record<Period, number> = {
      day: now - 86400000,
      week: now - 7 * 86400000,
      month: now - 30 * 86400000,
      year: now - 365 * 86400000,
      all: 0,
    };
    return allRecords.filter((r) => r.data.startTime >= cutoffs[period]);
  }, [allRecords, period]);

  const snoreCountData = useMemo(() => {
    return filteredRecords.map((r) => ({
      date: formatDate(r.data.startTime, period),
      count: r.data.snoreCount,
      avgDb: r.data.avgSnoreDb,
      maxDb: r.data.maxSnoreDb,
    }));
  }, [filteredRecords, period]);

  const severityData = useMemo(() => {
    return filteredRecords.map((r) => {
      const mild = r.data.snoreEvents.filter((e) => e.type === "mild").length;
      const moderate = r.data.snoreEvents.filter((e) => e.type === "moderate").length;
      const severe = r.data.snoreEvents.filter((e) => e.type === "severe").length;
      return {
        date: formatDate(r.data.startTime, period),
        mild,
        moderate,
        severe,
      };
    });
  }, [filteredRecords, period]);

  const totalSnores = filteredRecords.reduce((a, r) => a + r.data.snoreCount, 0);
  const avgPerNight = filteredRecords.length > 0 ? Math.round(totalSnores / filteredRecords.length) : 0;
  const allDbs = filteredRecords.flatMap((r) => r.data.snoreEvents.map((e) => e.avgDb));
  const overallAvgDb = allDbs.length > 0 ? Math.round(allDbs.reduce((a, b) => a + b, 0) / allDbs.length) : 0;

  // Latest vs Previous comparison
  const comparison = useMemo(() => {
    if (allRecords.length < 2) return null;
    const latest = allRecords[allRecords.length - 1].data;
    const prev = allRecords[allRecords.length - 2].data;
    const severeCount = (d: typeof latest) => d.snoreEvents.filter((e) => e.type === "severe").length;
    const durationMin = (d: typeof latest) =>
      Math.round(d.snoreEvents.reduce((a, e) => a + e.durationMs, 0) / 60000);
    const mk = (cur: number, p: number, unit = "") => ({
      cur: Math.round(cur), prev: Math.round(p), delta: Math.round(cur - p), unit,
    });
    return {
      count: mk(latest.snoreCount, prev.snoreCount, "次"),
      avgDb: mk(latest.avgSnoreDb, prev.avgSnoreDb, "dB"),
      maxDb: mk(latest.maxSnoreDb, prev.maxSnoreDb, "dB"),
      severe: mk(severeCount(latest), severeCount(prev), "次"),
      duration: mk(durationMin(latest), durationMin(prev), "分"),
    };
  }, [allRecords]);

  // Forecast next 7 nights using linear regression on count & avgDb
  const forecast = useMemo(() => {
    if (allRecords.length < 2) return null;
    const series = allRecords.map((r, i) => ({
      x: i,
      count: r.data.snoreCount,
      avgDb: r.data.avgSnoreDb,
    }));
    const countReg = linearRegression(series.map((s) => [s.x, s.count]));
    const dbReg = linearRegression(series.map((s) => [s.x, s.avgDb]));
    const startIdx = series.length;
    const points = [];
    for (let i = 0; i < 7; i++) {
      const x = startIdx + i;
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + i + 1);
      points.push({
        date: futureDate.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" }),
        count: Math.max(0, Math.round(countReg.slope * x + countReg.intercept)),
        avgDb: +Math.max(20, Math.min(90, dbReg.slope * x + dbReg.intercept)).toFixed(1),
      });
    }
    const actual = allRecords.slice(-14).map((r) => ({
      date: formatDate(r.data.startTime, "week"),
      countActual: r.data.snoreCount,
      dbActual: Math.round(r.data.avgSnoreDb),
    }));
    const combined = [
      ...actual,
      ...points.map((p) => ({ date: p.date, countForecast: p.count, dbForecast: p.avgDb })),
    ];
    return { points, combined, countTrend: countReg.slope, dbTrend: dbReg.slope };
  }, [allRecords]);


  if (allRecords.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-6">
        <Volume2 className="w-16 h-16 text-muted-foreground/30 mb-4" />
        <p className="text-muted-foreground">暂无鼾声记录</p>
        <p className="text-muted-foreground/60 text-sm mt-1">完成睡眠监测后即可查看鼾声趋势</p>
      </div>
    );
  }

  return (
    <div className="px-5 pt-8 pb-24 max-w-md mx-auto space-y-5">
      <h1 className="text-2xl font-bold text-foreground">鼾声记录</h1>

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

      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="glass rounded-2xl p-3 text-center">
          <p className="text-xl font-bold text-snore">{totalSnores}</p>
          <p className="text-[10px] text-muted-foreground">总鼾声次数</p>
        </div>
        <div className="glass rounded-2xl p-3 text-center">
          <p className="text-xl font-bold text-foreground">{avgPerNight}</p>
          <p className="text-[10px] text-muted-foreground">每晚平均</p>
        </div>
        <div className="glass rounded-2xl p-3 text-center">
          <p className="text-xl font-bold text-accent">{overallAvgDb > 0 ? `${overallAvgDb}` : "—"}</p>
          <p className="text-[10px] text-muted-foreground">平均分贝</p>
        </div>
      </div>

      {/* Latest vs Previous Comparison */}
      {comparison && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-3xl p-5 space-y-3">
          <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
            <GitCompare className="w-4 h-4 text-primary" /> 最近两次打鼾对比
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <SnoreCompareCell label="鼾声次数" {...comparison.count} />
            <SnoreCompareCell label="平均分贝" {...comparison.avgDb} />
            <SnoreCompareCell label="最大分贝" {...comparison.maxDb} />
            <SnoreCompareCell label="严重鼾声" {...comparison.severe} />
          </div>
          <p className="text-[10px] text-muted-foreground text-center">↓ 下降为好</p>
        </motion.div>
      )}

      {/* Trend + Forecast */}
      {forecast && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-3xl p-5 space-y-3">
          <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" /> 打鼾趋势与未来7天预测
          </h3>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={forecast.combined}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(230, 35%, 18%)" />
                <XAxis dataKey="date" tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ background: "hsl(230, 50%, 10%)", border: "1px solid hsl(230, 35%, 20%)", borderRadius: 12, fontSize: 12 }}
                  labelStyle={{ color: "hsl(220, 30%, 90%)" }}
                />
                <Line type="monotone" dataKey="countActual" name="实际次数" stroke="hsl(0, 75%, 55%)" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                <Line type="monotone" dataKey="countForecast" name="预测次数" stroke="hsl(280, 70%, 65%)" strokeWidth={2} strokeDasharray="5 5" dot={{ r: 3 }} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="flex gap-4 justify-center text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-snore inline-block rounded" /> 实际</span>
            <span className="flex items-center gap-1"><span className="w-3 h-0.5 inline-block rounded" style={{ background: "hsl(280, 70%, 65%)" }} /> 预测</span>
          </div>
          <div className="glass rounded-2xl p-3 text-xs text-foreground">
            {forecast.countTrend < -0.3 ? (
              <p>📉 鼾声次数呈<span className="text-sleep-n3 font-semibold">下降趋势</span>，作息或习惯调整见效中！</p>
            ) : forecast.countTrend > 0.3 ? (
              <p>📈 鼾声次数呈<span className="text-snore font-semibold">上升趋势</span>，建议侧睡、控制体重、睡前避免饮酒。</p>
            ) : (
              <p>➡️ 鼾声水平基本稳定，可尝试调整睡姿进一步改善。</p>
            )}
            <p className="text-muted-foreground mt-1">
              预测7天后约 {forecast.points[6]?.count} 次/晚，平均 {forecast.points[6]?.avgDb} dB。
            </p>
          </div>
        </motion.div>
      )}

      {/* Snore Count Chart */}
      {snoreCountData.length >= 1 && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-3xl p-5 space-y-3">
          <h3 className="font-semibold text-foreground text-sm">鼾声次数趋势</h3>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={snoreCountData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(230, 35%, 18%)" />
                <XAxis dataKey="date" tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ background: "hsl(230, 50%, 10%)", border: "1px solid hsl(230, 35%, 20%)", borderRadius: 12, fontSize: 12 }}
                  labelStyle={{ color: "hsl(220, 30%, 90%)" }}
                  formatter={(value: number) => [value, "次"]}
                />
                <Bar dataKey="count" fill="hsl(0, 75%, 55%)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      )}

      {/* Decibel Trend */}
      {snoreCountData.length >= 2 && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-3xl p-5 space-y-3">
          <h3 className="font-semibold text-foreground text-sm">分贝变化趋势</h3>
          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={snoreCountData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(230, 35%, 18%)" />
                <XAxis dataKey="date" tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 10 }} axisLine={false} tickLine={false} domain={[20, 80]} unit="dB" />
                <Tooltip
                  contentStyle={{ background: "hsl(230, 50%, 10%)", border: "1px solid hsl(230, 35%, 20%)", borderRadius: 12, fontSize: 12 }}
                  labelStyle={{ color: "hsl(220, 30%, 90%)" }}
                  formatter={(value: number, name: string) => [value + " dB", name === "avgDb" ? "平均" : "最大"]}
                />
                <Line type="monotone" dataKey="avgDb" stroke="hsl(38, 92%, 55%)" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="maxDb" stroke="hsl(0, 75%, 55%)" strokeWidth={2} dot={{ r: 3 }} strokeDasharray="5 5" />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="flex gap-4 justify-center text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-accent inline-block rounded" /> 平均分贝</span>
            <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-snore inline-block rounded" style={{ borderBottom: "1px dashed" }} /> 最大分贝</span>
          </div>
        </motion.div>
      )}

      {/* Severity Distribution */}
      {severityData.length >= 1 && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-3xl p-5 space-y-3">
          <h3 className="font-semibold text-foreground text-sm">鼾声类型分布趋势</h3>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={severityData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(230, 35%, 18%)" />
                <XAxis dataKey="date" tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ background: "hsl(230, 50%, 10%)", border: "1px solid hsl(230, 35%, 20%)", borderRadius: 12, fontSize: 12 }}
                  labelStyle={{ color: "hsl(220, 30%, 90%)" }}
                />
                <Bar dataKey="mild" stackId="a" fill="hsl(210, 50%, 60%)" name="轻微" radius={[0, 0, 0, 0]} />
                <Bar dataKey="moderate" stackId="a" fill="hsl(38, 92%, 55%)" name="中等" />
                <Bar dataKey="severe" stackId="a" fill="hsl(0, 75%, 55%)" name="严重" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex gap-4 justify-center text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[hsl(210,50%,60%)] inline-block" /> 轻微</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-accent inline-block" /> 中等</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-snore inline-block" /> 严重</span>
          </div>
        </motion.div>
      )}
    </div>
  );
};

function formatDate(timestamp: number, period: Period): string {
  const d = new Date(timestamp);
  if (period === "day") return d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
  if (period === "year" || period === "all") return d.toLocaleDateString("zh-CN", { month: "short" });
  return d.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" });
}

interface SnoreCompareCellProps { label: string; cur: number; prev: number; delta: number; unit?: string; }
function SnoreCompareCell({ label, cur, prev, delta, unit = "" }: SnoreCompareCellProps) {
  const isUp = delta > 0;
  const isFlat = delta === 0;
  // For snore, down is better
  const good = isFlat ? false : !isUp;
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

export default SnoreHistoryPage;
