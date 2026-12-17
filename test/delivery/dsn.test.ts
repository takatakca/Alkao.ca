import { describe, expect, it } from "vitest";
import { classifyDsnStatus, isHardBounceCandidate, parseDsnStatusPart } from "../../src/delivery/dsn.js";

describe("RFC 3464 delivery status parser", () => {
  it("parses a permanent failure and preserves the case-sensitive envelope id", () => {
    const report = parseDsnStatusPart([
      "Original-Envelope-Id: ALKAO-Message-AbC-123",
      "Reporting-MTA: dns; mx.example.net",
      "",
      "Original-Recipient: rfc822; Nadia@example.com",
      "Final-Recipient: rfc822; Nadia@example.com",
      "Action: failed",
      "Status: 5.1.1",
      "Remote-MTA: dns; mx.receiver.example",
      "Diagnostic-Code: smtp; 550 5.1.1 mailbox does not exist",
      "Last-Attempt-Date: Sun, 14 Dec 2026 12:00:00 +0000",
    ].join("\r\n"));

    expect(report).toEqual({
      reportingMta: { type: "dns", value: "mx.example.net" },
      originalEnvelopeId: "ALKAO-Message-AbC-123",
      recipients: [{
        finalRecipient: { type: "rfc822", value: "Nadia@example.com" },
        originalRecipient: { type: "rfc822", value: "Nadia@example.com" },
        action: "failed",
        status: "5.1.1",
        remoteMta: { type: "dns", value: "mx.receiver.example" },
        diagnosticCode: { type: "smtp", value: "550 5.1.1 mailbox does not exist" },
        lastAttemptDate: "Sun, 14 Dec 2026 12:00:00 +0000",
      }],
    });
  });

  it("parses multiple recipients and folded diagnostic lines", () => {
    const report = parseDsnStatusPart([
      "Reporting-MTA: dns; mx.example.net",
      "",
      "Final-Recipient: rfc822; alice@example.com",
      "Action: delayed",
      "Status: 4.2.0",
      "Diagnostic-Code: smtp; 451 4.2.0 temporary",
      "  upstream mailbox is busy",
      "",
      "Final-Recipient: rfc822; bob@example.com",
      "Action: failed",
      "Status: 5.1.1",
    ].join("\n"));

    expect(report.recipients).toHaveLength(2);
    expect(report.recipients[0]).toMatchObject({
      finalRecipient: { type: "rfc822", value: "alice@example.com" },
      action: "delayed",
      status: "4.2.0",
      diagnosticCode: { type: "smtp", value: "451 4.2.0 temporary upstream mailbox is busy" },
    });
    expect(report.recipients[1]).toMatchObject({
      finalRecipient: { type: "rfc822", value: "bob@example.com" },
      action: "failed",
      status: "5.1.1",
    });
  });

  it("rejects reports missing required per-recipient fields", () => {
    expect(() => parseDsnStatusPart([
      "Reporting-MTA: dns; mx.example.net",
      "",
      "Action: failed",
      "Status: 5.1.1",
    ].join("\n"))).toThrow("Missing DSN field: final-recipient");
  });

  it("rejects duplicate required fields and unknown actions", () => {
    expect(() => parseDsnStatusPart([
      "Reporting-MTA: dns; mx.example.net",
      "",
      "Final-Recipient: rfc822; alice@example.com",
      "Action: failed",
      "Action: delayed",
      "Status: 5.1.1",
    ].join("\n"))).toThrow("Duplicate DSN field: action");

    expect(() => parseDsnStatusPart([
      "Reporting-MTA: dns; mx.example.net",
      "",
      "Final-Recipient: rfc822; alice@example.com",
      "Action: unknown",
      "Status: 5.1.1",
    ].join("\n"))).toThrow("Invalid DSN Action");
  });

  it("only marks failed permanent status as a hard-bounce candidate", () => {
    expect(isHardBounceCandidate({ action: "failed", status: "5.1.1" })).toBe(true);
    expect(isHardBounceCandidate({ action: "failed", status: "4.2.0" })).toBe(false);
    expect(isHardBounceCandidate({ action: "delayed", status: "5.1.1" })).toBe(false);
    expect(isHardBounceCandidate({ action: "delivered", status: "2.0.0" })).toBe(false);
  });

  it("accepts RFC comments after Action and Status and empty Diagnostic-Code text", () => {
    const report = parseDsnStatusPart([
      "Reporting-MTA: dns; mx.example.net",
      "",
      "Final-Recipient: rfc822; alice@example.com",
      "Action: failed (permanent failure)",
      "Status: 5.0.0 (permanent (mailbox) failure)",
      "Diagnostic-Code: smtp;",
    ].join("\n"));

    expect(report.recipients[0]).toMatchObject({
      action: "failed",
      status: "5.0.0 (permanent (mailbox) failure)",
      diagnosticCode: { type: "smtp", value: "" },
    });
    expect(classifyDsnStatus(report.recipients[0]!.status)).toBe("permanent");
    expect(isHardBounceCandidate(report.recipients[0]!)).toBe(true);
  });

  it("rejects malformed status codes and classifies standard status classes", () => {
    expect(classifyDsnStatus("2.0.0")).toBe("success");
    expect(classifyDsnStatus("4.2.0")).toBe("transient");
    expect(classifyDsnStatus("5.1.1")).toBe("permanent");
    expect(classifyDsnStatus("5.999.999")).toBe("permanent");
    expect(() => classifyDsnStatus("3.1.1")).toThrow("Invalid DSN status code");
    expect(() => classifyDsnStatus("5.1")).toThrow("Invalid DSN status code");
    expect(() => classifyDsnStatus("5.1.1 trailing text")).toThrow("Invalid DSN status code");
  });

  it("rejects orphan continuations, empty input, NUL and oversized parts", () => {
    expect(() => parseDsnStatusPart("")).toThrow("Empty DSN part");
    expect(() => parseDsnStatusPart("\0")).toThrow("Invalid DSN control character");
    expect(() => parseDsnStatusPart("x".repeat(64_001))).toThrow("DSN part too large");
    expect(() => parseDsnStatusPart([
      "Reporting-MTA: dns; mx.example.net",
      "",
      " continuation without a field",
      "Final-Recipient: rfc822; alice@example.com",
      "Action: failed",
      "Status: 5.1.1",
    ].join("\n"))).toThrow("Malformed DSN continuation line");
  });
});
