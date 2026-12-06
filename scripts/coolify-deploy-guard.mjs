// A secret-safe, dependency-free guard for the public GitHub Actions deploy job.
// Run with "target" BEFORE adding the Bearer token, then "receipt <path>"
// AFTER Coolify answers. Never print the URL, token, or provider body.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function validateDeployTarget(raw) {
  if (!raw) return { ok: false, reason: "missing_webhook" };
  let url;
  try { url = new URL(raw); } catch { return { ok: false, reason: "invalid_webhook" }; }
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password || url.hash)
    return { ok: false, reason: "https_webhook_required" };
  if (url.pathname !== "/api/v1/deploy")
    return { ok: false, reason: "invalid_deploy_endpoint" };
  const permitted = new Set(["uuid", "force", "cancel_previous"]);
  const keys = [...url.searchParams.keys()];
  if (keys.some(k => !permitted.has(k)) || new Set(keys).size !== keys.length)
    return { ok: false, reason: "single_resource_required" };
  const ids = url.searchParams.getAll("uuid");
  if (ids.length !== 1 || !/^[A-Za-z0-9_-]{8,80}$/.test(ids[0]))
    return { ok: false, reason: "single_resource_required" };
  const force = url.searchParams.get("force");
  if (force !== null && force !== "true" && force !== "false")
    return { ok: false, reason: "invalid_deploy_options" };
  const cancel = url.searchParams.get("cancel_previous");
  if (cancel !== null && !["none", "queued", "building"].includes(cancel))
    return { ok: false, reason: "invalid_deploy_options" };
  return { ok: true, resourceUuid: ids[0] };
}

export function validateDeployReceipt(body, resourceUuid) {
  let data;
  try { data = JSON.parse(body); } catch { return { ok: false, reason: "invalid_coolify_response" }; }
  const deployments = data?.deployments;
  if (!Array.isArray(deployments) || deployments.length !== 1)
    return { ok: false, reason: "unexpected_deployment_count" };
  const only = deployments[0];
  if (only?.resource_uuid !== resourceUuid
    || typeof only?.deployment_uuid !== "string"
    || !/^[A-Za-z0-9_-]{8,100}$/.test(only.deployment_uuid))
    return { ok: false, reason: "unexpected_deployment_target" };
  return { ok: true };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const target = validateDeployTarget(process.env.COOLIFY_WEBHOOK);
  if (!target.ok) {
    console.error("::error::Coolify deployment preflight: " + target.reason
      + ". Configure one HTTPS resource webhook (uuid, not tag) in GitHub Actions secrets.");
    process.exitCode = 1;
  } else if (process.argv[2] === "target") {
    console.log("Coolify target validated: HTTPS and one specific application.");
  } else if (process.argv[2] === "receipt" && process.argv[3]) {
    let response;
    try { response = readFileSync(process.argv[3], "utf8"); } catch { response = ""; }
    const receipt = validateDeployReceipt(response, target.resourceUuid);
    if (!receipt.ok) {
      console.error("::error::Coolify did not confirm a deployment for the configured application: "
        + receipt.reason);
      process.exitCode = 1;
    } else {
      console.log("Coolify confirmed one queued deployment for the configured application.");
    }
  } else {
    console.error("usage: node scripts/coolify-deploy-guard.mjs target|receipt <response-path>");
    process.exitCode = 1;
  }
}
