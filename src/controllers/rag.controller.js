import {
  ensureRagSchema,
  ingestFile,
  listDocuments,
  deleteDocument,
  retrieveContext,
  askKnowledgeBase,
  getRagStatus,
} from "../services/rag.service.js";

export async function status(_req, res) {
  try {
    res.json({ success: true, data: await getRagStatus() });
  } catch (error) {
    res.status(503).json({ success: false, message: error.message });
  }
}
export async function documents(_req, res) {
  try {
    await ensureRagSchema();
    res.json({ success: true, data: await listDocuments() });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}
export async function upload(req, res) {
  try {
    const files = req.files || (req.file ? [req.file] : []);
    if (!files.length)
      return res
        .status(400)
        .json({ success: false, message: "Choose at least one document." });
    const results = [];
    for (const file of files) results.push(await ingestFile(file));
    res
      .status(201)
      .json({
        success: true,
        data: results,
        message: `${results.length} document(s) indexed successfully.`,
      });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
}
export async function remove(req, res) {
  try {
    res.json({
      success: true,
      data: await deleteDocument(req.params.id),
      message: "Document and its vectors deleted.",
    });
  } catch (error) {
    res.status(404).json({ success: false, message: error.message });
  }
}
export async function search(req, res) {
  try {
    res.json({
      success: true,
      data: await retrieveContext(req.body.query, req.body.limit),
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
}
export async function ask(req, res) {
  try {
    res.json({
      success: true,
      data: await askKnowledgeBase(req.body.question, req.body.limit),
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
}
