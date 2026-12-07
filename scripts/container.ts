import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { migrateDatabase } from "../src/db/migrate.js";
import { containerSettings, startMigrations, startWorkerLoop } from "../src/ops/container.js";
import { startupMigrations } from "../src/ops/startup.js";

// Run 62: the Docker image's entry (docs/ALKAO_DEPLOY_COOLIFY.md). Migrations first when
// ALKAO_MIGRATE_ON_START is on, then the server, then the background jobs when
// ALKAO_RUN_WORKERS is on: each pass is scripts/cron.ts in its own process, as on MochaHost.
// Log lines hold counts and migration names only, never a setting's value.
const settings = containerSettings(process.env);
let jobs: { stop(): Promise<void> } | null = null;
let migrations: { stop(): void; done: Promise<boolean> } | null = null;

// The container's first process: without these handlers it would ignore `docker stop` until
// killed. A pass under way gets a few seconds to finish; each of its steps is safe to repeat.
let stopping = false;
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    console.log(`alkao stopping (${signal})`);
    migrations?.stop();
    setTimeout(() => process.exit(0), 8000).unref();
    void (jobs?.stop() ?? Promise.resolve()).finally(() => process.exit(0));
  });
}

if (settings.migrateOnStart) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  // Run 113: a database out of reach (password changed, paused project) no longer stops the
  // container: it names the reason, serves the maintenance page and retries the migrations.
  // Run 113b: until they pass, every route but /health* shows the maintenance page.
  migrations = await startMigrations(
    async () => {
      const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10_000 });
      client.on("error", () => undefined);
      await client.connect();
      try {
        return await migrateDatabase(client);
      } finally {
        await client.end().catch(() => undefined);
      }
    },
    { onPending: startupMigrations.set },
  );
}

await import("../src/server.js");

const cron = fileURLToPath(new URL("./cron.ts", import.meta.url));
// Run 113b: the background jobs start once this build's migrations are applied, never on the
// previous schema.
const startJobs = () => settings.runWorkers
  ? startWorkerLoop(
      () =>
        new Promise<void>((resolve) => {
          const child = spawn(process.execPath, ["--import", "tsx", cron], { stdio: "inherit" });
          child.on("error", (error) => {
            console.error(`alkao jobs could not start: ${error.message}`);
            resolve();
          });
          child.on("exit", () => resolve());
        }),
      settings.workerIntervalMs,
    )
  : null;
const announce = () => console.log(`alkao container: background jobs ${jobs ? `every ${settings.workerIntervalMs / 1000} s` : "off (ALKAO_RUN_WORKERS)"}`);
if (startupMigrations.pending()) {
  console.log("alkao container: background jobs wait for the migrations");
  void migrations?.done.then((applied) => {
    if (!applied || stopping) return;
    jobs = startJobs();
    announce();
  });
} else {
  jobs = startJobs();
  announce();
}
