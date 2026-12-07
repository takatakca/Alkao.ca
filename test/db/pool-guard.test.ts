import { describe, expect, it } from "vitest";
import { holdBackRefusedLogins } from "../../src/db/pool.js";

/**
 * Run 113b: after a refused password, the pool answers the same failure for 30 s without
 * logging in again (Supabase bans an address after repeated failed logins).
 */
const refused = () => Object.assign(new Error('password authentication failed for user "postgres"'), { code: "28P01" });
const refusedConn = () => Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:5432"), { code: "ECONNREFUSED" });

function fakePool(fail: () => Error | null) {
  let attempts = 0;
  const pool = {
    connect(cb?: (err: Error | undefined, client?: unknown, done?: unknown) => void): unknown {
      attempts++;
      const error = fail();
      if (cb) {
        setImmediate(() => (error ? cb(error) : cb(undefined, { id: attempts }, () => undefined)));
        return undefined;
      }
      return error ? Promise.reject(error) : Promise.resolve({ id: attempts });
    },
  };
  return { pool, attempts: () => attempts };
}

describe("refused logins held back", () => {
  it("answers a refused password from memory for 30 s, then tries again", async () => {
    let clock = 1_000;
    let failing: () => Error | null = refused;
    const fake = fakePool(() => failing());
    const pool = holdBackRefusedLogins(fake.pool, () => clock);

    await expect(pool.connect()).rejects.toMatchObject({ code: "28P01" });
    await expect(pool.connect()).rejects.toMatchObject({ code: "28P01" });
    const viaCallback = await new Promise<Error | undefined>((resolve) => pool.connect((err) => resolve(err)));
    expect(viaCallback).toMatchObject({ code: "28P01" });
    expect(fake.attempts()).toBe(1);

    clock += 30_001;
    failing = () => null;
    await expect(pool.connect()).resolves.toEqual({ id: 2 });
    expect(fake.attempts()).toBe(2);
  });

  it("holds back a failure first seen through query()'s callback form", async () => {
    const clock = 1_000;
    const fake = fakePool(refused);
    const pool = holdBackRefusedLogins(fake.pool, () => clock);
    await new Promise<void>((resolve) => pool.connect(() => resolve()));
    await expect(pool.connect()).rejects.toMatchObject({ code: "28P01" });
    expect(fake.attempts()).toBe(1);
  });

  it("keeps trying a database that is only unreachable (it may come back any second)", async () => {
    const fake = fakePool(refusedConn);
    const pool = holdBackRefusedLogins(fake.pool, () => 1_000);
    await expect(pool.connect()).rejects.toMatchObject({ code: "ECONNREFUSED" });
    await expect(pool.connect()).rejects.toMatchObject({ code: "ECONNREFUSED" });
    expect(fake.attempts()).toBe(2);
  });
});
