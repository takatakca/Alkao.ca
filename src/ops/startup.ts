/**
 * Run 113b: whether this process still waits for its startup migrations
 * (ALKAO_MIGRATE_ON_START with the database out of reach, scripts/container.ts).
 *
 * While they wait, every route except /health* answers the maintenance page: the new code
 * never serves, nor writes, on the previous schema once the database is back.
 */
let pending = false;

export const startupMigrations = {
  pending: (): boolean => pending,
  set(value: boolean): void {
    pending = value;
  },
};
