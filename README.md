<div align="center">

# ArcDraw

**The agentic, collaborative workspace for design, teams and code.**

Shared canvas. Project planning. Voice and design agents. Developer API. Windows app.

</div>

## Product walkthrough

<div align="center">

<video src="docs/media/ArcDraw_Launch.mp4" poster="docs/media/ArcDraw_Launch_poster.png" controls muted playsinline width="860">
  Your viewer does not play embedded video. Add `docs/media/ArcDraw_Launch.mp4` before publishing, or open the <a href="docs/media/ArcDraw_Launch.mp4">ArcDraw launch video</a> directly.
</video>

<sub>The poster is included. Add your final recording at `docs/media/ArcDraw_Launch.mp4` before pushing. See [`docs/media/README.md`](docs/media/README.md).</sub>

</div>

## Table of contents

1. [What ArcDraw is](#what-arcdraw-is)
2. [Version and milestone](#version-and-milestone)
3. [Architecture at a glance](#architecture-at-a-glance)
4. [Tech stack](#tech-stack)
5. [Requirements](#requirements)
6. [Quick start](#quick-start)
7. [Environment variables](#environment-variables)
8. [Voice Agent in detail](#voice-agent-in-detail)
9. [Design Agent in detail](#design-agent-in-detail)
10. [Current features](#current-features)
11. [ArcDraw Workspace Ecosystem](#arcdraw-workspace-ecosystem)
12. [Developer platform and SDKs](#developer-platform-and-sdks)
13. [Desktop app](#desktop-app)
14. [Backend API reference](#backend-api-reference)
15. [Routes in the web app](#routes-in-the-web-app)
16. [Project structure](#project-structure)
17. [Security and deployment notes](#security-and-deployment-notes)
18. [Working modes](#working-modes-room-owner-decides)
19. [Going to production](#going-to-production)
20. [Documentation index](#documentation-index)
21. [Troubleshooting](#troubleshooting)

## What ArcDraw is

ArcDraw is an AI native collaborative workspace. Teams organize workspaces, teams and projects, manage tasks and milestones, keep documents and conversations beside the work, and use collaborative **Boards** (an Excalidraw based canvas) and **Notes** (Markdown writing rooms) as the creative surface.

Two agents sit inside every Board:

- **Voice Agent.** Talk to the app. Ask questions, open sections, manage projects, or ask for a design. Every change needs your explicit **Accept** or **Reject**.
- **Design Agent.** Describe a screen or diagram in words and receive a validated preview made of editable native canvas objects.

Everything is local first. You can start a Board with no account, and sign in later for cloud rooms, sharing, live collaboration, workspaces and the developer API.

## Version and milestone

**Current release: ArcDraw 1.1.0 (`v1.1.0`).** The product version is aligned across the web and Windows desktop packages. The API server and SDK packages retain their own independent package versions.

Release highlights:

- A connected creative workspace with Projects, Boards, Notes and Tasks.
- Voice Agent with local Moonshine WebAssembly speech recognition, conversational routing, application actions with human approval, and spoken replies through the browser SpeechSynthesis engine.
- Design Agent with editable canvas output, plus Yjs-powered real-time collaboration, sharing, and commit/review workflows.
- Windows desktop application, Figma integration source, Developer API, and JavaScript/React/Python SDK source packages.
- Product walkthrough poster and a documented launch-video location are included. Add the final MP4 under `docs/media/` before publishing.

The matching desktop release tag is `v1.1.0`; the GitHub Actions release workflow checks this against `desktop/package.json` before publishing the installer.

## Architecture at a glance

```text
                        ┌──────────────────────────────┐
                        │   Browser or Electron shell   │
                        │  React + Vite + Excalidraw    │
                        │  Dexie / IndexedDB (local)    │
                        │  Yjs doc + y-indexeddb        │
                        │  Moonshine WASM (mic → text)  │
                        │  SpeechSynthesis (text → voice)│
                        └──────┬───────────────┬────────┘
                   REST /api/v1│               │Socket.IO (Yjs sync, presence, chat)
                               ▼               ▼
                        ┌──────────────────────────────┐
                        │  Express API (Render)         │
                        │  Auth · Boards · Shares       │
                        │  Ecosystem · Developer API    │
                        │  Voice + Design agents        │
                        └──────┬───────────────┬────────┘
                               │               │
                       MongoDB / Atlas     Groq compatible LLM
                       (Mongoose models)   (LangGraph.js graph)
```

- The **frontend** is shared by the web build (Vercel) and the desktop build (Electron).
- The **backend** keeps account data, cloud rooms, share links, projects and agent calls. Provider keys never leave the server.
- **Yjs** is the collaboration layer. Active rooms live in one server process.
- **Local first**: boards and notes autosave to IndexedDB before any network call.

## Tech stack

| Area | Technology |
| --- | --- |
| Frontend | React 19, JSX, Vite 8, Excalidraw, Dexie, Yjs, y-indexeddb, Socket.IO client, lucide-react |
| Fonts | Manrope interface typography, DM Mono metadata, Geist, Instrument Sans, Bricolage Grotesque |
| Backend | Node.js, Express, Mongoose, Socket.IO, Yjs, Zod, Helmet, express-rate-limit, JSON Web Tokens, bcryptjs |
| AI | LangGraph.js, Groq compatible chat completions (`openai/gpt-oss-120b` for design, `openai/gpt-oss-20b` for voice) |
| Voice | Moonshine WebAssembly (local speech recognition), browser SpeechSynthesis (spoken replies) |
| Auth | Email and password, 8 digit email OTP, Google OAuth, GitHub OAuth, HTTP only cookies with refresh rotation |
| Desktop | Electron 45, electron-updater, safeStorage, Windows NSIS installer |
| SDKs | TypeScript (`@arcdraw/sdk`), React (`@arcdraw/react`), Python (`arcdraw-workspace-sdk`) |
| Hosting | Vercel (frontend), Render (backend), MongoDB Atlas |

## Requirements

- Node.js 22 LTS (22.16.0 recommended; see `.nvmrc`).
- npm 10+.
- MongoDB local or Atlas for authentication, cloud boards and collaboration.
- A Groq compatible API key for the Voice Agent and Design Agent (optional for everything else).
- A Chromium based browser or current Firefox/Safari for the Voice Agent (WebAssembly and microphone access).

## Quick start

The repository keeps each deployable Node application independent and deliberately has **no root `package.json`**. This preserves the existing Vercel (`frontend/`) and Render (`backend/`) project roots. Install dependencies inside each package. Node.js 22 LTS is pinned via `.nvmrc` and each app package engine.

```powershell
# 1. Backend
cd backend
Copy-Item .env.example .env      # edit MongoDB and local secrets before starting
npm install
npm run dev                      # http://localhost:5000

# 2. Frontend (new terminal)
cd frontend
# Optional: Copy-Item .env.example .env
npm ci
npm run dev                      # http://localhost:5173
```

Health check: `http://localhost:5000/api/v1/health`.

Optional desktop shell (new terminal):

```powershell
cd desktop
npm install
npm start                        # builds the renderer, then launches Electron
```

### Package scripts

| Package | Script | What it does |
| --- | --- | --- |
| `frontend` | `npm run dev` | Copies Excalidraw assets, starts Vite on `0.0.0.0:5173` |
| `frontend` | `npm run build` | Production build |
| `frontend` | `npm run preview` | Serves the production build locally |
| `frontend` | `npm run build:desktop` | Builds the renderer in desktop mode |
| `frontend` | `npm run check:react` | Confirms a single React and React DOM install |
| `backend` | `npm run dev` | Starts the API with nodemon |
| `backend` | `npm start` | Starts the API with Node |
| `backend` | `npm run check` | Syntax check of `src/server.js` |
| `desktop` | `npm start` | Build renderer and launch Electron |
| `desktop` | `npm run start:app` | Launch Electron with the existing renderer build |
| `desktop` | `npm run dist:win` | Windows NSIS installer |
| `desktop` | `npm run dist:win:portable` | Windows portable build |
| `desktop` | `npm run dist:linux` / `dist:mac` | AppImage and DMG builds |
| `desktop` | `npm test` | Runs updater and OAuth callback security tests |

## Environment variables

### Backend (`backend/.env`)

Minimum local setup:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/arcdraw
JWT_ACCESS_SECRET=replace-with-random-secret-at-least-32-characters
OTP_HASH_SECRET=replace-with-a-different-random-secret-at-least-32-characters
CLIENT_URL=http://localhost:5173
CORS_ORIGINS=http://localhost:5173
API_PUBLIC_URL=http://localhost:5000
```

Generate each secret independently:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Full variable reference:

| Variable | Purpose |
| --- | --- |
| `NODE_ENV`, `PORT`, `HTTPS` | Runtime mode, port and TLS flag |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_ACCESS_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE` | Access token signing (secret must be 32+ characters) |
| `OTP_HASH_SECRET` | Hashing secret for email OTP codes (must differ from the JWT secret) |
| `SESSION_DAYS` | Refresh session lifetime |
| `CLIENT_URL`, `CORS_ORIGINS`, `API_PUBLIC_URL` | Public addresses used for CORS, cookies and OAuth callbacks |
| `COOKIE_SECURE`, `COOKIE_SAME_SITE`, `COOKIE_DOMAIN` | Cookie hardening for production |
| `AUTH_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW_MS` | Auth route rate limiting |
| `GOOGLE_OAUTH_ENABLED`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` | Google sign in |
| `GITHUB_OAUTH_ENABLED`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_CALLBACK_URL` | GitHub sign in |
| `EMAIL_ENABLED`, `BREVO_API_KEY`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME` | OTP and reset email through Brevo |
| `AI_API_BASE_URL`, `AI_API_KEY` | Groq compatible provider endpoint and key (server only) |
| `AI_MODEL` | Design Agent model, default `openai/gpt-oss-120b` |
| `AI_VOICE_MODEL` | Voice Agent model, default `openai/gpt-oss-20b` |
| `AI_REQUEST_TIMEOUT_MS` | Timeout for provider calls |

Google, GitHub and Brevo are optional for local development. Setup guides: [`docs/google-oauth.md`](docs/google-oauth.md), [`docs/github-oauth.md`](docs/github-oauth.md), [`docs/brevo-email.md`](docs/brevo-email.md).

### Frontend (`frontend/.env`, all optional)

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | Override the API origin. Leave unset in production so the same origin Vercel proxy is used |
| `VITE_SOCKET_URL` | Socket.IO origin, only if the backend is on a different host (default is already configured) |
| `VITE_DESKTOP_DOWNLOAD_URL` | Link used by the Windows download button |

## Voice Agent in detail

The Voice Agent is the microphone icon in the Board room dock. It opens a compact conversational panel with a live orb, a conversation history and a live transcript box. Notes rooms do not show the voice tool.

### How a voice turn works

1. **Warm up.** When a Board room opens, ArcDraw starts loading the Moonshine WebAssembly streaming recognizer in a non blocking background task. Models are cached in browser Cache Storage, so later visits are fast. A first visit or cache eviction may download them again.
2. **Listen.** Microphone audio is processed locally on your device. Words appear in the transcript box as you speak. You can also type.
3. **Route.** The recognized text goes to the backend `POST /api/v1/agent/voice` endpoint. The reply is streamed back over server sent events with keep alive heartbeats.
   - Questions and conversation about ArcDraw or the current Board are answered by the voice model (`AI_VOICE_MODEL`).
   - A clear canvas change request ("add a sidebar for the app") is routed to the separate LangGraph Design Agent.
   - App navigation and workspace actions are planned on the client by `voiceActionPlanner.js`.
4. **Speak.** Replies are spoken with browser or operating system SpeechSynthesis. No second speech model is downloaded. A speaker toggle mutes spoken replies.
5. **Barge in.** Speaking over a reply interrupts it. If a request arrives while an approved action is running, it is queued and handled right after.

### Human approval (Accept or Reject)

The Voice Agent never changes your workspace on its own. Any change that creates, edits, archives or navigates shows an **Approval required** panel in the conversation:

- It states what will happen (title and description).
- It shows exactly two buttons in one row: **Accept** (green) and **Reject** (red).
- **Accept** applies the change. **Reject** leaves everything unchanged.
- Both buttons are disabled while an action is applying, and Accept shows a spinner.
- By voice, say "accept", "yes", "confirm", "approve" or "go ahead" to accept, and "reject", "decline", "no", "cancel" or "never mind" to reject.
- While an action waits, other requests are answered with a reminder that approval is pending.

Design previews use the same panel. Nothing is drawn on the Board until you accept.

### Actions the Voice Agent can propose

| Group | Actions |
| --- | --- |
| Navigation | Open a Board, open a room section, navigate to an app page |
| Workspace | Create workspace, rename workspace, invite member |
| Projects | Create project, update project status, archive project |
| Tasks | Create task, update task status, complete task, archive task |
| Planning | Create milestone, create project document |
| Teams and chat | Create team, archive team, create channel |
| Boards | Create board |
| Design | Apply a generated design or edit selected objects on the canvas |

### Limits and privacy

- The voice endpoint accepts 1 to 1,600 characters per message and requires a signed in account.
- Rate limit: 36 voice requests per 10 minutes per client.
- Only the recognized text, the last 8 conversation turns and bounded Board context (title, type, object count, up to 12 selected and 45 overview object summaries) leave your device. Raw audio does not.
- Review your AI provider data terms before sending confidential room content.

### Vercel and desktop notes

- `frontend/vercel.json` already sets the cross origin isolation headers needed by the WebAssembly runtime (`Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: credentialless`).
- The Moonshine module loads from a pinned jsDelivr URL, so the first voice session needs internet access.
- No Sherpa or Kokoro environment variables are needed. The frontend ships no native ONNX Runtime Node or CUDA dependency; speech recognition runs through the browser WebAssembly runtime.

## Design Agent in detail

A signed in user opens the Design Agent in a Board room and describes a screen, diagram or brainstorm. The client sends the prompt and bounded room context (room title, type, object count and up to 12 selected object summaries) to `POST /api/v1/agent/design`.

- A LangGraph.js graph runs `prepare`, `compose`, `review`, with one repair pass when validation finds a weak or malformed result.
- The server validates object types, geometry, colors, text and element count before returning a plan.
- Progress streams to the panel. The result is a **preview of editable native canvas objects**, never a screenshot.
- You approve before it is applied. The scene then uses the normal local save and Yjs sync path.
- Rate limit: 8 design requests per 10 minutes per client.

Full details: [`docs/agent.md`](docs/agent.md).

## Current features

- Email/password auth, 8-digit email/password-reset OTP, Google OAuth and GitHub OAuth.
- HTTP-only access/refresh cookies with refresh-token rotation.
- Guest identity and local Rooms library in the browser, with separate **Boards** and **Notes** library filters and **Create board** / **Create notes** actions.
- Dedicated Board rooms with the Excalidraw canvas, local Dexie/IndexedDB autosave, import and export. The board toolbar includes image upload, drag-and-drop, clipboard paste and editable sticky-note groups.
- Dedicated Notes rooms with a full-width Markdown writing workspace, note library, search and preview. Notes are not shown beside the canvas.
- Account-backed cloud Rooms.
- Share links with viewer/editor permission and expiry/revocation.
- Live multi-user scene synchronization using Yjs over Socket.IO. Board rooms and notes rooms use the same room identity, permissions, presence and sync path.
- Room Project panel in both room types with tasks, milestones, status, priority, due dates and live-room assignees. Board tasks link directly to canvas elements; Notes tasks link directly to notes. Project data is cached in IndexedDB, persisted in the room Yjs document and included in editable exports/checkpoints.
- Live participant presence and remote pointer cursors.
- Room Discussion panel with persistent Yjs chat messages, canvas-anchored comments, threaded replies, resolve/reopen controls and jump-to-object navigation. Discussion is shared by authenticated cloud-room collaborators.
- Board image insertion through a dedicated file picker, drag-and-drop and image paste. Images are downsampled/compressed before being stored in Excalidraw's file cache, local room record and cloud Yjs document. Notes can also attach images and render them from room assets.
- Design Studio component masters, inserted instances, per-instance text/color/visibility properties, captured variants with their own properties, and update-master propagation to default instances. Layer tools also support grouping/ungrouping selected objects.
- Git-inspired named checkpoint history with parent links, restore checkpoints and scene, notes + project change summaries.
- Dedicated Notes rooms use the same local autosave, sharing, presence and Yjs collaborative text system as Board rooms.
- Notes drafts flush before opening Project or leaving a room; save indicators stay pending until the latest draft is persisted locally.
- Persistent light and dark themes across the home page, Rooms library, Board canvas and Notes workspace, with Manrope interface typography and DM Mono metadata.
- Room library folders, room movement, and a bulk local-to-cloud migration action that keeps local copies intact. Folder metadata is currently local to each browser.
- Project Kanban with drag-and-drop status changes, a list view, task/milestone links, subtasks, dependency relationships with cycle-prevention in the editor, and room-level assignments.
- Board Design Studio with layers, grouping/ungrouping, frame presets, reusable component masters/instances, basic properties and variants, room color tokens, geometric auto layout and presentation mode. This remains an Excalidraw-backed design toolkit, not a complete native Figma replacement. See [`docs/design-studio.md`](docs/design-studio.md).
- ArcDraw Design Agent: LangGraph-powered natural-language-to-canvas generation using Groq `openai/gpt-oss-120b`. It creates a validated preview made from editable native canvas objects; users approve before applying it. Progress is streamed to the panel, and the resulting scene uses the existing local-save and Yjs sync flow. Provider keys stay on the server.
- ArcDraw Voice Agent: a microphone icon in the Board room dock opens a compact conversational panel. It answers questions about ArcDraw and the current Board, handles greetings and follow-up conversation, routes explicit canvas-change requests to the separate LangGraph/Groq Design Agent, and prepares app navigation/workspace actions that require explicit approval (Accept or Reject). Moonshine WebAssembly performs local streaming speech recognition; browser/OS SpeechSynthesis speaks replies. The recognizer warms in the background when a Board room opens and browser caching reuses model assets where supported. Notes rooms do not show the voice tool.
- Same-Wi-Fi LAN-hosted collaboration setup using the existing Express + Socket.IO service. See [`docs/lan-collaboration.md`](docs/lan-collaboration.md).

## ArcDraw Workspace Ecosystem

The ecosystem is a modular extension of the existing product rather than a second application:

- **Workspaces and teams:** create multiple workspaces, add existing ArcDraw accounts, organize them into teams, and assign teams to projects. Workspace roles are owner, admin, member and guest.
- **Project portfolio:** each project has a stable key, owner, status, priority, dates, team assignments, linked resources, tasks, milestones, documents, conversations and an activity feed.
- **Execution:** tasks support status, priority, assignee, labels, due dates, milestones and task dependencies. Project milestones support dates and delivery states. Workspace-wide task views summarize active project work.
- **Communication:** public/private workspace channels, direct conversations, project discussions and threaded message replies use the authenticated Socket.IO user channel for live delivery.
- **Project knowledge:** Markdown/plain-text project documents keep briefs and specs beside tasks and designs.
- **Integrations:** the Figma development plugin imports selected layer metadata and bounded SVG previews. GitHub currently links public repository context; private OAuth and webhook synchronization are not included.
- **Developer platform:** scoped API keys power the versioned Developer API, `@arcdraw/sdk`, `@arcdraw/react`, and the Python distribution `arcdraw-workspace-sdk` (Python import: `arcdraw`). Package source, tests and OIDC publishing workflows are included. Packages are not published until npm/PyPI names and trusted-publisher configuration are verified.

See [`docs/ARCDRAW_ECOSYSTEM.md`](docs/ARCDRAW_ECOSYSTEM.md), [`docs/ARCDRAW_ECOSYSTEM_BLUEPRINT.md`](docs/ARCDRAW_ECOSYSTEM_BLUEPRINT.md), [`docs/ECOSYSTEM_RELEASE_NOTES.md`](docs/ECOSYSTEM_RELEASE_NOTES.md), [`docs/DEVELOPER_PLATFORM.md`](docs/DEVELOPER_PLATFORM.md), and [`docs/developer-platform/openapi.yaml`](docs/developer-platform/openapi.yaml). The Figma plugin setup is in [`integrations/figma/README.md`](integrations/figma/README.md).

## Collaboration setup and testing

Read [`docs/collaboration.md`](docs/collaboration.md) for architecture, chat and comments behavior, API routes, a two account and two browser test and known limitations. Use [`docs/web-stability-checklist.md`](docs/web-stability-checklist.md) for the recommended release test sequence. Read [`docs/project-management.md`](docs/project-management.md), [`docs/design-studio.md`](docs/design-studio.md), [`docs/agent.md`](docs/agent.md), and [`docs/mega-roadmap.md`](docs/mega-roadmap.md) for the updated scope and feature boundaries.

## Developer platform and SDKs

Scoped API keys power the versioned Developer API. Public documentation and isolated sandbox keys live at `/developer`.

| Package | Name | Source |
| --- | --- | --- |
| TypeScript and JavaScript | `@arcdraw/sdk` 0.1.0 (zero runtime dependencies, tests with `node --test`) | `packages/sdk` |
| React hooks and provider | `@arcdraw/react` 0.1.0 | `packages/react-sdk` |
| Python | `arcdraw-workspace-sdk` (import `arcdraw`) | `packages/python-sdk` |

Packages are not published until npm and PyPI names and trusted publisher configuration are verified. Publishing runs through `.github/workflows/publish-sdks.yml` with OIDC. OpenAPI spec: [`docs/developer-platform/openapi.yaml`](docs/developer-platform/openapi.yaml).

The Figma development plugin (`integrations/figma`) imports selected layer metadata and bounded SVG previews through `POST /developer/figma/import`. Setup: [`integrations/figma/README.md`](integrations/figma/README.md).

## Desktop app

ArcDraw Desktop is the Electron distribution of the same React renderer.

- Bundles the web renderer locally and serves it from a stable local origin so IndexedDB, Dexie and Yjs data survive restarts and work offline after a room has been downloaded once.
- REST and Socket.IO traffic goes through the Electron main process.
- Access and refresh credentials are stored with Electron `safeStorage`. Tokens are never exposed to renderer storage.
- Google and GitHub sign in use the system browser and a one time desktop handoff code.
- Windows installer with auto update through `electron-updater`. Releases are built by `.github/workflows/release-desktop.yml` on tagged versions.
- The first Windows installer is not Authenticode signed, so Windows may show an unknown publisher warning.

Build the Windows installer from the repository root in PowerShell:

```powershell
.\desktop\scripts\build-windows.ps1
```

The installer is written to `desktop/dist/ArcDraw-Setup.exe`. Full guide: [`desktop/README.md`](desktop/README.md).

## Backend API reference

All routes are under `/api/v1`. Account routes use HTTP only cookies.

| Prefix | Highlights |
| --- | --- |
| `/auth` | `providers`, `register`, `verify-email`, `resend-verification`, `login`, `logout`, `logout-all`, `refresh`, `me`, `socket-ticket`, `forgot-password`, `reset-password`, `google`, `github`, desktop `refresh` and `exchange` |
| `/boards` | List and create boards, board settings and visibility, join requests, proposals (preview, accept, reject, withdraw), share links, commits and restore |
| `/shares` | `resolve` a share link |
| `/agent` | `POST /design` (Design Agent), `POST /voice` (Voice Agent). Both require an account |
| `/ecosystem` | Workspaces, members, teams, projects, boards, documents, tasks, milestones, messages, channels, direct channels, activity, resources, developer keys |
| `/developer` | Scoped API key access to the same resources, sandbox projects and tasks, Figma import |
| `/developer-public` | Public catalog and sandbox key creation |

Models: User, Board, BoardDocument, BoardCommit, BoardProposal, BoardShare, BoardJoinRequest, RefreshSession, DesktopAuthCode, Workspace, Team, Project, ProjectTask, ProjectMilestone, ProjectDocument, ProjectResource, ProjectActivity, WorkspaceChannel, WorkspaceMessage, DeveloperApiKey, DeveloperSandboxKey.

## Routes in the web app

The app uses hash routing.

| Route | Purpose |
| --- | --- |
| `/` | Public home page |
| `/workspace` | Guest local board and notes library |
| `/project` | Canonical Projects workspace (`/ecosystem` redirects here) |
| `/developer` | Public Developer Portal. From the Projects sidebar use the `</>` icon at the bottom left |
| Board and share links | Open a Board or Notes room, or resolve a share invitation |

Within a project, use **New room** or the **Rooms and boards** panel to create a Board or Notes Room, or attach an existing Room.

## Project structure

The deployment folders remain at the repository root intentionally. The Vercel and Render root directories do not need to change.

```text
arcdraw/
├── frontend/                 # Independent React/Vite project
│   ├── public/               # Service worker, fonts, boot theme, icon
│   ├── scripts/              # Excalidraw asset copy script
│   └── src/
│       ├── app/              # Hash routing
│       ├── components/       # Shared dialogs and UI
│       ├── context/          # React context providers
│       ├── database/         # Dexie / IndexedDB services
│       ├── features/         # auth, canvas, collaboration, notes, rooms (voice, agent, design, project panels)
│       ├── guest/            # Guest identity and local library
│       ├── hooks/
│       ├── pages/            # Home, Workspace, EcosystemHub, DeveloperPortal
│       ├── realtime/         # Yjs scene sync and join requests
│       ├── services/         # API, agent, voice runtime, action planner
│       └── theme/
├── backend/                  # Independent Express/MongoDB project
│   ├── render.yaml           # Render blueprint
│   └── src/
│       ├── agent/            # LangGraph design and voice services
│       ├── config/ constants/ controllers/ middlewares/
│       ├── models/ routes/ services/ sockets/ utils/ validators/
├── desktop/                  # Electron app and Windows release tooling
│   ├── src/                  # Main process, preload bridge, updater, OAuth security
│   ├── assets/ scripts/ test/
├── packages/
│   ├── sdk/                  # TypeScript/JavaScript Developer SDK
│   ├── react-sdk/            # React hooks and provider
│   └── python-sdk/           # Python Developer SDK
├── integrations/
│   └── figma/                # Figma selection import plugin
├── .github/                  # CI, release, SDK publishing, issue templates
├── scripts/                  # Repository integrity checks
├── CONTRIBUTING.md           # Contribution guide
├── SECURITY.md               # Vulnerability reporting policy
└── docs/                     # Guides, blueprint, OpenAPI, media
    └── media/                # Launch poster; final MP4 goes here
```

## Security and deployment notes

- Never commit `backend/.env` or put server secrets in `frontend/.env`.
- Share URLs are bearer invitations; anyone with a valid link can use its permission after signing in. Revoke links when no longer needed.
- Cloud collaboration requires HTTPS in production so HTTP-only secure cookies can be used.
- This version keeps active Yjs rooms in one server process. Multi-instance deployments need a shared Socket.IO adapter and coordinated persistence.
- Same-element concurrent canvas edits are whole-element last-writer-wins, not property-level merges. Component master records are updated per component; independent component records/tokens no longer share one global serialized blob.
- Folder organization is currently local to a browser; it is not a cloud team folder hierarchy.
- Design Agent calls send the prompt and up to 12 selected object summaries to the configured Groq-compatible AI provider. The provider key remains server-side. Review third-party provider data terms before sending confidential room content.
- The web app remains available at the normal Vercel URL. Workspace/project metadata, messages and task updates are server-backed and require network access; the pre-existing local-first board and notes persistence remains separate. The Electron desktop app bundles the same React renderer and serves it from a stable local origin so IndexedDB, Dexie and Yjs data survive restarts and remain available offline after a room has been downloaded once.
- Desktop REST traffic is proxied through the Electron main process to the Vercel API origin. The main process stores access/refresh credentials with Electron `safeStorage`; tokens are not exposed to renderer storage. Google and GitHub sign-in use the system browser and a one-time desktop handoff code.
- The desktop account workspace first caches the cloud room index. Each room's complete scene is downloaded when first opened, not in bulk during sign-in. After that download, canvas edits, notes and project items persist locally. Yjs full-state sync is retried after reconnection. Presence, messaging, invitations, commits, the Design Agent and other server-dependent features still require a network connection.
- Browser-only guest rooms on another device are not automatically copied into desktop. Sync them to the cloud from the web workspace first, then sign in to desktop.
- Windows desktop releases are built by `.github/workflows/release-desktop.yml`. See `desktop/README.md` for local builds, the Windows installer, publishing a tagged GitHub release and offline behaviour. The first Windows installer is not Authenticode-signed; Windows may show an unknown-publisher warning.
- Production builds and live desktop/device tests must still run in an environment with npm registry access. Multi-user conflict testing, asset backup recovery and multi-instance Socket.IO scaling remain release concerns.

## Working modes (room owner decides)

Open a cloud room, then use the mode chip at the top right or the room menu, "How this room works".

- **Live editing**: everyone with edit access changes the room at the same time.
- **Commit and review**: only the owner changes the room directly. Editors work on a private draft that stays on their device, then use Submit for review. The owner opens Review requests, previews before and after, and merges or declines. Merged requests appear in History as Merged.

If the owner switches back to live editing, editors who still hold an unsent draft choose to send it or discard it.

## Going to production

The Vercel and Render project roots are intentionally unchanged. See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) before changing hosting settings.

1. Backend on Render: use `backend/render.yaml`. Set MONGODB_URI, JWT_ACCESS_SECRET (32+ characters), CLIENT_URL, CORS_ORIGINS and API_PUBLIC_URL to your deployed addresses. `CLIENT_URL` and `CORS_ORIGINS` must include the exact Vercel app origin. The server refuses to start in production with localhost addresses or without COOKIE_SECURE.
2. Frontend on Vercel: `frontend/vercel.json` proxies `/api/v1/*` to `https://arcdraw.onrender.com`, keeping account cookies first-party on the app domain for mobile Chrome. Production builds use this same-origin route automatically; remove any old `VITE_API_BASE_URL` override from Vercel. Set `VITE_SOCKET_URL=https://arcdraw.onrender.com` only if your backend uses a different host (the default is already configured).
3. Rooms sync up to about 7 MB. The editor warns before that limit is reached. Large image assets are currently embedded in room snapshots; use modest images until object storage and backup recovery are implemented.


### Mobile browser authentication and OAuth callbacks

Production REST calls are routed through the frontend origin so Chrome does not need third-party cookies for the Render API. For Google and GitHub OAuth, production callback URLs resolve to `CLIENT_URL` and pass through the same Vercel `/api/v1` rewrite. Add `https://<your-vercel-domain>/api/v1/auth/google/callback` and `https://<your-vercel-domain>/api/v1/auth/github/callback` as the exact callback URLs in the provider applications. The OAuth handshake uses a unique short-lived HTTP-only cookie per attempt, so simultaneous tabs do not overwrite one another and OAuth does not need an additional MongoDB state write. Local development callbacks resolve to `API_PUBLIC_URL`. Email/password login uses the same-origin proxy automatically.


## Browser-first flow

The application is available without login for local browser work. The project ecosystem stores guest workspaces in Dexie/IndexedDB; shared collaboration and production API keys require an account. Developer documentation and isolated sandbox keys live at `/developer`. See [Browser-first flow](docs/BROWSER_FIRST_FLOW.md) for route, storage, security-boundary, and deployment details.


## Documentation index

See [`docs/README.md`](docs/README.md) for the full documentation map.

| Topic | File |
| --- | --- |
| Architecture | [`docs/architecture.md`](docs/architecture.md) |
| Collaboration, chat and comments | [`docs/collaboration.md`](docs/collaboration.md) |
| Same Wi-Fi LAN hosting | [`docs/lan-collaboration.md`](docs/lan-collaboration.md) |
| Design Agent | [`docs/agent.md`](docs/agent.md) |
| Design Studio | [`docs/design-studio.md`](docs/design-studio.md) |
| Notes Studio | [`docs/notes-studio.md`](docs/notes-studio.md) |
| Project management | [`docs/project-management.md`](docs/project-management.md) |
| Deployment roots and hosting | [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) |
| Ecosystem overview, blueprint, release notes | [`docs/ARCDRAW_ECOSYSTEM.md`](docs/ARCDRAW_ECOSYSTEM.md), [`docs/ARCDRAW_ECOSYSTEM_BLUEPRINT.md`](docs/ARCDRAW_ECOSYSTEM_BLUEPRINT.md), [`docs/ECOSYSTEM_RELEASE_NOTES.md`](docs/ECOSYSTEM_RELEASE_NOTES.md) |
| Developer platform | [`docs/DEVELOPER_PLATFORM.md`](docs/DEVELOPER_PLATFORM.md) |
| Browser first flow | [`docs/BROWSER_FIRST_FLOW.md`](docs/BROWSER_FIRST_FLOW.md) |
| Auth and OTP | [`docs/frontend-auth.md`](docs/frontend-auth.md), [`docs/otp-flow.md`](docs/otp-flow.md) |
| Visual system | [`docs/visual-system.md`](docs/visual-system.md) |
| Roadmap and research | [`docs/mega-roadmap.md`](docs/mega-roadmap.md), [`docs/COMPETITOR_RESEARCH.md`](docs/COMPETITOR_RESEARCH.md) |
| Release testing | [`docs/web-stability-checklist.md`](docs/web-stability-checklist.md), [`docs/runtime-troubleshooting.md`](docs/runtime-troubleshooting.md) |
| Contributor and security policies | [`CONTRIBUTING.md`](CONTRIBUTING.md), [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md), [`SECURITY.md`](SECURITY.md) |

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Voice panel stays on loading | Check internet access for the first Moonshine download, confirm the page is cross origin isolated (the Vercel headers or local Vite dev server), and allow microphone access |
| Voice replies are silent | Check the speaker toggle in the panel and your operating system voice settings |
| "Try again" in the Voice or Design panel | Confirm `AI_API_KEY` and `AI_API_BASE_URL` on the backend, and that you are signed in. Rate limits are 36 voice and 8 design requests per 10 minutes |
| Approval panel does not respond | Buttons are disabled while an action is applying. Wait for it to finish |
| Backend refuses to start in production | Use real (non localhost) `CLIENT_URL`, `CORS_ORIGINS`, `API_PUBLIC_URL` and set `COOKIE_SECURE` |
| Login works locally but not on mobile Chrome | Remove any old `VITE_API_BASE_URL` on Vercel so the same origin `/api/v1` proxy is used |
| Desktop install blocked by Windows | The first installer is not code signed. Choose More info, then Run anyway |

See also [`docs/runtime-troubleshooting.md`](docs/runtime-troubleshooting.md).
