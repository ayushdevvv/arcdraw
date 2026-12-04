# ArcDraw Developer Platform

Base URL: `https://arcdraw.vercel.app/api/v1/developer/v1`

The Developer API is a workspace-scoped HTTP API authenticated by a scoped ArcDraw API key. Generate a key in **ArcDraw → Projects → Developer tools (`</>`)**. The full token is displayed once; store it in a trusted backend secret manager.

## Security requirements

- Never embed a workspace API key in public browser JavaScript, a published React bundle, mobile app or desktop executable.
- Use server-side code or a future user-consented OAuth integration for end-user applications.
- Use one key per integration and give it only the required scopes.
- Revoke compromised or unused keys from ArcDraw.
- Keys are stored as hashes; API responses never return the original token after creation.
- The Developer API is rate limited to 120 requests per minute per client IP by the route-level limiter. Configure a trusted proxy correctly so Express can determine client IPs safely.

## Scopes

| Scope | Current capability |
|---|---|
| `projects:read` | Read workspace projects and project activity |
| `projects:write` | Create, update and archive projects |
| `tasks:read` | Read workspace/project tasks |
| `tasks:write` | Create, update and archive tasks |
| `teams:read` | List workspace teams |
| `teams:write` | Create/update teams and manage team membership (workspace owner/admin keys only) |
| `documents:read` | Read project documents |
| `documents:write` | Create, update and archive project documents |
| `messages:read` | Read accessible channels and messages |
| `messages:write` | Send messages to accessible channels |
| `resources:read` | Read linked resources |
| `resources:write` | Link public GitHub repositories and import Figma selections |

## Endpoints

All endpoints require `Authorization: Bearer arc_live_...`.

| Method | Path | Scope |
|---|---|---|
| GET | `/me` | Any valid key |
| GET | `/projects` | `projects:read` |
| POST | `/projects` | `projects:write` |
| PATCH | `/projects/:projectId` | `projects:write` |
| DELETE | `/projects/:projectId` | `projects:write` |
| GET | `/teams` | `teams:read` |
| POST | `/teams` | `teams:write` |
| PATCH | `/teams/:teamId` | `teams:write` |
| POST | `/teams/:teamId/members` | `teams:write` |
| DELETE | `/teams/:teamId/members/:userId` | `teams:write` |
| GET | `/tasks` | `tasks:read` |
| GET | `/projects/:projectId/tasks` | `tasks:read` |
| GET | `/projects/:projectId/documents` | `documents:read` |
| POST | `/projects/:projectId/documents` | `documents:write` |
| PATCH | `/documents/:documentId` | `documents:write` |
| DELETE | `/documents/:documentId` | `documents:write` |
| POST | `/projects/:projectId/tasks` | `tasks:write` |
| PATCH | `/tasks/:taskId` | `tasks:write` |
| DELETE | `/tasks/:taskId` | `tasks:write` |
| GET | `/channels` | `messages:read` |
| POST | `/channels` | `messages:write` |
| POST | `/channels/direct` | `messages:write` |
| GET | `/channels/:channelId/messages` | `messages:read` |
| POST | `/channels/:channelId/messages` | `messages:write` |
| GET | `/activity` | `projects:read` |
| GET | `/resources` | `resources:read` |
| POST | `/resources/github` | `resources:write` |
| POST | `/figma/import` | `resources:write` |

Responses use `{ success, data }`. Errors use `{ success: false, error: { code, message, details? } }`.

## JavaScript / TypeScript

```bash
npm install @arcdraw/sdk
```

```js
import { ArcDraw } from "@arcdraw/sdk";

const arc = new ArcDraw({ apiKey: process.env.ARCDRAW_API_KEY });
const { projects } = await arc.projects.list();
const { teams } = await arc.teams.list();
const { project } = await arc.projects.create({
  name: "Website refresh",
  status: "active",
  priority: "high"
});
const { document } = await arc.projects.createDocument(project.id, { title: "Product brief", content: "# Goal\nShip the next release." });
const { task } = await arc.tasks.create(project.id, {
  title: "Prepare visual direction",
  priority: "medium"
});
await arc.tasks.update(task.id, { status: "in_progress" });
```

## React helpers

```bash
npm install @arcdraw/sdk @arcdraw/react
```

```jsx
import { ArcDrawProvider, useArcDrawProjects, useArcDrawTeams } from "@arcdraw/react";

function ProjectPanel() {
  const { projects, createProject } = useArcDrawProjects();
  const { teams } = useArcDrawTeams();
  return <button onClick={() => createProject({ name: "New project" })}>
    Create project ({projects.length} projects, {teams.length} teams)
  </button>;
}

// Supply credentials from a trusted server boundary; do not hard-code keys.
```

## Python

The proposed PyPI distribution name is `arcdraw-workspace-sdk` (the import package remains `arcdraw`). Check the name in PyPI before publishing.

```bash
pip install arcdraw-workspace-sdk
```

```python
import os
from arcdraw import ArcDraw

arc = ArcDraw(api_key=os.environ["ARCDRAW_API_KEY"])
projects = arc.list_projects()
```

## Publication checklist

1. Confirm `@arcdraw/sdk` and `@arcdraw/react` are available and controlled by the ArcDraw publisher account on npm.
2. Confirm `arcdraw-workspace-sdk` is available and controlled by the publisher account on PyPI.
3. Configure npm Trusted Publisher for repository `ayushdevvv/arcdraw`, workflow `.github/workflows/publish-sdks.yml`, environment empty unless your npm setup requests one.
4. Configure PyPI Trusted Publisher for the same repository/workflow and GitHub environment `pypi`.
5. Publish the core SDK before `@arcdraw/react` because the React package depends on the core package.
6. Tag the package release as `packages-v0.1.0` or use the workflow's manual dispatch after checking versions.

The repository includes the publish workflow, but it is not safe to run until the registry names and trusted publisher settings are confirmed.

## Current integration boundaries

Project documents currently store Markdown/plain-text content with a 50 KB limit; collaborative rich-text editing and document version history are future work.

The Figma API currently imports a selection's metadata and bounded SVG previews. GitHub linking currently stores public repository metadata. There is no private repository OAuth, GitHub App webhook sync, collaboration WebSocket SDK, branch/merge SDK, file upload SDK or public webhook subscription API in this first developer API release.


### Attach an existing ArcDraw Room to a project

```ts
const { projects } = await arc.projects.list();
const project = projects[0];
const linked = await arc.projects.linkBoard(project.id, "cloud-room-id");
const { boards } = await arc.projects.boards(project.id);
```

The API only links Rooms the API-key owner can already access. Linking a Room to a project does not grant any new board permissions.
