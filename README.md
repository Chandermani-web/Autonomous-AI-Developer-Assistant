# Astra — Personal AI Assistant

Astra is a Node.js/Express + LangGraph personal assistant with a React dashboard, PostgreSQL conversation history, Redis/BullMQ email workers, research tools, Gmail/GitHub integrations, filesystem tools and document generation.

## Quick start (Windows)

1. Install Node.js 20+ and PostgreSQL/Redis.
2. Copy `.env.example` to `.env` and add your own credentials. Never include `.env` in a shared archive.
3. Create the PostgreSQL database and run `src/database/schema.sql` against it.
4. From the project root run **`run.bat`**. It installs missing dependencies and starts the API, React/Vite UI and both email workers.
5. Open `http://localhost:5173`.

You can also run `npm install`, `npm --prefix frontend install`, then `npm run dev`. For a production frontend bundle run `npm run build`; the Express server serves `public/app` after the build. API default port is 3000.

## Access code authentication

Set a strong, private `ACCESS_CODE` value in the server's `.env` file before starting Astra. The login screen asks only for this code. A successful login creates an HttpOnly, SameSite cookie backed by a PostgreSQL `access_sessions` record; access expires after 24 hours, and logging out revokes the session. The API creates the session table automatically; it is also included in `src/database/schema.sql`.

Keep `ACCESS_CODE` secret and do not commit it. Login attempts are rate-limited. In production, serve Astra over HTTPS so the session cookie is marked Secure.

## Dashboard pages

- **Chat & Process** — streamed agent chat, current session and recent activity.
- **Chat History** — stored sessions, message counts, open and archive actions.
- **Knowledge Base** — multi-file document ingestion, chunking, Hugging Face embeddings, Qdrant Cloud indexing, semantic retrieval, grounded Q&A and document deletion.
- **Reports & Activity** — PostgreSQL conversation metrics, RAG document count and activity events.
- **Models & Workers** — model identifiers, email worker enable/disable switches and concurrency. Settings are persisted in `app_settings`; restart API and worker processes after saving to load the new runtime configuration.

## Important implementation notes

- `.env` contains placeholders only. Add your own API keys and passwords locally. Never commit `.env` or share real credentials in archives.
- Chat history uses `chat_sessions` and `chat_messages`; LangGraph checkpoints remain separate in PostgreSQL.
- Model identifiers saved in the dashboard are loaded when the API starts. Worker enable flags and concurrency are loaded when each worker starts. Restart services after changing settings.
- The report page shows conversation/document database metrics and recent activity events. Detailed tool traces and live queue metrics are not implemented.
- The settings page does not edit API keys. Keep credentials in `.env`.
- Document RAG uses Qdrant Cloud for vectors, Hugging Face for embeddings, and PostgreSQL for document metadata. See `RAG_SETUP.md` for configuration and API details. The service creates/updates the required metadata table automatically.
- Before exposing Astra outside localhost, also review CSRF protection, stricter CORS, URL/SSRF protections and SQL identifier validation. Do not expose this dashboard publicly without reviewing those protections.

## Useful commands

- `npm run dev` — API + React dev server + send/delete workers
- `npm run build` — build React frontend into `public/app`
- `npm start` — start API only
- `npm run worker:send` — start email send worker only
- `npm run worker:delete` — start email delete worker only


## Document RAG

See [RAG_SETUP.md](./RAG_SETUP.md) for Qdrant Cloud setup, Hugging Face embedding configuration, supported file formats, endpoints and usage instructions. The frontend Knowledge Base supports multiple file uploads per request.
