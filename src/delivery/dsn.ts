/**
 * Parse the message/delivery-status MIME part of an RFC 3464 DSN.
 *
 * This deliberately does not ingest MIME messages or trust a transport source.
 * The future SMTP adapter must authenticate the source before calling this parser.
 */
export type DsnAction = "failed" | "delayed" | "delivered" | "relayed" | "expanded";
export type DsnStatusClass = "success" | "transient" | "permanent";

export interface DsnTypedValue {
  type: string;
  value: string;
}

export interface DsnRecipient {
  finalRecipient: DsnTypedValue;
  action: DsnAction;
  status: string;
  originalRecipient?: DsnTypedValue;
  remoteMta?: DsnTypedValue;
  diagnosticCode?: DsnTypedValue;
  lastAttemptDate?: string;
}

export interface DsnReport {
  reportingMta: DsnTypedValue;
  recipients: DsnRecipient[];
  originalEnvelopeId?: string;
}

const MAX_DSN_PART_LENGTH = 64_000;
const ACTIONS = new Set<string>(["failed", "delayed", "delivered", "relayed", "expanded"]);
const STATUS_PATTERN = /^([245])\.\d{1,3}\.\d{1,3}$/;

function hasOnlyCommentsAndWhitespace(suffix: string): boolean {
  let index = 0;
  while (index < suffix.length) {
    while (index < suffix.length && /[ \t]/.test(suffix[index] ?? "")) index += 1;
    if (index >= suffix.length) return true;
    if (suffix[index] !== "(") return false;

    let depth = 0;
    let escaped = false;
    while (index < suffix.length) {
      const character = suffix[index] ?? "";
      if (escaped) {
        escaped = false;
        index += 1;
        continue;
      }
      if (character === "\\") {
        escaped = true;
        index += 1;
        continue;
      }
      if (character === "(") depth += 1;
      if (character === ")") {
        depth -= 1;
        if (depth === 0) {
          index += 1;
          break;
        }
      }
      index += 1;
    }
    if (depth !== 0) return false;
  }
  return true;
}

/** Classify an RFC 3463 enhanced status code without discarding unknown sub-codes. */
export function classifyDsnStatus(status: string): DsnStatusClass {
  const match = /^([245]\.\d{1,3}\.\d{1,3})(.*)$/.exec(status.trim());
  if (!match || !hasOnlyCommentsAndWhitespace(match[2] ?? "")) throw new Error("Invalid DSN status code");

  switch (match[1]) {
    case "2": return "success";
    case "4": return "transient";
    case "5": return "permanent";
    default: throw new Error("Invalid DSN status code");
  }
}

function parseFieldBlock(lines: string[]): Map<string, string[]> {
  const fields = new Map<string, string[]>();
  let currentName: string | null = null;
  let currentValue = "";

  const flush = () => {
    if (currentName === null) return;
    const values = fields.get(currentName) ?? [];
    values.push(currentValue);
    fields.set(currentName, values);
  };

  for (const line of lines) {
    if (/^[ \t]/.test(line)) {
      if (currentName === null) throw new Error("Malformed DSN continuation line");
      currentValue += " " + line.trim();
      continue;
    }

    flush();
    const separator = line.indexOf(":");
    if (separator <= 0) throw new Error("Malformed DSN field");
    currentName = line.slice(0, separator).trim().toLowerCase();
    if (!currentName || /\s/.test(currentName)) throw new Error("Malformed DSN field name");
    currentValue = line.slice(separator + 1).trim();
  }

  flush();
  return fields;
}

function oneField(fields: Map<string, string[]>, name: string, required = false): string | undefined {
  const values = fields.get(name);
  if (!values || values.length === 0) {
    if (required) throw new Error("Missing DSN field: " + name);
    return undefined;
  }
  if (values.length !== 1) throw new Error("Duplicate DSN field: " + name);
  return values[0];
}

function parseTypedValue(value: string, name: string, allowEmptyValue = false): DsnTypedValue {
  const separator = value.indexOf(";");
  if (separator <= 0) throw new Error("Invalid DSN field: " + name);
  const type = value.slice(0, separator).trim();
  const content = value.slice(separator + 1).trim();
  if (!type || (!allowEmptyValue && !content)) throw new Error("Invalid DSN field: " + name);
  return { type: type.toLowerCase(), value: content };
}

/**
 * Parse an RFC 3464 message/delivery-status body (not the outer MIME message).
 * Requires Reporting-MTA and at least one recipient with Final-Recipient,
 * Action and Status. Unknown extension fields are ignored.
 */
export function parseDsnStatusPart(input: string): DsnReport {
  if (typeof input !== "string" || input.length === 0) throw new Error("Empty DSN part");
  if (input.length > MAX_DSN_PART_LENGTH) throw new Error("DSN part too large");
  if (input.includes("\0")) throw new Error("Invalid DSN control character");

  const normalized = input.replace(/\r\n?/g, "\n");
  const blocks: string[][] = [];
  let current: string[] = [];

  for (const line of normalized.split("\n")) {
    if (line.trim() === "") {
      if (current.length > 0) {
        blocks.push(current);
        current = [];
      }
      continue;
    }
    current.push(line);
  }
  if (current.length > 0) blocks.push(current);
  if (blocks.length < 2) throw new Error("DSN must contain message and recipient fields");

  const messageFields = parseFieldBlock(blocks[0]!);
  const reportingMta = parseTypedValue(oneField(messageFields, "reporting-mta", true)!, "Reporting-MTA");
  const originalEnvelopeId = oneField(messageFields, "original-envelope-id");

  const recipients = blocks.slice(1).map((block): DsnRecipient => {
    const fields = parseFieldBlock(block);
    const finalRecipient = parseTypedValue(oneField(fields, "final-recipient", true)!, "Final-Recipient");
    const actionValue = oneField(fields, "action", true)!;
    const actionMatch = /^([A-Za-z]+)(.*)$/.exec(actionValue.trim());
    if (!actionMatch || !hasOnlyCommentsAndWhitespace(actionMatch[2] ?? "")) throw new Error("Invalid DSN Action");
    const action = actionMatch[1]!.toLowerCase();
    if (!ACTIONS.has(action)) throw new Error("Invalid DSN Action");
    const status = oneField(fields, "status", true)!;
    classifyDsnStatus(status);

    const originalRecipient = oneField(fields, "original-recipient");
    const remoteMta = oneField(fields, "remote-mta");
    const diagnosticCode = oneField(fields, "diagnostic-code");
    const lastAttemptDate = oneField(fields, "last-attempt-date");

    return {
      finalRecipient,
      action: action as DsnAction,
      status,
      ...(originalRecipient !== undefined ? { originalRecipient: parseTypedValue(originalRecipient, "Original-Recipient") } : {}),
      ...(remoteMta !== undefined ? { remoteMta: parseTypedValue(remoteMta, "Remote-MTA") } : {}),
      ...(diagnosticCode !== undefined ? { diagnosticCode: parseTypedValue(diagnosticCode, "Diagnostic-Code", true) } : {}),
      ...(lastAttemptDate !== undefined ? { lastAttemptDate } : {}),
    };
  });

  return {
    reportingMta,
    recipients,
    ...(originalEnvelopeId !== undefined ? { originalEnvelopeId } : {}),
  };
}

/** A candidate for hard-bounce suppression; callers still need trusted source and correlation. */
export function isHardBounceCandidate(recipient: Pick<DsnRecipient, "action" | "status">): boolean {
  return recipient.action === "failed" && classifyDsnStatus(recipient.status) === "permanent";
}
