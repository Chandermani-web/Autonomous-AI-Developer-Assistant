import test from "node:test";
import assert from "node:assert/strict";
import { createReactAgent } from "@langchain/langgraph/prebuilt";
import { MemorySaver, Command } from "@langchain/langgraph";
import { FakeToolCallingModel } from "langchain";
import githubClient from "../src/tools/github/github.client.js";
import {
  checkChange,
  commitChanges,
} from "../src/tools/github/github.dev.tools.js";
import { executionTracker } from "../src/services/execution.service.js";

test("unsafe paths, env files and secrets are refused", () => {
  for (const file of [
    { path: "../x" },
    { path: ".env" },
    { path: ".git/config" },
    { path: "a.js", content: "ghp_" + "a".repeat(36) },
  ])
    assert.throws(
      () => checkChange({ branch: "feat/x", files: [file] }),
      undefined,
      file.path,
    );
  checkChange({
    branch: "feat/x",
    files: [{ path: ".env.example", content: "TOKEN=" }],
  });
});

for (const [approve, branch] of [
  [false, "feat/x"],
  [true, "feat/x"],
  [true, "main"],
]) {
  test(`commit: approve=${approve} branch=${branch}`, async () => {
    const writes = [];
    const write = (name, data) => async () => {
      writes.push(name);
      return { data };
    };
    githubClient.octokit = {
      repos: { get: async () => ({ data: { default_branch: "main" } }) },
      git: {
        getRef: async ({ ref }) => {
          if (ref !== "heads/main")
            throw Object.assign(new Error("nf"), { status: 404 });
          return { data: { object: { sha: "a" } } };
        },
        getCommit: async () => ({ data: { tree: { sha: "t" } } }),
        createTree: write("tree", { sha: "t2" }),
        createCommit: write("commit", { sha: "c", html_url: "u" }),
        createRef: write("ref", {}),
      },
      pulls: {
        list: async () => ({ data: [] }),
        create: write("pr", { html_url: "p" }),
      },
    };
    const call = {
      name: "commit_github_changes",
      id: "c1",
      args: {
        owner: "o",
        repo: "r",
        branch,
        message: "add a",
        files: [{ path: "a.js", content: "1" }],
      },
    };
    const agent = createReactAgent({
      llm: new FakeToolCallingModel({ toolCalls: [[call], []] }),
      tools: [commitChanges],
      checkpointer: new MemorySaver(),
    });
    const config = { configurable: { thread_id: "t" } };
    await agent.invoke({ messages: [{ role: "user", content: "go" }] }, config);
    assert.equal(writes.length, 0, "nothing written before approval");
    const track = executionTracker("s", "developer");
    const events = [];
    for await (const update of await agent.stream(
      new Command({ resume: approve }),
      { ...config, streamMode: "updates" },
    ))
      events.push(...track(update));
    assert.deepEqual(
      writes,
      approve && branch !== "main" ? ["tree", "commit", "ref", "pr"] : [],
    );
    assert.ok(events.some((e) => e.tool === "commit_github_changes"));
  });
}
