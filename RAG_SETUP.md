# Astra Document RAG Setup

This addition implements document-based Retrieval-Augmented Generation with **Qdrant Cloud** for vector storage, **Hugging Face Inference Embeddings** for vectors, PostgreSQL for document metadata, and the existing Astra LLM for grounded answers.

## Included capabilities

- Multi-file upload from the React Knowledge Base page.
- PDF, DOCX, TXT, Markdown, CSV, JSON and LOG text extraction.
- Text normalization, configurable chunk size and overlap.
- Hugging Face document/query embeddings.
- Qdrant Cloud collection creation, vector upsert, semantic search and deletion.
- Document-grounded Q&A with source filenames and retrieved chunk references.
- LangGraph tool `search_knowledge_base`, so Astra chat can retrieve private uploaded content when relevant.
- Document list, indexing status, delete action and RAG health metrics in the frontend.

## 1. Create a Qdrant Cloud cluster

1. Create a free/paid cluster in Qdrant Cloud.
2. Copy the cluster HTTPS endpoint and API key.
3. Do not add `/collections` to the endpoint.

## 2. Configure backend environment

Copy `.env.example` to `.env` if you do not already have one. Preserve your existing Astra environment values and add:

```env
QDRANT_URL=https://YOUR-CLUSTER-URL.qdrant.io
QDRANT_API_KEY=your_qdrant_api_key
QDRANT_COLLECTION=astra_knowledge
HUGGINGFACE_API_KEY=your_huggingface_token
HUGGINGFACE_EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2
RAG_CHUNK_SIZE=1000
RAG_CHUNK_OVERLAP=150
RAG_MAX_FILE_BYTES=15728640
RAG_SCORE_THRESHOLD=0.2
```

The embedding model above produces 384-dimensional vectors. The service creates the Qdrant collection using the actual first embedding's vector dimension, so if you change embedding models, use a new collection name or recreate the existing collection with the matching vector size. Do not change the model after indexing without re-embedding your documents.

## 3. Install and start

From the `postgres` project directory:

```bash
npm install
npm run dev
```

The frontend is available at `http://localhost:5173` and the API at `http://localhost:3000`.

## 4. Use the Knowledge Base

1. Open **Knowledge Base** in the Astra sidebar.
2. Select one or more supported files.
3. Click **Upload and index** and wait for completion.
4. Ask a question in **Ask your documents**. The response includes retrieved source filenames and chunk numbers.
5. In ordinary Astra chat, ask questions about the uploaded files. The agent can call `search_knowledge_base` when the question needs private document context.

## API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/rag/status` | Qdrant, embedding and index status |
| GET | `/api/rag/documents` | List indexed documents |
| POST | `/api/rag/documents` | Upload multiple files (`files` multipart field) |
| DELETE | `/api/rag/documents/:id` | Delete document metadata and its Qdrant vectors |
| POST | `/api/rag/search` | Semantic search (`{ "query": "...", "limit": 5 }`) |
| POST | `/api/rag/ask` | Grounded Q&A (`{ "question": "...", "limit": 5 }`) |

## Notes and operational limits

- Maximum upload size defaults to 15 MB per file; at most 10 files per request.
- Scanned/image-only PDFs need OCR. This version extracts embedded PDF text and does not perform OCR.
- Qdrant stores chunk vectors and text payloads; PostgreSQL stores document metadata and activity events.
- If ingestion fails after document metadata is created, the document is marked `failed`. Delete it from the Knowledge Base page before retrying.
- Existing Astra API routes do not add authentication. Keep the service private and do not expose it publicly without adding authentication and authorization.
- Use the same embedding model for indexing and querying. Changing models requires re-indexing all documents.
- This implementation does not add a separate agent; it exposes retrieval as a tool to the existing LangGraph agent.
