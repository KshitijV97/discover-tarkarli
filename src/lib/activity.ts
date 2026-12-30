import { addDays, eachDate, type ISODate } from "@/lib/dates";

/** What a Partner sees on its activity page (pure). Numbers come from `lib/server/activity-repo.ts`. */
export const ACTIVITY_PERIODS = [7, 30, 90] as const;
export type ActivityPeriod = (typeof ACTIVITY_PERIODS)[number];

/** `?days=` from the address. Anything else is 30. */
export const parsePeriod = (raw: string | string[] | undefined): ActivityPeriod => ACTIVITY_PERIODS.find((p) => String(p) === raw) ?? 30;

export interface DayCount { day: ISODate; views: number; whatsapp: number; call: number; pageTaps: number }
export interface Totals { views: number; taps: number; whatsapp: number; call: number; pageTaps: number }
export interface Activity { days: DayCount[]; now: Totals; before: Totals }

const sum = (days: DayCount[]): Totals => days.reduce(
  (t, d) => ({ views: t.views + d.views, taps: t.taps + d.whatsapp + d.call, whatsapp: t.whatsapp + d.whatsapp, call: t.call + d.call, pageTaps: t.pageTaps + d.pageTaps }),
  { views: 0, taps: 0, whatsapp: 0, call: 0, pageTaps: 0 },
);

/** First day the numbers are needed for: this period and the one before it. Today counts as a day. */
export const activityStart = (today: ISODate, period: number): ISODate => addDays(today, 1 - 2 * period);

/** Fills quiet days with zero, and totals this period and the one before it. */
export function summarise(rows: DayCount[], today: ISODate, period: number): Activity {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const all = eachDate(activityStart(today, period), addDays(today, 1)).map((day) => byDay.get(day) ?? { day, views: 0, whatsapp: 0, call: 0, pageTaps: 0 });
  const days = all.slice(period);
  return { days, now: sum(days), before: sum(all.slice(0, period)) };
}

/** "12 more than the 30 days before". Plain counts, because a percentage of a small number misleads. */
export function change(now: number, before: number, period: number): string {
  const d = now - before;
  if (d === 0) return `Same as the ${period} days before`;
  return `${Math.abs(d)} ${d > 0 ? "more" : "fewer"} than the ${period} days before`;
}
