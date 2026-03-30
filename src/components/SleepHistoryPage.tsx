import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { Moon, Trash2, ChevronRight } from "lucide-react";
import { SleepRecord, SleepData } from "@/types/sleep";
import { getRecords, deleteRecord } from "@/lib/sleepStorage";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

interface Props {
  onViewReport: (data: SleepData) => void;
}

const SleepHistoryPage = ({ onViewReport }: Props) => {
  const [records, setRecords] = useState<SleepRecord[]>(() => getRecords().sort((a, b) => b.data.startTime - a.data.startTime));

  const handleDelete = (id: string) => {
    deleteRecord(id);
    setRecords((prev) => prev.filter((r) => r.id !== id));
  };

  const chartData = useMemo(() => {
    return [...records]
      .sort((a, b) => a.data.startTime - b.data.startTime)
      .slice(-14)
      .map((r) => {
        const hours = r.data.duration / 3600;
        const deepPct = calcDeepPct(r.data);
        return {
          date: new Date(r.data.startTime).toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" }),
          hours: +hours.toFixed(1),
          score: calcScore(r.data),
          deepPct,
        };
      });
  }, [records]);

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

      {/* Trend Chart */}
      {chartData.length >= 2 && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-3xl p-5 space-y-3">
          <h3 className="font-semibold text-foreground text-sm">最近睡眠趋势</h3>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="sleepGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(233, 90%, 73%)" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="hsl(233, 90%, 73%)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(230, 35%, 18%)" />
                <XAxis dataKey="date" tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 11 }} axisLine={false} tickLine={false} domain={[0, 12]} unit="h" />
                <Tooltip
                  contentStyle={{ background: "hsl(230, 50%, 10%)", border: "1px solid hsl(230, 35%, 20%)", borderRadius: 12, fontSize: 12 }}
                  labelStyle={{ color: "hsl(220, 30%, 90%)" }}
                  formatter={(value: number) => [`${value}h`, "睡眠时长"]}
                />
                <Area type="monotone" dataKey="hours" stroke="hsl(233, 90%, 73%)" fill="url(#sleepGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Score trend */}
          <h3 className="font-semibold text-foreground text-sm mt-3">睡眠评分趋势</h3>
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
                <XAxis dataKey="date" tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "hsl(220, 20%, 55%)", fontSize: 11 }} axisLine={false} tickLine={false} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{ background: "hsl(230, 50%, 10%)", border: "1px solid hsl(230, 35%, 20%)", borderRadius: 12, fontSize: 12 }}
                  labelStyle={{ color: "hsl(220, 30%, 90%)" }}
                  formatter={(value: number) => [value, "评分"]}
                />
                <Area type="monotone" dataKey="score" stroke="hsl(150, 70%, 50%)" fill="url(#scoreGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      )}

      {/* Record List */}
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
              <div className="flex-1 min-w-0" onClick={() => onViewReport(d)}>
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

export default SleepHistoryPage;
