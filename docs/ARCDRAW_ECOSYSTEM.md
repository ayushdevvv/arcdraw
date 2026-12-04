# ArcDraw ecosystem

ArcDraw is evolving from a collaborative canvas into a project-centered workspace. The product is organized around a workspace and its projects. Projects connect people, tasks, milestones, conversations, design resources and activity while the existing Room/Board experience remains the creative surface.

## Product areas

- **Workspaces:** accounts can own or join multiple workspaces. A selected workspace scopes projects, teams, channels, resources and developer keys.
- **Teams:** workspace teams group existing workspace members and can be assigned to projects. Team creation, profile updates, membership changes and archival require workspace owner/admin permissions.
- **Projects:** projects have a key, owner, description, status, priority, dates, team assignments, linked boards and task counts.
- **Tasks:** tasks support status, priority, assignee, milestone, labels, due/start dates and dependencies within the same project. Project/task keys are allocated through workspace/project sequence counters to avoid concurrent create collisions. Archiving a project also archives its tasks.
- **Milestones:** project milestones provide dated delivery checkpoints.
- **Communication:** workspace channels, project discussion channels and direct conversations use the existing Socket.IO event infrastructure. Private/direct channel access is checked on every read/write.
- **Resources:** projects can reference Figma selections and public GitHub repositories. These resources provide design/code context; they are not a full file sync service.
- **Developer platform:** scoped API keys expose a versioned `/api/v1/developer/v1` HTTP API. Key hashes are stored server-side and tokens are revealed only on creation.
- **Figma plugin:** the plugin exports only selected node metadata and bounded SVG previews to an ArcDraw resource. It does not clone a full Figma file or create editable Excalidraw elements automatically.

## Architecture

The ecosystem is implemented as a modular extension of the existing application rather than separate services:

- React + Vite frontend
- Express API and Mongoose models
- MongoDB as the server-side source of truth for workspace/project metadata
- Socket.IO for workspace notifications and channel messages
- Yjs and IndexedDB remain responsible for collaborative board/document state
- Dexie remains the local structured store already used by the web client
- Electron remains the desktop shell; the ecosystem package does not replace the existing desktop packaging pipeline

The first implementation intentionally keeps the canvas synchronization subsystem separate from project metadata. Do not store Yjs updates in `ProjectActivity` or channel messages.

## Permissions

- Workspace owner/admin: workspace settings, member management, teams, developer API keys.
- Workspace member: project and task contribution, channel messaging, project resources.
- Workspace guest: read-only workspace access in the ecosystem APIs.
- Private/direct channels: only channel members and its creator can read/write.
- Developer API keys: each request is authenticated with a token hash lookup, expiry/revocation checks and endpoint scopes.

Workspace member onboarding currently adds an existing ArcDraw account by email. Email invitations for people who do not yet have an ArcDraw account are not implemented in this release.

## Current integration boundaries

- **Figma:** local development plugin exports up to 20 selected layers as metadata and bounded SVG preview resources. Import URLs are restricted to HTTPS Figma hosts. The plugin ID is assigned by Figma during plugin creation and must replace the development placeholder before publishing. This is not a bi-directional Figma sync and imported SVG previews are not yet converted into editable native canvas shapes.
- **GitHub:** current integration links validated public repository URLs as project resources. Private-repository OAuth, pull request synchronization, commit webhooks and GitHub App installation are not included.
- **Messaging:** workspace/project channels and direct conversations exist, with parent-message replies. Attachments, reactions, message search, editing/deletion UI and moderation are future work unless already provided by the Room chat experience.
- **Developer SDKs:** source packages and tests are included. They are not published to npm/PyPI automatically until package names are reserved and trusted publisher settings are configured.
- **Offline:** existing local board persistence remains. This ecosystem layer does not claim full offline synchronization for project metadata, chat or tasks yet. The desktop offline sync/outbox must be implemented and tested separately.

## Environment

The ecosystem endpoints use the existing authentication, MongoDB and Socket.IO configuration. No extra API secret is required for regular signed-in use. Developer API keys are generated from ArcDraw → Projects → Developer tools (`</>`).

See `docs/developer-platform/` for API reference and SDK setup.


## Linking existing ArcDraw Rooms

Projects can link existing cloud Rooms that the current user can already access. Linking does not grant new room permissions; the original Room owner, editor and viewer permissions remain authoritative. The project detail view only returns Room metadata to users who still have access to that Room.
