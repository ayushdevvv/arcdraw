# ArcDraw browser-first application flow

## Product routes

- `/` — public marketing site. The main workspace action opens the browser workspace without requiring an account.
- `/workspace` — existing guest-capable creative workspace for Rooms, Boards and Notes.
- `/project` — browser-first project ecosystem. It opens in local mode for signed-out visitors and uses the authenticated cloud workspace for signed-in users.
- `/developer` — standalone public developer portal. Documentation, SDK guides, API reference, sandbox key generation, and API playground are available without an ArcDraw account.

The Vercel SPA rewrite keeps `/api/v1/*` proxied to Render and serves the frontend shell for clean paths such as `/developer`.

## Local browser workspace

Signed-out visitors can create and manage:

- Local workspaces and projects
- Tasks, priorities, statuses and due dates
- Milestones
- Project documents and briefs
- Local teams (the current browser user is the only member)
- Public local channels and project discussions
- Local links to Rooms owned by the current guest browser session

The data is stored in the existing Dexie database (`arcdraw-local`) with schema version 6. The ecosystem adds `localWorkspaces`, `localProjects`, `localTasks`, `localMilestones`, `localChannels`, `localMessages`, `localDocuments`, `localTeams`, `localActivities`, and `localResources` tables.

This mode is intentionally device-local. It does not claim to synchronize guest data across browsers or devices. Local records remain in IndexedDB when a visitor later signs in, but automatic migration of a local workspace into a cloud workspace is not part of this release.

## Account boundaries

Sign-in is only required for capabilities that need an identity or shared cloud permissions, including:

- Inviting workspace members and adding team members
- Private channels and direct messages
- Shared cloud workspaces and cross-device access
- Production developer API keys
- Cloud integrations that modify shared workspace resources

The local UI hides or replaces shared-only actions with a clear sign-in prompt. It does not send local tasks, projects, documents or channel messages to the cloud.

## Developer portal and keys

The developer portal is a separate route and is not nested inside the project ecosystem.

### Sandbox keys

A visitor can create a temporary `arc_test_` key without signing in. The backend stores only a hash of the key and gives it:

- A 24-hour expiry
- A maximum of 1,000 requests
- Up to 10 isolated sandbox projects
- Up to 50 isolated sandbox tasks
- `sandbox:read` and `sandbox:write` scopes

Sandbox API requests only reach `/api/v1/developer/v1/sandbox*`. A route guard rejects sandbox keys on every production endpoint, including `/me`. Production keys are also rejected from sandbox endpoints.

### Production keys

A signed-in workspace member with key-management permission can create and revoke `arc_live_` keys from `/developer` → Production keys. The full token is shown only once. Keep production keys on trusted servers; never embed them in browser applications or public repositories.

## Browser routing

`useHashRoute` keeps backward compatibility with earlier hash links while using clean pathname navigation for current routes. Vercel serves `index.html` for `/developer` and other SPA paths, after the API proxy rewrite.

## Validation and deployment

After changing this flow:

1. Deploy the backend first so `/developer/public/*` and the sandbox endpoints exist.
2. Deploy the frontend with the `/developer` route and the guest local ecosystem.
3. Open `/developer` in a signed-out browser and create a sandbox key.
4. Confirm the key can access `/sandbox` but receives `403 SANDBOX_SCOPE_RESTRICTED` from `/me` and `/projects`.
5. Open `/project` signed out, create a project, task, document and channel message, then refresh and confirm local data persists.
6. Confirm invitations, private channels and direct messages prompt sign-in rather than attempting a cloud write.
7. Sign in and confirm the Production keys section appears in the Developer Portal.

## Current limitations

- Local guest workspaces are stored in one browser profile and are not automatically migrated after sign-in.
- Guest direct messages, private channels, invitations and multi-user collaboration are unavailable until sign-in.
- API sandbox data is temporary and isolated. It is not a production workspace.
- A production frontend build and live Render/MongoDB test must be completed in CI before publishing this release.


## Public project route

The project workspace is available at `/project`. The old `/ecosystem` URL is retained as a client-side compatibility redirect to `/project` for existing bookmarks. Room and notes creation is available inside each project under **Rooms and boards**. Developer tools are opened from the `</>` icon at the bottom of the left sidebar.
