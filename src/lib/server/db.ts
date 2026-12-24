import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import postgres, { type TransactionSql } from "postgres";
import { resolvePartner } from "./partner-context";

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
// Partner context (plan 01 S2, S3). Partner-owned data is reached ONLY through the
// helpers below; `db()` itself is for this file and `platform-*` repos.
//
// `withPartner` opens ONE transaction, sets `app.partner_id` and switches to the
// `app_partner` role (NOBYPASSRLS), so Postgres row-level security refuses any row of
// another Partner even if a query forgets its `where`. Both settings are transaction-local,
// which keeps them safe behind a transaction pooler (Supavisor).
// ---------------------------------------------------------------------------
type PartnerScope = {
  kind: "partner";
  partnerId: string;
  tx: TransactionSql<{}>;
  afterCommit: Array<() => Promise<void>>;
};
type Scope = PartnerScope | { kind: "platform" };
const scope = new AsyncLocalStorage<Scope>();

/**
 * Run `fn` as one Partner inside one transaction. Calling it again for the same Partner inside `fn`
 * joins that transaction; asking for a different Partner is a bug and throws. Work queued with
 * `afterCommit` runs once the transaction has committed, and is dropped if it rolled back.
 */
export function withPartner<T>(partnerId: string, fn: () => Promise<T>): Promise<T> {
  const cur = scope.getStore();
  if (cur?.kind === "partner") {
    if (cur.partnerId !== partnerId) throw new Error(`withPartner(${partnerId}) inside ${cur.partnerId}: a request serves one Partner`);
    return fn();
  }
  if (cur?.kind === "platform") throw new Error("withPartner inside a platform scope");
  const queued: Array<() => Promise<void>> = [];
  return db()
    .begin(async (tx) => {
      await tx`select set_config('app.partner_id', ${partnerId}, true)`;
      try {
        await tx.unsafe("set local role app_partner");
      } catch (err) {
        if ((err as { code?: string }).code === "42501") {
          throw new Error(
            "The database user may not `set role app_partner`. Run as an admin: grant app_partner to <the DATABASE_URL user> with set true; (see docs/architecture.md)",
            { cause: err },
          );
        }
        throw err;
      }
      return scope.run({ kind: "partner", partnerId, tx, afterCommit: queued }, fn);
    })
    .then(async (result) => {
      for (const job of queued) await job();
      return result as T;
    });
}

/**
 * Run `fn` outside any Partner, for cross-Partner reads (search, Usage dashboards).
 * Only `platform-*` repos may import this; a unit test fails the build otherwise.
 */
export function withPlatform<T>(fn: () => Promise<T>): Promise<T> {
  return scope.run({ kind: "platform" }, fn);
}

/** True inside `withPartner`, where a transaction is open. Code that waits on another service first checks it is not. */
export const inPartnerTransaction = () => scope.getStore()?.kind === "partner";

/** The Partner of the current scope. Outside `withPartner` there is none, and asking is an error (fail closed). */
export function currentPartnerId(): string {
  const s = scope.getStore();
  if (s?.kind === "partner") return s.partnerId;
  throw new Error(s?.kind === "platform" ? "No Partner in a platform scope: pass a partnerId explicitly" : "No Partner scope: wrap the call in withPartner()");
}

/** The current Partner transaction: every statement runs as `app_partner` with row-level security. */
export function partnerSql(): TransactionSql<{}> {
  const s = scope.getStore();
  if (s?.kind === "partner") return s.tx;
  currentPartnerId(); // throws with the right message
  throw new Error("unreachable");
}

/** A nested unit of work inside the Partner transaction: a savepoint, so a failure undoes only this part. */
export function begin<T>(fn: (tx: TransactionSql<{}>) => Promise<T>): Promise<T> {
  return partnerSql().savepoint((tx) => fn(tx as TransactionSql<{}>)) as Promise<T>;
}

/**
 * Run `fn` after the current Partner transaction commits (immediately when there is none).
 * Used by `notify`: a message must never go out for a booking that then rolls back.
 */
export async function afterCommit(fn: () => Promise<void>): Promise<void> {
  const s = scope.getStore();
  if (s?.kind === "partner") s.afterCommit.push(fn);
  else await fn();
}

/**
 * Wrap a repo or service function so it always runs inside a Partner scope. Joins the caller's scope when
 * there is one; otherwise opens one for the Partner this request serves (`resolvePartner`).
 */
export function scoped<A extends unknown[], R>(fn: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  return async (...args: A) => {
    if (scope.getStore()?.kind === "partner") return fn(...args);
    return withPartner(await resolvePartner(), () => fn(...args));
  };
}
