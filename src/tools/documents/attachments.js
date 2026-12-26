import path from "node:path";
import { lstat, readFile } from "node:fs/promises";
import { DOCUMENTS_DIR } from "./document.config.js";

const MIME_TYPES = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".csv": "text/csv",
    ".txt": "text/plain",
    ".md": "text/markdown",
};
export const MAX_ATTACHMENTS = 10;
export const MAX_TOTAL_BYTES = 18 * 1024 * 1024; // stays under Gmail's 25 MB after base64

// An attachment ID is a bare file name inside DOCUMENTS_DIR, never a path.
export async function resolveAttachment(id, dir = DOCUMENTS_DIR) {
    if (typeof id !== "string" || !id || id.startsWith(".") || /[\/\\\x00-\x1F"]/.test(id))
        throw new Error(`Invalid attachment ID: ${JSON.stringify(id)}`);
    const mimeType = MIME_TYPES[path.extname(id).toLowerCase()];
    if (!mimeType) throw new Error(`Unsupported attachment type: ${id}`);
    const filePath = path.join(dir, id);
    const info = await lstat(filePath).catch(() => null);
    if (!info?.isFile()) throw new Error(`Attachment not found: ${id}`);
    return { id, fileName: id, mimeType, size: info.size, filePath };
}

export async function resolveAttachments(ids = [], dir = DOCUMENTS_DIR) {
    if (ids.length > MAX_ATTACHMENTS) throw new Error(`At most ${MAX_ATTACHMENTS} attachments are allowed.`);
    const files = await Promise.all([...new Set(ids)].map((id) => resolveAttachment(id, dir)));
    if (files.reduce((sum, file) => sum + file.size, 0) > MAX_TOTAL_BYTES)
        throw new Error("Attachments exceed the 18 MB total limit.");
    return files;
}

export async function loadAttachments(ids, dir) {
    const files = await resolveAttachments(ids, dir);
    return Promise.all(files.map(async (file) => ({ ...file, content: await readFile(file.filePath) })));
}
