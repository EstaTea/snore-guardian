import { useState } from "react";
import { motion } from "framer-motion";
import { Moon, Volume2, ArrowLeft } from "lucide-react";
import { SleepData } from "@/types/sleep";
import SleepAnalysisTab from "./SleepAnalysisTab";
import SnoreAnalysisTab from "./SnoreAnalysisTab";

interface SleepReportProps {
  data: SleepData;
  onBack: () => void;
}

const SleepReport = ({ data, onBack }: SleepReportProps) => {
  const [activeTab, setActiveTab] = useState<"sleep" | "snore">("sleep");

  return (
    <div className="min-h-screen flex flex-col max-w-md mx-auto">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-3 px-5 pt-8 pb-4"
      >
        <button onClick={onBack} className="text-muted-foreground hover:text-foreground transition">
          <ArrowLeft className="w-6 h-6" />
        </button>
        <h1 className="text-2xl font-bold text-foreground">睡眠报告</h1>
      </motion.div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-5 pb-24">
        {activeTab === "sleep" ? (
          <SleepAnalysisTab data={data} />
        ) : (
          <SnoreAnalysisTab data={data} />
        )}
      </div>

      {/* Bottom Tab Bar */}
      <div className="fixed bottom-0 left-0 right-0 max-w-md mx-auto">
        <div className="glass border-t border-border/50 flex">
          <button
            onClick={() => setActiveTab("sleep")}
            className={`flex-1 flex flex-col items-center gap-1 py-3 transition-colors ${
              activeTab === "sleep" ? "text-primary" : "text-muted-foreground"
            }`}
          >
            <Moon className="w-5 h-5" />
            <span className="text-xs font-medium">睡眠分析</span>
          </button>
          <button
            onClick={() => setActiveTab("snore")}
            className={`flex-1 flex flex-col items-center gap-1 py-3 transition-colors ${
              activeTab === "snore" ? "text-snore" : "text-muted-foreground"
            }`}
          >
            <Volume2 className="w-5 h-5" />
            <span className="text-xs font-medium">鼾声分析</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default SleepReport;
