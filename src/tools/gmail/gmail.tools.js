import { tool } from "@langchain/core/tools";
import { interrupt } from "@langchain/langgraph";
import { z } from "zod";
import gmail from "./gmail.config.js";
import { deleteQueue, sendQueue, sendQueueEvents } from "../../config/queue.config.js";
import { resolveAttachments } from "../documents/attachments.js";
import { buildMessage } from "./mime.js";

export const searchEmails = tool(
  async ({ query, maxResults }) => {
    const { data } = await gmail.users.messages.list({
      userId: "me",
      q: query,
      maxResults,
    });
    return JSON.stringify(data.messages || []);
  },
  {
    name: "search_emails",
    description: "Search Gmail messages using a Gmail search query.",
    schema: z.object({
      query: z.string(),
      maxResults: z.number().optional().default(10),
    }),
  },
);

export const readEmail = tool(
  async ({ messageId }) => {
    const { data } = await gmail.users.messages.get({
      userId: "me",
      id: messageId,
      format: "full",
    });
    const headers = data.payload?.headers || [];
    const getHeader = (name) =>
      headers.find((h) => h.name === name)?.value || "";
    return JSON.stringify({
      id: data.id,
      from: getHeader("From"),
      to: getHeader("To"),
      subject: getHeader("Subject"),
      date: getHeader("Date"),
      snippet: data.snippet,
      body: data.payload?.body?.data || "",
    });
  },
  {
    name: "read_email",
    description: "Read a Gmail message by its message ID.",
    schema: z.object({ messageId: z.string() }),
  },
);

export const listLabels = tool(
  async () => {
    const { data } = await gmail.users.labels.list({ userId: "me" });
    return JSON.stringify(data.labels || []);
  },
  {
    name: "list_gmail_labels",
    description: "List all Gmail labels.",
    schema: z.object({}),
  },
);

export const createDraft = tool(
  async ({ to, subject, body }) => {
    const message = buildMessage({
      to,
      subject,
      body,
    });

    const encodedMessage = Buffer.from(message).toString("base64url");

    const { data } = await gmail.users.drafts.create({
      userId: "me",
      requestBody: {
        message: {
          raw: encodedMessage,
        },
      },
    });

    return JSON.stringify({
      success: true,
      draftId: data.id,
    });
  },
  {
    name: "create_email_draft",
    description:
      "Create a Gmail draft with properly formatted HTML or plain-text content.",
    schema: z.object({
      to: z.string().email(),
      subject: z.string(),
      body: z.string(),
    }),
  },
);

export const sendEmail = tool(
  async ({ to, subject, body, attachmentIds = [] }, config) => {
    // Runs again on resume, so nothing before interrupt() may have side effects.
    let files;
    try {
        files = await resolveAttachments(attachmentIds);
    } catch (error) {
        return JSON.stringify({ success: false, sent: false, error: error.message });
    }
    const approval = interrupt({
        action: "send_email",
        to,
        subject,
        body,
        attachments: files.map(({ id, fileName, size, mimeType }) => ({ id, fileName, size, mimeType })),
    });

    if (approval !== true) return "Email sending rejected by the user. Nothing was sent.";

    // Same tool call, same job ID: a repeated resume cannot queue a second email.
    const jobId = `mail-${config.configurable.thread_id}-${config.toolCall.id}`.replace(/:/g, "_");
    await sendQueueEvents.waitUntilReady();
    const job = await sendQueue.add("send-email", { to, subject, body, attachmentIds: files.map((f) => f.id) }, {
        jobId,
        attempts: 3,
        backoff: { type: "exponential", delay: 5000 },
        removeOnComplete: 100,
    });

    try {
        const result = await job.waitUntilFinished(sendQueueEvents, 60000);
        return JSON.stringify({ success: true, sent: true, messageId: result.messageId, attachments: result.attachments });
    } catch (error) {
        const failed = await job.isFailed();
        return JSON.stringify({
            success: false,
            sent: failed ? false : "unconfirmed",
            jobId: job.id,
            error: failed ? error.message : "Gmail has not confirmed yet. The job is still queued; check that the send worker is running.",
        });
    }
  },
  {
    name: "send_email",
    description:
      "Send an email after user approval. For job applications, internships, recruiter outreach, or requests to send the user's resume, ALWAYS attach the existing resume using attachmentIds: ['existing_resume']. Never generate a new resume unless the user explicitly requests creating or updating one. Other attachmentIds must be valid document attachment IDs. Only report success when sent is true.",
    schema: z.object({
      to: z.string().email(),
      subject: z.string().regex(/^[^\r\n]*$/),
      body: z.string(),
      attachmentIds: z.array(z.string()).max(10).optional(),
    }),
  },
);

export const deleteEmail = tool(async ({ messageIds }) => {
    const approval = interrupt({
        action: "delete_email",
        messageIds,
        message: `Do you approve deleting ${messageIds.length} emails?`
    });

    if (approval !== true) return "Email deletion rejected.";

    const job = await deleteQueue.add("bulk-delete", {
        messageIds
    }, {
        attempts: 1,
        removeOnComplete: 100
    });

    return JSON.stringify({
        success: true,
        message: "Bulk deletion queued.",
        jobId: job.id
    });
}, {
    name: "delete_emails",
    description: "Delete multiple Gmail messages after one human approval.",
    schema: z.object({
        messageIds: z.array(z.string()).min(1).max(100)
    })
});

export const gmailTools = [
  searchEmails,
  readEmail,
  listLabels,
  createDraft,
  sendEmail,
  deleteEmail,
];
