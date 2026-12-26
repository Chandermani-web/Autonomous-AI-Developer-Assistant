import { randomUUID } from "node:crypto";

const wrap = (buffer) => buffer.toString("base64").replace(/.{76}/g, "$&\r\n");
const header = (value) => {
    if (/[\r\n]/.test(value)) throw new Error("Line breaks are not allowed in email headers.");
    return value;
};
const encodeWord = (value) => /^[\x20-\x7E]*$/.test(value)
    ? value
    // chunk by code points so multi-byte characters are never split
    : Array.from(value).join("").match(/.{1,10}/gu)
        .map((part) => `=?UTF-8?B?${Buffer.from(part).toString("base64")}?=`).join("\r\n ");

export function buildMessage({ to, subject, body, attachments = [] }) {
    const boundary = `astra_${randomUUID()}`;
    const textPart = [
        "Content-Type: text/plain; charset=utf-8",
        "Content-Transfer-Encoding: base64",
        "",
        wrap(Buffer.from(body, "utf8")),
    ];
    const head = [`To: ${header(to)}`, `Subject: ${encodeWord(header(subject))}`, "MIME-Version: 1.0"];
    if (!attachments.length) return [...head, ...textPart].join("\r\n");

    const lines = [...head, `Content-Type: multipart/mixed; boundary="${boundary}"`, "", `--${boundary}`, ...textPart];
    for (const file of attachments) {
        const name = header(file.fileName).replace(/"/g, "");
        const ascii = name.replace(/[^\x20-\x7E]/g, "_");
        lines.push(
            `--${boundary}`,
            `Content-Type: ${file.mimeType}; name="${ascii}"`,
            `Content-Disposition: attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
            "Content-Transfer-Encoding: base64",
            "",
            wrap(file.content),
        );
    }
    lines.push(`--${boundary}--`, "");
    return lines.join("\r\n");
}
