import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const DIR = path.resolve("src/lib/server");
const source = () =>
  fs.readdirSync(DIR)
    .filter((f) => f.endsWith(".ts") && !/\.(int\.)?test\.ts$/.test(f))
    .map((f) => ({ f, text: fs.readFileSync(path.join(DIR, f), "utf8") }));
const isPlatform = (f: string) => f === "db.ts" || f.startsWith("platform-");

describe("Partner scoping guards (plan 01 S2)", () => {
  it("[sanity] TC-TEN-09 only db.ts and platform-* repos call db() directly", () => {
    const offenders = source()
      .filter(({ f, text }) => !isPlatform(f) && /(^|[^.\w])db\(\)/m.test(text))
      .map(({ f }) => f);
    expect(offenders).toEqual([]);
  });

  it("[sanity] TC-TEN-17 only platform-* repos use withPlatform", () => {
    const offenders = source()
      .filter(({ f, text }) => !isPlatform(f) && /\bwithPlatform\b/.test(text))
      .map(({ f }) => f);
    expect(offenders).toEqual([]);
  });

  it("[sanity] TC-TEN-17 no app code outside src/lib/server imports db.ts, so it cannot bypass the repos (tests may)", () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) { if (p !== DIR) walk(p); }
        else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && /from ["']@\/lib\/server\/db["']/.test(fs.readFileSync(p, "utf8"))) hits.push(p);
      }
    };
    walk(path.resolve("src"));
    expect(hits).toEqual([]);
  });
});
