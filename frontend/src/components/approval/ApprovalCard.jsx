import React from "react";

const formatSize = (bytes) =>
  bytes < 1024 * 1024
    ? `${Math.ceil(bytes / 1024)} KB`
    : `${(bytes / 1048576).toFixed(1)} MB`;

export default function ApprovalCard({ approval, busy, onDecide }) {
  const [typed, setTyped] = React.useState("");

  if (approval.action === "delete_repository" || approval.action === "update_repository") {
    const isDelete = approval.action === "delete_repository";
    const name = `${approval.owner}/${approval.repo}`;
    return (
      <section className="approval" role="group" aria-label="Approval required">
        <h3>{isDelete ? `Permanently delete ${name}?` : `Update ${name}?`}</h3>
        {isDelete ? (
          <label>
            This removes its code, issues and pull requests. Type {name} to confirm.
            <input value={typed} onChange={(event) => setTyped(event.target.value)} />
          </label>
        ) : (
          <pre>{JSON.stringify(approval.changes, null, 2)}</pre>
        )}
        {approval.expired && <p>This request has expired. Reject it, then ask again.</p>}
        <div className="approval-actions">
          <button className="approve" disabled={busy || approval.expired || (isDelete && typed !== name)}
            onClick={() => onDecide(true, typed)}>
            {isDelete ? "Delete repository" : "Approve and execute"}
          </button>
          <button disabled={busy} onClick={() => onDecide(false)}>Reject</button>
        </div>
      </section>
    );
  }

  if (approval.action === "create_repository" || approval.action === "commit_changes") {
    const isRepo = approval.action === "create_repository";
    return (
      <section className="approval" role="group" aria-label="Approval required">
        <h3>{isRepo
          ? `Create ${approval.visibility} repository ${approval.name}?`
          : `Commit to ${approval.owner}/${approval.repo} and open a pull request?`}</h3>
        <p>{isRepo ? approval.description : `Branch ${approval.branch}: ${approval.message}`}</p>
        {approval.files?.map((file) => (
          <details key={file.path}>
            <summary>{file.content === null ? "DELETE " : ""}{file.path}</summary>
            {file.content !== null && <pre>{file.content}</pre>}
          </details>
        ))}
        {approval.expired && <p>This request has expired. Reject it, then ask again.</p>}
        <div className="approval-actions">
          <button className="approve" disabled={busy || approval.expired} onClick={() => onDecide(true)}>Approve and execute</button>
          <button disabled={busy} onClick={() => onDecide(false)}>Reject</button>
        </div>
      </section>
    );
  }

  const isEmail = approval.action === "send_email";
  const count = approval.messageIds?.length || 0;
  return (
    <section className="approval" role="group" aria-label="Approval required">
      <h3>{isEmail ? "Send this email?" : `Move ${count} email(s) to Trash?`}</h3>
      {isEmail ? (
        <>
          <dl><dt>To</dt><dd>{approval.to}</dd><dt>Subject</dt><dd>{approval.subject}</dd></dl>
          <pre>{approval.body}</pre>
          {approval.attachments?.length > 0 && (
            <ul>
              {approval.attachments.map((file) => (
                <li key={file.id}>
                  <a href={`/api/assistant/attachments/${encodeURIComponent(file.id)}`}>{file.fileName}</a> ({formatSize(file.size)})
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <pre>{approval.messageIds?.join("\n")}</pre>
      )}
      {approval.expired && <p>This request has expired. Reject it, then ask again.</p>}
      <div className="approval-actions">
        <button className="approve" disabled={busy || approval.expired} onClick={() => onDecide(true)}>Approve and execute</button>
        <button disabled={busy} onClick={() => onDecide(false)}>Reject</button>
      </div>
    </section>
  );
}
