/**
 * Run 113: why ALKAO cannot reach its database, as a short code that is safe to show.
 *
 * On 2026-12-01 the shared Supabase project's password was reset for another product. ALKAO
 * kept the old one in DATABASE_URL, its health check failed, the host dropped the container
 * and alkao.ca answered a bare 503 for days. Now /health/ready, the container's log and the
 * Live watch name the cause and the fix. Only the code leaves this module: never the error's
 * message, the host, the user or the address.
 */
export type DatabaseFailure =
  | "auth_failed"
  | "dns"
  | "unreachable"
  | "timeout"
  | "tls"
  | "unknown_tenant"
  | "too_many_connections"
  | "no_database";

const NODE_UNREACHABLE = new Set(["ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH", "ENETUNREACH", "EPIPE", "ECONNABORTED"]);
const TLS_CODES = new Set([
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "SELF_SIGNED_CERT_IN_CHAIN",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "CERT_HAS_EXPIRED",
  "ERR_TLS_CERT_ALTNAME_INVALID",
]);

/**
 * The connection failure behind `error`, or null when the database answered (a SQL error, a
 * constraint, a domain error): those are not outages and keep their own handling.
 */
export function databaseFailure(error: unknown): DatabaseFailure | null {
  if (!error || typeof error !== "object") return null;
  const code = typeof (error as { code?: unknown }).code === "string" ? (error as { code: string }).code : "";
  const message = error instanceof Error ? error.message : "";

  // PostgreSQL (and Supabase's pooler, which relays the server's SQLSTATE).
  if (code === "28P01" || code === "28000") return "auth_failed";
  if (code === "3D000") return "no_database";
  if (code === "53300" || /max client/i.test(message)) return "too_many_connections";
  if (code === "57P01" || code === "57P02" || code === "57P03") return "unreachable";
  if (/tenant or user not found/i.test(message)) return "unknown_tenant";

  // Node's network and TLS layers.
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "dns";
  if (code === "ETIMEDOUT") return "timeout";
  if (NODE_UNREACHABLE.has(code)) return "unreachable";
  if (TLS_CODES.has(code) || code.startsWith("ERR_TLS") || (code === "ENOENT" && /\/certs?\/|\.(crt|pem)\b/i.test(message))) return "tls";

  // pg and pg-pool's own messages.
  if (/timeout exceeded when trying to connect|connection timeout/i.test(message)) return "timeout";
  if (/connection terminated|server closed the connection|connection ended unexpectedly/i.test(message)) return "unreachable";
  if (/certificate/i.test(message)) return "tls";
  return null;
}

/** What the operator does about it, in French like check:golive. No value is ever named. */
export const DATABASE_FAILURE_FIX: Record<DatabaseFailure, string> = {
  auth_failed:
    "la base refuse le mot de passe de DATABASE_URL (mot de passe changé dans Supabase ?) : mettez le mot de passe actuel dans Coolify → ALKAO → DATABASE_URL, puis Redeploy",
  dns: "l'adresse de la base dans DATABASE_URL est introuvable : vérifiez l'hôte dans Coolify → ALKAO → DATABASE_URL",
  unreachable: "la base ne répond pas (arrêtée, en pause ou en maintenance) : vérifiez l'état du projet dans Supabase",
  timeout: "la base ne répond pas à temps (surchargée ou en pause) : vérifiez l'état du projet dans Supabase",
  tls: "le certificat de la base est refusé ou introuvable : vérifiez le fichier monté dans /app/certs et sslrootcert dans DATABASE_URL",
  unknown_tenant:
    "le pooler Supabase ne connaît pas ce projet : vérifiez l'identifiant du projet dans DATABASE_URL (utilisateur postgres.<projet>), ou si le projet est en pause",
  too_many_connections: "la base n'accepte plus de connexions : trop de connexions ouvertes sur le projet Supabase",
  no_database: "la base nommée dans DATABASE_URL n'existe pas",
};

/** One line for a log: the code and the fix, never the error's text. */
export function describeDatabaseFailure(failure: DatabaseFailure): string {
  return `${failure}: ${DATABASE_FAILURE_FIX[failure]}`;
}

/** The reason a /health/ready answer names (Run 113), with its fix; null when it names none. */
export function readinessReason(body: Record<string, unknown> | null | undefined): { code: DatabaseFailure; fix: string } | null {
  const code = body?.reason;
  return typeof code === "string" && Object.hasOwn(DATABASE_FAILURE_FIX, code)
    ? { code: code as DatabaseFailure, fix: DATABASE_FAILURE_FIX[code as DatabaseFailure] }
    : null;
}
