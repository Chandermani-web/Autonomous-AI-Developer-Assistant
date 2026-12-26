import pool from "../config/database.js";
import { randomUUID } from "node:crypto";
export async function logActivity(category, action, status = "success", details = {}) {
  try {
    await pool.query(
      `INSERT INTO activity_events (id, category, action, status, details) VALUES ($1, $2, $3, $4, $5)`,
      [randomUUID(), category, action, status, JSON.stringify(details)]
    );
  } catch (error) {
    if (process.env.NODE_ENV !== "test") console.error("Activity log error:", error.message);
  }
}
