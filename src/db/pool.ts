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
