"use client";

import { useT } from "@/components/i18n/LocaleProvider";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { privacy } from "@/content/privacy";
import { site } from "@/content/site";
import { AnimatedNumber } from "@/components/fx/AnimatedNumber";
import { addDays, diffDays, type ISODate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import type { AppSettings } from "@/lib/settings";
import { mealSlots, planMeals, slotKey } from "@/lib/booking/meals";
import { assignRooms, fitChoice, freeRooms, groupByType, type RoomTypeView, type TypeChoice, type TypedRoom } from "@/lib/booking/room-types";
import { chargesGst, computeQuote, roomGstRate, type RoomPriceInput } from "@/lib/booking/pricing";
import { normalizePhone, validateStay } from "@/lib/booking/rules";
import { DateRangeCalendar } from "./DateRangeCalendar";
import { RoomCard } from "./RoomCard";
import { MealPlanner, valuesToSelections, type MealValues } from "./MealPlanner";
import { PriceSummary } from "./PriceSummary";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";

const STEPS = ["Dates", "Rooms", "Meals", "Details"] as const;
type Step = 0 | 1 | 2 | 3;

interface Props {
  rooms: TypedRoom[];
  settings: AppSettings;
  today: ISODate;
  serverNow: string;
  initialCheckIn?: ISODate | null;
  initialCheckOut?: ISODate | null;
  /** True when the deposit is collected online (provider configured + enabled). */
  paymentsOnline: boolean;
  /** Signed-in user's details to prefill the form. */
  prefill?: { name: string; email: string } | null;
}

export function BookingFlow({ rooms, settings, today, serverNow, initialCheckIn = null, initialCheckOut = null, paymentsOnline, prefill }: Props) {
  const t = useT();
  const router = useRouter();
  const [step, setStep] = useState<Step>(initialCheckIn && initialCheckOut ? 1 : 0);
  const [checkIn, setCheckIn] = useState<ISODate | null>(initialCheckIn);
  const [checkOut, setCheckOut] = useState<ISODate | null>(initialCheckOut);
  const [freeByNight, setFreeByNight] = useState<Record<ISODate, number>>({});
  const [availableIds, setAvailableIds] = useState<Set<string> | null>(null);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Record<string, TypeChoice>>({}); // room type → rooms and guests
  const [mealValues, setMealValues] = useState<MealValues>({});
  const [guest, setGuest] = useState({ name: prefill?.name ?? "", phone: "", email: prefill?.email ?? "" });
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date(serverNow));
  const [availabilityVersion, setAvailabilityVersion] = useState(0); // bump to refetch

  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const types = useMemo(() => groupByType(rooms), [rooms]);
  const maxDate = addDays(today, settings.booking.maxAdvanceDays);
  const nights = checkIn && checkOut ? diffDays(checkIn, checkOut) : 0;

  // --- Calendar availability (sold-out nights) -------------------------------
  const loadCalendar = useCallback(async (from: ISODate, to: ISODate) => {
    const start = from < today ? today : from;
    if (start >= to) return;
    try {
      const res = await fetch(`/api/availability/calendar?from=${start}&to=${to}`);
      if (res.ok) {
        const data = (await res.json()) as { free: Record<ISODate, number> };
        setFreeByNight((prev) => ({ ...prev, ...data.free }));
      }
    } catch { /* non-critical: calendar just won't show sold-out nights */ }
  }, [today]);

  // --- Room availability for the chosen dates --------------------------------
  useEffect(() => {
    if (!checkIn || !checkOut) { setAvailableIds(null); return; }
    const ctrl = new AbortController();
    setAvailableIds(null);
    setAvailabilityError(null);
    fetch(`/api/availability?checkIn=${checkIn}&checkOut=${checkOut}`, { signal: ctrl.signal })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Couldn't load availability");
        const ids = new Set<string>(data.availableRoomIds);
        setAvailableIds(ids);
        // Keep only what is still free.
        setChosen((prev) => Object.fromEntries(types.flatMap((t) => {
          const fit = prev[t.id] && fitChoice(prev[t.id], t, freeRooms(t, ids).length);
          return fit ? [[t.id, fit]] : [];
        })));
      })
      .catch((e) => { if (e.name !== "AbortError") setAvailabilityError(e.message); });
    return () => ctrl.abort();
  }, [checkIn, checkOut, availabilityVersion, types]);

  // --- Derived booking state --------------------------------------------------
  // The guest chooses types; each booking line still needs a real, free room.
  const allocation = useMemo(
    () => types.flatMap((t) => (chosen[t.id] && availableIds ? assignRooms(t, chosen[t.id], availableIds).map((a) => ({ ...a, type: t })) : [])),
    [types, chosen, availableIds],
  );
  const numGuests = allocation.reduce((s, a) => s + a.guests, 0);

  const validMealSelections = useMemo(() => {
    if (!checkIn || !checkOut || numGuests === 0) return [];
    const valid = new Set(mealSlots(checkIn, checkOut, settings.meals.breakfastIncluded).map((s) => slotKey(s.date, s.mealType)));
    return valuesToSelections(mealValues)
      .filter((s) => valid.has(slotKey(s.date, s.mealType)))
      .map((s) => ({ ...s, quantity: Math.min(s.quantity, numGuests) }));
  }, [mealValues, checkIn, checkOut, numGuests, settings.meals.breakfastIncluded]);

  const quote = useMemo(() => {
    if (!checkIn || !checkOut) return null;
    const roomInputs: RoomPriceInput[] = allocation.map(({ roomId, guests, type }) => (
      { roomId, name: type.name, guests, pricePerNight: type.basePrice, gstRate: roomGstRate(type.basePrice, settings) }
    ));
    const meals = numGuests > 0
      ? planMeals({ checkIn, checkOut, numGuests, selections: validMealSelections, settings, now, enforceCutoff: false }).lines
      : [];
    return computeQuote({ checkIn, checkOut, rooms: roomInputs, meals, settings });
  }, [checkIn, checkOut, allocation, numGuests, validMealSelections, settings, now]);

  const stayError = checkIn && checkOut ? validateStay(checkIn, checkOut, settings, now) : null;
  const guestErrors = {
    name: guest.name.trim().length < 2 ? "Please enter your name" : undefined,
    phone: !normalizePhone(guest.phone) ? "Enter a valid mobile number" : undefined,
    email: !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guest.email.trim()) ? "Enter a valid email" : undefined,
  };
  const guestValid = !guestErrors.name && !guestErrors.phone && !guestErrors.email;

  const canContinue = [
    !!checkIn && !!checkOut && !stayError,
    allocation.length > 0,
    true,
    guestValid && !submitting,
  ][step];

  // --- Actions ----------------------------------------------------------------
  function onDatesChange(ci: ISODate | null, co: ISODate | null) {
    setCheckIn(ci);
    setCheckOut(co);
    setSubmitError(null);
  }

  function choose(type: RoomTypeView, choice: TypeChoice | null) {
    setChosen(({ [type.id]: _, ...rest }) => (choice ? { ...rest, [type.id]: choice } : rest));
  }

  async function submit() {
    setTouched(true);
    if (!guestValid || !checkIn || !checkOut) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          checkIn, checkOut,
          rooms: allocation.map(({ roomId, guests }) => ({ roomId, guests })),
          meals: validMealSelections.filter((s) => s.quantity > 0),
          guest,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error ?? "Booking failed");
        if (res.status === 409) { setStep(1); setAvailabilityVersion((v) => v + 1); }
        return;
      }
      router.push(`${data.manageUrl}?new=1${data.paymentRequired ? "&pay=1" : ""}`);
    } catch {
      setSubmitError("Network error — please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function goTo(s: Step) {
    setStep(s);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function next() {
    if (!canContinue) { if (step === 3) setTouched(true); return; }
    if (step === 3) void submit();
    else goTo(step === 1 ? 3 : ((step + 1) as Step)); // meals are an extra: a button of their own, not a step in the way
  }

  const hasMeals = validMealSelections.some((s) => s.quantity > 0);
  // Extras offered next to Continue once a room is chosen. Add future ones here.
  const extras = step === 1 && canContinue ? [{ id: "meals", label: hasMeals ? "Change meals" : "Add meals", onClick: () => goTo(2) }] : [];

  const nextLabel = ["Choose rooms", canContinue ? "Continue" : "Select a room to continue", "Continue", submitting ? "Booking…" : paymentsOnline ? "Continue to payment" : "Confirm booking"][step];

  const actions = (
    <div className="grid auto-cols-fr grid-flow-col gap-3">
      {extras.map((x) => (
        <Button key={x.id} variant="secondary" size="lg" onClick={x.onClick}>{t(x.label)}</Button>
      ))}
      <Button variant="accent" size="lg" onClick={next} disabled={!canContinue && step !== 3}>{t(nextLabel)}</Button>
    </div>
  );

  // --- Render -----------------------------------------------------------------
  return (
    <div className="container-page pb-40 pt-24 lg:pb-10">
      {/* Step indicator */}
      <ol className="no-scrollbar mb-6 flex items-center gap-2 overflow-x-auto text-sm">
        {STEPS.map((label, i) => {
          const reachable = i <= step || (i === step + 1 && canContinue);
          return (
            <li key={label} className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                disabled={!reachable || i > step}
                onClick={() => setStep(i as Step)}
                className={`relative flex items-center gap-2 rounded-pill px-3 py-1.5 font-medium transition-colors ${i === step ? "text-primary-foreground" : i < step ? "bg-primary-soft text-primary" : "text-muted"}`}
              >
                {i === step && <motion.span layoutId="step-pill" className="absolute inset-0 rounded-pill bg-primary" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
                <span className="relative tabular-nums">{i < step ? "✓" : i + 1}</span> <span className="relative">{t(label)}</span>
              </button>
              {i < STEPS.length - 1 && <span className="text-border">—</span>}
            </li>
          );
        })}
      </ol>

      <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
        <section aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
          <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
          {step === 0 && (
            <Card className="p-4 sm:p-6">
              <h1 className="mb-1 text-2xl font-semibold">{t("When are you coming?")}</h1>
              <p className="mb-5 text-sm text-muted">
                {t(`Check-in from ${settings.booking.checkInTime}, check-out by ${settings.booking.checkOutTime}.`)}
              </p>
              <DateRangeCalendar
                checkIn={checkIn}
                checkOut={checkOut}
                onChange={onDatesChange}
                minDate={today}
                maxDate={maxDate}
                freeByNight={freeByNight}
                onVisibleRangeChange={loadCalendar}
              />
              {stayError && <p className="mt-3 text-sm text-danger">{t(stayError)}</p>}
            </Card>
          )}

          {step === 1 && checkIn && checkOut && (
            <div className="space-y-4">
              <div>
                <h1 className="text-2xl font-semibold">{t("Choose your room")}</h1>
                <p className="text-sm text-muted">
                  {t.date(checkIn)} → {t.date(checkOut)} · {t.count(nights, "night", "nights")}. {t("Choose a room, then how many people are staying.")}
                </p>
              </div>
              {availabilityError && <p className="text-sm text-danger">{t(availabilityError)}</p>}
              {submitError && <p className="rounded-md bg-danger/10 p-3 text-sm text-danger">{t(submitError)}</p>}
              {availableIds && availableIds.size === 0 && (
                <p className="rounded-md bg-warning/10 p-3 text-sm">{t("All rooms are booked for these dates. Try different dates.")}</p>
              )}
              {types.map((type) => ({ type, free: availableIds ? freeRooms(type, availableIds).length : null }))
                .sort((a, b) => Number((b.free ?? 0) > 0) - Number((a.free ?? 0) > 0))
                .map(({ type, free }, i) => (
                  <motion.div key={type.id} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                    <RoomCard type={type} free={free} choice={chosen[type.id] ?? null} nights={nights} plusGst={chargesGst(settings)} onChange={(c) => choose(type, c)} />
                  </motion.div>
                ))}
            </div>
          )}

          {step === 2 && checkIn && checkOut && (
            <div className="space-y-4">
              <div>
                <h1 className="text-2xl font-semibold">{t("Plan your meals")}</h1>
                <p className="text-sm text-muted">{t(numGuests === 1 ? "Optional. Choose the meals you want. You can change this later." : `Optional. Choose how many of your ${numGuests} guests will eat each meal. You can change this later.`)}</p>
              </div>
              <MealPlanner
                checkIn={checkIn}
                checkOut={checkOut}
                numGuests={numGuests}
                settings={settings}
                values={mealValues}
                onChange={setMealValues}
                now={now}
              />
            </div>
          )}

          {step === 3 && (
            <Card className="space-y-4 p-4 sm:p-6">
              <div>
                <h1 className="text-2xl font-semibold">{t("Your details")}</h1>
                <p className="text-sm text-muted">{t("After you book, your booking page will open. Save its private link to view your booking and change meals.")}</p>
              </div>
              <Field label={t("Full name")} name="name" autoComplete="name" value={guest.name}
                onChange={(e) => setGuest({ ...guest, name: e.target.value })} error={touched && guestErrors.name ? t(guestErrors.name) : undefined} />
              <Field label={t("Mobile (WhatsApp)")} name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210"
                hint={t("Indian numbers can skip +91. Others, include the country code.")}
                value={guest.phone} onChange={(e) => setGuest({ ...guest, phone: e.target.value })} error={touched && guestErrors.phone ? t(guestErrors.phone) : undefined} />
              <Field label={t("Email")} name="email" type="email" inputMode="email" autoComplete="email" value={guest.email}
                onChange={(e) => setGuest({ ...guest, email: e.target.value })} error={touched && guestErrors.email ? t(guestErrors.email) : undefined} />
              {submitError && <p className="rounded-md bg-danger/10 p-3 text-sm text-danger">{t(submitError)}</p>}
              {quote && (
                <p className="text-xs text-muted">
                  {paymentsOnline
                    ? t(`Next, you'll pay a deposit of ${formatINR(quote.deposit)} securely via Razorpay. Your room is held for ${settings.booking.holdMinutes} minutes while you pay.`)
                    : t(`Our team will contact you to collect the deposit of ${formatINR(quote.deposit)}.`)}
                </p>
              )}
              {/* New tabs, so reading a policy does not lose the booking in progress. */}
              <div className="flex flex-wrap gap-x-6">
                {[site.policies, privacy].map((d) => (
                  <a key={d.path} href={d.path} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline">{t(d.title)}</a>
                ))}
              </div>
            </Card>
          )}

          </motion.div>
          </AnimatePresence>

          {step > 0 && (
            <div className="mt-6 hidden lg:block">
              <Button variant="ghost" onClick={() => goTo((step - 1) as Step)}>← Back</Button>
            </div>
          )}
        </section>

        {/* Desktop summary */}
        <aside className="hidden lg:block">
          <Card className="sticky top-20 max-h-[calc(100svh-6rem)] overflow-y-auto p-5">
            <h2 className="mb-3 text-lg font-semibold">{t("Your stay")}</h2>
            {quote && checkIn && checkOut ? (
              <PriceSummary quote={quote} checkIn={checkIn} checkOut={checkOut} intraState={settings.tax.intraState} />
            ) : (
              <p className="text-sm text-muted">{t("Pick your dates to see prices.")}</p>
            )}
            <div className="mt-5">{actions}</div>
          </Card>
        </aside>
      </div>

      {/* Mobile sticky bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 px-gutter pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-raised backdrop-blur lg:hidden">
        <MobileSummary quote={quote} checkIn={checkIn} checkOut={checkOut} intraState={settings.tax.intraState} />
        <div className="flex items-start gap-3">
          {step > 0 && <Button variant="ghost" size="lg" onClick={() => goTo((step - 1) as Step)} aria-label={t("Back")}>←</Button>}
          <div className="flex-1">{actions}</div>
        </div>
      </div>
    </div>
  );
}

function MobileSummary({ quote, checkIn, checkOut, intraState }: { quote: ReturnType<typeof computeQuote> | null; checkIn: ISODate | null; checkOut: ISODate | null; intraState: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!quote || !checkIn || !checkOut || quote.total === 0) {
    return checkIn && checkOut ? (
      <div className="mb-2 text-sm text-muted">{t.date(checkIn)} → {t.date(checkOut)}</div>
    ) : null;
  }
  return (
    <div className="mb-2">
      <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="text-sm text-muted">{t(quote.tax > 0 ? "Total incl. GST" : "Total")} · <span className="text-primary">{t(`Deposit ${formatINR(quote.deposit)}`)}</span></span>
        <span className="font-semibold"><AnimatedNumber value={quote.total} format={(n) => formatINR(Math.round(n / 100) * 100)} /> <span className="text-muted">{open ? "▾" : "▴"}</span></span>
      </button>
      {open && (
        <div className="mt-3 max-h-[50vh] overflow-y-auto border-t border-border pt-3">
          <PriceSummary quote={quote} checkIn={checkIn} checkOut={checkOut} intraState={intraState} />
        </div>
      )}
    </div>
  );
}
