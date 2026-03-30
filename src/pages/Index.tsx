import { useState } from "react";
import SleepTracker from "@/components/SleepTracker";
import SleepReport from "@/components/SleepReport";
import { SleepData } from "@/types/sleep";

const Index = () => {
  const [sleepData, setSleepData] = useState<SleepData | null>(null);

  if (sleepData) {
    return <SleepReport data={sleepData} onBack={() => setSleepData(null)} />;
  }

  return <SleepTracker onStop={setSleepData} />;
};

export default Index;
