import PostalMime from "postal-mime";
import type { ParsedEmail } from "./types";

function decodeQuotedPrintable(input: string): string {
  return input
    .replace(/=\r?\n/g, "")
    .replace(/=([0-9A-Fa-f]{2})/g, (_, hex: string) =>
      String.fromCharCode(parseInt(hex, 16)),
    );
}

function extractHeader(raw: string, name: string): string {
  const re = new RegExp(`^${name}:\\s*(.+)$`, "im");
  const match = raw.match(re);
  if (!match) return "";
  let value = match[1].trim();
  // Unfold simple continued header if next lines start with whitespace in full raw
  const lines = raw.split(/\r?\n/);
  const start = lines.findIndex((l) => new RegExp(`^${name}:`, "i").test(l));
  if (start >= 0) {
    value = lines[start].replace(new RegExp(`^${name}:\\s*`, "i"), "");
    for (let i = start + 1; i < lines.length; i++) {
      if (/^\s/.test(lines[i])) value += " " + lines[i].trim();
      else break;
    }
  }
  return decodeMimeWords(value.trim());
}

function decodeMimeWords(value: string): string {
  return value.replace(
    /=\?([^?]+)\?([bq])\?([^?]+)\?=/gi,
    (_, _charset: string, encoding: string, text: string) => {
      if (encoding.toLowerCase() === "b") {
        try {
          return Buffer.from(text, "base64").toString("utf8");
        } catch {
          return text;
        }
      }
      return decodeQuotedPrintable(text.replace(/_/g, " "));
    },
  );
}

function extractEmailAddress(from: string): string {
  const angle = from.match(/<([^>]+)>/);
  if (angle) return angle[1].trim().toLowerCase();
  const bare = from.match(/[\w.+-]+@[\w.-]+/);
  return bare ? bare[0].toLowerCase() : "";
}

function extractBody(raw: string): string {
  const parts = raw.split(/\r?\n\r?\n/);
  if (parts.length < 2) return raw.trim();
  const body = parts.slice(1).join("\n\n");
  const transfer = extractHeader(raw, "Content-Transfer-Encoding").toLowerCase();
  if (transfer.includes("quoted-printable")) {
    return decodeQuotedPrintable(body).trim();
  }
  if (transfer.includes("base64")) {
    try {
      return Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8").trim();
    } catch {
      return body.trim();
    }
  }
  return body.trim();
}

export async function parseEmailBuffer(buffer: Buffer): Promise<ParsedEmail> {
  const raw = buffer.toString("utf8");

  try {
    const parser = new PostalMime();
    const mail = await parser.parse(buffer);
    const fromName = mail.from?.name ? `${mail.from.name} ` : "";
    const fromAddr = mail.from?.address ?? "";
    const from = `${fromName}<${fromAddr}>`.trim() || extractHeader(raw, "From");
    const body =
      (mail.text && mail.text.trim()) ||
      (mail.html
        ? mail.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
        : "") ||
      extractBody(raw);

    return {
      from,
      fromEmail: (fromAddr || extractEmailAddress(from)).toLowerCase(),
      to: mail.to?.map((t) => t.address).filter(Boolean).join(", ") || extractHeader(raw, "To"),
      subject: mail.subject || extractHeader(raw, "Subject"),
      date: mail.date || extractHeader(raw, "Date"),
      messageId: mail.messageId || extractHeader(raw, "Message-ID"),
      body,
      raw,
    };
  } catch {
    const from = extractHeader(raw, "From");
    return {
      from,
      fromEmail: extractEmailAddress(from),
      to: extractHeader(raw, "To"),
      subject: extractHeader(raw, "Subject"),
      date: extractHeader(raw, "Date"),
      messageId: extractHeader(raw, "Message-ID"),
      body: extractBody(raw),
      raw,
    };
  }
}

export function parseEmailText(text: string): Promise<ParsedEmail> {
  return parseEmailBuffer(Buffer.from(text, "utf8"));
}
