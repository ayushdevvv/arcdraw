# ArcDraw: Full Workspace Ecosystem Blueprint

**Purpose:** Expand ArcDraw from a room-centric collaborative canvas into an AI-native workspace for project planning, design, communication, execution, integrations, and developer extensibility.

**Research assumption:** “tallydeaw” is interpreted as **tldraw**. If a different product was intended, update the benchmark set.

## 1. Product position

ArcDraw should become a connected workspace where a project is the centre of gravity. Boards, notes, tasks, milestones, messages, files, decisions, commits, and integrations all belong to the same project context.

The differentiator is not “whiteboard + task list”. It is the connected workflow:

1. Capture an idea in a board or note.
2. Use the design agent to turn it into editable work.
3. Convert selected objects or notes into tasks.
4. Assign owners, dates, priorities, dependencies, and milestones.
5. Discuss the work in project, room, or task conversations.
6. Review and commit changes through Live / Commit workflows.
7. Share status updates and connect external tools.
8. Automate the same workflows through the SDK and API.

## 2. What the benchmarks teach us

### Figma

Use an understandable hierarchy for people, permissions, and files. Figma describes Organizations, Workspaces, Teams, Folders, and Files as distinct levels. Teams are for durable groups with distinct ownership or access; folders are for organizing work; files are where work happens. ArcDraw should use the same separation of concerns, but keep the first version shallower.

Figma branching is a controlled copy of a main file. Contributors experiment without modifying main, submit for review, and merge approved work. ArcDraw's existing Commit and review mode should evolve toward explicit branches, immutable commits, diffs, reviews, and merge records rather than being labelled as Git-compatible version control.

Dev Mode is valuable because it links design artefacts to developer handoff, inspectable properties, asset export, annotations, and implementation integrations.

### tldraw

Keep the canvas engine as an independent subsystem. Its public SDK supports custom shapes, editor APIs, local persistence, and multiplayer sync. The documented sync architecture uses a server component, WebSockets, room identity, presence, reconnection, and separate asset handling. ArcDraw already uses Excalidraw + Yjs + Socket.IO + IndexedDB; the lesson is to improve those boundaries, not replace them with tldraw sync.

### Linear

Project execution should have clear owners, projects, tasks/issues, initiatives, cycles, and structured project updates. Health updates should include a state (on track / at risk / off track), a rich-text summary, blockers, and next steps. Notifications and integrations should distribute updates without making chat the only source of project truth.

### Notion-style knowledge model

Documents and structured databases should live beside projects and reference the same tasks, boards, and conversations. Avoid isolated note silos; use links and backlinks between project resources.

## 3. Recommended information architecture

Start with a shallow but extensible model:

- **Account**: user identity and personal settings.
- **Workspace**: billing/security boundary, members, roles, integrations, settings.
- **Team**: durable group of people with team-level membership and default access.
- **Project**: primary work container, with owner, status, health, dates, members, and resources.
- **Folder**: optional organization of projects and resources; cloud-persisted, not browser-local.
- **Resource**: Board, Notes document, Task, Milestone, File, Conversation, Update, Commit, Integration.

A user can start in a personal workspace, then create or join a team workspace. Do not force users to create organizations, teams, and folders just to make one board.

## 4. Product modules

### A. Workspace and team management

- Workspace switcher and personal workspace.
- Team directory, invitations, membership requests, role management.
- Roles: owner, admin, member, guest; project/resource permissions: owner, editor, commenter, viewer.
- Cloud-persisted folders and project/resource hierarchy.
- Member profiles, availability/presence, assigned work, and activity.
- Workspace search across projects, boards, notes, tasks, and messages.

### B. Project hub

Each project should have:

- Overview: description, owner, status, health, target dates, latest update.
- Roadmap: milestones, timeline, dependencies, progress.
- Tasks: list, Kanban, calendar, and timeline views.
- Documents: briefs, specs, meeting notes, decision records.
- Boards: related ArcDraw canvas rooms.
- Discussions: project conversation and task threads.
- Files: shared assets and attachments.
- Activity: unified audit/activity stream.
- Commits/reviews: design and document checkpoints.

### C. Task management

Project-level tasks should not be limited to a room. A task can optionally link to a board element, note heading/block, file, commit, or conversation.

Recommended task fields:

- id, workspaceId, projectId, parentTaskId
- title, description, status, priority, labels
- assigneeId, reporterId, createdBy
- startAt, dueAt, estimate, completedAt
- dependencyIds, milestoneId, sourceResourceId
- createdAt, updatedAt, deletedAt, version

Include subtasks, dependency cycle prevention, task-specific threaded comments, activity, reminders, due-date notifications, saved filters, and bulk actions. Add workload view only after persistent team directory and reliable assignment data exist.

### D. Communication

Use a first-class messaging model rather than making every message a Yjs document update.

Conversation scopes:

- workspace channel
- team channel
- project channel
- room discussion
- task thread
- direct message

Message features:

- threaded replies, mentions, reactions, attachments
- read markers, unread counts, message edits/deletes
- link previews and references to tasks, boards, notes, commits
- notification inbox and per-channel preferences

Persist messages in MongoDB. Use Socket.IO to distribute events and presence. Use Yjs for collaborative documents/canvas state, not as the sole message store. Preserve current room discussion data during migration.

### E. Canvas, notes, and design studio

Keep the canvas and Notes as first-class project resources. Preserve the existing Excalidraw elements, Yjs updates, IndexedDB/Dexie persistence, asset handling, and Design Studio masters/instances.

Enhancements:

- Board templates and project starter kits.
- Shared asset/component libraries scoped to workspace/team.
- Canvas comments anchored to objects with task conversion.
- Better selection/property inspection and handoff metadata.
- Export/import and asset backup/recovery.
- Resource links between boards, notes, tasks, commits, and messages.

Do not market the current Excalidraw-backed Design Studio as a full Figma replacement until auto-layout, robust components/variants, prototyping, design tokens, inspect mode, and scalable asset libraries exist.

### F. Agent workspace

Evolve the current Design Agent into a project-aware assistant with tools and explicit permission boundaries.

Initial tools:

- create/update tasks and milestones
- summarize project activity and discussions
- draft project status updates
- create a board from a brief
- convert selected canvas objects or notes into tasks
- search project resources
- prepare a commit/review summary

Every write action should show a preview and require confirmation unless the user has explicitly configured an automation policy. Record agent actions in project activity. Keep provider credentials server-side, pass only the minimum relevant project context, and make external data processing visible to the user.

### G. Figma integration

Build an ArcDraw Figma plugin with a real manifest, plugin main script, and UI iframe.

First plugin commands:

1. **Send selection to ArcDraw**: read selected nodes, export selected frames/layers as SVG or image assets plus a structured metadata payload, choose a destination workspace/project/board, upload through ArcDraw's authenticated integration endpoint, and place a linked imported asset in the target board.
2. **Send frame as task context**: attach a selected frame and metadata to an ArcDraw task or project brief.
3. **Open in ArcDraw**: open the linked destination project/resource.
4. **Publish design update**: send a new selected-frame revision to an existing linked ArcDraw asset.

Use Figma's Plugin API and manifest. New plugins should declare dynamic page access and restrict network access to the ArcDraw domains required. Do not request wildcard network access. Use a short-lived pairing code or OAuth connection rather than embedding long-lived API secrets in plugin files.

A Figma plugin runs inside Figma. It is not the same as an ArcDraw plugin marketplace extension. Build the Figma-to-ArcDraw bridge first; add an ArcDraw extension/plugin API separately.

### H. Developer platform

Publish a versioned public REST API with OpenAPI as the single contract. SDKs should wrap the same API and event model.

Recommended packages:

- `@arcdraw/sdk`: TypeScript/JavaScript server and browser client.
- `@arcdraw/react`: React provider, hooks, and embeddable UI components.
- `arcdraw`: Python package for API automation and backend workflows.
- Optional later: `@arcdraw/cli` for workspace/project/room automation.

Core API groups:

- auth, workspaces, members, teams
- projects, folders, resources
- rooms, boards, notes, assets
- tasks, milestones, comments
- conversations, messages, reactions
- commits, reviews, branches
- agents, runs, tool approvals
- integrations, webhooks

Example endpoints:

- `GET /api/v1/workspaces`
- `GET /api/v1/workspaces/{workspaceId}/projects`
- `POST /api/v1/projects`
- `POST /api/v1/projects/{projectId}/tasks`
- `POST /api/v1/rooms`
- `GET /api/v1/rooms/{roomId}/commits`
- `POST /api/v1/webhooks`

Developer authentication:

- API keys shown once and stored hashed server-side.
- Scopes such as `projects:read`, `projects:write`, `tasks:read`, `tasks:write`, `rooms:read`, `rooms:write`, `messages:write`, `agents:run`.
- Separate OAuth apps for user-delegated access.
- Rate limits, audit logs, key rotation/revocation, idempotency keys, and consistent error envelopes.

Webhooks:

- `project.created`, `project.updated`
- `task.created`, `task.updated`, `task.completed`
- `room.updated`, `commit.created`, `review.requested`, `review.merged`
- `message.created`, `member.added`, `agent.run.completed`

Sign webhook payloads with HMAC, include timestamp and delivery ID, retry with backoff, and expose replay logs.

The TypeScript SDK should provide typed resources, pagination, retries for safe requests, request IDs, AbortSignal, and WebSocket event subscription. The Python SDK should use typed models, sync and async clients, context managers, retries, and clear exception types.

Publish npm and PyPI releases through GitHub Actions OIDC trusted publishing rather than long-lived publish tokens where available. Pin workflow identity, tag releases, generate provenance where supported, and keep the packages semver-versioned.

## 5. Architecture recommendation

Keep a **modular monolith** first. Do not split into microservices yet.

- Frontend: existing React + Vite, feature modules, shared resource navigation, accessible command/search UI.
- Backend: existing Express + MongoDB/Mongoose with domain modules and service boundaries.
- Realtime: Socket.IO for presence, chat and domain events; Yjs for collaborative board/note document state.
- Local-first: Dexie/IndexedDB for cached resources and Yjs updates; offline outbox with idempotent mutations and retry.
- Files: object storage abstraction for uploads and exports; avoid storing large binaries in Yjs snapshots.
- Events: persist domain changes first, write an outbox event, then emit through Socket.IO/webhooks. This prevents transient socket events from becoming the only record of a change.
- API: OpenAPI-backed REST v1 plus authenticated realtime events.

Keep metadata, tasks, permissions, chat, and audit records in MongoDB as authoritative domain records. Keep collaborative canvas/note document state in Yjs. Maintain stable IDs and explicit migrations when moving existing room-scoped data to project scope.

## 6. Data migration requirements

Current published repo documentation describes room-scoped Project items, room-scoped discussions, local-only folder metadata, and active Yjs rooms held in one server process. It also documents known gaps such as a persistent team directory, workload planner, task-specific threaded comments, task notifications, and reminders.

Migration plan:

1. Create a personal workspace for each existing account.
2. Create a default project for existing cloud rooms or allow users to group rooms into projects.
3. Preserve room IDs and existing share permissions.
4. Migrate task/milestone records with original IDs and source room IDs.
5. Preserve Yjs room updates and discussion history; add references rather than destructively rewriting documents.
6. Convert local-only folders into user-local collections first, then allow explicit cloud import.
7. Backfill activity events from available timestamps; do not invent historical events.
8. Deploy additive schema migrations before enabling the new UI.

## 7. Non-negotiable quality gates

- Existing login/OAuth/session cookies must continue working.
- Existing board and Notes rooms remain accessible.
- Live and Commit modes preserve their existing permission semantics.
- Offline changes must not silently disappear; pending state and sync errors must be visible.
- Every write endpoint enforces workspace and resource membership permissions server-side.
- Socket.IO rooms must be authorized before joining.
- API keys are hashed, scoped, revocable, and never exposed again after creation.
- Figma plugin network allowlist is limited to ArcDraw endpoints.
- Migration has rollback/recovery and idempotent rerun support.
- Build, lint, backend tests, frontend tests, migration tests, and two-account realtime tests pass before release.

## 8. Practical integrated implementation order

This is a large product expansion. “One integrated release” should mean one coherent architecture and a coordinated set of changes, not a single risky unreviewed code dump.

1. Domain foundation: workspace/team/project/resource models, roles, migrations, APIs.
2. Global project hub and resource navigation.
3. Cross-room task engine, views, reminders, comments, assignments.
4. First-class conversations and unified notification/activity centre.
5. Figma plugin import/export bridge.
6. OpenAPI contract, API key security, webhooks.
7. TypeScript SDK and React SDK.
8. Python SDK and publishing pipelines.
9. Full integration tests and updated README/docs.

Desktop packaging should then consume the same web app and API contracts; do not branch desktop-only business logic.

## 9. Research sources

- Figma team/file organization: https://www.figma.com/best-practices/team-file-organization/
- Figma branching: https://help.figma.com/hc/en-us/articles/360063144053-Guide-to-branching
- Figma Dev Mode: https://help.figma.com/hc/en-us/articles/15023124644247-Guide-to-Dev-Mode-in-Figma
- Figma Plugin Manifest: https://developers.figma.com/docs/plugins/manifest/
- Figma Plugin API: https://developers.figma.com/docs/plugins/api/api-reference/
- tldraw collaboration: https://tldraw.dev/sdk-features/collaboration
- tldraw sync: https://tldraw.dev/docs/sync
- tldraw persistence: https://tldraw.dev/docs/persistence
- Linear project updates: https://linear.app/docs/initiative-and-project-updates
- npm trusted publishing: https://docs.npmjs.com/trusted-publishers/
- PyPI trusted publishing: https://docs.pypi.org/trusted-publishers/
