
import path from "node:path";
import { lstat, readFile } from "node:fs/promises";
import { DOCUMENTS_DIR } from "./document.config.js";

const MIME_TYPES = {
  ".pdf": "application/pdf",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx":
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".csv": "text/csv",
  ".txt": "text/plain",
  ".md": "text/markdown",
};

const RESUME_PATH = path.resolve(DOCUMENTS_DIR, "../it/Resume.pdf");

export const MAX_ATTACHMENTS = 10;
export const MAX_TOTAL_BYTES = 18 * 1024 * 1024;

// Resolve only explicitly authorized attachment IDs.
export async function resolveAttachment(id, dir = DOCUMENTS_DIR) {
  if (typeof id !== "string" || !id) {
    throw new Error("Invalid attachment ID.");
  }

  // Existing personal resume: generated/it/Resume.pdf
  const filePath =
    id === "existing_resume"
      ? RESUME_PATH
      : path.join(dir, id);

  if (
    id !== "existing_resume" &&
    (id.startsWith(".") || /[\/\\\x00-\x1F"]/.test(id))
  ) {
    throw new Error(`Invalid attachment ID: ${JSON.stringify(id)}`);
  }

  const fileName =
    id === "existing_resume" ? "Resume.pdf" : id;

  const mimeType = MIME_TYPES[path.extname(fileName).toLowerCase()];

  if (!mimeType) {
    throw new Error(`Unsupported attachment type: ${fileName}`);
  }

  const info = await lstat(filePath).catch(() => null);

  if (!info?.isFile()) {
    throw new Error(`Attachment not found: ${fileName}`);
  }

  return {
    id,
    fileName,
    mimeType,
    size: info.size,
    filePath,
  };
}

export async function resolveAttachments(ids = [], dir = DOCUMENTS_DIR) {
  if (ids.length > MAX_ATTACHMENTS) {
    throw new Error(`At most ${MAX_ATTACHMENTS} attachments are allowed.`);
  }

  const files = await Promise.all(
    [...new Set(ids)].map((id) => resolveAttachment(id, dir)),
  );

  if (files.reduce((sum, file) => sum + file.size, 0) > MAX_TOTAL_BYTES) {
    throw new Error("Attachments exceed the 18 MB total limit.");
  }

  return files;
}

export async function loadAttachments(ids, dir) {
  const files = await resolveAttachments(ids, dir);

  return Promise.all(
    files.map(async (file) => ({
      ...file,
      content: await readFile(file.filePath),
    })),
  );
}
