import { Router } from "express";
import githubClient from "../tools/github/github.client.js";

const router = Router();
const gh = () => githubClient.octokit;
// Return what succeeded and name what failed (missing permission, rate limit, disabled feature).
async function gather(calls) {
    const entries = Object.entries(calls);
    const results = await Promise.allSettled(entries.map(([, run]) => run()));
    const data = {}, errors = {};
    results.forEach((r, i) => r.status === "fulfilled" ? (data[entries[i][0]] = r.value) : (errors[entries[i][0]] = r.reason.message));
    return { ...data, errors };
}

router.get("/overview", async (_req, res) => {
    try {
        const user = (await gh().users.getAuthenticated()).data;
        const count = (kind) => async () => (await gh().request("GET /search/issues", { q: `user:${user.login} is:open is:${kind}`, per_page: 1 })).data.total_count;
        res.json({ user, ...(await gather({
            repos: () => gh().paginate(gh().repos.listForAuthenticatedUser, { per_page: 100, sort: "updated" }),
            openIssues: count("issue"),
            openPulls: count("pr"),
        })) });
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message });
    }
});

router.get("/repos/:owner/:repo", async (req, res) => {
    const { owner, repo } = req.params;
    const p = { owner, repo, per_page: 20 };
    res.json(await gather({
        readme: async () => Buffer.from((await gh().repos.getReadme({ owner, repo })).data.content, "base64").toString("utf8"),
        files: async () => (await gh().repos.getContent({ owner, repo, path: "" })).data,
        commits: async () => (await gh().repos.listCommits(p)).data,
        issues: async () => (await gh().issues.listForRepo({ ...p, state: "all", per_page: 50 })).data.filter((i) => !i.pull_request),
        pulls: async () => (await gh().pulls.list({ ...p, state: "all" })).data,
        runs: async () => (await gh().actions.listWorkflowRunsForRepo(p)).data.workflow_runs,
        deployments: async () => Promise.all((await gh().repos.listDeployments({ ...p, per_page: 5 })).data.map(async (d) => ({
            ...d, state: (await gh().repos.listDeploymentStatuses({ owner, repo, deployment_id: d.id, per_page: 1 })).data[0]?.state || "unknown",
        }))),
    }));
});
export default router;
