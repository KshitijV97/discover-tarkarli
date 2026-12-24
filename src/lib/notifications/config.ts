import { z } from "zod";
import { CHANNELS, NOTIFICATION_EVENTS, type Audience, type ChannelName, type NotificationEvent } from "./types";

/**
 * Notification settings (settings row key "notifications"). Everything that
 * is not a secret is configurable at runtime; secrets (API tokens) stay in env.
 *
 * routes:     event → audience → channels to use
 * recipients: staff numbers / Telegram chat ids / email addresses per audience
 * templates:  override message text per "event.audience" (see templates.ts)
 * smsTemplates: provider-approved template mappings
 *
 * Settings saved before plan 16 S2 may still name WhatsApp. Its routes are read as SMS for guests and
 * Telegram for staff; the rest of its settings are dropped on the next save.
 */
const channel = z.enum(CHANNELS);
const routeFor = (a: Audience) => z.preprocess(
  (v) => (Array.isArray(v) ? [...new Set(v.map((c) => (c === "whatsapp" ? (a === "guest" ? "sms" : "telegram") : c)))] : v),
  z.array(channel).optional(),
);
const audienceRoutes = z.object({ guest: routeFor("guest"), operator: routeFor("operator"), kitchen: routeFor("kitchen") });
type Routes = Partial<Record<NotificationEvent, Partial<Record<Audience, ChannelName[]>>>>;
/** A saved routes map replaces the defaults, but must not silence a reminder added after it was saved. */
const ALLOWANCE_ROUTE: Routes = { "whatsapp.allowance": { operator: ["telegram", "email"] } };
const recipientList = z.object({
  sms: z.array(z.string()).default([]),
  telegram: z.array(z.string()).default([]),
  /** Empty: operator email goes to property.email. */
  email: z.array(z.string()).default([]),
});

export const notificationsSchema = z.object({
  enabled: z.boolean().default(true),
  channels: z.object({
    sms: z.boolean().default(false),
    telegram: z.boolean().default(true),
    email: z.boolean().default(true),
  }).default({}),
  routes: z.record(z.enum(NOTIFICATION_EVENTS), audienceRoutes).default({
    "booking.pending": { operator: ["telegram"] },
    "booking.confirmed": { guest: ["sms"], operator: ["telegram"] },
    "booking.meals_updated": { guest: ["sms"], operator: ["telegram"] },
    "booking.cancelled": { guest: ["sms"], operator: ["telegram"] },
    "booking.updated": { guest: ["sms"], operator: ["telegram"] },
    "booking.balance_reminder": { guest: ["sms"] },
    "booking.fully_paid": { guest: ["sms"] },
    "payment.conflict": { operator: ["telegram", "sms"] },
    "order.placed": { kitchen: ["telegram"] },
    "order.updated": { kitchen: ["telegram"] },
    "kitchen.daily_summary": { kitchen: ["telegram"] },
  }).transform((routes): Routes => ({ ...ALLOWANCE_ROUTE, ...routes })),
  recipients: z.object({
    operator: recipientList.default({}),
    kitchen: recipientList.default({}),
  }).default({}),
  /** Free-text overrides, key "event.audience". */
  templates: z.record(z.string()).default({}),
  /** SMS (India DLT): "event.audience" → provider template id + ordered variables. */
  smsTemplates: z.record(z.object({
    templateId: z.string(),
    params: z.array(z.string()).default([]),
  })).default({}),
  /** Days before check-out to send balance reminders (0 = on check-out morning). */
  balanceReminderDaysBefore: z.array(z.number().int().min(0)).default([1, 0]),
});

export type NotificationSettings = z.infer<typeof notificationsSchema>;
