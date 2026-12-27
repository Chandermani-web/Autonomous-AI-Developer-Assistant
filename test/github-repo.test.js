import test from "node:test";
import assert from "node:assert/strict";
import { createReactAgent } from "@langchain/langgraph/prebuilt";
import { MemorySaver, Command } from "@langchain/langgraph";
import { FakeToolCallingModel } from "langchain";
import githubClient from "../src/tools/github/github.client.js";
import {
  updateRepository,
  deleteRepository,
} from "../src/tools/github/github.dev.tools.js";

for (const [tool, args, method] of [
  [updateRepository, { description: "d" }, "update"],
  [deleteRepository, {}, "delete"],
]) {
  for (const approve of [true, false]) {
    test(`${tool.name} approve=${approve}`, async () => {
      const calls = [];
      githubClient.octokit = {
        repos: { [method]: async (p) => calls.push(p) },
      };
      const call = {
        name: tool.name,
        id: "c1",
        args: { owner: "o", repo: "r", ...args },
      };
      const agent = createReactAgent({
        llm: new FakeToolCallingModel({ toolCalls: [[call], []] }),
        tools: [tool],
        checkpointer: new MemorySaver(),
      });
      const config = { configurable: { thread_id: "t" } };
      await agent.invoke(
        { messages: [{ role: "user", content: "go" }] },
        config,
      );
      assert.equal(calls.length, 0);
      await agent.invoke(new Command({ resume: approve }), config);
      assert.equal(calls.length, approve ? 1 : 0);
    });
  }
}
