import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
import AppLayout from "./components/layout/AppLayout.jsx";
import ChatPage from "./pages/ChatPage.jsx";
import GitHub from "./components/github/GitHub.jsx";
import KnowledgePage from "./pages/KnowledgePage.jsx";
import HistoryPage from "./pages/HistoryPage.jsx";
import ReportsPage from "./pages/ReportsPage.jsx";
import SettingsPage from "./pages/SettingsPage.jsx";
import { api } from "./api/client.js";

const initialMessages = [{
  role: "assistant",
  content: "Hello. I’m Astra. What would you like to work on?",
}];

function App() {
  const [page, setPage] = useState("chat");
  const [sessions, setSessions] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [approval, setApproval] = useState(null);
  const [steps, setSteps] = useState([]);
  const [overview, setOverview] = useState(null);
  const [settings, setSettings] = useState({
    worker: { sendEnabled: true, deleteEnabled: true, concurrency: 2 },
    models: { primary: "", fallback: "", fast: "", summarization: "" },
  });
  const [notice, setNotice] = useState("");

  const refresh = async () => {
    try {
      const [sessionData, overviewData] = await Promise.all([
        api("/api/dashboard/sessions"),
        api("/api/dashboard/overview"),
      ]);
      setSessions(sessionData || []);
      setOverview(overviewData || null);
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

  const fetchApproval = async (id) => {
    const response = await fetch(`/api/assistant/sessions/${id}/approval`);
    const data = await response.json();
    setApproval(data.approval ? { ...data.approval, sessionId: id } : null);
  };

  const loadSession = async (id) => {
    setSteps([]);
    setApproval(null);
    fetchApproval(id).catch((error) => setNotice(error.message));
    try {
      const data = await api(`/api/dashboard/sessions/${id}/messages`);
      setSessionId(id);
      setMessages(data?.length
        ? data.map((message) => ({ role: message.role, content: message.content }))
        : initialMessages);
      setPage("chat");
    } catch (error) {
      setNotice(error.message);
    }
  };

  const newChat = () => {
    setSessionId(null);
    setApproval(null);
    setSteps([]);
    setMessages(initialMessages);
    setPage("chat");
  };

  const run = async (url, payload) => {
    setBusy(true);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Unable to contact Astra");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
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
          if (event === "token") {
            setMessages((current) => {
              const copy = [...current];
              const last = copy[copy.length - 1];
              if (last?.role === "assistant" && last.streaming) {
                copy[copy.length - 1] = { ...last, content: last.content + data.content };
              } else {
                copy.push({ role: "assistant", content: data.content, streaming: true });
              }
              return copy;
            });
          }
          if (event === "step") {
            setSteps((current) => current.some((step) => step.id === data.id)
              ? current.map((step) => (step.id === data.id
                ? { ...step, ...data, input: data.input || step.input }
                : step))
              : [...current, data]);
          }
          if (event === "approval") setApproval({ ...data.approval, sessionId: data.sessionId });
          if (event === "error") throw new Error(data.message);
        }
      }
    } catch (error) {
      setNotice(error.message);
      setMessages((current) => [
        ...current,
        { role: "assistant", content: `I ran into an error: ${error.message}` },
      ]);
      if (payload.sessionId) await fetchApproval(payload.sessionId).catch(() => {});
    } finally {
      setMessages((current) => current.map((item) => ({ ...item, streaming: false })));
      setBusy(false);
      refresh();
    }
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
    await run("/api/assistant/approval", {
      sessionId: pending.sessionId,
      approvalId: pending.id,
      approved,
      confirmation,
    });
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

  const refreshPage = async () => {
    await refresh();
  };

  return (
    <AppLayout
      page={page}
      setPage={setPage}
      notice={notice}
      setNotice={setNotice}
      onNewChat={newChat}
      onRefresh={refreshPage}
    >
      {page === "chat" && (
        <ChatPage
          messages={messages}
          steps={steps}
          busy={busy}
          approval={approval}
          input={input}
          setInput={setInput}
          sessionId={sessionId}
          sessions={sessions}
          onSend={send}
          onDecide={decide}
          onLoadSession={loadSession}
        />
      )}
      {page === "github" && <GitHub onAsk={askGitHub} disabled={busy || !!approval} />}
      {page === "knowledge" && <KnowledgePage setNotice={setNotice} onRefresh={refreshPage} />}
      {page === "history" && (
        <HistoryPage
          sessions={sessions}
          onLoadSession={loadSession}
          onRefresh={refreshPage}
          setNotice={setNotice}
        />
      )}
      {page === "reports" && <ReportsPage overview={overview} />}
      {page === "settings" && (
        <SettingsPage settings={settings} setSettings={setSettings} onSave={saveSettings} />
      )}
    </AppLayout>
  );
}

createRoot(document.getElementById("root")).render(<App />);
