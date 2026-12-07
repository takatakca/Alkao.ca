import pg from "pg";
import { databaseFailure } from "./availability.js";

export type Db = pg.Pool;
export type Tx = pg.PoolClient;

// int8 / count(*) as JS numbers: ALKAO counters and amounts stay far below 2^53.
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => Number(v));

export function createPool(connectionString: string, max = 10): Db {
  // Run 113: a request waits at most 10 s for a connection instead of until the network gives
  // up, and an idle connection the server drops (restart, maintenance) is logged by its code
  // instead of crashing the process: the pool opens a new one on the next query.
  const pool = new pg.Pool({ connectionString, max, connectionTimeoutMillis: 10_000 });
  pool.on("error", (error) => {
    const failure = databaseFailure(error);
    console.error(`alkao database: idle connection lost (${failure ?? "error"})`);
  });
  return holdBackRefusedLogins(pool);
}

/** Failures that will not fix themselves until a setting changes. */
const SETTING_FAILURES = new Set(["auth_failed", "dns", "tls"]);
export const REFUSED_LOGIN_HOLD_MS = 30_000;

/**
 * Run 113b: after the database refuses the password (or the address or certificate is wrong),
 * the pool answers that same failure for 30 s without trying again. With the container kept in
 * service during an outage, every request, health check and job pass would otherwise be one
 * more failed login, and Supabase bans an address after repeated failures, which could outlast
 * the fix. pg-pool's query() goes through connect(), so this covers both.
 */
export function holdBackRefusedLogins<P extends { connect: (...args: never[]) => unknown }>(pool: P, now: () => number = Date.now, holdMs = REFUSED_LOGIN_HOLD_MS): P {
  let heldUntil = 0;
  let held: unknown = null;
  const original = pool.connect.bind(pool) as (cb?: (err: Error | undefined, client?: unknown, done?: unknown) => void) => unknown;
  const remember = (error: unknown) => {
    const failure = databaseFailure(error);
    if (failure && SETTING_FAILURES.has(failure)) {
      held = error;
      heldUntil = now() + holdMs;
    }
  };
  const guarded = (cb?: (err: Error | undefined, client?: unknown, done?: unknown) => void) => {
    if (held && now() < heldUntil) {
      const error = held as Error;
      if (cb) {
        process.nextTick(() => cb(error));
        return undefined;
      }
      return Promise.reject(error);
    }
    if (cb) {
      return original((err, client, done) => {
        if (err) remember(err);
        cb(err, client, done);
      });
    }
    return (original() as Promise<unknown>).catch((error: unknown) => {
      remember(error);
      throw error;
    });
  };
  (pool as unknown as { connect: typeof guarded }).connect = guarded;
  return pool;
}

export async function withTransaction<T>(db: Db, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const tx = await db.connect();
  try {
    await tx.query("BEGIN");
    const result = await fn(tx);
    await tx.query("COMMIT");
    return result;
  } catch (error) {
    await tx.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    tx.release();
  }
}
