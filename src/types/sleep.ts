export interface SleepCyclePoint {
  time: number;
  stage: "awake" | "light" | "deep" | "rem";
  db: number;
}

export interface SleepData {
  startTime: number;
  endTime: number;
  duration: number; // seconds
  cycles: SleepCyclePoint[];
  snoreCount: number;
  avgSnoreDb: number;
  maxSnoreDb: number;
}

export interface SleepRecord {
  id: string;
  date: string;
  data: SleepData;
}
