import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { retrieveContext } from "../../services/rag.service.js";

export const ragTools = [
  tool(async ({ query, limit }) => {
    const matches = await retrieveContext(query, limit);
    if (!matches.length) return "No relevant passages were found in the user's indexed documents.";
    return matches.map((item, index) => `Source ${index + 1}: ${item.filename} (chunk ${item.chunkIndex + 1}, score ${item.score.toFixed(3)})\n${item.content}`).join("\n\n---\n\n");
  }, {
    name: "search_knowledge_base",
    description: "Search the user's uploaded private documents using semantic vector retrieval. Use this when a question may depend on their uploaded files, project notes, PDFs, or personal knowledge base. Base claims on returned passages and cite filenames.",
    schema: z.object({ query: z.string().min(2), limit: z.number().int().min(1).max(8).default(5) })
  })
];
