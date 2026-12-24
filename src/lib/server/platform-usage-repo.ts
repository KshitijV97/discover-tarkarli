import "server-only";
import { db } from "./db";
import { todayInTz } from "@/lib/dates";
import { RAW_USAGE_MONTHS, USAGE_TIMEZONE as TZ } from "@/lib/usage";

/**
 * Adds up finished days of `usage_events` into `usage_daily`, for every Partner, then deletes raw events
 * past their keeping time. Safe to repeat. It starts a day before the newest total, so days missed while
 * the job was off are filled in. Raw events go by whole days, so a kept total is never recounted from part of a day.
 */
export async function rollUpUsage(now = new Date()): Promise<void> {
  const today = todayInTz(TZ, now);
  await db().begin(async (tx) => {
    await tx`
      insert into usage_daily (partner_id, day, meter, channel, src, n)
      select partner_id, (occurred_at at time zone ${TZ})::date as day, meter, channel, src, count(*)::int
      from usage_events
      where occurred_at < (${today}::date::timestamp at time zone ${TZ})
        and occurred_at >= coalesce((select (max(day) - 1)::timestamp at time zone ${TZ} from usage_daily), '-infinity')
      group by 1, 2, 3, 4, 5
      order by 1, 2, 3, 4, 5
      on conflict (partner_id, day, meter, channel, src) do update set n = excluded.n`;
    await tx`
      delete from usage_events
      where occurred_at < ((${today}::date - make_interval(months => ${RAW_USAGE_MONTHS})) at time zone ${TZ})`;
  });
}
