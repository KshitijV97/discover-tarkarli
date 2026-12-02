import "server-only";
import { begin, currentPartnerId, partnerSql, scoped } from "./db";
import { getSettings } from "./settings-repo";
import { BookingError, getBookingById, updateBookingMeals, type BookingDetail } from "./bookings";
import { notify } from "./notify";
import { listAudit, writeAudit, type AuditEntry } from "./audit-repo";
import {
  NEXT_STATUS, carryOverMeals, paidFlags, paymentSummary, staffActions, validateManualPayment, validateStayChange,
  type BookingStatus, type LedgerEntry, type ManualMethod, type PaymentSummary, type StaffAction,
} from "@/lib/admin/booking-ops";
import { todayInTz } from "@/lib/dates";
import { planMeals, type MealSelection } from "@/lib/booking/meals";
import { computeQuote, roomGstRate, type RoomPriceInput } from "@/lib/booking/pricing";
import { validateAllocation } from "@/lib/booking/rules";
import { formatINR, paiseToRupeesString, rupeesToPaise, type Paise } from "@/lib/money";

export interface PaymentRow {
  id: string;
  kind: string;
  provider: string;
  method: string | null;
  amount: Paise;
  status: LedgerEntry["status"];
  note: string | null;
  recordedBy: string | null;
  paidAt: Date | null;
  createdAt: Date;
}

export interface NotificationRow {
  id: string;
  event: string;
  audience: string;
  channel: string;
  recipient: string;
  status: string;
  attempts: number;
  lastError: string | null;
  createdAt: Date;
}

export interface AdminBooking {
  booking: BookingDetail;
  notes: string | null;
  payments: PaymentRow[];
  summary: PaymentSummary;
  notifications: NotificationRow[];
  audit: AuditEntry[];
  today: string;
}

async function loadLedger(bookingId: string): Promise<PaymentRow[]> {
  const rows = await partnerSql()<{
    id: string; kind: string; provider: string; method: string | null; amount: string; status: LedgerEntry["status"];
    raw: { note?: string; recordedBy?: string } | null; paid_at: Date | null; created_at: Date;
  }[]>`select id, kind, provider, method, amount, status, raw, paid_at, created_at
       from payments where booking_id = ${bookingId} order by created_at`;
  return rows.map((r) => ({
    id: r.id, kind: r.kind, provider: r.provider, method: r.method, amount: rupeesToPaise(r.amount), status: r.status,
    note: r.provider === "manual" ? r.raw?.note ?? null : null, recordedBy: r.provider === "manual" ? r.raw?.recordedBy ?? null : null,
    paidAt: r.paid_at, createdAt: r.created_at,
  }));
}

export const getAdminBooking = scoped(async function getAdminBooking(id: string): Promise<AdminBooking | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const booking = await getBookingById(id);
  if (!booking) return null;
  const [settings, payments, [n], notifications, audit] = await Promise.all([
    getSettings(),
    loadLedger(id),
    partnerSql()<{ notes: string | null }[]>`select notes from bookings where id = ${id}`,
    partnerSql()<{ id: string; event: string; audience: string; channel: string; recipient: string; status: string; attempts: number; last_error: string | null; created_at: Date }[]>`
      select id, event, audience, channel, recipient, status, attempts, last_error, created_at
      from notifications where booking_id = ${id} order by created_at desc limit 50`,
    listAudit({ entity: "booking", entityId: id, limit: 50 }),
  ]);
  return {
    booking, notes: n?.notes ?? null, payments, summary: paymentSummary(booking.stored.total, payments),
    notifications: notifications.map((r) => ({
      id: r.id, event: r.event, audience: r.audience, channel: r.channel, recipient: r.recipient, status: r.status,
      attempts: r.attempts, lastError: r.last_error, createdAt: r.created_at,
    })),
    audit, today: todayInTz(settings.property.timezone),
  };
});

/** Check in, check out or cancel. Rules live in lib/admin/booking-ops.ts; this enforces them under a row lock. */
export const applyStaffAction = scoped(async function applyStaffAction(id: string, action: StaffAction, actorEmail: string, now: Date = new Date()): Promise<void> {
  const settings = await getSettings();
  const today = todayInTz(settings.property.timezone, now);
  const result = await begin(async (tx) => {
    const [b] = await tx<{ status: BookingStatus; check_in: string; check_out: string; deposit_paid: boolean }[]>`
      select status, check_in, check_out, deposit_paid from bookings where id = ${id} for update`;
    if (!b) throw new BookingError("NOT_FOUND", "Booking not found.");
    const option = staffActions({ status: b.status, checkIn: b.check_in, checkOut: b.check_out }, today).find((o) => o.action === action)!;
    if (!option.allowed) throw new BookingError("LOCKED", option.reason ?? "Not allowed.");

    const next = NEXT_STATUS[action];
    const refundNote = action === "cancel" && b.deposit_paid
      ? "Cancelled after the deposit was paid: refund to be handled manually."
      : null;
    await tx`update bookings set status = ${next}, expires_at = null,
             notes = case when ${refundNote}::text is null then notes else coalesce(notes || E'\n', '') || ${refundNote} end
             where id = ${id}`;
    await writeAudit({ actorEmail, action: `booking.${action}`, entity: "booking", entityId: id, detail: { from: b.status, to: next } }, tx);
    return { next };
  });

  if (result.next === "cancelled") {
    const booking = await getBookingById(id);
    if (booking) await notify("booking.cancelled", { booking, dedupeKey: `booking.cancelled:${id}` });
  }
});

/** Records cash/UPI/card/bank payment taken at the property, and updates the paid flags. */
export const recordManualPayment = scoped(async function recordManualPayment(
  id: string,
  input: { amount: Paise; method: ManualMethod; note?: string },
  actorEmail: string,
): Promise<PaymentSummary> {
  const outcome = await begin(async (tx) => {
    const [b] = await tx<{ status: BookingStatus; total_amount: string; deposit_amount: string; deposit_paid: boolean }[]>`
      select status, total_amount, deposit_amount, deposit_paid from bookings where id = ${id} for update`;
    if (!b) throw new BookingError("NOT_FOUND", "Booking not found.");
    const ledger = await tx<{ amount: string; status: LedgerEntry["status"] }[]>`select amount, status from payments where booking_id = ${id}`;
    const before = paymentSummary(rupeesToPaise(b.total_amount), ledger.map((p) => ({ amount: rupeesToPaise(p.amount), status: p.status })));
    const error = validateManualPayment({ status: b.status }, before, input);
    if (error) throw new BookingError("INVALID", error);

    const kind = b.deposit_paid ? "balance" : "deposit";
    await tx`insert into payments (partner_id, booking_id, kind, provider, method, amount, currency, status, paid_at, raw)
             values (${currentPartnerId()}, ${id}, ${kind}, 'manual', ${input.method}, ${paiseToRupeesString(input.amount)}, 'INR', 'paid', now(),
                     ${tx.json({ note: input.note?.slice(0, 500) || null, recordedBy: actorEmail } as never)})`;
    const after = { ...before, paid: before.paid + input.amount, balance: before.balance - input.amount };
    const flags = paidFlags(after, rupeesToPaise(b.deposit_amount));
    await tx`update bookings set
               deposit_paid = ${flags.depositPaid}, deposit_paid_at = case when ${flags.depositPaid} and not deposit_paid then now() else deposit_paid_at end,
               balance_paid = ${flags.fullyPaid}, balance_paid_at = case when ${flags.fullyPaid} and not balance_paid then now() else balance_paid_at end,
               status = case when status = 'pending' and ${flags.depositPaid} then 'confirmed'::booking_status else status end,
               expires_at = case when ${flags.depositPaid} then null else expires_at end
             where id = ${id}`;
    await writeAudit({
      actorEmail, action: "payment.manual", entity: "booking", entityId: id,
      detail: { amount: formatINR(input.amount), method: input.method, kind },
    }, tx);
    return { after, fullyPaid: flags.fullyPaid, confirmedNow: b.status === "pending" && flags.depositPaid };
  });

  const booking = await getBookingById(id);
  if (booking) {
    if (outcome.confirmedNow) await notify("booking.confirmed", { booking, dedupeKey: `booking.confirmed:${id}` });
    if (outcome.fullyPaid) await notify("booking.fully_paid", { booking, dedupeKey: `booking.fully_paid:${id}` });
  }
  return outcome.after;
});

export const saveBookingNotes = scoped(async function saveBookingNotes(id: string, notes: string, actorEmail: string): Promise<void> {
  await begin(async (tx) => {
    const [row] = await tx<{ id: string }[]>`update bookings set notes = ${notes.trim().slice(0, 4000) || null} where id = ${id} returning id`;
    if (!row) throw new BookingError("NOT_FOUND", "Booking not found.");
    await writeAudit({ actorEmail, action: "booking.notes", entity: "booking", entityId: id }, tx);
  });
});

// ---------------------------------------------------------------------------
// Change dates, rooms and guests
// ---------------------------------------------------------------------------
export interface StayChange { checkIn: string; checkOut: string; rooms: { roomId: string; guests: number }[] }

/**
 * Moves a booking to new dates and/or rooms. Rooms the booking already had keep
 * their snapshot price; added rooms use today's price. Paid meals carry over where
 * the slot still exists. The deposit stays fixed once paid. The exclusion constraint
 * still guards against double-booking (23P01 → UNAVAILABLE).
 */
export const changeBookingStay = scoped(async function changeBookingStay(id: string, change: StayChange, actorEmail: string, now: Date = new Date()): Promise<BookingDetail> {
  const settings = await getSettings();
  const today = todayInTz(settings.property.timezone, now);
  const current = await getBookingById(id);
  if (!current) throw new BookingError("NOT_FOUND", "Booking not found.");

  const stayError = validateStayChange({ status: current.status, checkIn: current.checkIn }, change, today, settings);
  if (stayError) throw new BookingError("INVALID", stayError);

  // Kept rooms may since have been hidden; added rooms must be bookable.
  const ids = change.rooms.map((r) => r.roomId).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  const rows = ids.length
    ? await partnerSql()<{ id: string; name: string; max_occupancy: number; base_price: string; active: boolean }[]>`
        select id, name, max_occupancy, base_price, active from rooms where id in ${partnerSql()(ids)}`
    : [];
  const keptIds = new Set(current.rooms.map((r) => r.roomId));
  const usable = rows.filter((r) => r.active || keptIds.has(r.id)).map((r) => ({ id: r.id, name: r.name, maxOccupancy: r.max_occupancy }));
  const allocError = validateAllocation(change.rooms, usable);
  if (allocError) throw new BookingError("INVALID", allocError);

  const roomInputs: RoomPriceInput[] = change.rooms.map((a) => {
    const kept = current.rooms.find((r) => r.roomId === a.roomId);
    if (kept) return { ...kept, guests: a.guests };
    const r = rows.find((x) => x.id === a.roomId)!;
    const price = rupeesToPaise(r.base_price);
    return { roomId: r.id, name: r.name, guests: a.guests, pricePerNight: price, gstRate: roomGstRate(price, settings) };
  });
  const numGuests = roomInputs.reduce((s, r) => s + r.guests, 0);
  const plan = planMeals({
    checkIn: change.checkIn, checkOut: change.checkOut, numGuests, settings, now, enforceCutoff: false,
    existing: current.meals, selections: carryOverMeals(current.meals, { checkIn: change.checkIn, checkOut: change.checkOut, numGuests }, settings),
  });
  if (plan.errors.length) throw new BookingError("INVALID", plan.errors[0], plan.errors);
  const quote = computeQuote({ checkIn: change.checkIn, checkOut: change.checkOut, rooms: roomInputs, meals: plan.lines, settings });

  try {
    await begin(async (tx) => {
      const [b] = await tx<{ status: BookingStatus; deposit_paid: boolean; deposit_amount: string }[]>`
        select status, deposit_paid, deposit_amount from bookings where id = ${id} for update`;
      if (!b || b.status !== current.status) throw new BookingError("LOCKED", "This booking changed while you were editing. Reload and try again.");
      const deposit = b.deposit_paid ? rupeesToPaise(b.deposit_amount) : quote.deposit;

      // Remove old room rows first so the new ones only compete with other bookings.
      await tx`delete from booking_rooms where booking_id = ${id}`;
      await tx`update bookings set check_in = ${change.checkIn}, check_out = ${change.checkOut}, num_guests = ${numGuests},
                 subtotal_amount = ${paiseToRupeesString(quote.subtotal)}, tax_amount = ${paiseToRupeesString(quote.tax)},
                 total_amount = ${paiseToRupeesString(quote.total)}, deposit_amount = ${paiseToRupeesString(deposit)}
               where id = ${id}`;
      await tx`insert into booking_rooms ${tx(roomInputs.map((r) => ({
        booking_id: id, room_id: r.roomId, guests: r.guests, price_per_night: paiseToRupeesString(r.pricePerNight), gst_rate: r.gstRate,
        stay: `[${change.checkIn},${change.checkOut})`,
      })))}`;
      await tx`delete from booking_meals where booking_id = ${id}`;
      if (plan.lines.length) {
        await tx`insert into booking_meals ${tx(plan.lines.map((m) => ({
          partner_id: currentPartnerId(), booking_id: id, date: m.date, meal_type: m.mealType, quantity: m.quantity,
          price_at_booking: paiseToRupeesString(m.unitPrice), gst_rate: m.gstRate, included_free: m.includedFree,
        })))}`;
      }
      // Fully paid can stop being true when the stay gets longer.
      await tx`update bookings set balance_paid = coalesce((select sum(amount) from payments where booking_id = ${id} and status = 'paid'), 0) >= total_amount
               where id = ${id}`;
      await writeAudit({
        actorEmail, action: "booking.change", entity: "booking", entityId: id,
        detail: {
          from: { checkIn: current.checkIn, checkOut: current.checkOut, rooms: current.rooms.map((r) => `${r.name} ×${r.guests}`) },
          to: { checkIn: change.checkIn, checkOut: change.checkOut, rooms: roomInputs.map((r) => `${r.name} ×${r.guests}`) },
          total: formatINR(quote.total),
        },
      }, tx);
    });
  } catch (err) {
    if ((err as { code?: string }).code === "23P01") {
      throw new BookingError("UNAVAILABLE", "One of those rooms is already booked for some of these nights. Pick other dates or rooms.");
    }
    throw err;
  }

  const updated = (await getBookingById(id))!;
  await notify("booking.updated", { booking: updated, dedupeKey: `booking.updated:${id}:${change.checkIn}:${change.checkOut}:${roomInputs.map((r) => `${r.roomId}x${r.guests}`).join(",")}` });
  return updated;
});

/** Staff meal edit: same as the guest's, but past the cutoff too. */
export const staffUpdateMeals = scoped(async function staffUpdateMeals(id: string, selections: MealSelection[], actorEmail: string): Promise<BookingDetail> {
  const detail = await updateBookingMeals({ id }, selections, { bypassCutoff: true });
  await writeAudit({ actorEmail, action: "booking.meals", entity: "booking", entityId: id, detail: { total: formatINR(detail.quote.total) } });
  return detail;
});
