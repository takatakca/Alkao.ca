import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-ignore Plain .mjs guard runs on the GitHub runner before npm dependencies exist.
import { validateDeployTarget, validateDeployReceipt } from "../../scripts/coolify-deploy-guard.mjs";

const uuid = "alkaoapp12345678901234";
const valid = "https://coolify.example.com/api/v1/deploy?uuid=" + uuid + "&force=false";

describe("ALKAO Coolify deployment webhook security", () => {
  it("accepts only a specific HTTPS resource webhook", () => {
    expect(validateDeployTarget(valid)).toEqual({ ok: true, resourceUuid: uuid });
    expect(validateDeployTarget("https://coolify.example.com/api/v1/deploy?uuid=" + uuid
      + "&cancel_previous=queued")).toMatchObject({ ok: true });
  });

  it.each([
    ["empty secret", ""],
    ["plaintext bearer-token transport", valid.replace("https:", "http:")],
    ["invalid URL", "not a URL"],
    ["untrusted embedded credentials", "https://admin:password@coolify.example.com/api/v1/deploy?uuid=" + uuid],
    ["fragment", valid + "#anything"],
    ["wrong endpoint", valid.replace("/deploy?", "/deployments?")],
    ["tag dispatch", "https://coolify.example.com/api/v1/deploy?tag=all"],
    ["multiple resources", valid.replace(uuid, uuid + ",anotherapp123")],
    ["repeated UUID", valid + "&uuid=anotherapp123"],
    ["preview deployment", valid + "&pr=42"],
    ["invalid force flag", valid.replace("force=false", "force=yes")],
    ["unknown query key", valid + "&token=leak"],
  ])("rejects %s before sending an Authorization header", (_, input) => {
    expect(validateDeployTarget(input).ok).toBe(false);
  });

  it("requires exactly one deployment matching the configured resource", () => {
    const receipt = (resource_uuid: string, deployment_uuid = "deployment123456789") =>
      JSON.stringify({ deployments: [{ resource_uuid, deployment_uuid, message: "Queued" }] });
    expect(validateDeployReceipt(receipt(uuid), uuid)).toEqual({ ok: true });
    expect(validateDeployReceipt(receipt("anotherapp123456"), uuid).ok).toBe(false);
    expect(validateDeployReceipt("{}", uuid).ok).toBe(false);
    expect(validateDeployReceipt("<html>Login</html>", uuid).ok).toBe(false);
    expect(validateDeployReceipt('{"deployments":[]}', uuid).ok).toBe(false);
    expect(validateDeployReceipt('{"deployments":[{},{}]}', uuid).ok).toBe(false);
    expect(validateDeployReceipt(receipt(uuid, ""), uuid).ok).toBe(false);
  });

  it("wires preflight and deployment receipt verification into GitHub Actions", () => {
    const yml = readFileSync(".github/workflows/deploy.yml", "utf8");
    expect(yml).toContain("node scripts/coolify-deploy-guard.mjs target");
    expect(yml).toContain("node scripts/coolify-deploy-guard.mjs receipt");
    expect(yml).toContain("--proto '=https'");
    expect(yml).not.toContain("not HTTPS: the Deploy token crosses");
    expect(yml).toContain("actions/checkout@v4");
  });
});
