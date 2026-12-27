import React, { useEffect, useState } from "react";

const get = async (url) => {
  const response = await fetch(url);
  const data = await response.json();
  if (!response.ok) throw new Error(data.message);
  return data;
};
const date = (value) => (value ? new Date(value).toLocaleDateString() : "");
const Errors = ({ errors }) => Object.entries(errors || {}).map(([key, value]) =>
  <p key={key} className="gh-error">Couldn’t load {key}: {value}</p>);
const Link = ({ to, children }) =>
  <a href={to} target="_blank" rel="noreferrer">{children}</a>;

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
    .filter((item) => `${item.name} ${item.description || ""}`.toLowerCase().includes(query.toLowerCase())
      && (visibility === "all" || item.visibility === visibility))
    .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : a[sort] < b[sort] ? 1 : -1));
  const total = (field) => (data?.repos || []).reduce((sum, item) => sum + item[field], 0);

  const rows = {
    issues: () => detail.issues?.filter((issue) => state === "all" || issue.state === state).map((issue) => [
      issue.id, issue.html_url, `#${issue.number} ${issue.title}`,
      `${issue.state_reason === "reopened" ? "reopened" : issue.state}, ${issue.user.login}, ${issue.comments} comments, ${issue.labels.map((label) => label.name).join(" ")} ${date(issue.updated_at)}${issue.state === "open" && Date.now() - Date.parse(issue.updated_at) > 2592000000 ? ", stale" : ""}`,
    ]),
    pulls: () => detail.pulls?.map((pull) => [pull.id, pull.html_url, `#${pull.number} ${pull.title}`, `${pull.state}, ${pull.user.login}`]),
    commits: () => detail.commits?.map((commit) => [commit.sha, commit.html_url, commit.commit.message.split("\n")[0], `${commit.sha.slice(0, 7)}, ${date(commit.commit.author?.date)}`]),
    actions: () => detail.runs?.map((run) => [run.id, run.html_url, `${run.name}: ${run.conclusion || run.status}`, `${run.head_branch}, ${run.head_sha.slice(0, 7)}, ${date(run.created_at)}`]),
    deployments: () => detail.deployments?.map((deployment) => [deployment.id, `${repo.html_url}/deployments`, `${deployment.environment}: ${deployment.state}`, `${deployment.ref}, ${date(deployment.created_at)}`]),
    files: () => detail.files?.map((file) => [file.sha + file.path, file.html_url, file.path, file.type]),
  };

  return (
    <div className="gh">
      {error && <p className="gh-error">{error}</p>}
      {!data && !error && <p>Loading GitHub…</p>}
      {data && <p><Link to={data.user.html_url}>{data.user.login}</Link>: {data.repos?.length ?? "?"} repositories, {total("stargazers_count")} stars, {total("forks_count")} forks, {data.openIssues ?? "?"} open issues, {data.openPulls ?? "?"} open pull requests</p>}
      <Errors errors={data?.errors} />
      <textarea value={ask} onChange={(event) => setAsk(event.target.value)} placeholder={repo ? `Ask about or change ${repo.name}` : "Describe a new project, or select a repository"} />
      <div className="gh-bar">
        <button disabled={disabled} onClick={() => submit("monitor")}>Analyze (read-only)</button>
        <button disabled={disabled} onClick={() => submit("developer")}>Build or change</button>
      </div>
      {!repo ? (
        <>
          <div className="gh-bar">
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search repositories" />
            <select value={sort} onChange={(event) => setSort(event.target.value)}><option value="updated_at">Last updated</option><option value="stargazers_count">Stars</option><option value="name">Name</option></select>
            <select value={visibility} onChange={(event) => setVisibility(event.target.value)}><option value="all">All</option><option value="public">Public</option><option value="private">Private</option></select>
          </div>
          <ul>{repos.map((item) => (
            <li key={item.id}>
              <button className="gh-repo" onClick={() => setRepo(item)}>{item.name}</button> {item.description}
              <small>{item.language} {item.visibility}, {item.stargazers_count} stars, {item.forks_count} forks, {item.open_issues_count} open issues and PRs, {item.default_branch}, {date(item.updated_at)}</small>
            </li>
          ))}</ul>
        </>
      ) : (
        <>
          <div className="gh-bar"><button onClick={() => setRepo(null)}>All repositories</button><Link to={repo.html_url}>{repo.full_name}</Link></div>
          <div className="gh-bar">
            {Object.keys(rows).concat("readme").map((tabName) => <button key={tabName} aria-pressed={tab === tabName} onClick={() => setTab(tabName)}>{tabName}</button>)}
            {tab === "issues" && <select value={state} onChange={(event) => setState(event.target.value)}><option>open</option><option>closed</option><option>all</option></select>}
          </div>
          {!detail ? <p>Loading…</p> : tab === "readme"
            ? <pre>{detail.readme || "No README."}</pre>
            : (
              <ul>
                {rows[tab]?.()?.map(([key, url, title, meta]) =>
                  <li key={key}><Link to={url}>{title}</Link><small>{meta}</small></li>)}
                {rows[tab]?.()?.length === 0 && <li>Nothing here.</li>}
              </ul>
            )}
          <Errors errors={detail?.errors} />
        </>
      )}
    </div>
  );
}
