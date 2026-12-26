import { queueRedis } from "../config/queue.config.js";

const EXPIRY_MS = 24 * 60 * 60 * 1000;

// The LangGraph checkpoint is the record of what is waiting; nothing is duplicated in the database.
export async function getPendingApproval(agent, config) {
    const snapshot = await agent.getState(config);
    const pending = (snapshot.tasks || []).flatMap((task) => task.interrupts || [])[0];
    if (!pending) return null;
    const expired = Date.now() - Date.parse(snapshot.createdAt) > EXPIRY_MS;
    return { ...pending.value, id: pending.id, expired };
}

// Redis lock, because the API runs as a cluster of processes.
const key = (sessionId, id) => `approval:${sessionId}:${id}`;
export const claimApproval = async (sessionId, id) =>
    (await queueRedis.set(key(sessionId, id), "1", "EX", 600, "NX")) === "OK";
export const releaseApproval = (sessionId, id) => queueRedis.del(key(sessionId, id));
