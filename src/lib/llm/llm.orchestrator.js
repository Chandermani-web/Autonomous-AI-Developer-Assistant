
import llmProviders from "./llm.providers.js";
import {
    generateEmbedding,
    generateEmbeddings
} from "../../services/embedding.service.js";

class LLMOrchestrator {
    // MODEL ROUTING
    get conversationModel() {
        return llmProviders.openRouter.withFallbacks([
            llmProviders.groq
        ]);
    }

    get fastModel() {
        return llmProviders.groq.withFallbacks([
            llmProviders.openRouter
        ]);
    }

    get summarizationModel() {
        return llmProviders.mistral.withFallbacks([
            llmProviders.openRouter
        ]);
    }

    // MAIN CONVERSATION
    async chat(messages) {
        return this.conversationModel.invoke(messages);
    }

    async streamChat(messages) {
        return this.conversationModel.stream(messages);
    }

    // AGENT MODEL WITH TOOL CALLING
    getAgentModel(tools) {
        if (!Array.isArray(tools)) {
            throw new Error("Agent tools must be provided as an array.");
        }

        const primary = llmProviders.groq.bindTools(tools);
        const fallback = llmProviders.openRouter.bindTools(tools);

        return primary.withFallbacks([fallback]);
    }

    // FAST INFERENCE
    async quickResponse(prompt) {
        return this.fastModel.invoke(prompt);
    }

    async streamQuickResponse(prompt) {
        return this.fastModel.stream(prompt);
    }

    // TEXT PROCESSING
    async summarize(text) {
        return this.summarizationModel.invoke([
            [
                "system",
                `You are an expert text processing assistant.
                Create accurate, concise and structured summaries.
                Preserve important information.
                Never invent missing information.`
            ],
            ["human", text]
        ]);
    }

    // LOCAL EMBEDDINGS
    async generateEmbedding(text) {
        return generateEmbedding(text);
    }

    async generateEmbeddings(documents) {
        return generateEmbeddings(documents);
    }

    // TASK ROUTER
    async executeTask(task, input) {
        switch (task) {
            case "conversation":
                return this.chat(input);

            case "fast":
                return this.quickResponse(input);

            case "summarization":
                return this.summarize(input);

            case "embedding":
                return this.generateEmbedding(input);

            case "embeddings":
                return this.generateEmbeddings(input);

            default:
                throw new Error(`Unsupported LLM task: ${task}`);
        }
    }

    // PROVIDER INFORMATION
    getAvailableTasks() {
        return [
            "conversation",
            "fast",
            "summarization",
            "embedding",
            "embeddings"
        ];
    }

    print() {
        console.log(`LLM Orchestrator initialized on worker ${process.pid}`);
        console.log("Primary: OpenRouter | Fallback: Groq");
        console.log("Specialized: Mistral");
        console.log("Embeddings: Local all-MiniLM-L6-v2 (384 dimensions)");
    }
}

const llmOrchestrator = new LLMOrchestrator();

llmOrchestrator.print();

export default llmOrchestrator;
