import React, { useEffect, useState } from "react";

const get = async (url) => {
  const response = await fetch(url);
  const data = await response.json();
  if (!response.ok) throw new Error(data.message);
  return data;
};
const date = (value) => (value ? new Date(value).toLocaleDateString() : "");
const Errors = ({ errors }) => Object.entries(errors || {}).map(([k, v]) => <p key={k} className="gh-error">Couldn’t load {k}: {v}</p>);
const Link = ({ to, children }) => <a href={to} target="_blank" rel="noreferrer">{children}</a>;

export default function GitHub({ onAsk, disabled }) {
  const [data, setData] = useState(null);
  const [detail, setDetail] = useState(null);
  const [repo, setRepo] = useState(null);
  const [tab, setTab] = useState("issues");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("updated_at");
  const [visibility, setVisibility] = useState("all");
  const [state, setState] = useState("open");
  const [ask, setAsk] = useState("");
  const [error, setError] = useState("");

  useEffect(() => { get("/api/github/overview").then(setData).catch((e) => setError(e.message)); }, []);
  useEffect(() => {
    setDetail(null);
    if (!repo) return;
    let live = true;
    get(`/api/github/repos/${repo.full_name}`).then((d) => live && setDetail(d)).catch((e) => setError(e.message));
    return () => { live = false; };
  }, [repo]);

  const submit = (agent) => ask.trim() && onAsk(repo ? `Repository ${repo.full_name}: ${ask}` : ask, agent);
  const repos = (data?.repos || [])
    .filter((r) => `${r.name} ${r.description || ""}`.toLowerCase().includes(query.toLowerCase()) && (visibility === "all" || r.visibility === visibility))
    .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : a[sort] < b[sort] ? 1 : -1));
  const total = (field) => (data?.repos || []).reduce((n, r) => n + r[field], 0);

  const rows = {
    issues: () => detail.issues?.filter((i) => state === "all" || i.state === state).map((i) => [i.id, i.html_url, `#${i.number} ${i.title}`, `${i.state_reason === "reopened" ? "reopened" : i.state}, ${i.user.login}, ${i.comments} comments, ${i.labels.map((l) => l.name).join(" ")} ${date(i.updated_at)}${i.state === "open" && Date.now() - Date.parse(i.updated_at) > 2592e6 ? ", stale" : ""}`]),
    pulls: () => detail.pulls?.map((p) => [p.id, p.html_url, `#${p.number} ${p.title}`, `${p.state}, ${p.user.login}`]),
    commits: () => detail.commits?.map((c) => [c.sha, c.html_url, c.commit.message.split("\n")[0], `${c.sha.slice(0, 7)}, ${date(c.commit.author?.date)}`]),
    actions: () => detail.runs?.map((r) => [r.id, r.html_url, `${r.name}: ${r.conclusion || r.status}`, `${r.head_branch}, ${r.head_sha.slice(0, 7)}, ${date(r.created_at)}`]),
    deployments: () => detail.deployments?.map((d) => [d.id, `${repo.html_url}/deployments`, `${d.environment}: ${d.state}`, `${d.ref}, ${date(d.created_at)}`]),
    files: () => detail.files?.map((f) => [f.sha + f.path, f.html_url, f.path, f.type]),
  };

  return (
    <div className="gh">
      {error && <p className="gh-error">{error}</p>}
      {!data && !error && <p>Loading GitHub…</p>}
      {data && <p><Link to={data.user.html_url}>{data.user.login}</Link>: {data.repos?.length ?? "?"} repositories, {total("stargazers_count")} stars, {total("forks_count")} forks, {data.openIssues ?? "?"} open issues, {data.openPulls ?? "?"} open pull requests</p>}
      <Errors errors={data?.errors} />
      <textarea value={ask} onChange={(e) => setAsk(e.target.value)} placeholder={repo ? `Ask about or change ${repo.name}` : "Describe a new project, or select a repository"} />
      <div className="gh-bar">
        <button disabled={disabled} onClick={() => submit("monitor")}>Analyze (read-only)</button>
        <button disabled={disabled} onClick={() => submit("developer")}>Build or change</button>
      </div>
      {!repo ? (
        <>
          <div className="gh-bar">
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search repositories" />
            <select value={sort} onChange={(e) => setSort(e.target.value)}><option value="updated_at">Last updated</option><option value="stargazers_count">Stars</option><option value="name">Name</option></select>
            <select value={visibility} onChange={(e) => setVisibility(e.target.value)}><option value="all">All</option><option value="public">Public</option><option value="private">Private</option></select>
          </div>
          <ul>{repos.map((r) => (
            <li key={r.id}><button className="gh-repo" onClick={() => setRepo(r)}>{r.name}</button> {r.description}
              <small>{r.language} {r.visibility}, {r.stargazers_count} stars, {r.forks_count} forks, {r.open_issues_count} open issues and PRs, {r.default_branch}, {date(r.updated_at)}</small></li>
          ))}</ul>
        </>
      ) : (
        <>
          <div className="gh-bar"><button onClick={() => setRepo(null)}>All repositories</button><Link to={repo.html_url}>{repo.full_name}</Link></div>
          <div className="gh-bar">
            {Object.keys(rows).concat("readme").map((t) => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}
            {tab === "issues" && <select value={state} onChange={(e) => setState(e.target.value)}><option>open</option><option>closed</option><option>all</option></select>}
          </div>
          {!detail ? <p>Loading…</p> : tab === "readme" ? <pre>{detail.readme || "No README."}</pre> : (
            <ul>{rows[tab]()?.map(([key, url, title, meta]) => <li key={key}><Link to={url}>{title}</Link><small>{meta}</small></li>)}
              {rows[tab]()?.length === 0 && <li>Nothing here.</li>}</ul>
          )}
          <Errors errors={detail?.errors} />
        </>
      )}
    </div>
  );
}
