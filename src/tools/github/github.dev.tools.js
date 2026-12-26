import { tool } from "@langchain/core/tools";
import { interrupt } from "@langchain/langgraph";
import { z } from "zod";
import githubClient from "./github.client.js";
import { logActivity } from "../../utils/activity.logger.js";

const gh = () => githubClient.octokit;
const repoRef = { owner: z.string().regex(/^[\w-]+$/), repo: z.string().regex(/^[\w.-]+$/) };
const SECRET = /-----BEGIN [A-Z ]*PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{40,}|sk-[A-Za-z0-9_-]{32,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|(postgres|mongodb(\+srv)?|redis):\/\/[^:\s/]+:[^@\s<$]{8,}@/;

export function checkChange({ branch, files }) {
    if (!/^[\w][\w./-]{0,100}$/.test(branch) || branch.includes("..")) throw new Error("Invalid branch name.");
    for (const { path, content } of files) {
        const parts = path.split("/");
        if (parts.some((p) => !p || p === "." || p === ".." || p === ".git") || path.includes("\\"))
            throw new Error(`Invalid path: ${path}`);
        const name = parts.at(-1);
        if (/^\.env($|\.)/.test(name) && !/\.(example|sample)$/.test(name)) throw new Error(`Refusing to commit ${path}.`);
        if (content && SECRET.test(content)) throw new Error(`Possible secret in ${path}.`);
    }
}

const fail = (error) => JSON.stringify({ success: false, status: error.status, error: error.message });
const readTool = (name, description, shape, run) => tool(async (args) => {
    try { return JSON.stringify(await run(args)); } catch (error) { return fail(error); }
}, { name, description, schema: z.object({ ...repoRef, ...shape }) });

export const githubMonitorTools = [
    readTool("get_github_workflow_runs", "List recent GitHub Actions runs; set runId to get that run's failed jobs and steps.",
        { runId: z.number().optional() }, async ({ owner, repo, runId }) => {
            if (runId) {
                const { data } = await gh().actions.listJobsForWorkflowRun({ owner, repo, run_id: runId });
                return data.jobs.filter((j) => j.conclusion === "failure").map((j) => ({
                    job: j.name, url: j.html_url, failedSteps: j.steps?.filter((s) => s.conclusion === "failure").map((s) => s.name),
                }));
            }
            const { data } = await gh().actions.listWorkflowRunsForRepo({ owner, repo, per_page: 15 });
            return data.workflow_runs.map((r) => ({ id: r.id, workflow: r.name, branch: r.head_branch, sha: r.head_sha, conclusion: r.conclusion, created: r.created_at, url: r.html_url }));
        }),
    readTool("list_github_files", "List all file paths in a repository branch.", { ref: z.string().optional() },
        async ({ owner, repo, ref }) => {
            const branch = ref || (await gh().repos.get({ owner, repo })).data.default_branch;
            const { data } = await gh().git.getTree({ owner, repo, tree_sha: branch, recursive: "1" });
            return { truncated: data.truncated || data.tree.length > 500, files: data.tree.filter((t) => t.type === "blob").slice(0, 500).map((t) => t.path) };
        }),
    readTool("read_github_file", "Read one text file from a repository.", { path: z.string(), ref: z.string().optional() },
        async ({ owner, repo, path, ref }) => {
            const { data } = await gh().repos.getContent({ owner, repo, path, ref });
            const text = Buffer.from(data.content || "", "base64").toString("utf8");
            return { path, truncated: text.length > 30000, content: text.slice(0, 30000) };
        }),
];

export const createRepository = tool(async ({ name, description, isPrivate }) => {
    const approval = interrupt({ action: "create_repository", name, description, visibility: isPrivate ? "private" : "public" });
    if (approval !== true) return "Repository creation rejected. Nothing was created.";
    try {
        const { data } = await gh().repos.createForAuthenticatedUser({ name, description, private: isPrivate, auto_init: true });
        await logActivity("github", "create_repository", "success", { repo: data.full_name });
        return JSON.stringify({ success: true, owner: data.owner.login, repo: data.name, url: data.html_url });
    } catch (error) { return fail(error); }
}, {
    name: "create_github_repository",
    description: "Create a repository (with an initial README commit) after user approval. Add code afterwards with commit_github_changes.",
    schema: z.object({ name: z.string().regex(/^[\w.-]{1,100}$/), description: z.string().default(""), isPrivate: z.boolean().default(true) }),
});

export const commitChanges = tool(async (args) => {
    const { owner, repo, branch, message, files } = args;
    try { checkChange(args); } catch (error) { return fail(error); }
    const approval = interrupt({ action: "commit_changes", owner, repo, branch, message, files });
    if (approval !== true) return "Commit rejected. Nothing was changed.";
    try {
        const base = (await gh().repos.get({ owner, repo })).data.default_branch;
        if (branch === base) throw new Error("Commits go to a feature branch, not the default branch.");
        const head = (name) => gh().git.getRef({ owner, repo, ref: `heads/${name}` }).then((r) => r.data.object.sha);
        const existing = await head(branch).catch((e) => { if (e.status === 404) return null; throw e; });
        const parent = existing || (await head(base));
        const parentCommit = (await gh().git.getCommit({ owner, repo, commit_sha: parent })).data;
        const { data: tree } = await gh().git.createTree({
            owner, repo, base_tree: parentCommit.tree.sha,
            tree: files.map((f) => ({ path: f.path, mode: "100644", type: "blob", ...(f.content === null ? { sha: null } : { content: f.content }) })),
        });
        const { data: commit } = await gh().git.createCommit({ owner, repo, message, tree: tree.sha, parents: [parent] });
        if (existing) await gh().git.updateRef({ owner, repo, ref: `heads/${branch}`, sha: commit.sha, force: false });
        else await gh().git.createRef({ owner, repo, ref: `refs/heads/${branch}`, sha: commit.sha });
        await logActivity("github", "commit", "success", { repo: `${owner}/${repo}`, branch, sha: commit.sha });
        const result = { success: true, commit: commit.html_url };
        try {
            const open = (await gh().pulls.list({ owner, repo, head: `${owner}:${branch}`, state: "open" })).data[0];
            result.pullRequest = (open || (await gh().pulls.create({ owner, repo, head: branch, base, title: message.split("\n")[0] })).data).html_url;
        } catch (error) { result.pullRequestError = error.message; }
        return JSON.stringify(result);
    } catch (error) { return fail(error); }
}, {
    name: "commit_github_changes",
    description: "After user approval, commit files to a feature branch and open a pull request. content is the complete new file; null deletes it. Never claim tests ran: none are executed.",
    schema: z.object({
        ...repoRef, branch: z.string(), message: z.string().min(3),
        files: z.array(z.object({ path: z.string(), content: z.string().nullable() })).min(1).max(40),
    }),
});

export const updateRepository = tool(async ({ owner, repo, description, homepage, visibility, topics }) => {
    const changes = Object.fromEntries(Object.entries({ description, homepage, visibility, topics }).filter(([, v]) => v !== undefined));
    if (!Object.keys(changes).length) return fail(new Error("No changes were given."));
    const approval = interrupt({ action: "update_repository", owner, repo, changes });
    if (approval !== true) return "Update rejected. Nothing was changed.";
    try {
        const { topics: names, ...settings } = changes;
        if (Object.keys(settings).length) await gh().repos.update({ owner, repo, ...settings });
        if (names) await gh().repos.replaceAllTopics({ owner, repo, names });
        await logActivity("github", "update_repository", "success", { repo: `${owner}/${repo}`, changes });
        return JSON.stringify({ success: true, repo: `${owner}/${repo}`, changes });
    } catch (error) { return fail(error); }
}, {
    name: "update_github_repository",
    description: "Change a repository's description, homepage, visibility or topics after user approval. topics replaces the whole list.",
    schema: z.object({
        ...repoRef, description: z.string().max(350).optional(), homepage: z.string().optional(),
        visibility: z.enum(["public", "private"]).optional(), topics: z.array(z.string()).max(20).optional(),
    }),
});

export const deleteRepository = tool(async ({ owner, repo }) => {
    const approval = interrupt({ action: "delete_repository", owner, repo });
    if (approval !== true) return "Deletion rejected. Nothing was deleted.";
    try {
        await gh().repos.delete({ owner, repo });
        await logActivity("github", "delete_repository", "success", { repo: `${owner}/${repo}` });
        return JSON.stringify({ success: true, deleted: `${owner}/${repo}` });
    } catch (error) { return fail(error); }
}, {
    name: "delete_github_repository",
    description: "Permanently delete ONE repository after the user confirms it by name. Only use when the user explicitly asks.",
    schema: z.object(repoRef),
});
