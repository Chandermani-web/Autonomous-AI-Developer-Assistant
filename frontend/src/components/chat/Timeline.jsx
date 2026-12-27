import React from "react";

export default function Timeline({ steps, busy }) {
  if (!steps.length && !busy) return null;
  const last = steps.at(-1);
  return (
    <details className="timeline">
      <summary>{busy ? "Astra is working" : "Activity"}: {last ? `${last.tool} ${last.status}` : "thinking"}</summary>
      <ol>
        {steps.map((step) => (
          <li key={step.id}>
            <details>
              <summary>
                <span className={`dot ${step.status}`} />
                {step.tool} ({step.agent}): {step.status}
                {step.durationMs != null && `, ${(step.durationMs / 1000).toFixed(1)}s`}
              </summary>
              <pre>{`Input: ${step.input || "-"}\nResult: ${step.summary || "-"}`}</pre>
            </details>
          </li>
        ))}
      </ol>
    </details>
  );
}
