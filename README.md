# LokaAI

*Where product knowledge lives.*

Every product has a story. Why was a feature built? Who made the decision? When did it last change? The answers often end up scattered across old documents and chat threads or live in the memories of teammates who eventually move on.

The name LokaAI draws on the Sanskrit word *loka*, which can mean “world.” The idea is to give product managers, engineers, designers, and support teams one place to ask what changed, understand why, and follow the answers back to their sources. [Monier-Williams Sanskrit–English Dictionary](https://www.sanskrit-lexicon.uni-koeln.de/scans/MWScan/MWScanpdf/mw0906-leya.pdf#page=1)

This repository contains the React frontend for LokaAI. Administrators use a separate workspace to manage user access, knowledge sources, AI models, and agent behavior.

The interface supports Indonesian, English, Simplified Chinese, Japanese, Korean, French, and Spanish in both light and dark themes. It uses TypeScript, Vite, shadcn/ui, Tailwind CSS, and Lucide icons. The companion backend, `be-kaj-product-knowledge`, provides the FastAPI API and uses PostgreSQL for persistence and OpenCode to run the agents.

- [Run with Docker](#run-with-docker)
- [Deploy with Coolify](#deploy-with-coolify)
- [Develop locally](#develop-locally)
- [Use the chat workspace](#use-the-chat-workspace)
- [Administer the workspace](#administer-the-workspace)
- [Architecture](#architecture)
- [Verification and troubleshooting](#verification-and-troubleshooting)

## Run with Docker

You need Docker with the Compose plugin and a checkout of the companion backend. Start the API and the web app as separate Compose projects. The local frontend joins the backend's Docker network to reach FastAPI. [Product Knowledge Service](https://github.com/sirizqi/Product-Knowledge-Service)

### 1. Set up the backend

For a new installation, copy the backend's `.env.example` to `.env` **in the backend directory**. Fill in the following values before starting Compose. If you already have a backend installation, use its existing configuration.

| Backend variable | Purpose |
| --- | --- |
| `POSTGRES_PASSWORD` | Password for the PostgreSQL service. |
| `OPENCODE_PASSWORD` | Password the backend uses to access OpenCode. |
| `ADMIN_TOKEN` | Initial administrator sign-in token. Use a random value of at least 32 characters. |
| `KNOWLEDGE_CONFIG_TOKEN` | Internal token for the connector services. Use a separate random value of at least 32 characters. |
| `ADMIN_SECRET_KEY` | Fernet key for credentials encrypted in PostgreSQL. Keep this key with your database backup so the stored credentials can be restored. |
| `API_PORT`, `POSTGRES_PORT` | Optional host port overrides. The defaults are `8000` and `5432`. |

To generate a random token or password, run `python3 -c 'import secrets; print(secrets.token_urlsafe(48))'` once per value. To generate the Fernet key, run `python3 -c 'import base64, secrets; print(base64.urlsafe_b64encode(secrets.token_bytes(32)).decode())'`. Keep these values in the backend configuration.

Run `docker compose up --build -d` from the backend checkout, then check `http://127.0.0.1:8000/health`.

### 2. Point the frontend at the backend

For a new installation, run the following from this repository.

```sh
cp .env.example .env
```

Use the API's origin for `CHAT_BACKEND_URL`. The local example uses Docker's `api` service name. If the backend uses a custom Compose project name, set `BACKEND_DOCKER_NETWORK` to `<backend-project>_default`. If you are migrating from the old combined Compose file, set the frontend's `COMPOSE_PROJECT_NAME` to `product-knowledge-dashboard` and stop the old frontend container to free port `3000`.

| Frontend Compose variable | Default | Purpose |
| --- | --- | --- |
| `CHAT_BACKEND_URL` | `http://api:8000` in `.env.example` | Origin that the frontend proxy uses to reach FastAPI. |
| `BACKEND_DOCKER_NETWORK` | `product-knowledge_default` | Existing backend network used by the local override. |
| `FRONTEND_PORT` | `3000` | Local port for the Nginx frontend. |
| `COMPOSE_PROJECT_NAME` | `product-knowledge-dashboard` | Frontend Compose project name. |

### 3. Build and start the frontend

```sh
docker compose -f docker-compose.yml -f docker-compose.local.yml config --quiet
docker compose -f docker-compose.yml -f docker-compose.local.yml up --build -d
docker compose -f docker-compose.yml -f docker-compose.local.yml ps
curl -fsS http://localhost:3000/api/health
```

The health endpoint returns `{"status":"ok"}` when FastAPI can reach PostgreSQL and OpenCode. Open the app at <http://localhost:3000> or the backend's interactive API reference at <http://127.0.0.1:8000/docs>. These URLs use the default host ports. The supplied Compose configuration binds the frontend, API, and database ports to the local machine.

Sign in at **`/admin`** with the backend's `ADMIN_TOKEN`. Create a user under **Pengguna**, then check **Model AI** and connect your knowledge sources under **Konektor**, or choose a different knowledge strategy under **Agent**. Use **Chat admin** to try a question with the administrator's own account.

### Rebuild or stop the frontend

| Task | Command |
| --- | --- |
| Rebuild the frontend | `docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --build frontend` |
| Watch frontend logs | `docker compose -f docker-compose.yml -f docker-compose.local.yml logs -f frontend` |
| Stop the frontend | `docker compose -f docker-compose.yml -f docker-compose.local.yml down` |

The backend manages the `postgres-data` and `opencode-data` volumes in its own Compose project.

## Deploy with Coolify

1. Create a Docker Compose application from **Product-Knowledge-Service**. Set its Compose location to `/docker-compose.yml`, configure the backend environment variables, then assign `https://api.example.com:8000` to the `api` service in **Domains**. Confirm that `https://api.example.com/health` responds. [Product Knowledge Service deployment guide](https://github.com/sirizqi/Product-Knowledge-Service#deploy-with-coolify)
2. Create a separate Docker Compose application from **Product-Knowledge-Dashboard**. Set its Compose location to `/docker-compose.yml`. Assign `https://app.example.com:80` to the `frontend` service and set `CHAT_BACKEND_URL=https://api.example.com` as a runtime variable. The port suffix in Coolify's **Domains** field specifies the container port. `CHAT_BACKEND_URL` uses the backend's actual HTTPS origin. [Coolify Compose documentation](https://coolify.io/docs/applications/builds/docker-compose)
3. Deploy the dashboard and check `https://app.example.com/api/health`. The browser sends requests to the frontend origin and Nginx forwards `/api` requests to the service.

## Develop locally

Use Node.js 20.19 or later in the 20.x series, or Node.js 22.12 or later. Start the companion backend first, with its API available at `http://127.0.0.1:8000` by default.

```sh
npm ci
npm run dev
```

Vite prints the local development URL and typically uses port `5173`. If the backend is running at a different address, pass `CHAT_BACKEND_URL` to the Vite process.

```sh
CHAT_BACKEND_URL=http://127.0.0.1:8001 npm run dev
```

| Command | Purpose |
| --- | --- |
| `npm ci` | Install the dependencies recorded in the lockfile. |
| `npm run dev` | Start Vite with hot reload and the development API proxy. |
| `npm run check` | Run the TypeScript type checker. |
| `npm run build` | Run the type checker and build the production assets in `dist/`. |

UI primitives live in `src/components/ui/`. The shadcn/ui configuration is in `components.json`, while shared theme tokens and layout styles are in `src/styles.css`. Use `t()` for interface copy and add matching translations to the catalogs in `src/i18n/messages/`. Preserve interpolation placeholders such as `{0}` when translating. Check both themes and narrow layouts when changing a component.

## Use the chat workspace

| Route | Access |
| --- | --- |
| `/` | User chat and conversation history. Choose **Akses workspace** to sign in from this page. |
| `/login` | User sign-in with an email address and password or a chat token. User sessions last seven days. |
| `/admin` | Administration. Sign in with the backend's `ADMIN_TOKEN` to start a 24-hour admin session. |
| `/admin/chat` | Chat for the signed-in administrator, with its own conversation history. |

Start a conversation from the sidebar. Its action menu lets you rename, pin, or delete it. Pinned conversations appear first. Use a message's action menu to pin or delete its question and answer, and open the pin icon in the conversation header to review pinned messages. Deleting a message or conversation as a user hides it from your history. Administrators can still review it and permanently delete it from the user's history in the admin panel. Deleting chat content from the admin's own workspace is permanent.

Press **Enter** to send and **Shift + Enter** to add a new line. Use **Akun chat** to view your session or sign out. The browser stores user and admin sessions separately in tab-scoped storage. Signing out revokes the corresponding session on the backend.

Replies show the configured agent name, source links when available, and the model used when the backend supplies that metadata. The reply status indicates whether the answer was verified, needs more detail, could not be verified, or falls outside the workspace's scope.

Use the globe menu in the header to switch the interface language. The browser remembers your choice and uses it to format dates and numbers. Agent replies follow the question's language by default and fall back to the interface language if it cannot be identified. Admins can instead set a fixed reply language under **Agent → Bahasa jawaban**.

The frontend progressively reveals new replies after receiving the final response from the backend, preserving Markdown formatting. Choose **Tampilkan langsung** to reveal the full reply immediately. Saved conversations and browsers set to reduce motion show the full reply immediately.

## Administer the workspace

The labels below match the Indonesian interface.

| Section | What you can do |
| --- | --- |
| **Branding** | Set the application name, sidebar title and description, icon, browser tab title, and favicon. Leave the sidebar fields blank to use the application name and the localized default description. Set the name shown on replies in **Agent → Nama agent**. |
| **Pengguna** | Search the accounts table by name, email, or ID. Create or edit an account, issue or revoke a chat token, and review a user's conversation history with or without deleted items. Deleting an account revokes access and moves it to **Akun dihapus** for historical review. A new chat token is shown once. |
| **Konektor** | Add, edit, and test connections from the backend's platform catalog. The catalog includes Outline, Azure DevOps, Confluence, Jira, Notion, GitHub Issues, Trello, Plane, Monday.com, Asana, ClickUp, AFFiNE, and external MCP servers. Platform groups show connection status. |
| **Harness AI** | View the active runtime, its version when available, and its connection status. The panel also lists any additional MCP servers reported by the runtime. |
| **Model AI** | Connect a provider with a supported sign-in method or API key, then select, test, and save a model. The saved choice applies to subsequent questions, including in existing conversations. |
| **Agent** | Edit the knowledge agent's display name, persona, scope, response style, citations, and fallback messages. Edit the scope classifier and manage RAG documents directly on the page. |
| **Aktivitas** | Review usage over 7, 30, or 90 days and compare recorded replies per model across user and admin chat. Filter the activity log by role, action, or user ID. The log shows 10 entries per page, with the matching entry count and total page count. |

### Connect a model

Under **Model AI → Koneksi provider**, choose a provider and an authentication method offered by OpenCode. If the sign-in form asks for the callback URL, paste the complete URL displayed in the browser after signing in. Once connected, choose the provider, model, and optional variant, use **Uji model**, then select **Simpan model**.

For a custom endpoint, open **Model AI → Router AI**. Choose OpenAI-compatible or Anthropic-compatible, enter the endpoint and API key, and list one model ID per line. The endpoint must be reachable from the OpenCode container, and the model must support tool calling for connector-based knowledge retrieval.

### Choose the agent's knowledge strategy

| Strategy | Data source |
| --- | --- |
| **Tool/API melalui MCP** | The agent searches and verifies information against enabled knowledge connections. Use **Uji koneksi** under **Konektor** to check credentials and read access. |
| **Konteks langsung** | Supply stable reference text and its source URL. Set the last update date and maximum source age when freshness matters. |
| **RAG dokumen** | Add source text and metadata under **Dokumen RAG**. The backend indexes the text for retrieval-augmented generation (RAG). The first indexing request may take longer while the backend loads the embedding model. |

An optional external Model Context Protocol (MCP) connection can supply real-time data. Set connector scopes and document contents according to what workspace chat users are allowed to read.

For AFFiNE, open **Konektor → AFFiNE** and enter the workspace MCP URL and a read-only token from AFFiNE. Paste the token without the `Bearer` prefix. Save the connection and select **Uji koneksi** to verify read access. [AFFiNE MCP setup](https://affine.pro/mcp)

## Architecture

The browser sends requests to the frontend origin under `/api`. Vite strips the prefix and forwards requests to the configured backend during development. In Docker, Nginx strips the prefix, proxies requests to `api:8000`, and disables response buffering for Server-Sent Events (SSE). Nginx also serves the React app for direct visits to routes such as `/login` and `/admin/chat`.

When a question is submitted, the backend returns a turn ID and an events URL. The frontend uses streaming `fetch()` so it can send the bearer token in the request header. The backend sends a terminal `done` or `failed` event. The typewriter effect runs in the browser after `done`. If the stream disconnects, reopening it can recover the final result without submitting the question again.

| Component | Responsibility |
| --- | --- |
| `frontend` | Builds the React app and serves it through Nginx. |
| `api` | Handles authentication, conversation history, workspace settings, and chat events. |
| `db` | Persists workspace data in PostgreSQL. |
| `opencode` | Runs the knowledge and classification agents and manages model provider sessions. |
| `connector-verifier` | Runs connection tests separately from the chat runtime. |

| Repository path | What it contains |
| --- | --- |
| `src/App.tsx` and `src/adminSession.ts` | App routes, chat workspace, and separate admin session handling. |
| `src/api.ts` and `src/useChat.ts` | API contracts, bearer-authenticated requests, SSE parsing, and chat state. |
| `src/components/Thread.tsx` | Reply formatting, progressive text reveal, citations, and message actions. |
| `src/components/admin/` | Admin screens and configuration forms. |
| `src/components/ui/` and `src/styles.css` | Shared UI primitives, design tokens, and layout styles. |
| `Dockerfile`, `docker-compose.yml`, and `docker/nginx.conf.template` | Production image, frontend Compose service, and reverse proxy configuration. |

The backend's OpenAPI specification is at <http://127.0.0.1:8000/openapi.json>. See the companion repository's README for the full API contract and connector requirements.

## Verification and troubleshooting

Run `npm run check` and `npm run build` before making a frontend change available. To verify an installation, check `/api/health`, sign in through the appropriate route, and submit an in-scope question using a configured source. Verify that the reply, model details, and sources are shown where available, then reload the conversation to confirm the history was saved. For admin changes, reopen the relevant panel to verify that the saved setting persists.

| Symptom | What to check |
| --- | --- |
| Compose reports a missing variable | Check `CHAT_BACKEND_URL` in the frontend environment and the required variables in the backend project. |
| A host port is already in use | Set `FRONTEND_PORT` in the frontend configuration or `API_PORT` and `POSTGRES_PORT` in the backend configuration. Update `CHAT_BACKEND_URL` when using Vite with a different API port. |
| The UI loads but the API shows as unavailable | Check `/api/health`, `CHAT_BACKEND_URL`, and the API's `/health` endpoint. For local Docker, verify the backend network name. For Vite, check the development proxy target. |
| User or admin sign-in fails | Confirm that you are on `/login` for a user account or `/admin` for the administrator. If the session has expired, sign in again. |
| Chat reports a model or source error | Run **Uji model** and check the configured knowledge strategy. For connector-based retrieval, run **Uji koneksi** and verify that the connection has access to the selected scope. |
| Saved conversations or settings seem to be missing after restarting | Check that `COMPOSE_PROJECT_NAME` matches the existing installation and that Compose is using its original PostgreSQL volume. |

## Asset credits

- General connector icons. [Simple Icons](https://github.com/simple-icons/simple-icons)
- Azure DevOps icon. [Devicon](https://github.com/devicons/devicon)
- Monday.com favicon. [Monday.com website](https://monday.com/)
- AFFiNE favicon. [AFFiNE source](https://github.com/toeverything/AFFiNE/blob/6de1c7336e00f563cd35607ba5f213035ed6bda2/packages/frontend/core/public/favicon-96.png)
- Connector logos and app icons. [Linear](https://linear.app/brand), [Teamwork.com](https://www.teamwork.com/brand/), [Zoho Desk](https://www.zoho.com/branding-kit.html)
- Connector favicons. [Taiga](https://taiga.io/), [Wrike](https://www.wrike.com/), [Slite](https://slite.com/), [Tettra](https://tettra.com/), [GitBook](https://www.gitbook.com/), [Docsio](https://docsio.co/), [Zendesk](https://support.zendesk.com/hc/en-us), [Helpjuice](https://helpjuice.com/), [Bloomfire](https://help.bloomfire.com/)
