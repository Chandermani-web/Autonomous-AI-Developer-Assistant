import { Archive, MessageSquare, Search } from "lucide-react";
import { useState } from "react";
import { api } from "../api/client.js";

export default function HistoryPage({ sessions, onLoadSession, onRefresh, setNotice }) {
  const [search, setSearch] = useState("");

  const archiveSession = async (id) => {
    try {
      await api(`/api/dashboard/sessions/${id}/archive`, { method: "PATCH" });
      onRefresh();
    } catch (error) {
      setNotice(error.message);
    }
  };

  return (
    <section className="contentpage">
      <div className="pageintro">
        <div className="eyebrow">CONVERSATION ARCHIVE</div>
        <h1>Chat history</h1>
        <p>Open a previous conversation and continue where you left off.</p>
      </div>
      <div className="searchbar">
        <Search size={16} />
        <input placeholder="Search conversations" value={search} onChange={(event) => setSearch(event.target.value)} />
      </div>
      <div className="historylist">
        {sessions
          .filter((item) => (item.title || "").toLowerCase().includes(search.toLowerCase()))
          .map((item) => (
            <div className="historyrow" key={item.id}>
              <div className="historyicon"><MessageSquare size={18} /></div>
              <div className="historytext">
                <b>{item.title || "New conversation"}</b>
                <small>{new Date(item.updated_at).toLocaleString()} · {item.message_count || 0} messages</small>
              </div>
              <button className="secondary" onClick={() => onLoadSession(item.id)}>Open conversation</button>
              <button className="iconbtn" title="Archive" onClick={() => archiveSession(item.id)}>
                <Archive size={16} />
              </button>
            </div>
          ))}
        {!sessions.length && <div className="empty">No saved conversations yet.</div>}
      </div>
    </section>
  );
}
