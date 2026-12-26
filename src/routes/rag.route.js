import { Router } from "express";
import multer from "multer";
import { status, documents, upload, remove, search, ask } from "../controllers/rag.controller.js";

const router = Router();
const maxFileBytes = Number(process.env.RAG_MAX_FILE_BYTES || 15 * 1024 * 1024);
const uploader = multer({ storage: multer.memoryStorage(), limits: { fileSize: maxFileBytes, files: 10 } });
router.get("/status", status);
router.get("/documents", documents);
router.post("/documents", uploader.array("files", 10), upload);
router.delete("/documents/:id", remove);
router.post("/search", search);
router.post("/ask", ask);
export default router;
