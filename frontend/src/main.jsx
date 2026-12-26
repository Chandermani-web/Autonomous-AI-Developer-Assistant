import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  Archive,
  Bot,
  BookOpen,
  Clock3,
  Cpu,
  Database,
  FileText,
  History,
  Mail,
  MessageSquare,
  Plus,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Workflow,
  RefreshCw,
  Save,
  Search,
  AlertCircle,
  UploadCloud,
  Trash2,
  FileUp,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import "./style.css";
import ApprovalCard from "./ApprovalCard.jsx";
import Timeline from "./Timeline.jsx";
import GitHub from "./GitHub.jsx";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const api = async (url, options = {}) => {
  const isForm = options.body instanceof FormData;
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(isForm ? {} : { "Content-Type": "application/json" }),
      ...(options.headers || {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.success === false)
    throw new Error(body.message || `Request failed (${response.status})`);
  return body.data ?? body;
};
const initialMessages = [
  {
    role: "assistant",
    content: "Hello. I’m Astra. What would you like to work on?",
  },
];

function App() {
  const [page, setPage] = useState("chat");
  const [sessions, setSessions] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [approval, setApproval] = useState(null);
  const [steps, setSteps] = useState([]);
  const [loading, setLoading] = useState(false);
  const [overview, setOverview] = useState(null);
  const [settings, setSettings] = useState({
    worker: { sendEnabled: true, deleteEnabled: true, concurrency: 2 },
    models: { primary: "", fallback: "", fast: "", summarization: "" },
  });
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [ragStatus, setRagStatus] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [question, setQuestion] = useState("");
  const [ragAnswer, setRagAnswer] = useState(null);
  const [asking, setAsking] = useState(false);

  const endRef = useRef(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages, page]);

  const refresh = async () => {
    try {
      const [s, o] = await Promise.all([
        api("/api/dashboard/sessions"),
        api("/api/dashboard/overview"),
      ]);
      setSessions(s || []);
      setOverview(o || null);
    } catch (error) {
      setNotice(error.message);
    }
  };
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
  useEffect(() => {
    refresh();
    api("/api/dashboard/settings")
      .then(setSettings)
      .catch((error) => setNotice(error.message));
  }, []);
  useEffect(() => {
    if (page === "knowledge") refreshRag();
  }, [page]);

  const loadSession = async (id) => {
    setSteps([]);
    setApproval(null);
    fetchApproval(id).catch((error) => setNotice(error.message));
    setLoading(true);
    try {
      const data = await api(`/api/dashboard/sessions/${id}/messages`);
      setSessionId(id);
      setMessages(
        data?.length
          ? data.map((m) => ({ role: m.role, content: m.content }))
          : initialMessages,
      );
      setPage("chat");
    } catch (error) {
      setNotice(error.message);
    } finally {
      setLoading(false);
    }
  };
  const newChat = () => {
    setSessionId(null);
    setApproval(null);
    setSteps([]);
    setMessages(initialMessages);
    setPage("chat");
  };

  const send = async () => {
    const text = input.trim();
    if (!text || busy || approval) return;
    setInput("");
    setMessages((current) => [...current, { role: "user", content: text }]);
    setSteps([]);
    await run("/api/assistant/chat/stream", { message: text, sessionId });
  };

  const askGitHub = async (text, agent) => {
    if (busy || approval) return;
    setPage("chat");
    setSteps([]);
    setMessages((current) => [...current, { role: "user", content: text }]);
    await run("/api/assistant/chat/stream", { message: text, sessionId, agent });
  };

  const decide = async (approved, confirmation) => {
    if (busy || !approval) return;
    const pending = approval;
    setApproval(null);
    await run("/api/assistant/approval", { sessionId: pending.sessionId, approvalId: pending.id, approved, confirmation });
  };

  const fetchApproval = async (id) => {
    const response = await fetch(`/api/assistant/sessions/${id}/approval`);
    const data = await response.json();
    setApproval(data.approval ? { ...data.approval, sessionId: id } : null);
  };

  const run = async (url, payload) => {
    setBusy(true);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok)
        throw new Error(
          (await response.json()).message || "Unable to contact Astra",
        );
      const reader = response.body.getReader(),
        decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() || "";
        for (const chunk of events) {
          const event = (chunk.match(/^event: (.+)$/m) || [])[1];
          const raw = (chunk.match(/^data: (.+)$/m) || [])[1];
          if (!raw) continue;
          const data = JSON.parse(raw);
          if (event === "session") setSessionId(data.sessionId);
          if (event === "token")
            setMessages((current) => {
              const copy = [...current],
                last = copy[copy.length - 1];
              if (last?.role === "assistant" && last.streaming)
                copy[copy.length - 1] = {
                  ...last,
                  content: last.content + data.content,
                };
              else
                copy.push({
                  role: "assistant",
                  content: data.content,
                  streaming: true,
                });
              return copy;
            });
          if (event === "step")
            setSteps((current) => current.some((s) => s.id === data.id)
              ? current.map((s) => (s.id === data.id ? { ...s, ...data, input: data.input || s.input } : s))
              : [...current, data]);
          if (event === "approval")
            setApproval({ ...data.approval, sessionId: data.sessionId });
          if (event === "error") throw new Error(data.message);
        }
      }
    } catch (error) {
      setNotice(error.message);
      setMessages((current) => [
        ...current,
        { role: "assistant", content: `I ran into an error: ${error.message}` },
      ]);
      // The action may still be waiting; ask the server.
      const id = payload.sessionId;
      if (id) await fetchApproval(id).catch(() => {});
    } finally {
      setMessages((current) =>
        current.map((item) => ({ ...item, streaming: false })),
      );
      setBusy(false);
      refresh();
    }
  };
  const saveSettings = async () => {
    try {
      const data = await api("/api/dashboard/settings", {
        method: "PUT",
        body: JSON.stringify(settings),
      });
      setNotice(data.message || "Settings saved");
    } catch (error) {
      setNotice(error.message);
    }
  };
  const uploadFiles = async () => {
    if (!selectedFiles.length || uploading) return;
    const form = new FormData();
    selectedFiles.forEach((file) => form.append("files", file));
    setUploading(true);
    try {
      const data = await api("/api/rag/documents", {
        method: "POST",
        body: form,
      });
      setNotice(data.message || "Documents indexed");
      setSelectedFiles([]);
      const picker = document.getElementById("rag-file-picker");
      if (picker) picker.value = "";
      await refreshRag();
      refresh();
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
      setRagAnswer(
        await api("/api/rag/ask", {
          method: "POST",
          body: JSON.stringify({ question: question.trim(), limit: 5 }),
        }),
      );
    } catch (error) {
      setNotice(error.message);
    } finally {
      setAsking(false);
    }
  };
  const deleteDocument = async (id) => {
    if (!window.confirm("Delete this document and all its indexed vectors?"))
      return;
    try {
      await api(`/api/rag/documents/${id}`, { method: "DELETE" });
      setNotice("Document deleted");
      await refreshRag();
      refresh();
    } catch (error) {
      setNotice(error.message);
    }
  };

  const nav = [
    ["chat", "Chat & Process", MessageSquare],
    ["github", "GitHub", MessageSquare],
    ["history", "Chat History", History],
    ["knowledge", "Knowledge Base", BookOpen],
    ["reports", "Reports & Activity", Activity],
    ["settings", "Models & Workers", Settings],
  ];
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brandmark">
            <Sparkles size={19} />
          </div>
          <div>
            <b>ASTRA</b>
            <small>PERSONAL AI SYSTEM</small>
          </div>
        </div>
        <button className="newchat" onClick={newChat}>
          <Plus size={17} /> New conversation
        </button>
        <div className="navlabel">WORKSPACE</div>
        {nav.map(([id, label, Icon]) => (
          <button
            key={id}
            className={`navitem ${page === id ? "active" : ""}`}
            onClick={() => setPage(id)}
          >
            <Icon size={17} />
            <span>{label}</span>
            {page === id && <i />}
          </button>
        ))}
        <div className="sidebottom">
          <div className="statusdot" />
          <span>Workspace ready</span>
          <span className="version">v2.0</span>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="crumb">
            <span>Workspace</span>
            <b>/</b>
            <strong>{nav.find((item) => item[0] === page)?.[1]}</strong>
          </div>
          <div className="topright">
            <span className="online">
              <i /> API workspace
            </span>
            <button
              className="iconbtn"
              onClick={() => {
                refresh();
                if (page === "knowledge") refreshRag();
              }}
              title="Refresh"
            >
              <RefreshCw size={16} />
            </button>
            <div className="avatar">A</div>
          </div>
        </header>
        {notice && (
          <div className="notice" onClick={() => setNotice("")}>
            {notice}
            <button>×</button>
          </div>
        )}

        {page === "chat" && (
          <section className="chatpage">
            <div className="chathead">
              <div>
                <div className="eyebrow">ASTRA ASSISTANT</div>
                <h1>What can I help you with?</h1>
                <p>
                  Run tasks, research topics, manage tools and review each
                  process.
                </p>
              </div>
              <span className="pill">
                <span /> Agent ready
              </span>
            </div>
            <div className="chatlayout">
              <div className="conversation">
                <div className="messages">
  {messages.map((message, index) => (
    <div
      key={index}
      className={`message ${message.role === "user" ? "user" : ""}`}
    >
      <div className="msgavatar">
        {message.role === "user" ? "Y" : <Sparkles size={15} />}
      </div>
      <div className="msgbody">
        <div className="msgname">
          {message.role === "user" ? "YOU" : "ASTRA"}
        </div>
        {message.role === "user" ? (
          <div className="bubble">{message.content}</div>
        ) : (
          <div className="bubble markdown">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              disallowedElements={["img"]}
              components={{
                a: ({ node, ...props }) => (
                  <a {...props} target="_blank" rel="noopener noreferrer" />
                ),
                table: ({ node, ...props }) => (
                  <div className="tablewrap">
                    <table {...props} />
                  </div>
                ),
              }}
            >
              {message.content}
            </ReactMarkdown>
            {message.streaming && <span className="cursor">▋</span>}
          </div>
        )}
      </div>
    </div>
  ))}
  <Timeline steps={steps} busy={busy} />
  {approval && <ApprovalCard approval={approval} busy={busy} onDecide={decide} />}
  {busy && (
    <div className="typing">
      <span />
      <span />
      <span /> Astra is processing
    </div>
  )}
  <div ref={endRef} />
</div>
                <div className="composer">
                  <textarea
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        send();
                      }
                    }}
                    placeholder="Message Astra…"
                    rows="1"
                  />
                  <button onClick={send} disabled={busy || !!approval || !input.trim()}>
                    <Send size={17} />
                  </button>
                  <div className="composerhint">
                    Enter to send · Shift + Enter for new line
                  </div>
                </div>
              </div>
              <aside className="processpanel">
                <div className="paneltitle">
                  <Workflow size={16} /> PROCESS MONITOR
                </div>
                <div className="processstate">
                  <div className="pulse">
                    <Bot size={19} />
                  </div>
                  <div>
                    <b>{busy ? "Executing task" : "Waiting for instruction"}</b>
                    <small>
                      {busy
                        ? "Agent is processing your request"
                        : "Astra agent is available"}
                    </small>
                  </div>
                </div>
                <div className="metricline">
                  <span>Current session</span>
                  <b>
                    {sessionId ? sessionId.slice(0, 8) + "…" : "Not started"}
                  </b>
                </div>
                <div className="metricline">
                  <span>Messages</span>
                  <b>{messages.length - 1}</b>
                </div>
                <div className="metricline">
                  <span>Agent framework</span>
                  <b>LangGraph</b>
                </div>
                <div className="paneldivider" />
                <div className="paneltitle">
                  <Clock3 size={15} /> RECENT SESSIONS
                </div>
                {sessions.slice(0, 5).map((item) => (
                  <button
                    className="recent"
                    key={item.id}
                    onClick={() => loadSession(item.id)}
                  >
                    <MessageSquare size={14} />
                    <span>{item.title || "New conversation"}</span>
                  </button>
                ))}
                {!sessions.length && (
                  <small className="muted">
                    Your recent conversations will appear here.
                  </small>
                )}
              </aside>
            </div>
          </section>
        )}

        {page === "github" && <GitHub onAsk={askGitHub} disabled={busy || !!approval} />}
        {page === "knowledge" && (
          <section className="contentpage knowledgepage">
            <div className="pageintro">
              <div className="eyebrow">RETRIEVAL-AUGMENTED GENERATION</div>
              <h1>Knowledge base</h1>
              <p>
                Upload private documents, index their content and ask Astra
                questions grounded in those sources.
              </p>
            </div>
            <div className="ragstats">
              <div className="ragstat">
                <Database size={18} />
                <span>
                  <small>Vector database</small>
                  <b>{ragStatus?.qdrant || "Checking…"}</b>
                </span>
              </div>
              <div className="ragstat">
                <FileText size={18} />
                <span>
                  <small>Indexed documents</small>
                  <b>{ragStatus?.documents ?? "—"}</b>
                </span>
              </div>
              <div className="ragstat">
                <Workflow size={18} />
                <span>
                  <small>Indexed chunks</small>
                  <b>{ragStatus?.chunks ?? "—"}</b>
                </span>
              </div>
              <div className="ragstat">
                <Cpu size={18} />
                <span>
                  <small>Embedding model</small>
                  <b>{ragStatus?.embeddingModel || "—"}</b>
                </span>
              </div>
            </div>
            {ragStatus && !ragStatus.enabled && (
              <div className="ragwarning">
                <AlertCircle size={17} /> Configure QDRANT_URL, QDRANT_API_KEY
                and HUGGINGFACE_API_KEY in the backend .env file, then restart
                Astra.
              </div>
            )}
            <div className="raggrid">
              <div className="settingcard uploadcard">
                <div className="settingtitle">
                  <div className="reporticon">
                    <UploadCloud />
                  </div>
                  <div>
                    <h2>Upload documents</h2>
                    <p>Multiple files can be indexed in one upload.</p>
                  </div>
                </div>
                <label className="dropzone" htmlFor="rag-file-picker">
                  <FileUp size={26} />
                  <b>Choose files to upload</b>
                  <span>
                    PDF, DOCX, TXT, MD, CSV, JSON, LOG · Up to 15 MB each
                  </span>
                  <input
                    id="rag-file-picker"
                    type="file"
                    multiple
                    accept=".pdf,.docx,.txt,.md,.markdown,.csv,.json,.log"
                    onChange={(event) =>
                      setSelectedFiles(Array.from(event.target.files || []))
                    }
                  />
                </label>
                {selectedFiles.length > 0 && (
                  <div className="selectedfiles">
                    {selectedFiles.map((file, index) => (
                      <div key={`${file.name}-${index}`}>
                        <FileText size={14} />
                        <span>{file.name}</span>
                        <small>{(file.size / 1024 / 1024).toFixed(2)} MB</small>
                      </div>
                    ))}
                  </div>
                )}
                <button
                  className="primary uploadbutton"
                  disabled={!selectedFiles.length || uploading}
                  onClick={uploadFiles}
                >
                  <UploadCloud size={16} />
                  {uploading
                    ? "Indexing documents…"
                    : `Upload and index ${selectedFiles.length || "files"}`}
                </button>
              </div>
              <div className="settingcard askcard">
                <div className="settingtitle">
                  <div className="reporticon">
                    <Sparkles />
                  </div>
                  <div>
                    <h2>Ask your documents</h2>
                    <p>
                      Answers are generated from retrieved document passages.
                    </p>
                  </div>
                </div>
                <label className="field">
                  <span>Your question</span>
                  <textarea
                    className="ragquestion"
                    value={question}
                    onChange={(event) => setQuestion(event.target.value)}
                    placeholder="Ask a question about your uploaded files…"
                    rows={4}
                  />
                </label>
                <button
                  className="primary"
                  disabled={!question.trim() || asking || !ragStatus?.documents}
                  onClick={askRag}
                >
                  <Search size={16} />
                  {asking ? "Searching and generating…" : "Ask knowledge base"}
                </button>
                {ragAnswer && (
                  <div className="raganswer">
                    <b>ASTRA ANSWER</b>
                    <p>{ragAnswer.answer}</p>
                    {ragAnswer.sources?.length > 0 && (
                      <div className="ragcitations">
                        <b>Retrieved sources</b>
                        {ragAnswer.sources.map((source, index) => (
                          <span
                            key={`${source.documentId}-${source.chunkIndex}-${index}`}
                          >
                            [{index + 1}] {source.filename} · chunk{" "}
                            {source.chunkIndex + 1} · score{" "}
                            {source.score.toFixed(3)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
            <div className="sectionhead">
              <h2>Indexed documents</h2>
              <span>{documents.length} files in your knowledge base</span>
            </div>
            <div className="historylist documentlist">
              {documents.map((document) => (
                <div className="historyrow" key={document.id}>
                  <div className="historyicon">
                    <FileText size={18} />
                  </div>
                  <div className="historytext">
                    <b>{document.filename}</b>
                    <small>
                      {document.chunk_count} chunks ·{" "}
                      {(Number(document.file_size || 0) / 1024 / 1024).toFixed(
                        2,
                      )}{" "}
                      MB · {new Date(document.created_at).toLocaleString()}
                    </small>
                  </div>
                  <span className={`docstatus ${document.status}`}>
                    {document.status === "ready" ? (
                      <CheckCircle2 size={13} />
                    ) : (
                      <XCircle size={13} />
                    )}{" "}
                    {document.status}
                  </span>
                  <button
                    className="iconbtn dangerbtn"
                    title="Delete document"
                    onClick={() => deleteDocument(document.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
              {!documents.length && (
                <div className="empty">
                  No documents indexed yet. Upload your first PDF, DOCX or text
                  file above.
                </div>
              )}
            </div>
          </section>
        )}

        {page === "history" && (
          <section className="contentpage">
            <div className="pageintro">
              <div className="eyebrow">CONVERSATION ARCHIVE</div>
              <h1>Chat history</h1>
              <p>
                Open a previous conversation and continue where you left off.
              </p>
            </div>
            <div className="searchbar">
              <Search size={16} />
              <input
                placeholder="Search conversations"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <div className="historylist">
              {sessions
                .filter((item) =>
                  (item.title || "")
                    .toLowerCase()
                    .includes(search.toLowerCase()),
                )
                .map((item) => (
                  <div className="historyrow" key={item.id}>
                    <div className="historyicon">
                      <MessageSquare size={18} />
                    </div>
                    <div className="historytext">
                      <b>{item.title || "New conversation"}</b>
                      <small>
                        {new Date(item.updated_at).toLocaleString()} ·{" "}
                        {item.message_count || 0} messages
                      </small>
                    </div>
                    <button
                      className="secondary"
                      onClick={() => loadSession(item.id)}
                    >
                      Open conversation
                    </button>
                    <button
                      className="iconbtn"
                      title="Archive"
                      onClick={async () => {
                        await api(
                          `/api/dashboard/sessions/${item.id}/archive`,
                          { method: "PATCH" },
                        );
                        refresh();
                      }}
                    >
                      <Archive size={16} />
                    </button>
                  </div>
                ))}
              {!sessions.length && (
                <div className="empty">No saved conversations yet.</div>
              )}
            </div>
          </section>
        )}

        {page === "reports" && (
          <section className="contentpage">
            <div className="pageintro">
              <div className="eyebrow">SYSTEM OBSERVABILITY</div>
              <h1>Reports & activity</h1>
              <p>
                Review Astra's stored conversations and connected workflow
                records.
              </p>
            </div>
            <div className="statgrid">
              <Stat
                icon={MessageSquare}
                label="Conversations"
                value={overview?.sessions ?? "—"}
                hint="Saved chat sessions"
              />
              <Stat
                icon={Activity}
                label="Messages"
                value={overview?.messages ?? "—"}
                hint="Persisted chat records"
              />
              <Stat
                icon={FileText}
                label="RAG documents"
                value={overview?.documents ?? "—"}
                hint="Documents indexed"
              />
              <Stat
                icon={Workflow}
                label="Workers"
                value="2 queues"
                hint="Email send & delete workers"
              />
            </div>
            <div className="reportgrid">
              <Report
                icon={Mail}
                title="Mail operations"
                text="Send/delete worker success and failure events are recorded without storing email bodies."
                tag="Queue integration present"
              />
              <Report
                icon={FileText}
                title="Document operations"
                text="DOCX, XLSX and CSV generation outcomes are logged with file metadata."
                tag="Tool integration present"
              />
              <Report
                icon={Workflow}
                title="Process activity"
                text="Chat messages and session activity are stored in PostgreSQL."
                tag="Chat audit available"
              />
              <Report
                icon={Cpu}
                title="Knowledge retrieval"
                text="Uploaded documents are chunked, embedded and indexed in Qdrant Cloud for semantic retrieval."
                tag="RAG integration"
              />
            </div>
            <div className="sectionhead">
              <h2>Recent operations</h2>
              <span>Mail · documents · process · workers</span>
            </div>
            <div className="activitytable">
              {(overview?.activity || []).map((item) => (
                <div className="activityevent" key={item.id}>
                  <span>
                    <b>{item.category}</b> · {item.action}
                    <small>{new Date(item.created_at).toLocaleString()}</small>
                  </span>
                  <em className={item.status === "success" ? "ok" : "bad"}>
                    {item.status}
                  </em>
                </div>
              ))}
              {!overview?.activity?.length && (
                <p className="muted">
                  No worker or document events recorded yet.
                </p>
              )}
            </div>
          </section>
        )}

        {page === "settings" && (
          <section className="contentpage">
            <div className="pageintro">
              <div className="eyebrow">RUNTIME CONFIGURATION</div>
              <h1>Models & workers</h1>
              <p>
                Manage model routing and background worker preferences from the
                dashboard.
              </p>
            </div>
            <div className="settingsgrid">
              <div className="settingcard">
                <div className="settingtitle">
                  <div className="reporticon">
                    <Cpu />
                  </div>
                  <div>
                    <h2>LLM routing</h2>
                    <p>Choose model identifiers for each task.</p>
                  </div>
                </div>
                <Field
                  label="Primary conversation model"
                  value={settings.models.primary}
                  onChange={(value) =>
                    setSettings((current) => ({
                      ...current,
                      models: { ...current.models, primary: value },
                    }))
                  }
                  placeholder="openrouter model id"
                />
                <Field
                  label="Fallback model"
                  value={settings.models.fallback}
                  onChange={(value) =>
                    setSettings((current) => ({
                      ...current,
                      models: { ...current.models, fallback: value },
                    }))
                  }
                  placeholder="groq model id"
                />
                <Field
                  label="Summarization model"
                  value={settings.models.summarization}
                  onChange={(value) =>
                    setSettings((current) => ({
                      ...current,
                      models: { ...current.models, summarization: value },
                    }))
                  }
                  placeholder="mistral model id"
                />
                <p className="hint">
                  <ShieldCheck size={14} /> API keys stay in your server-side
                  .env file and are never shown here.
                </p>
              </div>
              <div className="settingcard">
                <div className="settingtitle">
                  <div className="reporticon">
                    <Workflow />
                  </div>
                  <div>
                    <h2>Background workers</h2>
                    <p>Control email queue worker preferences.</p>
                  </div>
                </div>
                <Toggle
                  label="Email send worker enabled"
                  checked={settings.worker.sendEnabled}
                  onChange={(value) =>
                    setSettings((current) => ({
                      ...current,
                      worker: { ...current.worker, sendEnabled: value },
                    }))
                  }
                />
                <Toggle
                  label="Email delete worker enabled"
                  checked={settings.worker.deleteEnabled}
                  onChange={(value) =>
                    setSettings((current) => ({
                      ...current,
                      worker: { ...current.worker, deleteEnabled: value },
                    }))
                  }
                />
                <label className="field">
                  <span>Worker concurrency</span>
                  <select
                    value={settings.worker.concurrency}
                    onChange={(event) =>
                      setSettings((current) => ({
                        ...current,
                        worker: {
                          ...current.worker,
                          concurrency: Number(event.target.value),
                        },
                      }))
                    }
                  >
                    <option value="1">1 job</option>
                    <option value="2">2 jobs</option>
                    <option value="3">3 jobs</option>
                    <option value="5">5 jobs</option>
                    <option value="10">10 jobs</option>
                  </select>
                </label>
                <div className="workerinfo">
                  <AlertCircle size={15} /> Settings are stored in PostgreSQL.
                  Runtime model and worker processes need a restart/reload
                  integration before changes take effect.
                </div>
              </div>
            </div>
            <div className="savebar">
              <span>Changes are saved to Astra configuration storage.</span>
              <button className="primary" onClick={saveSettings}>
                <Save size={16} /> Save settings
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
function Stat({ icon: Icon, label, value, hint }) {
  return (
    <div className="stat">
      <div className="stathead">
        <span>{label}</span>
        <Icon size={17} />
      </div>
      <b>{value}</b>
      <small>{hint}</small>
    </div>
  );
}
function Field({ label, value, onChange, placeholder }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        value={value || ""}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
      />
    </label>
  );
}
function Toggle({ label, checked, onChange }) {
  return (
    <label className="toggle">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={!!checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <i />
    </label>
  );
}
function Report({ icon: Icon, title, text, tag }) {
  return (
    <div className="reportcard">
      <div className="reporticon">
        <Icon />
      </div>
      <div>
        <h3>{title}</h3>
        <p>{text}</p>
        <span className="tag green">{tag}</span>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
