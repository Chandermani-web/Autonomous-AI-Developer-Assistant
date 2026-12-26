import React from "react";

export default function Timeline({ steps, busy }) {
  if (!steps.length && !busy) return null;
  const last = steps.at(-1);
  return (
    <details className="timeline">
      <summary>{busy ? "Astra is working" : "Activity"}: {last ? `${last.tool} ${last.status}` : "thinking"}</summary>
      <ol>
        {steps.map((s) => (
          <li key={s.id}>
            <details>
              <summary>
                <span className={`dot ${s.status}`} />{s.tool} ({s.agent}): {s.status}
                {s.durationMs != null && `, ${(s.durationMs / 1000).toFixed(1)}s`}
              </summary>
              <pre>{`Input: ${s.input || "-"}\nResult: ${s.summary || "-"}`}</pre>
            </details>
          </li>
        ))}
      </ol>
    </details>
  );
}
