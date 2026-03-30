import { useState } from "react";
import { Moon, Volume2, Clock } from "lucide-react";
import SleepTracker from "@/components/SleepTracker";
import SleepReport from "@/components/SleepReport";
import SleepHistoryPage from "@/components/SleepHistoryPage";
import SnoreHistoryPage from "@/components/SnoreHistoryPage";
import { SleepData } from "@/types/sleep";
import { saveRecord } from "@/lib/sleepStorage";

type Page = "tracker" | "report" | "sleepHistory" | "snoreHistory";

const Index = () => {
  const [page, setPage] = useState<Page>("tracker");
  const [reportData, setReportData] = useState<SleepData | null>(null);

  const handleStop = (data: SleepData) => {
    saveRecord(data);
    setReportData(data);
    setPage("report");
  };

  const handleViewReport = (data: SleepData) => {
    setReportData(data);
    setPage("report");
  };

  const renderContent = () => {
    switch (page) {
      case "tracker":
        return <SleepTracker onStop={handleStop} />;
      case "report":
        return reportData ? <SleepReport data={reportData} onBack={() => setPage("tracker")} /> : null;
      case "sleepHistory":
        return <SleepHistoryPage onViewReport={handleViewReport} />;
      case "snoreHistory":
        return <SnoreHistoryPage />;
    }
  };

  // Hide bottom nav during tracker (it has its own full-screen UI) and report (has its own tabs)
  const showNav = page === "sleepHistory" || page === "snoreHistory" || page === "tracker";
  const hideNavDuringTracking = page === "tracker";

  return (
    <div className="min-h-screen">
      {renderContent()}

      {/* Global Bottom Nav */}
      {showNav && !hideNavDuringTracking && (
        <div className="fixed bottom-0 left-0 right-0 max-w-md mx-auto z-50">
          <div className="glass border-t border-border/50 flex">
            <NavBtn icon={<Moon className="w-5 h-5" />} label="睡眠监测" active={page === "tracker"} onClick={() => setPage("tracker")} />
            <NavBtn icon={<Clock className="w-5 h-5" />} label="睡眠历史" active={page === "sleepHistory"} onClick={() => setPage("sleepHistory")} />
            <NavBtn icon={<Volume2 className="w-5 h-5" />} label="鼾声记录" active={page === "snoreHistory"} onClick={() => setPage("snoreHistory")} />
          </div>
        </div>
      )}
    </div>
  );
};

const NavBtn = ({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void }) => (
  <button
    onClick={onClick}
    className={`flex-1 flex flex-col items-center gap-1 py-3 transition-colors ${active ? "text-primary" : "text-muted-foreground"}`}
  >
    {icon}
    <span className="text-[10px] font-medium">{label}</span>
  </button>
);

export default Index;
