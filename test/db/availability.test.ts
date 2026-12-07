import { describe, expect, it } from "vitest";
import { databaseFailure, DATABASE_FAILURE_FIX, describeDatabaseFailure, readinessReason } from "../../src/db/availability.js";

/** Run 113: why the database is out of reach, as a code that is safe to show. */
const err = (message: string, code?: string) => Object.assign(new Error(message), code ? { code } : {});

describe("database failures", () => {
  it.each([
    // The outage of 2026-12-01: the pooler relays PostgreSQL's invalid_password.
    [err('password authentication failed for user "postgres"', "28P01"), "auth_failed"],
    [err("no pg_hba.conf entry", "28000"), "auth_failed"],
    [err('database "x" does not exist', "3D000"), "no_database"],
    [err("sorry, too many clients already", "53300"), "too_many_connections"],
    [err("Max client connections reached", "XX000"), "too_many_connections"],
    [err("Tenant or user not found", "XX000"), "unknown_tenant"],
    [err("terminating connection due to administrator command", "57P01"), "unreachable"],
    [err("the database system is starting up", "57P03"), "unreachable"],
    [err("getaddrinfo ENOTFOUND db.example", "ENOTFOUND"), "dns"],
    [err("connect ECONNREFUSED 127.0.0.1:1", "ECONNREFUSED"), "unreachable"],
    [err("read ECONNRESET", "ECONNRESET"), "unreachable"],
    [err("timeout", "ETIMEDOUT"), "timeout"],
    [err("timeout exceeded when trying to connect"), "timeout"],
    [err("Connection terminated unexpectedly"), "unreachable"],
    [err("self-signed certificate in certificate chain", "SELF_SIGNED_CERT_IN_CHAIN"), "tls"],
    [err("ENOENT: no such file or directory, open '/app/certs/supabase-ca.crt'", "ENOENT"), "tls"],
  ])("%s → %s", (error, expected) => {
    expect(databaseFailure(error)).toBe(expected);
  });

  it("leaves answers from a reachable database alone (SQL, constraints, domain errors)", () => {
    expect(databaseFailure(err('duplicate key value violates unique constraint "x"', "23505"))).toBeNull();
    expect(databaseFailure(err('relation "x" does not exist', "42P01"))).toBeNull();
    expect(databaseFailure(err("sold_out"))).toBeNull();
    expect(databaseFailure(err("ENOENT: no such file or directory, open 'catalog.json'", "ENOENT"))).toBeNull();
    // Run 113b: a missing image whose name holds "cert" is not a certificate problem.
    expect(databaseFailure(err("ENOENT: no such file or directory, open 'home-ui/hero-concert.webp'", "ENOENT"))).toBeNull();
    expect(databaseFailure(null)).toBeNull();
    expect(databaseFailure("password authentication failed")).toBeNull();
  });

  it("names a fix for every failure, and never a setting's value", () => {
    for (const [code, fix] of Object.entries(DATABASE_FAILURE_FIX)) {
      expect(fix.length).toBeGreaterThan(20);
      expect(describeDatabaseFailure(code as keyof typeof DATABASE_FAILURE_FIX)).toBe(`${code}: ${fix}`);
      expect(fix).not.toMatch(/postgres(ql)?:\/\//);
    }
    expect(DATABASE_FAILURE_FIX.auth_failed).toContain("DATABASE_URL");
  });

  it("reads the reason of a /health/ready answer, and only a known one", () => {
    expect(readinessReason({ ok: false, database: "down", reason: "auth_failed" })).toEqual({ code: "auth_failed", fix: DATABASE_FAILURE_FIX.auth_failed });
    expect(readinessReason({ ok: false, database: "down", reason: "error" })).toBeNull();
    expect(readinessReason({ ok: false, database: "down", reason: "__proto__" })).toBeNull();
    expect(readinessReason({ ok: false, database: "down" })).toBeNull();
    expect(readinessReason(null)).toBeNull();
  });
});
