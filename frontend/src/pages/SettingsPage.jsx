import { AlertCircle, Cpu, Save, ShieldCheck, Workflow } from "lucide-react";

function Field({ label, value, onChange, placeholder }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input value={value || ""} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
    </label>
  );
}

function Toggle({ label, checked, onChange }) {
  return (
    <label className="toggle">
      <span>{label}</span>
      <input type="checkbox" checked={!!checked} onChange={(event) => onChange(event.target.checked)} />
      <i />
    </label>
  );
}

export default function SettingsPage({ settings, setSettings, onSave }) {
  const updateModel = (key, value) => setSettings((current) => ({
    ...current,
    models: { ...current.models, [key]: value },
  }));
  const updateWorker = (key, value) => setSettings((current) => ({
    ...current,
    worker: { ...current.worker, [key]: value },
  }));

  return (
    <section className="contentpage">
      <div className="pageintro">
        <div className="eyebrow">RUNTIME CONFIGURATION</div>
        <h1>Models & workers</h1>
        <p>Manage model routing and background worker preferences from the dashboard.</p>
      </div>
      <div className="settingsgrid">
        <div className="settingcard">
          <div className="settingtitle">
            <div className="reporticon"><Cpu /></div>
            <div><h2>LLM routing</h2><p>Choose model identifiers for each task.</p></div>
          </div>
          <Field label="Primary conversation model" value={settings.models.primary} onChange={(value) => updateModel("primary", value)} placeholder="openrouter model id" />
          <Field label="Fallback model" value={settings.models.fallback} onChange={(value) => updateModel("fallback", value)} placeholder="groq model id" />
          <Field label="Summarization model" value={settings.models.summarization} onChange={(value) => updateModel("summarization", value)} placeholder="mistral model id" />
          <p className="hint"><ShieldCheck size={14} /> API keys stay in your server-side .env file and are never shown here.</p>
        </div>
        <div className="settingcard">
          <div className="settingtitle">
            <div className="reporticon"><Workflow /></div>
            <div><h2>Background workers</h2><p>Control email queue worker preferences.</p></div>
          </div>
          <Toggle label="Email send worker enabled" checked={settings.worker.sendEnabled} onChange={(value) => updateWorker("sendEnabled", value)} />
          <Toggle label="Email delete worker enabled" checked={settings.worker.deleteEnabled} onChange={(value) => updateWorker("deleteEnabled", value)} />
          <label className="field">
            <span>Worker concurrency</span>
            <select value={settings.worker.concurrency} onChange={(event) => updateWorker("concurrency", Number(event.target.value))}>
              {[1, 2, 3, 5, 10].map((value) => <option key={value} value={value}>{value} job{value === 1 ? "" : "s"}</option>)}
            </select>
          </label>
          <div className="workerinfo"><AlertCircle size={15} /> Settings are stored in PostgreSQL. Runtime model and worker processes need a restart/reload integration before changes take effect.</div>
        </div>
      </div>
      <div className="savebar">
        <span>Changes are saved to Astra configuration storage.</span>
        <button className="primary" onClick={onSave}><Save size={16} /> Save settings</button>
      </div>
    </section>
  );
}
