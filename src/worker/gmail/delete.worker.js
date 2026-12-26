import { Worker } from "bullmq";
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

// const connection = new IORedis(process.env.REDIS_URL, {
//     maxRetriesPerRequest: null,
//     retryStrategy(times) {
//         return Math.min(times * 1000, 5000);
//     }
// });

let workerSettings = { deleteEnabled: true, concurrency: 2 };
try { const { rows } = await pool.query(`SELECT value FROM app_settings WHERE key = 'worker' LIMIT 1`); workerSettings = { ...workerSettings, ...(rows[0]?.value || {}) }; } catch {}

const deleteWorker = workerSettings.deleteEnabled ? new Worker(
    "deleteEmailQueue", async (job) => {
        const { messageIds } = job.data;
        const results = [];

        for(const messageId of messageIds) {
            try {
                await gmail.users.messages.trash({
                    userId: "me",
                    id: messageId
                });

                results.push({ messageId, success: true });
            } catch (error) {
                results.push({
                    messageId,
                    success: false,
                    error: error.message
                });
            }
        }
        return results;
    },
    { connection: bullmqRedis, concurrency: Number(workerSettings.concurrency) || 2}
) : null;
if (!deleteWorker) console.log("Delete worker disabled by Astra settings.");
if (deleteWorker) logActivity("worker", "delete_worker_started", "success", { concurrency: Number(workerSettings.concurrency) || 2 });

deleteWorker?.on("completed", job => {
    console.log(`Delete job ${job.id} completed`);
    logActivity("mail", "delete_email", "success", { jobId: job.id });
});

deleteWorker?.on("failed", (job, error) => {
    console.error(`Delete job ${job?.id} failed:`, error.message);
    logActivity("mail", "delete_email", "failed", { jobId: job?.id, error: error.message });
});