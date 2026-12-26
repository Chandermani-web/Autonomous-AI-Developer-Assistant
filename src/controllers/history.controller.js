import pool from "../config/database.js";
import { getMessages, getSessions, archiveSession } from "../services/session.service.js";

export async function sessions(_req, res) {
  try { res.json({ success: true, data: await getSessions() }); }
  catch (error) { res.status(500).json({ success: false, message: error.message }); }
}
export async function messages(req, res) {
  try { res.json({ success: true, data: await getMessages(req.params.sessionId) }); }
  catch (error) { res.status(500).json({ success: false, message: error.message }); }
}
export async function archive(req, res) {
  try { await archiveSession(req.params.sessionId); res.json({ success: true }); }
  catch (error) { res.status(500).json({ success: false, message: error.message }); }
}
export async function overview(_req, res) {
  try {
    const [sessions, messages, docs, events, activity] = await Promise.all([
      pool.query(`SELECT COUNT(*)::int AS total FROM chat_sessions WHERE status <> 'deleted'`),
      pool.query(`SELECT COUNT(*)::int AS total FROM chat_messages`),
      pool.query(`SELECT COUNT(*)::int AS total FROM rag_documents`),
      pool.query(`SELECT role, COUNT(*)::int AS total FROM chat_messages GROUP BY role`),
      pool.query(`SELECT id, category, action, status, details, created_at FROM activity_events ORDER BY created_at DESC LIMIT 50`)
    ]);
    res.json({ success: true, data: { sessions: sessions.rows[0].total, messages: messages.rows[0].total, documents: docs.rows[0].total, messageBreakdown: events.rows, activity: activity.rows } });
  } catch (error) { res.status(500).json({ success: false, message: error.message }); }
}
export async function getSettings(_req, res) {
  try {
    await pool.query(`CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value JSONB NOT NULL, updated_at TIMESTAMPTZ DEFAULT NOW())`);
    const { rows } = await pool.query(`SELECT key, value, updated_at FROM app_settings ORDER BY key`);
    const settings = Object.fromEntries(rows.map(row => [row.key, row.value]));
    res.json({ success: true, data: { worker: settings.worker || { sendEnabled: true, deleteEnabled: true, concurrency: 2 }, models: settings.models || { primary: process.env.OPENROUTER_CHAT_MODEL || "", fallback: process.env.GROQ_MODEL || "", summarization: process.env.MISTRAL_MODEL || "" } } });
  } catch (error) { res.status(500).json({ success: false, message: error.message }); }
}
export async function saveSettings(req, res) {
  try {
    const allowed = ["worker", "models"];
    await pool.query(`CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value JSONB NOT NULL, updated_at TIMESTAMPTZ DEFAULT NOW())`);
    for (const key of allowed) if (req.body[key] !== undefined) {
      await pool.query(`INSERT INTO app_settings(key, value) VALUES($1, $2) ON CONFLICT(key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`, [key, JSON.stringify(req.body[key])]);
    }
    res.json({ success: true, message: "Settings saved. Restart Astra services to apply runtime model/worker changes." });
  } catch (error) { res.status(500).json({ success: false, message: error.message }); }
}
