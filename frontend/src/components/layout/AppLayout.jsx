import {
  Activity,
  Archive,
  BookOpen,
  History,
  MessageSquare,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
} from "lucide-react";

const navigation = [
  { id: "chat", label: "Chat & Process", icon: MessageSquare },
  { id: "github", label: "GitHub", icon: MessageSquare },
  { id: "history", label: "Chat History", icon: History },
  { id: "knowledge", label: "Knowledge Base", icon: BookOpen },
  { id: "reports", label: "Reports & Activity", icon: Activity },
  { id: "settings", label: "Models & Workers", icon: Settings },
];

export default function AppLayout({
  page,
  setPage,
  notice,
  setNotice,
  onNewChat,
  onRefresh,
  children,
}) {
  const activePage = navigation.find((item) => item.id === page);

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brandmark"><Sparkles size={19} /></div>
          <div><b>ASTRA</b><small>PERSONAL AI SYSTEM</small></div>
        </div>
        <button className="newchat" onClick={onNewChat}>
          <Plus size={17} /> New conversation
        </button>
        <div className="navlabel">WORKSPACE</div>
        {navigation.map(({ id, label, icon: Icon }) => (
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
            <span>Workspace</span><b>/</b>
            <strong>{activePage?.label}</strong>
          </div>
          <div className="topright">
            <span className="online"><i /> API workspace</span>
            <button className="iconbtn" onClick={onRefresh} title="Refresh">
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
        {children}
      </main>
    </div>
  );
}
