import { afterEach, describe, expect, it, vi } from "vitest";
import { exportJWK, generateKeyPair, SignJWT, type JWK } from "jose";
import { AuthError, createSupabaseJwtVerifier } from "../../src/api/auth.js";
import { JWT_ISSUER, JWT_SECRET } from "../helpers/app.js";
import { loadConfig } from "../../src/config.js";

const USER_ID = "d6e3f8a1-4b2c-4d8e-9a6f-1234567890ab";

async function signedToken(opts: {
  issuer?: string;
  audience?: string;
  role?: string;
  subject?: string;
  key?: Parameters<SignJWT['sign']>[0];
  alg?: "HS256" | "ES256";
  kid?: string;
} = {}) {
  const key = opts.key ?? new TextEncoder().encode(JWT_SECRET);
  return new SignJWT({ role: opts.role ?? "authenticated" })
    .setProtectedHeader({ alg: opts.alg ?? "HS256", ...(opts.kid ? { kid: opts.kid } : {}) })
    .setIssuer(opts.issuer ?? JWT_ISSUER)
    .setAudience(opts.audience ?? "authenticated")
    .setSubject(opts.subject ?? USER_ID)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(key);
}

afterEach(() => vi.unstubAllGlobals());

describe("ALKAO Supabase JWT issuer contract", () => {
  it("fails closed when the issuer is missing or malformed", async () => {
    await expect(createSupabaseJwtVerifier({ secret: JWT_SECRET }).verify(await signedToken()))
      .rejects.toMatchObject({ code: "auth_not_configured" });
    await expect(createSupabaseJwtVerifier({ secret: JWT_SECRET, issuer: "http://auth.takatak.test/auth/v1" }).verify(await signedToken()))
      .rejects.toMatchObject({ code: "auth_not_configured" });
  });

  it("requires the issuer in server configuration whenever a JWT key is configured", () => {
    const base = { DATABASE_URL: "postgres://x" };
    expect(() => loadConfig({ ...base, SUPABASE_JWT_SECRET: JWT_SECRET })).toThrow(/SUPABASE_JWT_ISSUER/);
    expect(() => loadConfig({ ...base, SUPABASE_JWKS_URL: "http://auth.takatak.test/auth/v1/.well-known/jwks.json", SUPABASE_JWT_ISSUER: JWT_ISSUER })).toThrow();
    expect(() => loadConfig({ ...base, SUPABASE_JWKS_URL: "https://other.takatak.test/jwks.json", SUPABASE_JWT_ISSUER: JWT_ISSUER })).toThrow();
    expect(loadConfig({ ...base, SUPABASE_JWT_SECRET: JWT_SECRET, SUPABASE_JWT_ISSUER: JWT_ISSUER }).jwt.issuer).toBe(JWT_ISSUER);
  });

  it("accepts a correctly signed HS256 legacy token only with exact issuer, audience, role and UUID subject", async () => {
    const verifier = createSupabaseJwtVerifier({ secret: JWT_SECRET, issuer: JWT_ISSUER });
    await expect(verifier.verify(await signedToken())).resolves.toEqual({ userId: USER_ID });
    await expect(verifier.verify(await signedToken({ issuer: "https://attacker.test/auth/v1" })))
      .rejects.toMatchObject({ code: "invalid_token" });
    await expect(verifier.verify(await signedToken({ audience: "other" })))
      .rejects.toMatchObject({ code: "invalid_token" });
    await expect(verifier.verify(await signedToken({ role: "service_role" })))
      .rejects.toMatchObject({ code: "invalid_token" });
    await expect(verifier.verify(await signedToken({ subject: "not-a-uuid" })))
      .rejects.toMatchObject({ code: "invalid_token" });
  });

  it("pins issuer, audience and allowed algorithms for asymmetric Supabase JWKS", async () => {
    const { privateKey, publicKey } = await generateKeyPair("ES256");
    const jwk: JWK = { ...(await exportJWK(publicKey)), kid: "auth-test-kid", alg: "ES256", use: "sig" };
    const fetchMock = vi.fn(async () => Response.json({ keys: [jwk] }));
    vi.stubGlobal("fetch", fetchMock);
    const url = "https://auth.takatak.test/auth/v1/.well-known/jwks.json";
    const verifier = createSupabaseJwtVerifier({ jwksUrl: url, issuer: JWT_ISSUER });
    const token = await signedToken({ key: privateKey, alg: "ES256", kid: "auth-test-kid" });
    await expect(verifier.verify(token)).resolves.toEqual({ userId: USER_ID });
    expect(fetchMock).toHaveBeenCalled();
    const wrongIssuer = await signedToken({ key: privateKey, alg: "ES256", kid: "auth-test-kid", issuer: "https://other.test/auth/v1" });
    await expect(verifier.verify(wrongIssuer)).rejects.toMatchObject({ code: "invalid_token" });
    const unknownKid = await signedToken({ key: privateKey, alg: "ES256", kid: "unknown-kid" });
    await expect(verifier.verify(unknownKid)).rejects.toMatchObject({ code: "invalid_token" });
  });
});
