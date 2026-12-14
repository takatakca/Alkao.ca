import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { isUuid } from "../domain/ids.js";

export interface AuthVerifier {
  /** Returns the Supabase auth user id (JWT `sub`) or throws. */
  verify(token: string): Promise<{ userId: string }>;
}

export class AuthError extends Error {
  constructor(readonly code: "auth_not_configured" | "invalid_token") {
    super(code);
  }
}

/**
 * Verifies Supabase Auth access tokens: JWKS (asymmetric signing keys) when configured,
 * otherwise the legacy HS256 project secret. Only `authenticated` tokens with a UUID `sub`
 * are accepted. Authorization never reads user_metadata or app_metadata.
 */
export function createSupabaseJwtVerifier(cfg: { jwksUrl?: string; secret?: string; issuer?: string }): AuthVerifier {
  let key: JWTVerifyGetKey | Uint8Array | null = null;
  let algorithms: string[] = [];
  let issuer: string | null = null;
  try {
    const parsedIssuer = new URL(cfg.issuer ?? "");
    if (parsedIssuer.protocol === "https:" && !parsedIssuer.username && !parsedIssuer.password && !parsedIssuer.search && !parsedIssuer.hash) {
      issuer = parsedIssuer.href.replace(/\/$/, "");
    }
  } catch {
    issuer = null;
  }

  if (issuer && cfg.jwksUrl) {
    try {
      const jwksUrl = new URL(cfg.jwksUrl);
      const issuerUrl = new URL(issuer);
      if (jwksUrl.protocol === "https:" && !jwksUrl.username && !jwksUrl.password && !jwksUrl.hash && jwksUrl.origin === issuerUrl.origin) {
        key = createRemoteJWKSet(jwksUrl, { cacheMaxAge: 600_000, timeoutDuration: 5000 });
        algorithms = ["ES256", "RS256"];
      }
    } catch {
      key = null;
    }
  } else if (issuer && cfg.secret) {
    key = new TextEncoder().encode(cfg.secret);
    algorithms = ["HS256"];
  }
  return {
    async verify(token) {
      if (!key || !issuer) throw new AuthError("auth_not_configured");
      try {
        const options = { issuer, audience: "authenticated", algorithms };
        // Two calls only because jose's overloads differ by key type.
        const { payload } = key instanceof Uint8Array
          ? await jwtVerify(token, key, options)
          : await jwtVerify(token, key, options);
        if (payload.role !== "authenticated" || !isUuid(payload.sub)) throw new AuthError("invalid_token");
        return { userId: payload.sub };
      } catch {
        throw new AuthError("invalid_token");
      }
    },
  };
}
