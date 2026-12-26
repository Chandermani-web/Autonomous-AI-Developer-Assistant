import assistantAgent from "../agent/assistant.agent.js";
import agents from "../agent/github.agents.js";
import { executionTracker } from "../services/execution.service.js";
import { Command } from "@langchain/langgraph";
import { randomUUID } from "node:crypto";
import { logActivity } from "../utils/activity.logger.js";
import formatResponse from "../utils/response.formatter.js";
import { getSessions, saveMessage } from "../services/session.service.js";
import { getPendingApproval, claimApproval, releaseApproval } from "../services/approval.service.js";
import { resolveAttachment } from "../tools/documents/attachments.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PENDING_MESSAGE = "Approve or reject the pending action before sending a new message.";
const configFor = (sessionId) => ({ recursionLimit: 50, configurable: { thread_id: sessionId } });

async function runStream(res, sessionId, input, agentName = "assistant") {
    const agent = Object.hasOwn(agents, agentName) ? agents[agentName] : assistantAgent;
    const track = executionTracker(sessionId, agentName);
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();
    const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    send("session", { sessionId });

    const config = configFor(sessionId);
    let text = "";
    const stream = await agent.stream(input, { ...config, streamMode: ["messages", "updates"] });
    for await (const [mode, payload] of stream) {
        if (mode === "updates") {
            for (const event of track(payload)) send("step", event);
            continue;
        }
        const [chunk, metadata] = payload;
        if (metadata?.langgraph_node !== "agent") continue;
        const blocks = typeof chunk.content === "string" ? [{ type: "text", text: chunk.content }] : chunk.content || [];
        for (const block of blocks) {
            if (block.type !== "text" || !block.text) continue;
            text += block.text;
            send("token", { content: block.text });
        }
    }
    if (text.trim()) await saveMessage(sessionId, "assistant", text);
    const approval = await getPendingApproval(assistantAgent, config);
    if (approval) send("approval", { sessionId, approval });
    else send("done", { sessionId });
    res.end();
}

function fail(res, error) {
    console.error("Assistant Streaming Error:", error);
    if (!res.headersSent) return res.status(500).json({ success: false, message: error.message });
    if (!res.writableEnded) res.end(`event: error\ndata: ${JSON.stringify({ message: error.message })}\n\n`);
}

class AssistantController {
    sessions = async (_req, res) => {
        try {
            res.json({ success: true, data: await getSessions() });
        } catch (error) {
            res.status(500).json({ success: false, message: error.message });
        }
    };

    chat = async (req, res) => {
        try {
            const { message, sessionId: requestedSessionId, approved } = req.body;
            if (approved !== undefined)
                return res.status(400).json({ success: false, message: "Use POST /api/assistant/approval to approve or reject." });
            if (typeof message !== "string" || !message.trim())
                return res.status(400).json({ success: false, message: "Message is required." });

            const sessionId = requestedSessionId || randomUUID();
            const config = configFor(sessionId);
            if (await getPendingApproval(assistantAgent, config))
                return res.status(409).json({ success: false, message: PENDING_MESSAGE });

            await saveMessage(sessionId, "user", message);
            const response = await assistantAgent.invoke({ messages: [{ role: "user", content: message }] }, config);
            const approval = await getPendingApproval(assistantAgent, config);
            if (approval)
                return res.json({ success: true, sessionId, approvalRequired: true, approval });

            const finalResponse = formatResponse(response.messages?.at(-1)?.content || "");
            await saveMessage(sessionId, "assistant", finalResponse);
            return res.json({ success: true, sessionId, approvalRequired: false, response: finalResponse });
        } catch (error) {
            console.error("Assistant Agent Error:", error.message);
            return res.status(500).json({ success: false, message: error.message });
        }
    };

    stream = async (req, res) => {
        const { message, sessionId: requestedSessionId } = req.body;
        const sessionId = requestedSessionId || randomUUID();
        if (typeof message !== "string" || !message.trim())
            return res.status(400).json({ success: false, message: "Message is required." });
        try {
            if (await getPendingApproval(assistantAgent, configFor(sessionId)))
                return res.status(409).json({ success: false, message: PENDING_MESSAGE });
            await saveMessage(sessionId, "user", message);
            await runStream(res, sessionId, { messages: [{ role: "user", content: message }] }, req.body.agent);
        } catch (error) {
            fail(res, error);
        }
    };

    approve = async (req, res) => {
        const { sessionId, approvalId, approved } = req.body;
        if (!UUID.test(sessionId || "") || typeof approvalId !== "string" || typeof approved !== "boolean")
            return res.status(400).json({ success: false, message: "sessionId, approvalId and a boolean approved are required." });
        let claimed = false;
        try {
            const pending = await getPendingApproval(assistantAgent, configFor(sessionId));
            if (pending?.id !== approvalId)
                return res.status(409).json({ success: false, message: "This approval request is no longer pending." });
            if (approved && pending.action === "delete_repository" && req.body.confirmation !== `${pending.owner}/${pending.repo}`)
                return res.status(400).json({ success: false, message: "Type the full repository name to confirm deletion." });
            claimed = await claimApproval(sessionId, approvalId);
            if (!claimed)
                return res.status(409).json({ success: false, message: "This approval is already being processed." });
            const decision = pending.expired ? false : approved;
            await logActivity("approval", pending.action, decision ? "approved" : "rejected", { sessionId, approvalId, expired: pending.expired });
            await runStream(res, sessionId, new Command({ resume: { [approvalId]: decision } }));
        } catch (error) {
            fail(res, error);
        } finally {
            if (claimed) await releaseApproval(sessionId, approvalId);
        }
    };

    pendingApproval = async (req, res) => {
        try {
            const { sessionId } = req.params;
            if (!UUID.test(sessionId)) return res.status(400).json({ success: false, message: "Invalid session ID." });
            res.json({ success: true, approval: await getPendingApproval(assistantAgent, configFor(sessionId)) });
        } catch (error) {
            res.status(500).json({ success: false, message: error.message });
        }
    };

    attachment = async (req, res) => {
        try {
            const file = await resolveAttachment(req.params.id);
            res.download(file.filePath, file.fileName);
        } catch (error) {
            res.status(404).json({ success: false, message: error.message });
        }
    };
}

export default new AssistantController();