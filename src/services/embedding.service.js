
import { pipeline } from "@huggingface/transformers";

const MODEL = "Xenova/all-MiniLM-L6-v2";

let extractorPromise;

async function getExtractor() {
    if (!extractorPromise) {
        extractorPromise = pipeline(
            "feature-extraction",
            MODEL
        ).catch(error => {
            extractorPromise = null;
            throw error;
        });
    }
    return extractorPromise;
}

export async function generateEmbedding(text) {
    const vectors = await generateEmbeddings([text]);
    return vectors[0];
}

export async function generateEmbeddings(texts) {
    if (!Array.isArray(texts) || !texts.length) {
        return [];
    }

    if (texts.some(text => typeof text !== "string" || !text.trim())) {
        throw new Error("All embedding inputs must be non-empty strings.");
    }

    const extractor = await getExtractor();

    const output = await extractor(texts, {
        pooling: "mean",
        normalize: true
    });

    return output.tolist();
}
