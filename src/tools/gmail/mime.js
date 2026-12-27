import { randomUUID } from "node:crypto";

const wrap = (buffer) =>
  Buffer.from(buffer)
    .toString("base64")
    .match(/.{1,76}/g)
    ?.join("\r\n") || "";

const header = (value) => {
  const text = String(value ?? "");
  if (/[\r\n]/.test(text)) {
    throw new Error("Line breaks are not allowed in email headers.");
  }
  return text;
};

const encodeWord = (value) =>
  /^[\x20-\x7E]*$/.test(value)
    ? value
    : `=?UTF-8?B?${Buffer.from(value).toString("base64")}?=`;

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

function normalizeHtml(body) {
  let html = String(body ?? "").trim();

  // Recover HTML tags if the model unnecessarily escaped their opening brackets.
  html = html.replace(/\\(?=<\/?[a-z])/gi, "");

  // Convert Markdown links if the model mixes them into HTML.
  html = html.replace(
    /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
    '<a href="$2">$1</a>',
  );

  return html;
}

function isHtmlContent(body) {
  return /<\/?(?:div|p|br|strong|b|em|i|ul|ol|li|a|h[1-6]|table)\b/i.test(
    String(body ?? ""),
  );
}

function toHtml(body, htmlMode) {
  if (htmlMode) {
    return normalizeHtml(body);
  }

  return String(body ?? "")
    .trim()
    .split(/\n{2,}/)
    .map(
      (paragraph) =>
        `<p>${escapeHtml(paragraph).replace(/\n/g, "<br>")}</p>`,
    )
    .join("\n");
}

function toPlainText(body, htmlMode) {
  if (!htmlMode) return String(body ?? "");

  return normalizeHtml(body)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p\s*>/gi, "\n\n")
    .replace(/<\/li\s*>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "• ")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

export function buildMessage({
  to,
  subject,
  body,
  attachments = [],
}) {
  const mixedBoundary = `astra_mixed_${randomUUID()}`;
  const alternativeBoundary = `astra_alt_${randomUUID()}`;

  const safeTo = header(to);
  const safeSubject = encodeWord(header(subject));

  const htmlMode = isHtmlContent(body);
  const htmlBody = toHtml(body, htmlMode);
  const textBody = toPlainText(body, htmlMode);

  const textPart = [
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrap(Buffer.from(textBody, "utf8")),
  ];

  const htmlPart = [
    "Content-Type: text/html; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrap(Buffer.from(htmlBody, "utf8")),
  ];

  const alternativeParts = [
    `--${alternativeBoundary}`,
    ...textPart,
    `--${alternativeBoundary}`,
    ...htmlPart,
    `--${alternativeBoundary}--`,
  ];

  const headers = [
    `To: ${safeTo}`,
    `Subject: ${safeSubject}`,
    "MIME-Version: 1.0",
  ];

  if (!attachments.length) {
    return [
      ...headers,
      `Content-Type: multipart/alternative; boundary="${alternativeBoundary}"`,
      "",
      ...alternativeParts,
      "",
    ].join("\r\n");
  }

  const lines = [
    ...headers,
    `Content-Type: multipart/mixed; boundary="${mixedBoundary}"`,
    "",
    `--${mixedBoundary}`,
    `Content-Type: multipart/alternative; boundary="${alternativeBoundary}"`,
    "",
    ...alternativeParts,
  ];

  for (const file of attachments) {
    const fileName = header(file.fileName);
    const asciiName = fileName.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");

    lines.push(
      `--${mixedBoundary}`,
      `Content-Type: ${header(file.mimeType)}; name="${asciiName}"`,
      `Content-Disposition: attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Content-Transfer-Encoding: base64",
      "",
      wrap(file.content),
    );
  }

  lines.push(`--${mixedBoundary}--`, "");

  return lines.join("\r\n");
}