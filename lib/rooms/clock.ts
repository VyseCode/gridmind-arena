export const DAY = 1440;
export const advanceClock = (minute: number, elapsedMs: number, cycleSeconds: number) =>
  ((minute + elapsedMs * DAY / (cycleSeconds * 1000)) % DAY + DAY) % DAY;
export const sleepingAt = (minute: number) => minute >= 22*60 || minute < 7*60;
export const lightAt = (minute: number) => {
  const hour = minute/60;
  return Math.max(0, Math.min(1, (hour-5)/2, (21-hour)/3));
};
export function formatClock(minute:number) {
  const m = Math.floor(minute) % DAY;
  return String(Math.floor(m/60)).padStart(2,'0') + ':' + String(m%60).padStart(2,'0');
}
