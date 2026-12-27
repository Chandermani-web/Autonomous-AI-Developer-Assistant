import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, truncate, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  loadAttachments,
  resolveAttachments,
} from "../src/tools/documents/attachments.js";
import { buildMessage } from "../src/tools/gmail/mime.js";

const dir = await mkdtemp(path.join(tmpdir(), "astra-"));
const names = ["a.pdf", "b.docx", "c.xlsx", "रिपोर्ट.csv"];
for (const name of names)
  await writeFile(path.join(dir, name), `content of ${name}`);

test("plain email has no multipart", () => {
  assert.doesNotMatch(
    buildMessage({ to: "a@b.co", subject: "Hi", body: "x" }),
    /multipart/,
  );
});
test("multiple attachments keep names, types and bytes", async () => {
  const mime = buildMessage({
    to: "a@b.co",
    subject: "Docs",
    body: "x",
    attachments: await loadAttachments(names, dir),
  });
  assert.equal(mime.match(/Content-Disposition: attachment/g).length, 4);
  for (const type of [
    "application/pdf",
    "wordprocessingml",
    "spreadsheetml",
    "text/csv",
  ])
    assert.ok(mime.includes(type));
  assert.ok(mime.includes(encodeURIComponent("रिपोर्ट.csv")));
  assert.ok(mime.includes(Buffer.from("content of a.pdf").toString("base64")));
});
test("paths, missing files, symlinks and oversize are rejected", async () => {
  await symlink("/etc/hostname", path.join(dir, "link.txt"));
  await writeFile(path.join(dir, "big.pdf"), "");
  await truncate(path.join(dir, "big.pdf"), 19 * 1024 * 1024);
  for (const id of [
    "../a.pdf",
    "/etc/passwd",
    ".env",
    "none.pdf",
    "link.txt",
    "big.pdf",
  ])
    await assert.rejects(resolveAttachments([id], dir), undefined, id);
});
test("header injection is rejected", () => {
  assert.throws(() =>
    buildMessage({ to: "a@b.co\r\nBcc: x@y.z", subject: "s", body: "b" }),
  );
});
