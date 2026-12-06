/**
 * Run 62: ALKAO in one long-running container (Coolify, or any Docker host), started by
 * scripts/container.ts. Two switches, both off by default, so `docker run` behaves as before:
 *
 *   - ALKAO_MIGRATE_ON_START: bring the database up to this code before serving
 *     (src/db/migrate.ts migrateDatabase), so a new release never serves an older schema;
 *   - ALKAO_RUN_WORKERS: the background jobs (scripts/cron.ts: seats, emails, texts,
 *     cancellations), one pass every ALKAO_WORKER_INTERVAL_SECONDS. Several containers may
 *     run them: the cron lock lets one pass work at a time.
 */
import { databaseFailure, describeDatabaseFailure, type DatabaseFailure } from "../db/availability.js";

export interface ContainerSettings {
  migrateOnStart: boolean;
  runWorkers: boolean;
  workerIntervalMs: number;
}

const on = (v: string | undefined) => v === "true" || v === "1";

export function containerSettings(env: NodeJS.ProcessEnv): ContainerSettings {
  const seconds = Number(env.ALKAO_WORKER_INTERVAL_SECONDS ?? 60);
  if (!Number.isInteger(seconds) || seconds < 15 || seconds > 3600) {
    throw new Error("ALKAO_WORKER_INTERVAL_SECONDS must be a whole number of seconds between 15 and 3600");
  }
  return { migrateOnStart: on(env.ALKAO_MIGRATE_ON_START), runWorkers: on(env.ALKAO_RUN_WORKERS), workerIntervalMs: seconds * 1000 };
}

/**
 * Run 113: ALKAO_MIGRATE_ON_START when the database may be out of reach. A database that
 * cannot be reached (wrong password, paused project, network) no longer stops the container
 * at start: it logs the reason and the fix, the server starts and answers /health/ready with
 * that reason, and the migrations are tried again every `retryMs` until they pass. A migration
 * that reaches the database and fails still stops the container, so a deploy keeps the
 * previous one (Run 70).
 */
export async function startMigrations(
  attempt: () => Promise<string[]>,
  {
    retryMs = 30_000,
    log = console.log,
    warn = console.error,
    fatal = (error: unknown) => {
      console.error(`alkao migrations failed once the database answered: ${(error as Error).message}`);
      process.exit(1);
    },
  }: { retryMs?: number; log?: (line: string) => void; warn?: (line: string) => void; fatal?: (error: unknown) => void } = {},
): Promise<{ stop(): void; done: Promise<void> }> {
  const report = (applied: string[]) => log(applied.length ? `alkao migrations applied: ${applied.join(", ")}` : "alkao migrations: up to date");
  let lastFailure: DatabaseFailure | null = null;
  try {
    report(await attempt());
    return { stop() {}, done: Promise.resolve() };
  } catch (error) {
    lastFailure = databaseFailure(error);
    if (!lastFailure) throw error;
    warn(`ALKAO cannot reach its database (${describeDatabaseFailure(lastFailure)}). Serving the maintenance page; migrations retried every ${Math.round(retryMs / 1000)} s.`);
  }
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let finish: () => void = () => {};
  const done = new Promise<void>((resolve) => (finish = resolve));
  const retry = async () => {
    if (stopped) return;
    try {
      const applied = await attempt();
      if (stopped) return;
      report(applied);
      log("alkao database reachable again");
      finish();
    } catch (error) {
      if (stopped) return;
      const failure = databaseFailure(error);
      if (!failure) {
        finish();
        fatal(error);
        return;
      }
      if (failure !== lastFailure) warn(`alkao database still unreachable (${describeDatabaseFailure(failure)})`);
      lastFailure = failure;
      timer = setTimeout(() => void retry(), retryMs);
    }
  };
  timer = setTimeout(() => void retry(), retryMs);
  return {
    stop() {
      stopped = true;
      clearTimeout(timer);
      finish();
    },
    done,
  };
}

/**
 * One pass now, then one every `intervalMs`. A pass still working when the next is due
 * makes that one skip, never two at once. `stop()` waits for the pass under way.
 */
export function startWorkerLoop(pass: () => Promise<void>, intervalMs: number): { stop(): Promise<void> } {
  let running: Promise<void> | null = null;
  let stopped = false;
  const tick = () => {
    if (running || stopped) return;
    running = pass()
      .catch((error: unknown) => console.error(`alkao jobs failed: ${(error as Error).message}`))
      .finally(() => {
        running = null;
      });
  };
  const timer = setInterval(tick, intervalMs);
  tick();
  return {
    async stop() {
      stopped = true;
      clearInterval(timer);
      await running;
    },
  };
}
