import "server-only";
import { partnerSql, withPartner } from "./db";
import { activityStart, summarise, type Activity, type ActivityPeriod, type DayCount } from "@/lib/activity";
import { todayInTz } from "@/lib/dates";
import { USAGE_TIMEZONE as TZ } from "@/lib/usage";

/** One Partner's views and taps per day, up to this minute. Read from single events, which are kept far longer than the longest period. */
export async function getActivity(partnerId: string, period: ActivityPeriod, now = new Date()): Promise<Activity> {
  const today = todayInTz(TZ, now);
  const rows = await withPartner(partnerId, async () => partnerSql()<DayCount[]>`
    select (occurred_at at time zone ${TZ})::date as day,
           count(*) filter (where meter = 'listing_view')::int as views,
           count(*) filter (where meter = 'enquiry_click' and channel = 'whatsapp')::int as whatsapp,
           count(*) filter (where meter = 'enquiry_click' and channel = 'call')::int as call,
           count(*) filter (where meter = 'enquiry_click' and channel in ('whatsapp', 'call') and src = 'detail')::int as "pageTaps"
    from usage_events
    where partner_id = ${partnerId}
      and occurred_at >= (${activityStart(today, period)}::date::timestamp at time zone ${TZ})
      and occurred_at <= ${now}
    group by 1`);
  return summarise([...rows], today, period);
}
