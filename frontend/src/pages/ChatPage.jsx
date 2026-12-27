import { Bot, Clock3, Send, Sparkles, Workflow, MessageSquare } from "lucide-react";
import { useEffect, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import ApprovalCard from "../components/approval/ApprovalCard.jsx";
import Timeline from "../components/chat/Timeline.jsx";

export default function ChatPage({
  messages, steps, busy, approval, input, setInput, sessionId, sessions,
  onSend, onDecide, onLoadSession,
}) {
  const endRef = useRef(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages]);

  return (
    <section className="chatpage">
      <div className="chathead">
        <div>
          <div className="eyebrow">ASTRA ASSISTANT</div>
          <h1>What can I help you with?</h1>
          <p>Run tasks, research topics, manage tools and review each process.</p>
        </div>
        <span className="pill"><span /> Agent ready</span>
      </div>
      <div className="chatlayout">
        <div className="conversation">
          <div className="messages">
            {messages.map((message, index) => (
              <div key={index} className={`message ${message.role === "user" ? "user" : ""}`}>
                <div className="msgavatar">
                  {message.role === "user" ? "Y" : <Sparkles size={15} />}
                </div>
                <div className="msgbody">
                  <div className="msgname">{message.role === "user" ? "YOU" : "ASTRA"}</div>
                  {message.role === "user" ? (
                    <div className="bubble">{message.content}</div>
                  ) : (
                    <div className="bubble markdown">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        disallowedElements={["img"]}
                        components={{
                          a: ({ node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
                          table: ({ node, ...props }) => <div className="tablewrap"><table {...props} /></div>,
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
            {approval && <ApprovalCard approval={approval} busy={busy} onDecide={onDecide} />}
            {busy && <div className="typing"><span /><span /><span /> Astra is processing</div>}
            <div ref={endRef} />
          </div>
          <div className="composer">
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  onSend();
                }
              }}
              placeholder="Message Astra…"
              rows="1"
            />
            <button onClick={onSend} disabled={busy || !!approval || !input.trim()}>
              <Send size={17} />
            </button>
            <div className="composerhint">Enter to send · Shift + Enter for new line</div>
          </div>
        </div>
        <aside className="processpanel">
          <div className="paneltitle"><Workflow size={16} /> PROCESS MONITOR</div>
          <div className="processstate">
            <div className="pulse"><Bot size={19} /></div>
            <div>
              <b>{busy ? "Executing task" : "Waiting for instruction"}</b>
              <small>{busy ? "Agent is processing your request" : "Astra agent is available"}</small>
            </div>
          </div>
          <div className="metricline"><span>Current session</span><b>{sessionId ? `${sessionId.slice(0, 8)}…` : "Not started"}</b></div>
          <div className="metricline"><span>Messages</span><b>{messages.length - 1}</b></div>
          <div className="metricline"><span>Agent framework</span><b>LangGraph</b></div>
          <div className="paneldivider" />
          <div className="paneltitle"><Clock3 size={15} /> RECENT SESSIONS</div>
          {sessions.slice(0, 5).map((item) => (
            <button className="recent" key={item.id} onClick={() => onLoadSession(item.id)}>
              <MessageSquare size={14} /><span>{item.title || "New conversation"}</span>
            </button>
          ))}
          {!sessions.length && <small className="muted">Your recent conversations will appear here.</small>}
        </aside>
      </div>
    </section>
  );
}
