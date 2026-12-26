import pool from "../config/database.js";
import { randomUUID } from "node:crypto";
import { logActivity } from "../utils/activity.logger.js";

export async function createSession(sessionId = randomUUID(), title = "New Conversation") {
  const { rows } = await pool.query(
    `INSERT INTO chat_sessions (id, title) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET updated_at = NOW() RETURNING *`,
    [sessionId, title]
  );
  return rows[0];
}

export async function getSessions() {
  const { rows } = await pool.query(
    `SELECT id, title, status, message_count, created_at, updated_at, last_message_at FROM chat_sessions WHERE status <> 'deleted' ORDER BY updated_at DESC LIMIT 100`
  );
  return rows;
}

export async function getSession(sessionId) {
  const { rows } = await pool.query(
    `SELECT * FROM chat_sessions WHERE id = $1 AND status = 'active'`,
    [sessionId]
  );
  return rows[0] || null;
}

export async function saveMessage(sessionId, role, content, metadata = {}) {
  await createSession(sessionId, role === "user" ? content.slice(0, 80) : "New Conversation");
  const { rows } = await pool.query(
    `INSERT INTO chat_messages (id, session_id, role, content, metadata) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [randomUUID(), sessionId, role, String(content ?? ""), JSON.stringify(metadata)]
  );
  await logActivity("process", `chat_${role}_message`, "success", { sessionId });
  await pool.query(
    `UPDATE chat_sessions SET message_count = message_count + 1, last_message_at = NOW(), updated_at = NOW() WHERE id = $1`,
    [sessionId]
  );
  return rows[0];
}

export async function getMessages(sessionId) {
  const { rows } = await pool.query(
    `SELECT id, role, content, metadata, created_at FROM chat_messages WHERE session_id = $1 ORDER BY created_at ASC`,
    [sessionId]
  );
  return rows;
}

export async function archiveSession(sessionId) {
  await pool.query(`UPDATE chat_sessions SET status = 'archived', updated_at = NOW() WHERE id = $1`, [sessionId]);
}
