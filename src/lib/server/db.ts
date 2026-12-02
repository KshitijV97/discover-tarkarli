import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import postgres, { type TransactionSql } from "postgres";
import { DEFAULT_PARTNER_ID } from "./partner-context";

/**
 * Plain Postgres client (postgres.js). Point DATABASE_URL at any Postgres —
 * Supabase, Neon, RDS, a VPS, or local Docker — with no code changes.
 * `prepare: false` keeps it compatible with transaction-mode poolers
 * (Supabase Supavisor / PgBouncer), which serverless hosts need.
 *
 * Keep DATABASE_POOL_MAX >= 3: pages run several queries concurrently, and
 * with a single connection postgres.js pipelines them, which transaction-mode
 * poolers don't handle — requests hang until the function times out.
 */
type Sql = ReturnType<typeof postgres>;
const g = globalThis as unknown as { __gtrSql?: Sql };

function create(): Sql {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set — copy .env.example to .env.local");
  return postgres(url, {
    max: Math.max(3, Number(process.env.DATABASE_POOL_MAX ?? 5)),
    prepare: false,
    idle_timeout: 20,
    connect_timeout: 10, // fail fast instead of hanging until the platform timeout
    onnotice: () => {},
    // Return DATE columns as "YYYY-MM-DD" strings instead of JS Dates.
    types: {
      date: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x },
    },
  });
}

/** Lazily-created shared client (reused across hot reloads / warm invocations). */
export function db(): Sql {
  return (g.__gtrSql ??= create());
}

// ---------------------------------------------------------------------------
// Partner context (plan 01 S2). Partner-owned data is reached ONLY through the
// helpers below; `db()` itself is for this file and `platform-*` repos.
// S3 turns `withPartner` into a transaction that sets the row-level-security role.
// ---------------------------------------------------------------------------
type Scope = { kind: "partner"; partnerId: string } | { kind: "platform" };
const scope = new AsyncLocalStorage<Scope>();

/** Run `fn` as one Partner: everything inside reads `currentPartnerId()`. Nesting the same Partner is fine; switching is a bug. */
export function withPartner<T>(partnerId: string, fn: () => Promise<T>): Promise<T> {
  const cur = scope.getStore();
  if (cur?.kind === "partner" && cur.partnerId !== partnerId) {
    throw new Error(`withPartner(${partnerId}) inside ${cur.partnerId}: a request serves one Partner`);
  }
  return scope.run({ kind: "partner", partnerId }, fn);
}

/**
 * Run `fn` outside any Partner, for cross-Partner reads (search, Usage dashboards).
 * Only `platform-*` repos may import this; a unit test fails the build otherwise.
 */
export function withPlatform<T>(fn: () => Promise<T>): Promise<T> {
  return scope.run({ kind: "platform" }, fn);
}

/** The Partner for this request: the one set by `withPartner`, else the stand-in from `resolvePartner` (Partner #1 until plan 03). */
export function currentPartnerId(): string {
  const s = scope.getStore();
  if (s?.kind === "partner") return s.partnerId;
  if (s?.kind === "platform") throw new Error("No Partner in a platform scope: pass a partnerId explicitly");
  return DEFAULT_PARTNER_ID;
}

/** Database handle for Partner-owned data. Same client as `db()` until S3 swaps in the scoped transaction. */
export function partnerSql(): Sql {
  currentPartnerId(); // throws in a platform scope
  return db();
}

/** Start a transaction on the Partner handle (use instead of `db().begin`). */
export function begin<T>(fn: (tx: TransactionSql<{}>) => Promise<T>): Promise<T> {
  return partnerSql().begin(fn) as Promise<T>;
}
