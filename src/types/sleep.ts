export type SleepStage = "awake" | "n1" | "n2" | "n3" | "n4" | "rem";

export interface SleepCyclePoint {
  time: number;
  stage: SleepStage;
  db: number;
}

export interface SnoreEvent {
  time: number;
  durationMs: number;
  avgDb: number;
  maxDb: number;
  type: "mild" | "moderate" | "severe";
}

export interface SleepData {
  startTime: number;
  endTime: number;
  duration: number; // seconds
  cycles: SleepCyclePoint[];
  snoreEvents: SnoreEvent[];
  snoreCount: number;
  avgSnoreDb: number;
  maxSnoreDb: number;
}

export interface SleepRecord {
  id: string;
  date: string;
  data: SleepData;
}
