import { Worker, UnrecoverableError } from "bullmq";
import { loadAttachments } from "../../tools/documents/attachments.js";
import { buildMessage } from "../../tools/gmail/mime.js";
import IORedis from "ioredis";
import gmail from "../../tools/gmail/gmail.config.js";
import bullmqRedis from "../../config/bullmq.redis.js";
import dotenv from "dotenv";
import pool from "../../config/database.js";
import { logActivity } from "../../utils/activity.logger.js";
dotenv.config();

// const connection = new IORedis(process.env.REDIS_URL, {
//     maxRetriesPerRequest: null
// });

let workerSettings = { sendEnabled: true, concurrency: 2 };
try {
  const { rows } = await pool.query(
    `SELECT value FROM app_settings WHERE key = 'worker' LIMIT 1`,
  );
  workerSettings = { ...workerSettings, ...(rows[0]?.value || {}) };
} catch {}

const sendWorker = workerSettings.sendEnabled
  ? new Worker(
      "sendEmailQueue",
      async (job) => {
        const { to, subject, body, attachmentIds = [] } = job.data;

        try {
          const attachments = await loadAttachments(attachmentIds);
          const { data } = await gmail.users.messages.send({
            userId: "me",
            requestBody: {},
            media: {
              mimeType: "message/rfc822",
              body: buildMessage({ to, subject, body, attachments }),
            },
          });
          return {
            success: true,
            messageId: data.id,
            attachments: attachments.map((file) => file.fileName),
          };
        } catch (error) {
          // Retry only rate limits, where Gmail did not accept the message. Retrying other errors could send twice.
          if (Number(error.code ?? error.response?.status) === 429) throw error;
          throw new UnrecoverableError(error.message);
        }
      },
      {
        connection: bullmqRedis,
        concurrency: Number(workerSettings.concurrency) || 2,
        limiter: { max: 5, duration: 1000 },
      },
    )
  : null;
if (!sendWorker) console.log("Send worker disabled by Astra settings.");
if (sendWorker)
  logActivity("worker", "send_worker_started", "success", {
    concurrency: Number(workerSettings.concurrency) || 2,
  });

sendWorker?.on("completed", (job) => {
  console.log(`Send job ${job.id} completed`);
  logActivity("mail", "send_email", "success", {
    jobId: job.id,
    messageId: job.returnvalue?.messageId,
  });
});

sendWorker?.on("failed", (job, error) => {
  console.error(`Send job ${job?.id} failed:`, error.message);
  logActivity("mail", "send_email", "failed", {
    jobId: job?.id,
    error: error.message,
  });
});
