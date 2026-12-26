import { randomUUID } from "node:crypto";

const clip = (value) => (typeof value === "string" ? value : JSON.stringify(value))
    .replace(/(gh[pousr]_|github_pat_|sk-)[\w-]{10,}/g, "[hidden]").slice(0, 600);

// Turns real LangGraph node updates into timeline events. Nothing is simulated.
export function executionTracker(sessionId, agent) {
    const executionId = randomUUID();
    const started = new Map();
    return (update) => Object.values(update).flatMap((node) => node?.messages || []).flatMap((message) => {
        const base = { sessionId, executionId, agent, timestamp: new Date().toISOString() };
        if (message.getType() === "ai")
            return (message.tool_calls || []).map((call) => {
                started.set(call.id, Date.now());
                return { ...base, type: "tool_started", id: call.id, tool: call.name, status: "running", input: clip(call.args) };
            });
        if (message.getType() !== "tool") return [];
        const failed = message.status === "error" || /"success":false/.test(message.content);
        const begin = started.get(message.tool_call_id);
        return [{ ...base, type: failed ? "tool_failed" : "tool_completed", id: message.tool_call_id, tool: message.name,
            status: failed ? "failed" : "completed", summary: clip(message.content), durationMs: begin ? Date.now() - begin : null }];
    });
}
