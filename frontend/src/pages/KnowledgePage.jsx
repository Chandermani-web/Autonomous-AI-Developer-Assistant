import {
  AlertCircle, CheckCircle2, Cpu, Database, FileText, FileUp,
  Search, Sparkles, Trash2, UploadCloud, Workflow, XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api/client.js";

export default function KnowledgePage({ setNotice, onRefresh }) {
  const [ragStatus, setRagStatus] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [question, setQuestion] = useState("");
  const [ragAnswer, setRagAnswer] = useState(null);
  const [asking, setAsking] = useState(false);

  const refreshRag = async () => {
    try {
      const [status, docs] = await Promise.all([
        api("/api/rag/status"),
        api("/api/rag/documents"),
      ]);
      setRagStatus(status);
      setDocuments(docs || []);
    } catch (error) {
      setNotice(error.message);
    }
  };

  useEffect(() => { refreshRag(); }, []);

  const uploadFiles = async () => {
    if (!selectedFiles.length || uploading) return;
    const form = new FormData();
    selectedFiles.forEach((file) => form.append("files", file));
    setUploading(true);
    try {
      const data = await api("/api/rag/documents", { method: "POST", body: form });
      setNotice(data.message || "Documents indexed");
      setSelectedFiles([]);
      const picker = document.getElementById("rag-file-picker");
      if (picker) picker.value = "";
      await refreshRag();
      onRefresh();
    } catch (error) {
      setNotice(error.message);
    } finally {
      setUploading(false);
    }
  };

  const askRag = async () => {
    if (!question.trim() || asking) return;
    setAsking(true);
    setRagAnswer(null);
    try {
      setRagAnswer(await api("/api/rag/ask", {
        method: "POST",
        body: JSON.stringify({ question: question.trim(), limit: 5 }),
      }));
    } catch (error) {
      setNotice(error.message);
    } finally {
      setAsking(false);
    }
  };

  const deleteDocument = async (id) => {
    if (!window.confirm("Delete this document and all its indexed vectors?")) return;
    try {
      await api(`/api/rag/documents/${id}`, { method: "DELETE" });
      setNotice("Document deleted");
      await refreshRag();
      onRefresh();
    } catch (error) {
      setNotice(error.message);
    }
  };

  return (
    <section className="contentpage knowledgepage">
      <div className="pageintro">
        <div className="eyebrow">RETRIEVAL-AUGMENTED GENERATION</div>
        <h1>Knowledge base</h1>
        <p>Upload private documents, index their content and ask Astra questions grounded in those sources.</p>
      </div>
      <div className="ragstats">
        <div className="ragstat"><Database size={18} /><span><small>Vector database</small><b>{ragStatus?.qdrant || "Checking…"}</b></span></div>
        <div className="ragstat"><FileText size={18} /><span><small>Indexed documents</small><b>{ragStatus?.documents ?? "—"}</b></span></div>
        <div className="ragstat"><Workflow size={18} /><span><small>Indexed chunks</small><b>{ragStatus?.chunks ?? "—"}</b></span></div>
        <div className="ragstat"><Cpu size={18} /><span><small>Embedding model</small><b>{ragStatus?.embeddingModel || "—"}</b></span></div>
      </div>
      {ragStatus && !ragStatus.enabled && (
        <div className="ragwarning"><AlertCircle size={17} /> Configure QDRANT_URL, QDRANT_API_KEY and HUGGINGFACE_API_KEY in the backend .env file, then restart Astra.</div>
      )}
      <div className="raggrid">
        <div className="settingcard uploadcard">
          <div className="settingtitle">
            <div className="reporticon"><UploadCloud /></div>
            <div><h2>Upload documents</h2><p>Multiple files can be indexed in one upload.</p></div>
          </div>
          <label className="dropzone" htmlFor="rag-file-picker">
            <FileUp size={26} /><b>Choose files to upload</b>
            <span>PDF, DOCX, TXT, MD, CSV, JSON, LOG · Up to 15 MB each</span>
            <input id="rag-file-picker" type="file" multiple accept=".pdf,.docx,.txt,.md,.markdown,.csv,.json,.log"
              onChange={(event) => setSelectedFiles(Array.from(event.target.files || []))} />
          </label>
          {selectedFiles.length > 0 && (
            <div className="selectedfiles">
              {selectedFiles.map((file, index) => (
                <div key={`${file.name}-${index}`}>
                  <FileText size={14} /><span>{file.name}</span>
                  <small>{(file.size / 1024 / 1024).toFixed(2)} MB</small>
                </div>
              ))}
            </div>
          )}
          <button className="primary uploadbutton" disabled={!selectedFiles.length || uploading} onClick={uploadFiles}>
            <UploadCloud size={16} /> {uploading ? "Indexing documents…" : `Upload and index ${selectedFiles.length || "files"}`}
          </button>
        </div>
        <div className="settingcard askcard">
          <div className="settingtitle">
            <div className="reporticon"><Sparkles /></div>
            <div><h2>Ask your documents</h2><p>Answers are generated from retrieved document passages.</p></div>
          </div>
          <label className="field">
            <span>Your question</span>
            <textarea className="ragquestion" value={question} onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask a question about your uploaded files…" rows={4} />
          </label>
          <button className="primary" disabled={!question.trim() || asking || !ragStatus?.documents} onClick={askRag}>
            <Search size={16} /> {asking ? "Searching and generating…" : "Ask knowledge base"}
          </button>
          {ragAnswer && (
            <div className="raganswer">
              <b>ASTRA ANSWER</b><p>{ragAnswer.answer}</p>
              {ragAnswer.sources?.length > 0 && (
                <div className="ragcitations">
                  <b>Retrieved sources</b>
                  {ragAnswer.sources.map((source, index) => (
                    <span key={`${source.documentId}-${source.chunkIndex}-${index}`}>
                      [{index + 1}] {source.filename} · chunk {source.chunkIndex + 1} · score {source.score.toFixed(3)}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="sectionhead"><h2>Indexed documents</h2><span>{documents.length} files in your knowledge base</span></div>
      <div className="historylist documentlist">
        {documents.map((document) => (
          <div className="historyrow" key={document.id}>
            <div className="historyicon"><FileText size={18} /></div>
            <div className="historytext">
              <b>{document.filename}</b>
              <small>{document.chunk_count} chunks · {(Number(document.file_size || 0) / 1024 / 1024).toFixed(2)} MB · {new Date(document.created_at).toLocaleString()}</small>
            </div>
            <span className={`docstatus ${document.status}`}>
              {document.status === "ready" ? <CheckCircle2 size={13} /> : <XCircle size={13} />} {document.status}
            </span>
            <button className="iconbtn dangerbtn" title="Delete document" onClick={() => deleteDocument(document.id)}><Trash2 size={15} /></button>
          </div>
        ))}
        {!documents.length && <div className="empty">No documents indexed yet. Upload your first PDF, DOCX or text file above.</div>}
      </div>
    </section>
  );
}
