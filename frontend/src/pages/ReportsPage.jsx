import { Activity, Cpu, FileText, Mail, MessageSquare, Workflow } from "lucide-react";

function Stat({ icon: Icon, label, value, hint }) {
  return (
    <div className="stat">
      <div className="stathead"><span>{label}</span><Icon size={17} /></div>
      <b>{value}</b><small>{hint}</small>
    </div>
  );
}

function Report({ icon: Icon, title, text, tag }) {
  return (
    <div className="reportcard">
      <div className="reporticon"><Icon /></div>
      <div><h3>{title}</h3><p>{text}</p><span className="tag green">{tag}</span></div>
    </div>
  );
}

export default function ReportsPage({ overview }) {
  return (
    <section className="contentpage">
      <div className="pageintro">
        <div className="eyebrow">SYSTEM OBSERVABILITY</div>
        <h1>Reports & activity</h1>
        <p>Review Astra's stored conversations and connected workflow records.</p>
      </div>
      <div className="statgrid">
        <Stat icon={MessageSquare} label="Conversations" value={overview?.sessions ?? "—"} hint="Saved chat sessions" />
        <Stat icon={Activity} label="Messages" value={overview?.messages ?? "—"} hint="Persisted chat records" />
        <Stat icon={FileText} label="RAG documents" value={overview?.documents ?? "—"} hint="Documents indexed" />
        <Stat icon={Workflow} label="Workers" value="2 queues" hint="Email send & delete workers" />
      </div>
      <div className="reportgrid">
        <Report icon={Mail} title="Mail operations" text="Send/delete worker success and failure events are recorded without storing email bodies." tag="Queue integration present" />
        <Report icon={FileText} title="Document operations" text="DOCX, XLSX and CSV generation outcomes are logged with file metadata." tag="Tool integration present" />
        <Report icon={Workflow} title="Process activity" text="Chat messages and session activity are stored in PostgreSQL." tag="Chat audit available" />
        <Report icon={Cpu} title="Knowledge retrieval" text="Uploaded documents are chunked, embedded and indexed in Qdrant Cloud for semantic retrieval." tag="RAG integration" />
      </div>
      <div className="sectionhead"><h2>Recent operations</h2><span>Mail · documents · process · workers</span></div>
      <div className="activitytable">
        {(overview?.activity || []).map((item) => (
          <div className="activityevent" key={item.id}>
            <span><b>{item.category}</b> · {item.action}<small>{new Date(item.created_at).toLocaleString()}</small></span>
            <em className={item.status === "success" ? "ok" : "bad"}>{item.status}</em>
          </div>
        ))}
        {!overview?.activity?.length && <p className="muted">No worker or document events recorded yet.</p>}
      </div>
    </section>
  );
}
