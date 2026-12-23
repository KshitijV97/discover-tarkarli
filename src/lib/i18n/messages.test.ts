import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { site } from "@/content/site";
import { messagesFor } from "./messages";
import { toKey } from "./translate";

/** Every phrase passed to `t(...)` or `t.count(...)` in the source, with values in templates as "#". */
function phrasesInCode(): string[] {
  const found = new Set<string>();
  const files = (fs.readdirSync("src", { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f) && !f.startsWith("lib/i18n"));
  for (const f of files) {
    const text = fs.readFileSync(path.join("src", f), "utf8");
    const sf = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const texts = (n: ts.Expression): string[] => {
      if (ts.isStringLiteralLike(n)) return [n.text];
      if (ts.isConditionalExpression(n)) return [...texts(n.whenTrue), ...texts(n.whenFalse)];
      if (ts.isTemplateExpression(n)) {
        return [n.head.text + n.templateSpans.map((s) => (s.expression.getText().startsWith("formatINR") ? "₹#" : "#") + s.literal.text).join("")];
      }
      return [];
    };
    const visit = (n: ts.Node) => {
      if (ts.isCallExpression(n)) {
        const callee = n.expression.getText();
        if (callee === "t") texts(n.arguments[0]).forEach((x) => found.add(x));
        if (callee === "t.count") n.arguments.slice(1).flatMap(texts).forEach((x) => found.add(`# ${x}`));
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return [...found];
}

/** Phrases that reach `t()` through a variable. */
function phrasesInContent(): string[] {
  const { hero, badges, stats, experiences, kitchen, howItWorks, pets, localFood } = site;
  const words = (items: readonly { title: string; body: string }[]) => items.flatMap((i) => [i.title, i.body]);
  return [
    hero.eyebrow, hero.title, hero.subtitle, ...badges, ...stats.map((s) => s.label), ...words(experiences), kitchen.title, kitchen.body,
    ...words(howItWorks), pets.eyebrow, pets.title, pets.body, ...pets.points, site.policies.title,
    localFood.eyebrow, localFood.title, localFood.body, localFood.solkadhi.name, localFood.solkadhi.body, ...localFood.dishes.flatMap((d) => [d.name, d.course, d.body]),
    // components/discover/sections.tsx (WHY)
    "Local hosts", "Every stay is run by the family or team who live here, not by an agency.", "Book direct",
    "Rooms, rates and payment are arranged with the host, not through an agency.", "Ask first",
    "Not sure which place fits? Message any host on WhatsApp before you decide.",
    // Header
    "Stays", "Experiences", "Local food", "Why direct", "Account", "My bookings",
    // Booking steps, buttons and calendar
    "Dates", "Rooms", "Meals", "Details", "Choose rooms", "Continue", "Select a room to continue", "Booking…", "Continue to payment", "Confirm booking",
    "Add meals", "Change meals", "Breakfast", "Lunch", "Dinner", "Mo", "Tu", "We", "Th", "Fr", "Sa", "Su",
    "You can change meals until {time} on the day.", "You can change meals until {time} the day before.", "You can change meals until {time}, # days before.",
    // Messages
    "Please enter your name", "Enter a valid mobile number", "Enter a valid email", "Please choose valid dates.", "Check-in can't be in the past.",
    "Bookings open up to # days ahead.", "Check-out must be after check-in.", "Minimum stay is # nights.", "Maximum stay is # nights.",
    "Sorry — one of your rooms was just booked for these dates. Please pick another.", "Network error — please check your connection and try again.",
    "Network error — please try again.", "Meals updated.", "Couldn't load availability", "Booking failed", "Payment failed. You can try again.",
    "Couldn't load the payment window. Check your connection.", "Couldn't start payment", "Deposit received — your booking is confirmed!",
    "Payment received, but your room was released before it completed. Our team will contact you about a refund or alternative.",
    // Booking states
    "Awaiting deposit", "Confirmed", "Checked in", "Checked out", "Cancelled", "Expired", "pending", "confirmed", "checked in", "checked out", "cancelled", "expired",
    // Listing labels, and Golden Tide's own words as saved today
    "AC", "Non-AC", "AC and non-AC rooms", "# room", "# rooms", "Ask for rates", "From ₹# / night", "From ₹#", "Food", "Shop", "Experience", "Tarkarli", "Malvan",
    "Standard room", "Premium room", "Air-conditioned room at our beachfront homestay, with breakfast included.",
    "Beachfront homestay with a Konkan kitchen",
    "Six air-conditioned rooms steps from the sand, breakfast included every morning, a restaurant on site and pets welcome.",
    "Family fun, mom-and-pop style, right on the beach",
    "A tiled, old-style beach house run by the Vengurlekar family. Four non-AC rooms with a rustic, lived-in feel and the sea on your doorstep.",
    "A hotel stay in Tarkarli", "Details and photos are on the way. Message the hotel on WhatsApp for rooms and rates.",
  ];
}

const all = [...new Set([...phrasesInCode(), ...phrasesInContent()])];
const vars = (s: string) => (s.match(/\{\w+\}|#/g) ?? []).sort().join();

describe.each(["mr", "hi"] as const)("%s text", (locale) => {
  const m = messagesFor(locale);
  it(`[sanity] TC-I18N-03 has every phrase a guest can see (${locale})`, () => {
    expect(all.length).toBeGreaterThan(200);
    expect(all.filter((s) => !m[s] && !m[toKey(s)])).toEqual([]);
  });
  it(`TC-I18N-04 keeps every name and number of the English text, in Devanagari (${locale})`, () => {
    for (const [en, text] of Object.entries(m)) {
      expect(vars(text), en).toBe(vars(en));
      if (/[a-z]/i.test(en.replace(/\{\w+\}| on /g, ""))) expect(text, en).toMatch(/[\u0900-\u097F]/);
    }
  });
});
