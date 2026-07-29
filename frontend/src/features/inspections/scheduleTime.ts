export const DAY_TOTAL_MINS = 14 * 60;
export const DAY_START_HOUR = 6;

export function percentToTimeStr(pct: number): string {
  const minsFromStart = Math.round((pct / 100) * DAY_TOTAL_MINS);
  const clampedMins = Math.max(0, Math.min(DAY_TOTAL_MINS, minsFromStart));
  const snappedMins = Math.round(clampedMins / 5) * 5;
  const h = DAY_START_HOUR + Math.floor(snappedMins / 60);
  const m = snappedMins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function timeStrToPercent(timeStr: string): number {
  if (!timeStr || !timeStr.includes(":")) return 0;
  const [h, m] = timeStr.split(":").map(Number);
  const minsFromStart = (h - DAY_START_HOUR) * 60 + (m || 0);
  return Math.max(0, Math.min(100, (minsFromStart / DAY_TOTAL_MINS) * 100));
}
