# Plan 18: code to copy

Tested code for [18-room-sync.md](18-room-sync.md). It is planned, not built: nothing here runs until its slice is merged. Once S5 is merged, delete this file; the code in the repo is then the truth.

- **New file:** create it with exactly this content.
- **Edit:** a patch. Save the block to a temporary file outside the repo, with its last empty line, and run `git apply <file>` from the repo root. If it does not apply, `main` has moved on: make the same change by hand and say so in the pull request.

**How it was tested (2026-12-30, on top of commit 545c635):** types, lint, all unit and integration tests, and the browser sanity suite passed with everything here in place. Each slice's blocks were also taken out of this file and tested on a clean copy, in order. No real portal was contacted, and S4, S6 and S7 have no code here.

## S1: The room calendar in the database

### New file: `db/migrations/0021_room_calendar.sql`
```sql
-- Room calendar and portal links (plan 18, ADR 042).

-- One room linked to one travel portal by calendar links.
--
-- export_token and import_url are secrets that only show which nights are taken. They are stored readable because
-- the console must show them again and AUTH_SECRET may change (like bookings.access_token). Never log them.
create table calendar_connections (
  id              uuid primary key default gen_random_uuid(),
  partner_id      uuid not null references partners(id),
  room_id         uuid not null references rooms(id),
  portal          text not null check (portal in ('airbnb', 'booking_com', 'agoda')),
  export_token    text not null unique,     -- in our link: /api/calendar/<token>.ics
  import_url      text,                     -- the portal's link; null until someone pastes it
  created_by      text not null,
  created_at      timestamptz not null default now(),
  removed_at      timestamptz,              -- disconnected; kept because its stays still point here
  last_read_at    timestamptz,              -- the portal last read our link
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  failures        int not null default 0,   -- in a row
  last_error      text,
  claimed_until   timestamptz,              -- a sync run is working on it
  unique (id, partner_id)
);
create unique index calendar_connections_one_idx on calendar_connections (room_id, portal) where (removed_at is null);
create index calendar_connections_due_idx on calendar_connections (last_attempt_at nulls first) where (removed_at is null and import_url is not null);
create index calendar_connections_partner_idx on calendar_connections (partner_id);

alter table calendar_connections enable row level security;
create policy partner_isolation on calendar_connections to app_partner
  using (partner_id = nullif(current_setting('app.partner_id', true), '')::uuid)
  with check (partner_id = nullif(current_setting('app.partner_id', true), '')::uuid);

-- Nights a room is taken without a booking on this site. Holds no guest details, on purpose.
--
-- source 'manual': someone here blocked the dates (phone booking, travel agent, repairs).
-- source 'portal': a travel portal reported a stay. It has already happened, so it is always stored, even over
--                  one of our bookings. That is a clash for people to solve, not an error.
create table room_blocks (
  id          uuid primary key default gen_random_uuid(),
  partner_id  uuid not null references partners(id),
  room_id     uuid not null references rooms(id),
  source      text not null check (source in ('manual', 'portal')),
  stay        daterange not null check (not isempty(stay) and lower_inc(stay) and not upper_inc(stay)
                                        and lower(stay) is not null and upper(stay) is not null),
  connection_id uuid,                 -- portal stays only
  external_uid text,                  -- the portal's id for the stay; it can change
  missing     int not null default 0, -- good feeds in a row without this stay
  -- check: may be a portal repeating our own dates, a person decides. ignored: a person said it is; takes no nights.
  kind        text not null default 'stay' check (kind in ('stay', 'check', 'ignored')),
  reason      text not null default 'other' check (reason in ('phone', 'agent', 'portal', 'repairs', 'personal', 'other')),
  note        text not null default '' check (length(note) <= 120),
  created_by  text,
  created_at  timestamptz not null default now(),
  released_at timestamptz,  -- set when the dates are free again; the row stays as history
  check (source = 'portal' or kind = 'stay'),
  check ((source = 'portal') = (connection_id is not null and external_uid is not null)),
  foreign key (connection_id, partner_id) references calendar_connections (id, partner_id)
);
create unique index room_blocks_external_idx on room_blocks (connection_id, external_uid) where (released_at is null);
create index room_blocks_active_idx on room_blocks using gist (room_id, stay) where (released_at is null and kind <> 'ignored');
create index room_blocks_partner_idx on room_blocks (partner_id);

alter table room_blocks enable row level security;
create policy partner_isolation on room_blocks to app_partner
  using (partner_id = nullif(current_setting('app.partner_id', true), '')::uuid)
  with check (partner_id = nullif(current_setting('app.partner_id', true), '')::uuid);

-- One writer at a time per room, so a booking and a block made in the same instant see each other.
create or replace function lock_room_calendar(room uuid) returns void
language sql as $$ select pg_advisory_xact_lock(hashtextextended('room_calendar:' || room::text, 0)) $$;

create or replace function room_blocks_check() returns trigger
language plpgsql as $$
begin
  perform lock_room_calendar(new.room_id);
  if not exists (select 1 from rooms where id = new.room_id and partner_id = new.partner_id) then
    raise exception 'room % does not belong to partner %', new.room_id, new.partner_id using errcode = '23503';
  end if;
  return new;
end $$;
create trigger room_blocks_before_write before insert or update on room_blocks
  for each row execute function room_blocks_check();

-- A booking may not take blocked nights. Same error code as booking_rooms_no_overlap, so callers need no new case.
-- Only newly taken nights are checked: checking in a guest whose stay already clashes must still work.
create or replace function booking_rooms_refuse_blocked() returns trigger
language plpgsql as $$
begin
  if not new.blocks_inventory then return null; end if;
  if tg_op = 'UPDATE' and old.blocks_inventory and old.room_id = new.room_id and old.stay @> new.stay then return null; end if;
  perform lock_room_calendar(new.room_id);
  if exists (select 1 from room_blocks k
              where k.partner_id = new.partner_id and k.room_id = new.room_id and k.released_at is null and k.kind <> 'ignored' and k.stay && new.stay) then
    raise exception 'room % is blocked for some of these nights', new.room_id
      using errcode = '23P01', constraint = 'booking_rooms_not_blocked';
  end if;
  return null;
end $$;
create trigger booking_rooms_after_write after insert or update on booking_rooms
  for each row execute function booking_rooms_refuse_blocked();
```

### Edit: `src/lib/server/rooms-repo.ts`
```diff
--- a/src/lib/server/rooms-repo.ts
+++ b/src/lib/server/rooms-repo.ts
@@ -52,6 +52,10 @@
       select 1 from booking_rooms br
       where br.room_id = r.id and br.blocks_inventory
         and br.stay && daterange(${checkIn}::date, ${checkOut}::date, '[)')
+    ) and not exists (
+      select 1 from room_blocks k
+      where k.room_id = r.id and k.released_at is null and k.kind <> 'ignored'
+        and k.stay && daterange(${checkIn}::date, ${checkOut}::date, '[)')
     )`;
   return rows.map((r) => r.id);
 });
@@ -65,7 +69,10 @@
            (select count(*)::int from rooms r
              where r.active and not exists (
                select 1 from booking_rooms br
-               where br.room_id = r.id and br.blocks_inventory and br.stay @> d::date)) as free
+               where br.room_id = r.id and br.blocks_inventory and br.stay @> d::date)
+               and not exists (
+               select 1 from room_blocks k
+               where k.room_id = r.id and k.released_at is null and k.kind <> 'ignored' and k.stay @> d::date)) as free
     from generate_series(${from}::date, ${to}::date - 1, interval '1 day') d`;
   const [{ total }] = await sql<{ total: number }[]>`select count(*)::int as total from rooms where active`;
   return { total, free: Object.fromEntries(rows.map((r) => [r.night, r.free])) };
```

### Edit: `src/test/integration/harness.ts`
```diff
--- a/src/test/integration/harness.ts
+++ b/src/test/integration/harness.ts
@@ -41,7 +41,7 @@
 
   beforeEach(async () => {
     await ctx.sql.unsafe(`
-      truncate usage_daily, whatsapp_sends, whatsapp_conversations, whatsapp_messages, auth_challenges, auth_invites, passkeys, user_totp, partner_applications, partner_memberships, user_identities, users, usage_events, admin_audit_log, ala_carte_order_items, ala_carte_orders, menu_items, notifications, payments, booking_meals, booking_rooms, bookings, rooms, settings restart identity cascade`);
+      truncate room_blocks, calendar_connections, usage_daily, whatsapp_sends, whatsapp_conversations, whatsapp_messages, auth_challenges, auth_invites, passkeys, user_totp, partner_applications, partner_memberships, user_identities, users, usage_events, admin_audit_log, ala_carte_order_items, ala_carte_orders, menu_items, notifications, payments, booking_meals, booking_rooms, bookings, rooms, settings restart identity cascade`);
   });
 
   afterAll(async () => {
```

### Edit: `src/test/integration/isolation.int.test.ts`
```diff
--- a/src/test/integration/isolation.int.test.ts
+++ b/src/test/integration/isolation.int.test.ts
@@ -23,6 +23,7 @@
   "rooms", "bookings", "booking_rooms", "booking_meals", "menu_items", "ala_carte_orders",
   "ala_carte_order_items", "payments", "notifications", "admin_audit_log", "settings", "usage_events", "usage_daily", "listings",
   "partner_memberships", "partner_applications", "whatsapp_conversations", "whatsapp_messages", "whatsapp_sends",
+  "calendar_connections", "room_blocks",
 ] as const;
 
 interface Seeded { roomId: string; bookingId: string; reference: string; token: string }
@@ -46,6 +47,9 @@
   await sql`insert into settings (partner_id, key, value) values (${p}, 'deposit', ${sql.json({ type: "percent", value: tag === "a" ? 10 : 50 })})`;
   await sql`insert into usage_events (partner_id, meter, channel, src, dedupe_key) values (${p}, 'enquiry_click', 'whatsapp', 'card', ${"dk-" + tag})`;
   await sql`insert into usage_daily (partner_id, day, meter, channel, src, n) values (${p}, '2027-02-01', 'listing_view', 'page', 'detail', 3)`;
+  const [link] = await sql<{ id: string }[]>`
+    insert into calendar_connections (partner_id, room_id, portal, export_token, created_by) values (${p}, ${room.id}, 'airbnb', ${"calendar-" + tag}, 'test') returning id`;
+  await sql`insert into room_blocks (partner_id, room_id, source, stay, reason, connection_id, external_uid) values (${p}, ${room.id}, 'portal', '[2027-05-01,2027-05-03)', 'portal', ${link.id}, 'u')`;
   const [member] = await sql<{ id: string }[]>`insert into users (email) values (${"member-" + tag + "@example.com"}) returning id`;
   await sql`insert into partner_memberships (partner_id, user_id, role) values (${p}, ${member.id}, 'owner')`;
   await sql`insert into partner_applications (partner_id, user_id, status) values (${p}, ${member.id}, 'approved')`;
```

### New file: `src/lib/server/room-blocks.int.test.ts`
```ts
import { describe, expect, it } from "vitest";
import { setupTestDb } from "@/test/integration/harness";
import { guest, makeRoom, NOW, PARTNER_1 } from "@/test/integration/factories";
import { applyStaffAction } from "./admin-bookings";
import { createBooking } from "./bookings";
import { getAvailableRoomIds, getNightlyAvailability } from "./rooms-repo";

const t = setupTestDb();
const book = (room: string, checkIn: string, checkOut: string) =>
  createBooking({ checkIn, checkOut, rooms: [{ roomId: room, guests: 2 }], meals: [], guest }, NOW);
const manual = (room: string, from: string, to: string) =>
  t.sql`insert into room_blocks (partner_id, room_id, source, stay) values (${PARTNER_1}, ${room}, 'manual', ${`[${from},${to})`})`;
async function portal(room: string, from: string, to: string) {
  const [c] = await t.sql<{ id: string }[]>`
    insert into calendar_connections (partner_id, room_id, portal, export_token, created_by) values (${PARTNER_1}, ${room}, 'airbnb', ${room}, 'test') returning id`;
  await t.sql`insert into room_blocks (partner_id, room_id, source, stay, reason, connection_id, external_uid)
              values (${PARTNER_1}, ${room}, 'portal', ${`[${from},${to})`}, 'portal', ${c.id}, 'u')`;
}

describe("blocked dates", () => {
  it("[sanity] TC-CHN-30 a blocked night cannot be booked; the nights before and after can", async () => {
    const room = await makeRoom(t.sql);
    await manual(room, "2027-02-01", "2027-02-03");
    await expect(book(room, "2027-02-02", "2027-02-04")).rejects.toMatchObject({ code: "UNAVAILABLE" });
    await book(room, "2027-02-03", "2027-02-04");
    await book(room, "2027-01-30", "2027-02-01");
  });
  it("[sanity] TC-CHN-31 search and the calendar count blocked rooms as taken", async () => {
    const room = await makeRoom(t.sql);
    const other = await makeRoom(t.sql);
    await manual(room, "2027-02-01", "2027-02-03");
    expect(await getAvailableRoomIds("2027-02-02", "2027-02-04")).toEqual([other]);
    expect((await getNightlyAvailability("2027-02-01", "2027-02-04")).free).toEqual({ "2027-02-01": 1, "2027-02-02": 1, "2027-02-03": 2 });
  });
  it("TC-CHN-32 a portal's stay is stored over our booking, and staff can still check that guest in", async () => {
    const room = await makeRoom(t.sql);
    await book(room, "2027-01-10", "2027-01-12");
    await portal(room, "2027-01-11", "2027-01-13");
    const [b] = await t.sql<{ id: string }[]>`select id from bookings`;
    await applyStaffAction(b.id, "check_in", "staff@example.com", NOW);
    expect((await t.sql`select status from bookings`)[0].status).toBe("checked_in");
  });
  it("TC-CHN-33 an expired booking cannot come back over a blocked night", async () => {
    const room = await makeRoom(t.sql);
    await book(room, "2027-03-01", "2027-03-03");
    await t.sql`update bookings set status = 'expired'`;
    await portal(room, "2027-03-01", "2027-03-03");
    await expect(t.sql`update bookings set status = 'confirmed'`).rejects.toMatchObject({ code: "23P01" });
  });
  it("TC-CHN-34 released and ignored rows take no nights", async () => {
    const room = await makeRoom(t.sql);
    await portal(room, "2027-02-01", "2027-02-03");
    await t.sql`update room_blocks set kind = 'ignored'`;
    await book(room, "2027-02-01", "2027-02-02");
    await t.sql`update room_blocks set kind = 'stay', released_at = now()`;
    await book(room, "2027-02-02", "2027-02-03");
  });
  it("TC-CHN-35 a booking waits for a block being made at the same moment, then is refused", async () => {
    const room = await makeRoom(t.sql);
    let blocked!: () => void;
    const ready = new Promise<void>((resolve) => { blocked = resolve; });
    const block = t.sql.begin(async (tx) => {
      await tx`insert into room_blocks (partner_id, room_id, source, stay) values (${PARTNER_1}, ${room}, 'manual', '[2027-04-01,2027-04-03)')`;
      blocked();
      await tx`select pg_sleep(0.3)`; // not committed yet, so the booking cannot see it
    });
    await ready;
    await expect(book(room, "2027-04-01", "2027-04-02")).rejects.toMatchObject({ code: "UNAVAILABLE" });
    await block;
  });
});
```

## S2: Reading and comparing calendar files

### New file: `src/lib/calendar/ical.ts`
```ts
import { addDays, isISODate, todayInTz, type ISODate } from "@/lib/dates";

/** Reading and writing iCalendar feeds of whole-day stays (pure). Only what travel portals use, not all of RFC 5545. */

/** Nights [start, end): `end` is the check-out date. */
export interface CalendarStay { uid: string; start: ISODate; end: ISODate; summary: string; description: string }

/** The feed cannot be trusted. Callers keep what they already have. */
export class CalendarFeedError extends Error {}

const MAX_EVENTS = 2000;

const unescapeText = (s: string) => s.replace(/\\([\\;,nN])/g, (_, c: string) => (c === "n" || c === "N" ? "\n" : c));

/** A DTSTART or DTEND value as a date in the property's timezone. */
function toDate(value: string, tz: string): ISODate {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value.trim());
  const date = m ? `${m[1]}-${m[2]}-${m[3]}` : "";
  if (!m || !isISODate(date)) throw new CalendarFeedError(`Unreadable date "${value.slice(0, 40)}"`);
  // A UTC instant falls on the property's own calendar date. A local time already names its date.
  return m[7] ? todayInTz(tz, new Date(`${date}T${m[4]}:${m[5]}:${m[6]}Z`)) : date;
}

/**
 * Every stay in a feed. Throws CalendarFeedError when anything looks wrong: skipping one unreadable
 * event would make a real booking look cancelled.
 */
export function parseCalendar(text: string, tz: string): CalendarStay[] {
  const lines = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n").filter((l) => l.trim() !== "");
  if (lines[0]?.trim().toUpperCase() !== "BEGIN:VCALENDAR" || lines.at(-1)?.trim().toUpperCase() !== "END:VCALENDAR") {
    throw new CalendarFeedError("Not a complete calendar file");
  }
  const out: CalendarStay[] = [];
  const seen = new Map<string, number>();
  let ev: Record<string, string> | null = null;
  let nested = 0; // inside a VALARM or similar, whose properties are not the event's
  for (const line of lines) {
    const colon = line.search(/:(?=(?:[^"]*"[^"]*")*[^"]*$)/); // the first colon outside quotes
    if (colon < 0) continue;
    const name = line.slice(0, colon).split(";")[0].trim().toUpperCase();
    const value = line.slice(colon + 1);
    const block = value.trim().toUpperCase();
    if (name === "BEGIN" && block === "VEVENT") {
      if (ev) throw new CalendarFeedError("An event is not closed");
      ev = {}; nested = 0;
    } else if (ev && name === "BEGIN") nested++;
    else if (ev && name === "END" && block !== "VEVENT") nested--;
    else if (ev && name === "END") {
      const stay = toStay(ev, tz);
      ev = null;
      if (!stay) continue;
      const n = (seen.get(stay.uid) ?? 0) + 1;
      seen.set(stay.uid, n);
      out.push(n === 1 ? stay : { ...stay, uid: `${stay.uid}#${n}` });
      if (out.length > MAX_EVENTS) throw new CalendarFeedError("Too many events");
    } else if (ev && nested === 0) ev[name] ??= value;
  }
  if (ev) throw new CalendarFeedError("An event is not closed");
  return out;
}

function toStay(ev: Record<string, string>, tz: string): CalendarStay | null {
  if (ev.STATUS?.trim().toUpperCase() === "CANCELLED") return null;
  if (ev.RRULE) throw new CalendarFeedError("Repeating events are not supported");
  if (!ev.DTSTART) throw new CalendarFeedError("An event has no start date");
  if (ev.DURATION && !ev.DTEND) throw new CalendarFeedError("Events with a duration are not supported");
  const start = toDate(ev.DTSTART, tz);
  const end = ev.DTEND ? toDate(ev.DTEND, tz) : addDays(start, 1);
  if (end < start) throw new CalendarFeedError("An event ends before it starts");
  if (end === start) return null; // takes no night
  return {
    uid: ev.UID?.trim() || `no-uid:${start}:${end}`, start, end,
    summary: unescapeText(ev.SUMMARY ?? "").trim(), description: unescapeText(ev.DESCRIPTION ?? "").trim(),
  };
}

export const OWN_UID_DOMAIN = "discovertarkarli.com";

/** Our feed for a portal. It says only that nights are taken: no guest, booking reference or reason. */
export function buildCalendar(stays: { id: string; start: ISODate; end: ISODate }[], now: Date): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const day = (d: ISODate) => d.replaceAll("-", "");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Discover Tarkarli//Room calendar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    ...stays.flatMap((s) => [
      "BEGIN:VEVENT", `UID:${s.id}@${OWN_UID_DOMAIN}`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day(s.start)}`, `DTEND;VALUE=DATE:${day(s.end)}`, "SUMMARY:Not available", "END:VEVENT",
    ]),
    "END:VCALENDAR", "",
  ].join("\r\n");
}
```

### New file: `src/lib/calendar/portals.ts`
```ts
import { diffDays } from "@/lib/dates";
import { OWN_UID_DOMAIN, type CalendarStay } from "./ical";

/** What we know about each travel portal's calendar links (pure). A new portal is one more entry. */
export const PORTALS = ["airbnb", "booking_com", "agoda"] as const;
export type Portal = (typeof PORTALS)[number];

interface PortalRules {
  label: string;
  /** Exact hosts its calendar links use. Nothing else is ever fetched. */
  hosts: readonly string[];
  /** Tells a guest's stay from other closed dates. Null: the portal uses the same words for both. */
  isReservation: ((s: CalendarStay) => boolean) | null;
}

export const PORTAL_RULES: Record<Portal, PortalRules> = {
  airbnb: {
    label: "Airbnb",
    hosts: ["www.airbnb.com", "airbnb.com", "www.airbnb.co.in", "airbnb.co.in"],
    isReservation: (s) => !/not available|unavailable|blocked/i.test(s.summary),
  },
  booking_com: { label: "Booking.com", hosts: ["ical.booking.com", "admin.booking.com"], isReservation: null },
  agoda: { label: "Agoda", hosts: ["ycs.agoda.com"], isReservation: null },
};

/** Longer than any stay we accept: a closed season, not a guest. */
export const LONGEST_STAY = 60;

/** The link when it is safe to fetch, else null. */
export function portalLink(portal: Portal, input: string): URL | null {
  let url: URL;
  try { url = new URL(input.trim()); } catch { return null; }
  const ok = url.protocol === "https:" && !url.port && !url.username && !url.password
    && PORTAL_RULES[portal].hosts.includes(url.hostname.toLowerCase());
  return ok ? url : null;
}

/** The events that are guests' stays. Our own events, and dates the portal closed by itself, are dropped. */
export function guestStays(portal: Portal, stays: CalendarStay[]): CalendarStay[] {
  const { isReservation } = PORTAL_RULES[portal];
  return stays.filter((s) => !s.uid.toLowerCase().includes(`@${OWN_UID_DOMAIN}`)
    && diffDays(s.start, s.end) <= LONGEST_STAY && (isReservation?.(s) ?? true));
}
```

### New file: `src/lib/calendar/reconcile.ts`
```ts
import { eachDate, type ISODate } from "@/lib/dates";

/** Works out what changed between the stays we hold from one portal and its newest feed (pure). */

/**
 * stay: a guest's stay. check: covers only nights already taken elsewhere, so it may be the portal repeating
 * our own dates; a person decides. ignored: a person said it is a repeat.
 */
export type BlockKind = "stay" | "check" | "ignored";
export interface HeldStay { id: string; uid: string; start: ISODate; end: ISODate; kind: BlockKind; missing: number }
export interface FeedStay { uid: string; start: ISODate; end: ISODate }

export interface CalendarChanges {
  add: (FeedStay & { kind: BlockKind })[];
  change: (FeedStay & { id: string; kind: BlockKind })[];
  /** Gone from this feed, but not yet for long enough to believe it. */
  missed: string[];
  release: string[];
}

/** Feeds in a row that must agree a stay is gone before its room is freed. */
export const MISSES_BEFORE_RELEASE = 2;

export function reconcile(held: HeldStay[], feed: FeedStay[], o: {
  today: ISODate;
  /** The portal's words do not tell a guest's stay from closed dates. */
  ambiguous: boolean;
  /** Nights taken by bookings, manual blocks and `stay` blocks of OTHER portals. Never this portal's own. */
  takenElsewhere: ReadonlySet<ISODate>;
}): CalendarChanges {
  const out: CalendarChanges = { add: [], change: [], missed: [], release: [] };
  const current = feed.filter((f) => f.end > o.today);
  const kindOf = (f: FeedStay): BlockKind =>
    o.ambiguous && eachDate(f.start < o.today ? o.today : f.start, f.end).every((d) => o.takenElsewhere.has(d)) ? "check" : "stay";

  const free = new Set(held);
  const pairs = new Map<FeedStay, HeldStay>();
  for (const f of current) {
    const h = held.find((x) => free.has(x) && x.uid === f.uid);
    if (h) { pairs.set(f, h); free.delete(h); }
  }
  // Some portals give a stay a new uid as its past nights drop off: same check-out, overlapping nights.
  for (const f of current) {
    if (pairs.has(f)) continue;
    const h = held.find((x) => free.has(x) && x.end === f.end && x.start < f.end && f.start < x.end);
    if (h) { pairs.set(f, h); free.delete(h); }
  }

  for (const f of current) {
    const h = pairs.get(f);
    if (!h) { out.add.push({ ...f, kind: kindOf(f) }); continue; }
    // A guest already in house: keep the real check-in date when the portal trims past nights.
    const start = h.start < o.today && f.start > h.start && f.end === h.end ? h.start : f.start;
    const grew = start < h.start || f.end > h.end;
    const kind = h.kind !== "stay" && grew ? kindOf(f) : h.kind;
    if (h.uid !== f.uid || h.start !== start || h.end !== f.end || h.kind !== kind || h.missing > 0) {
      out.change.push({ id: h.id, uid: f.uid, start, end: f.end, kind });
    }
  }
  for (const h of free) {
    if (h.start < o.today) continue; // in house or past: feeds drop these without a cancellation
    if (h.missing + 1 >= MISSES_BEFORE_RELEASE) out.release.push(h.id);
    else out.missed.push(h.id);
  }
  return out;
}
```

### New file: `src/lib/calendar/calendar.test.ts`
```ts
import { describe, expect, it } from "vitest";
import { buildCalendar, CalendarFeedError, parseCalendar } from "./ical";
import { guestStays, portalLink } from "./portals";
import { reconcile, type HeldStay } from "./reconcile";

const TZ = "Asia/Kolkata";
const cal = (...ev: string[]) => ["BEGIN:VCALENDAR", "VERSION:2.0", ...ev, "END:VCALENDAR", ""].join("\r\n");
const ev = (uid: string, a: string, b: string, s: string, ...x: string[]) =>
  ["BEGIN:VEVENT", `UID:${uid}`, `DTSTART;VALUE=DATE:${a}`, `DTEND;VALUE=DATE:${b}`, `SUMMARY:${s}`, ...x, "END:VEVENT"].join("\r\n");
const today = "2027-02-01";
const held = (o: Partial<HeldStay> = {}): HeldStay => ({ id: "h1", uid: "a", start: "2027-02-10", end: "2027-02-12", kind: "stay", missing: 0, ...o });
const none = { add: [], change: [], missed: [], release: [] };
const run = (h: HeldStay[], f: { uid: string; start: string; end: string }[], o: Partial<Parameters<typeof reconcile>[2]> = {}) =>
  reconcile(h, f, { today, ambiguous: false, takenElsewhere: new Set(), ...o });

describe("parseCalendar", () => {
  it("TC-CHN-01 reads stays, folded lines and escaped text, and ignores alarms", () => {
    const text = cal(ev("a@airbnb.com", "20270210", "20270212", "Reserved", "DESCRIPTION:Reservation URL: https://www.airb\r\n nb.com/x\\, ok", "BEGIN:VALARM", "DESCRIPTION:no", "END:VALARM"));
    expect(parseCalendar(text, TZ)).toEqual([{ uid: "a@airbnb.com", start: "2027-02-10", end: "2027-02-12", summary: "Reserved", description: "Reservation URL: https://www.airbnb.com/x, ok" }]);
  });
  it("TC-CHN-02 turns UTC times into the property's own dates", () => {
    const t = cal("BEGIN:VEVENT\r\nUID:u\r\nDTSTART:20270209T200000Z\r\nDTEND:20270212T053000Z\r\nEND:VEVENT");
    expect(parseCalendar(t, TZ)[0]).toMatchObject({ start: "2027-02-10", end: "2027-02-12" });
  });
  it("TC-CHN-03 a missing end is one night; cancelled and zero-night events take nothing; repeated uids stay apart", () => {
    const t = cal("BEGIN:VEVENT\r\nUID:u\r\nDTSTART;VALUE=DATE:20270210\r\nEND:VEVENT", ev("c", "20270301", "20270302", "x", "STATUS:CANCELLED"), ev("z", "20270301", "20270301", "x"), ev("u", "20270401", "20270402", "x"));
    expect(parseCalendar(t, TZ).map((s) => [s.uid, s.start, s.end])).toEqual([["u", "2027-02-10", "2027-02-11"], ["u#2", "2027-04-01", "2027-04-02"]]);
  });
  it.each([
    ["a web page", "<html>Sign in</html>"], ["an empty file", ""],
    ["a file cut short", "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:a"],
    ["an unreadable date", cal(ev("a", "2027021", "20270212", "x"))],
    ["a date that does not exist", cal(ev("a", "20270230", "20270302", "x"))],
    ["a repeating event", cal(ev("a", "20270210", "20270212", "x", "RRULE:FREQ=DAILY"))],
    ["an end before the start", cal(ev("a", "20270212", "20270210", "x"))],
  ])("TC-CHN-04 refuses %s", (_, text) => expect(() => parseCalendar(text, TZ)).toThrow(CalendarFeedError));
  it("TC-CHN-05 a calendar with no events is valid", () => expect(parseCalendar(cal(), TZ)).toEqual([]));
});

describe("buildCalendar", () => {
  it("TC-CHN-06 can be read back, uses CRLF and says nothing about the guest", () => {
    const text = buildCalendar([{ id: "block-1", start: "2027-02-10", end: "2027-02-12" }], new Date("2027-02-01T00:00:00Z"));
    expect(parseCalendar(text, TZ)).toEqual([{ uid: "block-1@discovertarkarli.com", start: "2027-02-10", end: "2027-02-12", summary: "Not available", description: "" }]);
    expect(text.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
  });
});

describe("portals", () => {
  it("TC-CHN-07 only fetches a portal's own https links", () => {
    expect(portalLink("airbnb", " https://www.airbnb.co.in/calendar/ical/1.ics?s=x ")?.hostname).toBe("www.airbnb.co.in");
    for (const bad of ["http://www.airbnb.com/x", "https://www.airbnb.com.evil.test/x", "https://www.airbnb.com:8443/x", "https://u:p@www.airbnb.com/x", "https://169.254.169.254/", "https://ical.booking.com/v1/export?t=1", "nope"]) {
      expect(portalLink("airbnb", bad), bad).toBeNull();
    }
  });
  it("TC-CHN-08 keeps guests' stays only", () => {
    const s = (uid: string, summary: string, end = "2027-02-12") => ({ uid, start: "2027-02-10", end, summary, description: "" });
    expect(guestStays("airbnb", [s("a", "Reserved"), s("b", "Airbnb (Not available)"), s("x@discovertarkarli.com", "Reserved")]).map((x) => x.uid)).toEqual(["a"]);
    expect(guestStays("booking_com", [s("a", "CLOSED - Not available"), s("b", "CLOSED - Not available", "2027-09-01")]).map((x) => x.uid)).toEqual(["a"]);
  });
});

describe("reconcile", () => {
  const f = { uid: "a", start: "2027-02-10", end: "2027-02-12" };
  it("TC-CHN-09 adds new stays, and an unchanged feed changes nothing", () => {
    expect(run([], [f])).toEqual({ ...none, add: [{ ...f, kind: "stay" }] });
    expect(run([held()], [f])).toEqual(none);
  });
  it("TC-CHN-10 a stay must be missing from two feeds in a row before the room is freed", () => {
    expect(run([held()], [])).toEqual({ ...none, missed: ["h1"] });
    expect(run([held({ missing: 1 })], [])).toEqual({ ...none, release: ["h1"] });
    expect(run([held({ missing: 1 })], [f]).change).toHaveLength(1); // back again: the count starts over
  });
  it("TC-CHN-11 follows moved dates, and never frees a guest already in house", () => {
    expect(run([held()], [{ ...f, end: "2027-02-14" }]).change).toEqual([{ id: "h1", uid: "a", start: "2027-02-10", end: "2027-02-14", kind: "stay" }]);
    expect(run([held({ start: "2027-01-30", missing: 5 })], [])).toEqual(none);
  });
  it("TC-CHN-12 a new uid with the same check-out is the same stay, and keeps its real check-in", () => {
    const r = run([held({ start: "2027-01-30", end: "2027-02-05" })], [{ uid: "new", start: today, end: "2027-02-05" }]);
    expect(r).toEqual({ ...none, change: [{ id: "h1", uid: "new", start: "2027-01-30", end: "2027-02-05", kind: "stay" }] });
  });
  it("TC-CHN-13 an unclear event over nights already taken is for a person to check", () => {
    const takenElsewhere = new Set(["2027-02-10", "2027-02-11"]);
    expect(run([], [f], { ambiguous: true, takenElsewhere }).add[0].kind).toBe("check");
    expect(run([], [f], { ambiguous: false, takenElsewhere }).add[0].kind).toBe("stay"); // the portal said "Reserved": a real clash
    expect(run([], [{ ...f, end: "2027-02-13" }], { ambiguous: true, takenElsewhere }).add[0].kind).toBe("stay"); // one night is new
  });
  it("TC-CHN-14 'it is a repeat' is remembered until the dates grow", () => {
    const takenElsewhere = new Set(["2027-02-10", "2027-02-11"]);
    expect(run([held({ kind: "ignored" })], [f], { ambiguous: true, takenElsewhere })).toEqual(none);
    expect(run([held({ kind: "ignored" })], [{ ...f, end: "2027-02-13" }], { ambiguous: true, takenElsewhere }).change[0].kind).toBe("stay");
  });
  it("TC-CHN-15 past stays in the feed are left out", () => expect(run([], [{ uid: "p", start: "2027-01-01", end: today }])).toEqual(none));
});
```

## S3: Server functions for blocks, rooms and links

### New file: `src/lib/server/calendar-repo.ts`
```ts
import "server-only";
import crypto from "node:crypto";
import { begin, currentPartnerId, partnerSql, scoped } from "./db";
import { writeAudit } from "./audit-repo";
import type { BlockKind } from "@/lib/calendar/reconcile";
import { portalLink, PORTAL_RULES, type Portal } from "@/lib/calendar/portals";
import { diffDays, isISODate, type ISODate } from "@/lib/dates";

/** A Partner's room calendar: rooms, blocked dates and portal links. Call inside withPartner(partnerId, …) from the console. */

export const BLOCK_REASONS = ["phone", "agent", "repairs", "personal", "other"] as const;
export type BlockReason = (typeof BLOCK_REASONS)[number];

/** A message the person using the console can act on. */
export class CalendarError extends Error {}

const LONGEST_BLOCK = 366;
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

export interface CalendarEntry {
  id: string; roomId: string; type: "booking" | "manual" | "portal"; kind: BlockKind;
  start: ISODate; end: ISODate; reason: string; note: string;
  /** Booking reference; never the guest's name, because platform admins see this page too. */
  reference: string | null;
  portal: Portal | null;
}

/** Everything that takes a night in [from, to), earliest first. */
export const listCalendar = scoped(async function listCalendar(from: ISODate, to: ISODate): Promise<CalendarEntry[]> {
  const sql = partnerSql();
  await sql`select expire_stale_bookings()`;
  return sql<CalendarEntry[]>`
    select b.id, br.room_id as "roomId", 'booking' as type, 'stay' as kind, lower(br.stay) as start, upper(br.stay) as end,
           '' as reason, '' as note, b.reference, null as portal
    from booking_rooms br join bookings b on b.id = br.booking_id
    where br.blocks_inventory and br.stay && daterange(${from}::date, ${to}::date, '[)')
    union all
    select k.id, k.room_id, k.source, k.kind, lower(k.stay), upper(k.stay), k.reason, k.note, null, c.portal
    from room_blocks k left join calendar_connections c on c.id = k.connection_id
    where k.released_at is null and k.stay && daterange(${from}::date, ${to}::date, '[)')
    order by 5, 1`;
});

/** Blocks dates by hand. Refused when any night is already taken, so a person never hides a booking by mistake. */
export const createBlock = scoped(async function createBlock(
  v: { roomId: string; start: ISODate; end: ISODate; reason: BlockReason; note: string }, today: ISODate, actorEmail: string,
): Promise<string> {
  if (!isISODate(v.start) || !isISODate(v.end) || v.end <= v.start) throw new CalendarError("The last day must be after the first night.");
  if (v.start < today) throw new CalendarError("Choose dates from today on.");
  if (diffDays(v.start, v.end) > LONGEST_BLOCK) throw new CalendarError("Block at most one year at a time.");
  if (!isUuid(v.roomId)) throw new CalendarError("That room no longer exists.");
  return begin(async (tx) => {
    await tx`select expire_stale_bookings()`;
    const [room] = await tx`select 1 from rooms where id = ${v.roomId}`;
    if (!room) throw new CalendarError("That room no longer exists.");
    await tx`select lock_room_calendar(${v.roomId})`;
    const [taken] = await tx`
      select 1 from booking_rooms where room_id = ${v.roomId} and blocks_inventory and stay && daterange(${v.start}::date, ${v.end}::date, '[)')
      union all
      select 1 from room_blocks where room_id = ${v.roomId} and released_at is null and kind <> 'ignored' and stay && daterange(${v.start}::date, ${v.end}::date, '[)')
      limit 1`;
    if (taken) throw new CalendarError("Some of these nights are already taken. Check the calendar and choose other dates.");
    const [row] = await tx<{ id: string }[]>`
      insert into room_blocks (partner_id, room_id, source, stay, reason, note, created_by)
      values (${currentPartnerId()}, ${v.roomId}, 'manual', daterange(${v.start}::date, ${v.end}::date, '[)'), ${v.reason}, ${v.note.trim().slice(0, 120)}, ${actorEmail})
      returning id`;
    await writeAudit({ actorEmail, action: "calendar.block", entity: "room", entityId: v.roomId, detail: { start: v.start, end: v.end, reason: v.reason } }, tx);
    return row.id;
  });
});

/** Frees dates blocked by hand. A portal's stay is cancelled on the portal, never here. */
export const releaseBlock = scoped(async function releaseBlock(id: string, actorEmail: string): Promise<void> {
  if (!isUuid(id)) throw new CalendarError("These dates are already free.");
  await begin(async (tx) => {
    const [row] = await tx<{ room_id: string; start: ISODate; end: ISODate }[]>`
      update room_blocks set released_at = now() where id = ${id} and source = 'manual' and released_at is null
      returning room_id, lower(stay) as start, upper(stay) as end`;
    if (!row) throw new CalendarError("These dates are already free.");
    await writeAudit({ actorEmail, action: "calendar.release", entity: "room", entityId: row.room_id, detail: { start: row.start, end: row.end } }, tx);
  });
});

/** A person says whether the portal's dates are a guest's stay or only a repeat of dates we already had. */
export const answerCheck = scoped(async function answerCheck(id: string, isGuest: boolean, actorEmail: string): Promise<void> {
  if (!isUuid(id)) throw new CalendarError("These dates are no longer on the calendar.");
  await begin(async (tx) => {
    const [row] = await tx<{ room_id: string }[]>`
      update room_blocks set kind = ${isGuest ? "stay" : "ignored"} where id = ${id} and source = 'portal' and released_at is null returning room_id`;
    if (!row) throw new CalendarError("These dates are no longer on the calendar.");
    await writeAudit({ actorEmail, action: isGuest ? "calendar.confirm_stay" : "calendar.ignore_repeat", entity: "room", entityId: row.room_id, detail: { block: id } }, tx);
  });
});

export interface CalendarRoom { id: string; name: string; active: boolean }
export const listCalendarRooms = scoped(async function listCalendarRooms(): Promise<CalendarRoom[]> {
  return partnerSql()<CalendarRoom[]>`select id, name, active from rooms order by active desc, sort_order, name`;
});

/** A room for a stay that only keeps a calendar here. Not bookable, so its missing price can never be charged. */
export const addCalendarRoom = scoped(async function addCalendarRoom(name: string, actorEmail: string): Promise<string> {
  const clean = name.trim();
  if (!clean || clean.length > 80) throw new CalendarError("Give the room a name of up to 80 characters.");
  return begin(async (tx) => {
    const [same] = await tx`select 1 from rooms where lower(name) = lower(${clean})`;
    if (same) throw new CalendarError("You already have a room with this name.");
    const [row] = await tx<{ id: string }[]>`
      insert into rooms (partner_id, name, slug, max_occupancy, base_price, active)
      values (${currentPartnerId()}, ${clean}, ${"room-" + crypto.randomBytes(4).toString("hex")}, 2, 0, false) returning id`;
    await writeAudit({ actorEmail, action: "room.create", entity: "room", entityId: row.id, detail: { name: clean, active: false } }, tx);
    return row.id;
  });
});

export interface Connection {
  id: string; roomId: string; portal: Portal; exportToken: string; importUrl: string | null;
  lastReadAt: Date | null; lastSuccessAt: Date | null; failures: number; lastError: string | null; createdAt: Date;
}
export const listConnections = scoped(async function listConnections(): Promise<Connection[]> {
  return partnerSql()<Connection[]>`
    select id, room_id as "roomId", portal, export_token as "exportToken", import_url as "importUrl", last_read_at as "lastReadAt",
           last_success_at as "lastSuccessAt", failures, last_error as "lastError", created_at as "createdAt"
    from calendar_connections where removed_at is null order by created_at`;
});

/** Starts a link and makes our address for the portal. */
export const addConnection = scoped(async function addConnection(roomId: string, portal: Portal, actorEmail: string): Promise<string> {
  if (!isUuid(roomId)) throw new CalendarError("That room no longer exists.");
  try {
    return await begin(async (tx) => {
      const [row] = await tx<{ id: string }[]>`
        insert into calendar_connections (partner_id, room_id, portal, export_token, created_by)
        select partner_id, id, ${portal}, ${crypto.randomBytes(32).toString("base64url")}, ${actorEmail} from rooms where id = ${roomId} returning id`;
      if (!row) throw new CalendarError("That room no longer exists.");
      await writeAudit({ actorEmail, action: "calendar.connect", entity: "room", entityId: roomId, detail: { portal } }, tx);
      return row.id;
    });
  } catch (err) {
    if ((err as { code?: string }).code === "23505") throw new CalendarError(`This room is already linked to ${PORTAL_RULES[portal].label}.`);
    throw err;
  }
});

/** Saves the portal's own link. One link can serve only one room. */
export const setImportUrl = scoped(async function setImportUrl(id: string, input: string, actorEmail: string): Promise<void> {
  if (!isUuid(id)) throw new CalendarError("This link no longer exists.");
  await begin(async (tx) => {
    const [c] = await tx<{ portal: Portal; room_id: string }[]>`select portal, room_id from calendar_connections where id = ${id} and removed_at is null for update`;
    if (!c) throw new CalendarError("This link no longer exists.");
    const url = portalLink(c.portal, input);
    if (!url) throw new CalendarError(`This is not a calendar link from ${PORTAL_RULES[c.portal].label}. Copy it from there again.`);
    const [used] = await tx`select 1 from calendar_connections where import_url = ${url.href} and id <> ${id} and removed_at is null`;
    if (used) throw new CalendarError("Another room already uses this link. Each room needs its own.");
    await tx`update calendar_connections set import_url = ${url.href}, last_attempt_at = null, last_success_at = null, failures = 0, last_error = null, claimed_until = null where id = ${id}`;
    await writeAudit({ actorEmail, action: "calendar.link", entity: "room", entityId: c.room_id, detail: { portal: c.portal } }, tx); // never the link itself
  });
});

/** Ends a link: our address stops working. Future stays it brought are freed only when the person says so. */
export const removeConnection = scoped(async function removeConnection(id: string, freeDates: boolean, actorEmail: string): Promise<void> {
  if (!isUuid(id)) throw new CalendarError("This link no longer exists.");
  await begin(async (tx) => {
    const [c] = await tx<{ portal: Portal; room_id: string }[]>`
      update calendar_connections set removed_at = now(), import_url = null where id = ${id} and removed_at is null returning portal, room_id`;
    if (!c) throw new CalendarError("This link no longer exists.");
    if (freeDates) await tx`update room_blocks set released_at = now() where connection_id = ${id} and released_at is null`;
    // Kept dates become ordinary blocks, so a person can free them later.
    else await tx`update room_blocks set source = 'manual', connection_id = null, external_uid = null, kind = 'stay', created_by = ${actorEmail} where connection_id = ${id} and released_at is null and kind <> 'ignored'`;
    await writeAudit({ actorEmail, action: "calendar.disconnect", entity: "room", entityId: c.room_id, detail: { portal: c.portal, freeDates } }, tx);
  });
});
```

### Edit: `src/lib/booking/room-types.ts`
```diff
--- a/src/lib/booking/room-types.ts
+++ b/src/lib/booking/room-types.ts
@@ -10,10 +10,12 @@
   basePrice: Paise;
   photos: string[];
   amenities: string[];
+  /** Also sold on a travel portal. */
+  onPortal?: boolean;
 }
 
-export interface RoomTypeView extends Omit<TypedRoom, "roomType"> {
-  /** Physical rooms of this type, in display order. `id` is a stable key, not a room id. */
+export interface RoomTypeView extends Omit<TypedRoom, "roomType" | "onPortal"> {
+  /** Physical rooms of this type, in the order we sell them: rooms that are not on a portal first. `id` is a stable key, not a room id. */
   roomIds: string[];
 }
 
@@ -42,6 +44,8 @@
       });
     }
   }
+  const onPortal = new Set(rooms.filter((r) => r.onPortal).map((r) => r.id));
+  for (const t of types.values()) t.roomIds.sort((a, b) => Number(onPortal.has(a)) - Number(onPortal.has(b))); // stable
   return [...types.values()];
 }
 
```

### Edit: `src/lib/server/rooms-repo.ts`
```diff
--- a/src/lib/server/rooms-repo.ts
+++ b/src/lib/server/rooms-repo.ts
@@ -14,22 +14,25 @@
   basePrice: Paise;
   photos: string[];
   amenities: string[];
+  /** Also sold on a travel portal, so the site sells it last. */
+  onPortal: boolean;
 }
 
 interface RoomRow {
   id: string; name: string; room_type: string; slug: string; description: string;
-  max_occupancy: number; base_price: string; photos: string[]; amenities: string[];
+  max_occupancy: number; base_price: string; photos: string[]; amenities: string[]; on_portal: boolean;
 }
 
 const toRoom = (r: RoomRow): Room => ({
   id: r.id, name: r.name, roomType: r.room_type, slug: r.slug, description: r.description,
   maxOccupancy: r.max_occupancy, basePrice: rupeesToPaise(r.base_price),
-  photos: r.photos, amenities: r.amenities,
+  photos: r.photos, amenities: r.amenities, onPortal: r.on_portal,
 });
 
 export const listActiveRooms = scoped(async function listActiveRooms(): Promise<Room[]> {
   const rows = await partnerSql()<RoomRow[]>`
-    select id, name, room_type, slug, description, max_occupancy, base_price, photos, amenities
+    select id, name, room_type, slug, description, max_occupancy, base_price, photos, amenities,
+           exists (select 1 from calendar_connections c where c.room_id = rooms.id and c.removed_at is null) as on_portal
     from rooms where active order by sort_order, name`;
   return rows.map(toRoom);
 });
@@ -37,7 +40,8 @@
 export const getRoomsByIds = scoped(async function getRoomsByIds(ids: string[]): Promise<Room[]> {
   if (ids.length === 0) return [];
   const rows = await partnerSql()<RoomRow[]>`
-    select id, name, room_type, slug, description, max_occupancy, base_price, photos, amenities
+    select id, name, room_type, slug, description, max_occupancy, base_price, photos, amenities,
+           exists (select 1 from calendar_connections c where c.room_id = rooms.id and c.removed_at is null) as on_portal
     from rooms where active and id in ${partnerSql()(ids)}`;
   return rows.map(toRoom);
 });
```

### Edit: `src/lib/auth/access.ts`
```diff
--- a/src/lib/auth/access.ts
+++ b/src/lib/auth/access.ts
@@ -35,3 +35,10 @@
 }
 
 export const isLocked = (lockedUntil: Date | null, now: Date) => !!lockedUntil && lockedUntil.getTime() > now.getTime();
+
+/**
+ * May this person see and block dates in one Partner's calendar? Not `roleAt`: a role from STAFF_EMAILS
+ * counts there for every Partner, but those people work only at the Partner this site serves.
+ */
+export const worksAt = (a: Access, partnerId: string, served: string) =>
+  a.platformAdmin || a.memberships.some((m) => m.partnerId === partnerId) || (partnerId === served && a.envRole === "staff");
```

### Edit: `src/lib/server/session.ts`
```diff
--- a/src/lib/server/session.ts
+++ b/src/lib/server/session.ts
@@ -1,7 +1,7 @@
 import "server-only";
 import { redirect } from "next/navigation";
 import { auth } from "@/auth";
-import { hasConsole, roleAt, type Access } from "@/lib/auth/access";
+import { hasConsole, roleAt, worksAt, type Access } from "@/lib/auth/access";
 import type { UserRole } from "./platform-users-repo";
 import { loadAccess } from "./platform-staff-auth";
 import { resolvePartner } from "./partner-context";
@@ -84,7 +84,7 @@
 /** Anyone who works at this one Partner, or a platform admin. */
 export async function requirePartnerMember(partnerId: string | null, next: string): Promise<StaffSessionUser> {
   const u = await withAccess(next);
-  if (!u.platformAdmin && (!partnerId || roleAt(u.access, partnerId) === "guest")) redirect("/account?denied=1");
+  if (!u.platformAdmin && (!partnerId || !worksAt(u.access, partnerId, await resolvePartner()))) redirect("/account?denied=1");
   return u;
 }
 
```

### New file: `src/lib/auth/access.test.ts`
```ts
import { describe, expect, it } from "vitest";
import { accessFrom, worksAt } from "./access";

describe("worksAt", () => {
  it("TC-CHN-20 someone in STAFF_EMAILS works at the served Partner only", () => {
    const staff = accessFrom({ isPlatformAdmin: false, role: "staff" }, []);
    expect(worksAt(staff, "served", "served")).toBe(true);
    expect(worksAt(staff, "other", "served")).toBe(false);
  });
  it("TC-CHN-21 members reach their own Partner, platform admins reach all", () => {
    const member = accessFrom({ isPlatformAdmin: false, role: "guest" }, [{ partnerId: "other", role: "staff" }]);
    expect([worksAt(member, "other", "served"), worksAt(member, "served", "served")]).toEqual([true, false]);
    expect(worksAt(accessFrom({ isPlatformAdmin: true, role: "guest" }, []), "other", "served")).toBe(true);
  });
});
```

### New file: `src/lib/server/calendar-repo.int.test.ts`
```ts
import { describe, expect, it } from "vitest";
import { setupTestDb } from "@/test/integration/harness";
import { guest, makeRoom, NOW } from "@/test/integration/factories";
import { groupByType } from "@/lib/booking/room-types";
import { createBooking } from "./bookings";
import * as cal from "./calendar-repo";
import { withPartner } from "./db";
import { listActiveRooms } from "./rooms-repo";

const t = setupTestDb();
const TODAY = "2027-01-10";
const ME = "owner@example.com";
const PARTNER_2 = "00000000-0000-4000-8000-000000000002";
const AIRBNB = "https://www.airbnb.co.in/calendar/ical/1.ics?s=x";
const dates = (roomId: string, start: string, end: string) => ({ roomId, start, end, reason: "phone" as const, note: "" });
const year = () => cal.listCalendar("2027-01-01", "2027-12-31");

describe("blocking dates by hand", () => {
  it("[sanity] TC-CHN-40 blocks and frees dates, and refuses nights already taken", async () => {
    const room = await makeRoom(t.sql);
    const id = await cal.createBlock(dates(room, "2027-02-01", "2027-02-03"), TODAY, ME);
    await createBooking({ checkIn: "2027-03-01", checkOut: "2027-03-02", rooms: [{ roomId: room, guests: 1 }], meals: [], guest }, NOW);
    await expect(cal.createBlock(dates(room, "2027-02-02", "2027-02-05"), TODAY, ME)).rejects.toThrow("already taken");
    await expect(cal.createBlock(dates(room, "2027-03-01", "2027-03-05"), TODAY, ME)).rejects.toThrow("already taken");
    await expect(cal.createBlock(dates(room, "2027-01-01", "2027-01-05"), TODAY, ME)).rejects.toThrow("from today");
    expect((await year()).map((x) => x.type)).toEqual(["manual", "booking"]);
    expect(JSON.stringify(await year())).not.toContain(guest.name);
    await cal.releaseBlock(id, ME);
    await expect(cal.releaseBlock(id, ME)).rejects.toThrow("already free");
    expect((await year()).map((x) => x.type)).toEqual(["booking"]);
  });
  it("TC-CHN-41 when several people block the same dates at once, one succeeds", async () => {
    const room = await makeRoom(t.sql);
    const all = await Promise.allSettled([1, 2, 3].map(() => cal.createBlock(dates(room, "2027-02-01", "2027-02-03"), TODAY, ME)));
    expect(all.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
  it("[sanity] TC-CHN-42 another Partner has its own calendar and cannot reach ours", async () => {
    const ours = await makeRoom(t.sql);
    const theirs = await withPartner(PARTNER_2, async () => {
      const id = await cal.addCalendarRoom("Garden room", ME);
      await cal.createBlock(dates(id, "2027-02-01", "2027-02-03"), TODAY, ME);
      return id;
    });
    expect(await withPartner(PARTNER_2, () => cal.listCalendarRooms())).toEqual([{ id: theirs, name: "Garden room", active: false }]);
    await expect(withPartner(PARTNER_2, () => cal.createBlock(dates(ours, "2027-02-01", "2027-02-03"), TODAY, ME))).rejects.toThrow("no longer exists");
    await expect(withPartner(PARTNER_2, () => cal.addConnection(ours, "airbnb", ME))).rejects.toThrow("no longer exists");
    expect(await year()).toEqual([]);
    expect((await listActiveRooms()).map((r) => r.id)).toEqual([ours]);
  });
});

describe("linking a portal", () => {
  it("TC-CHN-43 one link per room and portal, and only that portal's own address", async () => {
    const [a, b] = [await makeRoom(t.sql), await makeRoom(t.sql)];
    const id = await cal.addConnection(a, "airbnb", ME);
    await expect(cal.addConnection(a, "airbnb", ME)).rejects.toThrow("already linked to Airbnb");
    await expect(cal.setImportUrl(id, "https://evil.test/x.ics", ME)).rejects.toThrow("not a calendar link from Airbnb");
    await cal.setImportUrl(id, AIRBNB, ME);
    const second = await cal.addConnection(b, "airbnb", ME);
    await expect(cal.setImportUrl(second, AIRBNB, ME)).rejects.toThrow("Another room");
    expect(JSON.stringify(await t.sql`select detail from admin_audit_log`)).not.toContain("airbnb.co.in");
  });
  it.each([[true, 0], [false, 1]])("TC-CHN-44 disconnecting (free the dates: %s) leaves %i blocked", async (free, left) => {
    const room = await makeRoom(t.sql);
    const id = await cal.addConnection(room, "airbnb", ME);
    await t.sql`insert into room_blocks (partner_id, room_id, source, stay, reason, connection_id, external_uid)
                select partner_id, room_id, 'portal', '[2027-02-01,2027-02-03)', 'portal', id, 'u' from calendar_connections`;
    await cal.removeConnection(id, free, ME);
    expect(await cal.listConnections()).toEqual([]);
    expect((await year()).filter((x) => x.type === "manual")).toHaveLength(left);
  });
  it("[sanity] TC-CHN-45 of two equal rooms, the one that is not on a portal is sold first", async () => {
    const [a, b] = [await makeRoom(t.sql), await makeRoom(t.sql)];
    await t.sql`update rooms set room_type = 'Standard', base_price = 100, max_occupancy = 2, sort_order = case when id = ${a} then 1 else 2 end`;
    expect(groupByType(await listActiveRooms())[0].roomIds).toEqual([a, b]);
    await cal.addConnection(a, "airbnb", ME);
    expect(groupByType(await listActiveRooms())[0].roomIds).toEqual([b, a]);
  });
});
```

## S5: Our links for portals, and the sync

### New file: `src/lib/server/platform-calendar-repo.ts`
```ts
import "server-only";
import { db } from "./db";
import type { Portal } from "@/lib/calendar/portals";
import type { ISODate } from "@/lib/dates";

/** Calendar work that is not tied to one signed-in Partner: a portal reading a feed, and the sync run over all Partners. */

const CLAIM_MS = 2 * 60_000;
const EVERY_MS = 10 * 60_000;

export interface DueConnection { id: string; partnerId: string; roomId: string; portal: Portal; importUrl: string }

/** Takes connections whose turn it is, longest waiting first. Two runs at once never get the same one. */
export async function claimDueConnections(limit: number, now: Date): Promise<DueConnection[]> {
  const rows = await db()<{ id: string; partner_id: string; room_id: string; portal: Portal; import_url: string }[]>`
    update calendar_connections set claimed_until = ${new Date(now.getTime() + CLAIM_MS)}, last_attempt_at = ${now}
    where id in (
      select id from calendar_connections
      where removed_at is null and import_url is not null
        and (claimed_until is null or claimed_until < ${now})
        and (last_attempt_at is null or last_attempt_at <= ${new Date(now.getTime() - EVERY_MS)})
      order by last_attempt_at nulls first, id limit ${limit} for update skip locked)
    returning id, partner_id, room_id, portal, import_url`;
  return rows.map((r) => ({ id: r.id, partnerId: r.partner_id, roomId: r.room_id, portal: r.portal, importUrl: r.import_url }));
}

/** Nothing is freed on a failure: what we knew stays blocked. */
export async function recordSyncFailure(id: string, message: string, now: Date): Promise<void> {
  await db()`update calendar_connections set failures = failures + 1, last_error = ${message.slice(0, 200)}, last_attempt_at = ${now}, claimed_until = null where id = ${id}`;
}

/** Every night a portal must close for this room, and a note that it asked. Null: no such link. */
export async function readExportFeed(token: string, now: Date): Promise<{ id: string; start: ISODate; end: ISODate }[] | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const sql = db();
  const [c] = await sql<{ id: string; room_id: string; partner_id: string }[]>`
    update calendar_connections set last_read_at = ${now} where export_token = ${token} and removed_at is null returning id, room_id, partner_id`;
  if (!c) return null;
  // Left out: unpaid holds (minutes long, portals read every few hours), this portal's own stays, and
  // `check` rows. Sending those back would keep a room closed after the stay is cancelled.
  return sql<{ id: string; start: ISODate; end: ISODate }[]>`
    select 'booking-' || b.id || '-' || left(br.room_id::text, 8) as id, lower(br.stay) as start, upper(br.stay) as end
    from booking_rooms br join bookings b on b.id = br.booking_id
    where br.partner_id = ${c.partner_id} and br.room_id = ${c.room_id} and br.blocks_inventory and b.status <> 'pending' and upper(br.stay) > (${now}::timestamptz)::date - 1
    union all
    select 'block-' || k.id, lower(k.stay), upper(k.stay) from room_blocks k
    where k.partner_id = ${c.partner_id} and k.room_id = ${c.room_id} and k.released_at is null and k.kind = 'stay'
      and k.connection_id is distinct from ${c.id} and upper(k.stay) > (${now}::timestamptz)::date - 1
    order by 2, 1`;
}
```

### New file: `src/lib/server/calendar-fetch.ts`
```ts
import "server-only";
import { CalendarFeedError } from "@/lib/calendar/ical";
import { portalLink, type Portal } from "@/lib/calendar/portals";

/** Downloads one portal calendar. Tests pass a fake instead. */
export type CalendarFetcher = (portal: Portal, url: string) => Promise<string>;

const MAX_BYTES = 2_000_000;
const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;

/** Only ever contacts the portal's own hosts, also after a redirect. Errors never contain the link: it is a secret. */
export const fetchCalendar: CalendarFetcher = async (portal, link) => {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let url = portalLink(portal, link);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!url) throw new CalendarFeedError("The link leads somewhere that is not the portal");
    const res = await fetch(url, { redirect: "manual", signal, cache: "no-store", headers: { accept: "text/calendar", "user-agent": "calendar-sync/1.0" } })
      .catch((err: Error) => { throw new CalendarFeedError(err.name === "TimeoutError" ? "The portal took too long to answer" : "Could not reach the portal"); });
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get("location");
      await res.body?.cancel();
      url = next && URL.canParse(next, url) ? portalLink(portal, new URL(next, url).href) : null;
      continue;
    }
    if (!res.ok || !res.body) { await res.body?.cancel(); throw new CalendarFeedError(`The portal answered ${res.status}`); }
    const chunks: Uint8Array[] = [];
    let size = 0;
    const reader = res.body.getReader();
    try {
      for (let r = await reader.read(); !r.done; r = await reader.read()) {
        size += r.value.byteLength;
        if (size > MAX_BYTES) { await reader.cancel(); throw new CalendarFeedError("The calendar file is too large"); }
        chunks.push(r.value);
      }
    } catch (err) {
      throw err instanceof CalendarFeedError ? err : new CalendarFeedError("The download stopped halfway");
    }
    return Buffer.concat(chunks).toString("utf8");
  }
  throw new CalendarFeedError("Too many redirects");
};
```

### New file: `src/lib/server/calendar-sync.ts`
```ts
import "server-only";
import { begin, currentPartnerId, partnerSql, withPartner } from "./db";
import { fetchCalendar, type CalendarFetcher } from "./calendar-fetch";
import { claimDueConnections, recordSyncFailure, type DueConnection } from "./platform-calendar-repo";
import { CalendarFeedError, parseCalendar } from "@/lib/calendar/ical";
import { guestStays, PORTAL_RULES, type Portal } from "@/lib/calendar/portals";
import { reconcile, type BlockKind, type FeedStay } from "@/lib/calendar/reconcile";
import { getSettings } from "./settings-repo";
import { eachDate, todayInTz, type ISODate } from "@/lib/dates";

const PARALLEL = 4;
/** Below Cloud Run's 60 s request limit, with time for the downloads already started. */
const STOP_STARTING_AFTER_MS = 35_000;

/** Reads every calendar that is due, for all Partners. One failing calendar never stops the others. */
export async function syncCalendars(fetcher: CalendarFetcher = fetchCalendar, now: Date = new Date()): Promise<{ synced: number; failed: number }> {
  const started = Date.now();
  const result = { synced: 0, failed: 0 };
  const worker = async () => {
    while (Date.now() - started < STOP_STARTING_AFTER_MS) {
      const [due] = await claimDueConnections(1, now);
      if (!due) return;
      if (await syncOne(due, fetcher, now)) result.synced++; else result.failed++;
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return result;
}

export async function syncOne(c: DueConnection, fetcher: CalendarFetcher, now: Date): Promise<boolean> {
  try {
    const text = await fetcher(c.portal, c.importUrl); // no transaction is open here
    await withPartner(c.partnerId, async () => {
      const tz = (await getSettings()).property.timezone;
      await applyFeed(c, guestStays(c.portal, parseCalendar(text, tz)), todayInTz(tz, now), now);
    });
    return true;
  } catch (err) {
    const known = err instanceof CalendarFeedError;
    if (!known) console.error("[calendar sync]", c.id, (err as { code?: string }).code ?? "", (err as Error).message);
    await recordSyncFailure(c.id, known ? err.message : "Something went wrong on our side", now);
    return false;
  }
}

async function applyFeed(c: { id: string; roomId: string; portal: Portal }, feed: FeedStay[], today: ISODate, now: Date): Promise<void> {
  await begin(async (tx) => {
    await tx`select lock_room_calendar(${c.roomId})`;
    const [live] = await tx<{ id: string }[]>`select id from calendar_connections where id = ${c.id} and removed_at is null for update`;
    if (!live) return; // disconnected while we were downloading
    const held = await tx<{ id: string; uid: string; start: ISODate; end: ISODate; kind: BlockKind; missing: number }[]>`
      select id, external_uid as uid, lower(stay) as start, upper(stay) as end, kind, missing
      from room_blocks where connection_id = ${c.id} and released_at is null and upper(stay) > ${today}::date`;
    const taken = await tx<{ start: ISODate; end: ISODate }[]>`
      select lower(stay) as start, upper(stay) as end from booking_rooms
       where room_id = ${c.roomId} and blocks_inventory and upper(stay) > ${today}::date
      union all
      select lower(stay), upper(stay) from room_blocks
       where room_id = ${c.roomId} and released_at is null and kind = 'stay' and connection_id is distinct from ${c.id} and upper(stay) > ${today}::date`;
    const ch = reconcile([...held], feed, {
      today, ambiguous: PORTAL_RULES[c.portal].isReservation === null,
      takenElsewhere: new Set(taken.flatMap((s) => eachDate(s.start, s.end))),
    });
    if (ch.release.length) await tx`update room_blocks set released_at = ${now} where id in ${tx(ch.release)}`;
    if (ch.missed.length) await tx`update room_blocks set missing = missing + 1 where id in ${tx(ch.missed)}`;
    // Two steps, because two stays may have swapped uids.
    if (ch.change.length) await tx`update room_blocks set external_uid = 'moving:' || id where id in ${tx(ch.change.map((x) => x.id))}`;
    for (const x of ch.change) {
      await tx`update room_blocks set external_uid = ${x.uid}, stay = daterange(${x.start}::date, ${x.end}::date, '[)'), kind = ${x.kind}, missing = 0 where id = ${x.id}`;
    }
    for (const a of ch.add) {
      await tx`insert into room_blocks (partner_id, room_id, source, stay, kind, reason, connection_id, external_uid)
               values (${currentPartnerId()}, ${c.roomId}, 'portal', daterange(${a.start}::date, ${a.end}::date, '[)'), ${a.kind}, 'portal', ${c.id}, ${a.uid})`;
    }
    await tx`update calendar_connections set last_success_at = ${now}, failures = 0, last_error = null, claimed_until = null where id = ${c.id}`;
  });
}

export interface Clash { roomId: string; roomName: string; blockId: string; portal: Portal; otherKind: "booking" | "block"; otherId: string; from: ISODate; to: ISODate }

/** Nights sold twice, from today on. Worked out from the calendar each time, so it is gone once either side is. */
export async function listClashes(partnerId: string, today: ISODate): Promise<Clash[]> {
  return withPartner(partnerId, async () => {
    const rows = await partnerSql()<{ room_id: string; room_name: string; block_id: string; portal: Portal; other_kind: "booking" | "block"; other_id: string; from: ISODate; to: ISODate }[]>`
      select r.id as room_id, r.name as room_name, k.id as block_id, c.portal, o.other_kind, o.other_id,
             lower(k.stay * o.stay) as from, upper(k.stay * o.stay) as to
      from room_blocks k
      join calendar_connections c on c.id = k.connection_id
      join rooms r on r.id = k.room_id
      join lateral (
        select 'booking' as other_kind, br.booking_id as other_id, br.stay from booking_rooms br
         where br.room_id = k.room_id and br.blocks_inventory and br.stay && k.stay
        union all
        select 'block', k2.id, k2.stay from room_blocks k2
         where k2.room_id = k.room_id and k2.released_at is null and k2.kind = 'stay' and k2.stay && k.stay
           and k2.connection_id is distinct from k.connection_id and (k2.source = 'manual' or k2.id > k.id)
      ) o on true
      where k.released_at is null and k.kind = 'stay' and upper(k.stay * o.stay) > ${today}::date
      order by 7, r.sort_order, r.name`;
    return rows.map((x) => ({ roomId: x.room_id, roomName: x.room_name, blockId: x.block_id, portal: x.portal, otherKind: x.other_kind, otherId: x.other_id, from: x.from, to: x.to }));
  });
}
```

### New file: `src/app/api/calendar/[file]/route.ts`
```ts
import { buildCalendar } from "@/lib/calendar/ical";
import { readExportFeed } from "@/lib/server/platform-calendar-repo";

export const dynamic = "force-dynamic";

/** GET /api/calendar/<token>.ics: the nights a travel portal must close for one room. The token is the only key. */
export async function GET(_req: Request, { params }: { params: { file: string } }) {
  const now = new Date();
  const token = /^(.+)\.ics$/.exec(params.file)?.[1];
  const stays = token ? await readExportFeed(token, now) : null;
  if (!stays) return new Response("Not found", { status: 404 });
  return new Response(buildCalendar(stays, now), {
    headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" },
  });
}
```

### New file: `src/app/api/cron/calendars/route.ts`
```ts
import { NextResponse, type NextRequest } from "next/server";
import { syncCalendars } from "@/lib/server/calendar-sync";
import { authorizeCron } from "@/lib/server/cron";

export const dynamic = "force-dynamic";

/** Every 15 minutes: read the portal calendars that are due, for all Partners. */
export async function GET(req: NextRequest) {
  const denied = authorizeCron(req);
  if (denied) return denied;
  return NextResponse.json(await syncCalendars());
}
```

### New file: `src/lib/server/calendar-fetch.test.ts`
```ts
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchCalendar } from "./calendar-fetch";

vi.mock("server-only", () => ({}));

const LINK = "https://www.airbnb.com/calendar/ical/1.ics?s=secret";
const answer = (...res: Response[]) => { const f = vi.fn(); res.forEach((r) => f.mockResolvedValueOnce(r)); vi.stubGlobal("fetch", f); return f; };
const redirect = (to: string) => new Response(null, { status: 302, headers: { location: to } });
afterEach(() => vi.unstubAllGlobals());

describe("fetchCalendar", () => {
  it("TC-CHN-16 returns the text, and follows a redirect inside the portal", async () => {
    const f = answer(redirect("https://www.airbnb.co.in/x.ics"), new Response("BEGIN"));
    expect(await fetchCalendar("airbnb", LINK)).toBe("BEGIN");
    expect(String(f.mock.calls[1][0])).toBe("https://www.airbnb.co.in/x.ics");
  });
  it.each(["https://evil.test/", "http://www.airbnb.com/x", "http://169.254.169.254/computeMetadata/v1/", "https://ical.booking.com/v1/export"])(
    "TC-CHN-17 never follows a redirect to %s", async (to) => {
      const f = answer(redirect(to));
      await expect(fetchCalendar("airbnb", LINK)).rejects.toThrow("not the portal");
      expect(f).toHaveBeenCalledTimes(1);
    });
  it("TC-CHN-18 refuses an endless redirect, an error answer and a huge file", async () => {
    answer(...Array.from({ length: 5 }, () => redirect(LINK)));
    await expect(fetchCalendar("airbnb", LINK)).rejects.toThrow("Too many redirects");
    answer(new Response("gone", { status: 410 }));
    await expect(fetchCalendar("airbnb", LINK)).rejects.toThrow("410");
    answer(new Response("x".repeat(2_000_001)));
    await expect(fetchCalendar("airbnb", LINK)).rejects.toThrow("too large");
  });
  it("TC-CHN-19 an error never shows the link", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error(`connect failed ${LINK}`)));
    await expect(fetchCalendar("airbnb", LINK)).rejects.toThrow(/^Could not reach the portal$/);
  });
});
```

### New file: `src/lib/server/calendar-sync.int.test.ts`
```ts
import { describe, expect, it } from "vitest";
import { setupTestDb } from "@/test/integration/harness";
import { guest, makeRoom, NOW, PARTNER_1 } from "@/test/integration/factories";
import { CalendarFeedError } from "@/lib/calendar/ical";
import type { Portal } from "@/lib/calendar/portals";
import { applyStaffAction } from "./admin-bookings";
import { createBooking } from "./bookings";
import { answerCheck, listCalendar } from "./calendar-repo";
import { listClashes, syncCalendars } from "./calendar-sync";
import { readExportFeed } from "./platform-calendar-repo";

const t = setupTestDb();
const TODAY = "2027-01-10";
const PARTNER_2 = "00000000-0000-4000-8000-000000000002";
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const token = (letter: string) => letter.repeat(43);

interface Event { uid: string; start: string; end: string; summary?: string }
const feed = (...events: Event[]) => ["BEGIN:VCALENDAR", ...events.flatMap((e) => [
  "BEGIN:VEVENT", `UID:${e.uid}`, `DTSTART;VALUE=DATE:${e.start.replaceAll("-", "")}`, `DTEND;VALUE=DATE:${e.end.replaceAll("-", "")}`,
  `SUMMARY:${e.summary ?? "Reserved"}`, "END:VEVENT"]), "END:VCALENDAR"].join("\r\n");
const STAY = { uid: "r1", start: "2027-02-10", end: "2027-02-12" };

const connect = (room: string, portal: Portal, letter: string, partner = PARTNER_1) => t.sql`
  insert into calendar_connections (partner_id, room_id, portal, export_token, import_url, created_by)
  values (${partner}, ${room}, ${portal}, ${token(letter)}, ${`https://${portal}/${letter}`}, 'test')`;
const book = (room: string, checkIn: string, checkOut: string) =>
  createBooking({ checkIn, checkOut, rooms: [{ roomId: room, guests: 2 }], meals: [], guest }, NOW);
const blocks = () => t.sql<{ kind: string; active: boolean; missing: number; start: string }[]>`
  select kind, released_at is null as active, missing, lower(stay) as start from room_blocks order by lower(stay)`;

describe("reading portal calendars", () => {
  it("[sanity] TC-CHN-50 a portal's stay blocks the site and reaches the other portals, not its own", async () => {
    const room = await makeRoom(t.sql);
    await connect(room, "airbnb", "a");
    await connect(room, "agoda", "b");
    const fetcher = async (p: Portal) => p === "airbnb" ? feed(STAY, { uid: "x", start: "2027-06-01", end: "2027-06-05", summary: "Airbnb (Not available)" }) : feed();
    expect(await syncCalendars(fetcher, NOW)).toEqual({ synced: 2, failed: 0 });
    expect(await syncCalendars(fetcher, later(1))).toEqual({ synced: 0, failed: 0 }); // not due yet
    await expect(book(room, "2027-02-11", "2027-02-13")).rejects.toMatchObject({ code: "UNAVAILABLE" });
    expect(await readExportFeed(token("a"), NOW)).toEqual([]);
    expect(await readExportFeed(token("b"), NOW)).toMatchObject([{ start: STAY.start, end: STAY.end }]);
    expect(await readExportFeed(token("z"), NOW)).toBeNull();
  });
  it("[sanity] TC-CHN-51 a failed download frees nothing; a cancelled stay is freed after two good ones", async () => {
    const room = await makeRoom(t.sql);
    await connect(room, "airbnb", "a");
    await syncCalendars(async () => feed(STAY), NOW);
    const broken: (() => Promise<string>)[] = [async () => { throw new CalendarFeedError("The portal answered 500"); }, async () => "<html>Sign in</html>", async () => ""];
    for (const [i, fetcher] of broken.entries()) expect(await syncCalendars(fetcher, later(20 * (i + 1)))).toEqual({ synced: 0, failed: 1 });
    expect(await blocks()).toMatchObject([{ active: true, missing: 0 }]);
    expect((await t.sql`select failures, last_error from calendar_connections`)[0]).toEqual({ failures: 3, last_error: "Not a complete calendar file" });
    await syncCalendars(async () => feed(), later(80));
    expect(await blocks()).toMatchObject([{ active: true, missing: 1 }]);
    await syncCalendars(async () => feed(), later(100));
    expect(await blocks()).toMatchObject([{ active: false }]);
    await book(room, "2027-02-11", "2027-02-13");
  });
  it("[sanity] TC-CHN-52 no loop: portals that repeat our dates let go once our booking is cancelled", async () => {
    const room = await makeRoom(t.sql);
    await connect(room, "booking_com", "a");
    await connect(room, "agoda", "b");
    await book(room, "2027-02-10", "2027-02-12");
    let minutes = 0, n = 0;
    // The worst case: each portal sends back everything our link just told it, with new ids and no hint.
    const round = async () => {
      minutes += 20;
      const seen = {} as Record<Portal, string>;
      for (const [portal, letter] of [["booking_com", "a"], ["agoda", "b"]] as const) {
        const told = (await readExportFeed(token(letter), later(minutes)))!;
        seen[portal] = feed(...told.map((s) => ({ uid: `${n++}@${portal}`, start: s.start, end: s.end, summary: "CLOSED - Not available" })));
      }
      await syncCalendars(async (p) => seen[p], later(minutes));
    };
    await round(); await round();
    expect((await blocks()).map((b) => b.kind)).toEqual(["check", "check"]);
    expect(await listClashes(PARTNER_1, TODAY)).toEqual([]);
    const [b] = await t.sql<{ id: string }[]>`select id from bookings`;
    await applyStaffAction(b.id, "cancel", "staff@example.com", NOW);
    await round(); await round(); await round();
    expect((await blocks()).filter((x) => x.active)).toEqual([]);
    await book(room, "2027-02-10", "2027-02-12");
  });
  it("[sanity] TC-CHN-53 a room sold twice is listed once, with the nights that clash", async () => {
    const room = await makeRoom(t.sql, { name: "Room 3" });
    await connect(room, "airbnb", "a");
    await book(room, "2027-02-11", "2027-02-14");
    await syncCalendars(async () => feed(STAY, { uid: "r2", start: "2027-02-09", end: "2027-02-11" }), NOW); // the portal's own overlap is not a clash
    expect(await listClashes(PARTNER_1, TODAY)).toMatchObject([{ roomName: "Room 3", portal: "airbnb", otherKind: "booking", from: "2027-02-11", to: "2027-02-12" }]);
  });
  it("TC-CHN-54 'only a repeat' stays answered on the next read", async () => {
    const room = await makeRoom(t.sql);
    await connect(room, "booking_com", "a");
    await book(room, STAY.start, STAY.end);
    await syncCalendars(async () => feed({ ...STAY, summary: "CLOSED - Not available" }), NOW);
    const check = (await listCalendar("2027-01-01", "2027-12-31")).find((e) => e.kind === "check")!;
    await answerCheck(check.id, false, "owner@example.com");
    await syncCalendars(async () => feed({ ...STAY, summary: "CLOSED - Not available" }), later(20));
    expect((await blocks()).map((b) => b.kind)).toEqual(["ignored"]);
  });
  it("TC-CHN-55 two runs at once read each calendar once, and Partners stay apart", async () => {
    const room = await makeRoom(t.sql);
    const [other] = await t.sql<{ id: string }[]>`
      insert into rooms (partner_id, name, slug, max_occupancy, base_price, active) values (${PARTNER_2}, 'Garden room', 'garden', 2, 0, false) returning id`;
    await connect(room, "airbnb", "a");
    await connect(other.id, "airbnb", "b", PARTNER_2);
    let reads = 0;
    const fetcher = async () => { reads++; await new Promise((r) => setTimeout(r, 30)); return feed(STAY); };
    await Promise.all([syncCalendars(fetcher, NOW), syncCalendars(fetcher, NOW)]);
    expect(reads).toBe(2);
    expect((await t.sql`select partner_id, room_id from room_blocks order by 1`).map((r) => [r.partner_id, r.room_id])).toEqual([[PARTNER_1, room], [PARTNER_2, other.id]]);
  });
  it("TC-CHN-56 two stays may swap ids", async () => {
    await connect(await makeRoom(t.sql), "airbnb", "a");
    const second = { uid: "r2", start: "2027-03-10", end: "2027-03-12" };
    await syncCalendars(async () => feed(STAY, second), NOW);
    await syncCalendars(async () => feed({ ...STAY, uid: "r2" }, { ...second, uid: "r1" }), later(20));
    expect((await blocks()).map((b) => [b.start, b.active])).toEqual([[STAY.start, true], [second.start, true]]);
  });
});
```

### New file: `e2e/calendar.spec.ts`
```ts
import { expect, test } from "@playwright/test";
import { E2E_CRON_SECRET } from "./fixtures.mjs";
import { isoDaysFromToday, withDb } from "./support";

test("TC-E2E-72 a portal's address for a room shows taken nights and nothing about the guest @sanity", async ({ request }) => {
  const token = "e".repeat(43);
  const room = await withDb(async (sql) => {
    const [r] = await sql`select id, partner_id from rooms where active order by sort_order limit 1`;
    await sql`insert into calendar_connections (partner_id, room_id, portal, export_token, created_by) values (${r.partner_id}, ${r.id}, 'airbnb', ${token}, 'e2e')`;
    return r.id as string;
  });
  const [checkIn, checkOut] = [isoDaysFromToday(200), isoDaysFromToday(202)];
  const made = await request.post("/api/bookings", { data: { checkIn, checkOut, rooms: [{ roomId: room, guests: 1 }], meals: [], guest: { name: "Asha Secret", phone: "+919876543210", email: "asha@e2e.test" } } });
  expect(made.status(), await made.text()).toBe(201);
  const res = await request.get(`/api/calendar/${token}.ics`);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/calendar");
  const text = await res.text();
  expect(text).toContain(`DTSTART;VALUE=DATE:${checkIn.replaceAll("-", "")}`);
  expect(text).not.toMatch(/Asha|9876543210|asha@/);
  expect((await request.get(`/api/calendar/${"x".repeat(43)}.ics`)).status()).toBe(404);
  expect((await request.get(`/api/calendar/${token}`)).status()).toBe(404);
  expect((await request.get("/api/cron/calendars")).status()).toBe(401);
  // No link has been pasted, so the run has nothing to read and contacts nobody.
  const run = await request.get("/api/cron/calendars", { headers: { authorization: `Bearer ${E2E_CRON_SECRET}` } });
  expect(await run.json()).toEqual({ synced: 0, failed: 0 });
});
```
