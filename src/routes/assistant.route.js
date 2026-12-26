import { Router } from "express";
import assistantController from "../controllers/assistant.controller.js";

const router = Router();

router.post("/chat", assistantController.chat);
router.post("/chat/stream", assistantController.stream);
router.get("/sessions", assistantController.sessions);
router.post("/approval", assistantController.approve);
router.get("/sessions/:sessionId/approval", assistantController.pendingApproval);
router.get("/attachments/:id", assistantController.attachment);
export default router;