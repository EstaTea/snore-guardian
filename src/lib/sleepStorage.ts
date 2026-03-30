import { SleepData, SleepRecord } from "@/types/sleep";

const STORAGE_KEY = "sleep_records";

export const saveRecord = (data: SleepData): SleepRecord => {
  const record: SleepRecord = {
    id: crypto.randomUUID(),
    date: new Date(data.startTime).toISOString().slice(0, 10),
    data,
  };
  const records = getRecords();
  records.push(record);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  return record;
};

export const getRecords = (): SleepRecord[] => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
};

export const deleteRecord = (id: string) => {
  const records = getRecords().filter((r) => r.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
};
