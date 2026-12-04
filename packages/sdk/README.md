# @arcdraw/sdk

Official JavaScript and TypeScript SDK for the ArcDraw Developer API.

## Install

```bash
npm install @arcdraw/sdk
```

## Create a client

```js
import { ArcDraw } from "@arcdraw/sdk";

const arc = new ArcDraw({ apiKey: process.env.ARCDRAW_API_KEY });
const { user, workspaceId, scopes } = await arc.me();
const { projects } = await arc.projects.list();
const { teams } = await arc.teams.list();
```

## Create a project and task

```js
const { project } = await arc.projects.create({
  name: "Product launch",
  description: "Plan and ship the next release",
  status: "active",
  priority: "high"
});

const { task } = await arc.tasks.create(project.id, {
  title: "Prepare release notes",
  priority: "medium"
});

await arc.tasks.update(task.id, { status: "in_progress" });
```

## Channels and activity

```js
const { channels } = await arc.channels.list();
const general = channels.find((channel) => channel.name === "general");
if (general) {
  const { messages } = await arc.channels.messages(general.id);
  await arc.channels.send(general.id, "Release candidate is ready for review.");
}

const { activity } = await arc.activity.list(project.id);

const { document } = await arc.projects.createDocument(project.id, {
  title: "Product brief",
  content: "# Goal\nShip the next experience."
});
await arc.documents.update(document.id, { content: "# Goal\nShip the updated experience." });
```

## Figma selection import

```js
await arc.resources.importFigmaSelection({
  projectId: "PROJECT_ID",
  fileKey: "FIGMA_FILE_KEY",
  fileName: "Product exploration",
  url: "https://www.figma.com/design/FILE_KEY/...",
  selectedNodes: [{ id: "12:34", name: "Hero", type: "FRAME", width: 1440, height: 900 }]
});
```

## API key scopes

Create keys in ArcDraw → Projects → Developer tools (`</>`). Keys are shown once. Scope mapping:

| Scope | SDK capability |
|---|---|
| `projects:read` | List projects and activity |
| `projects:write` | Create, update and archive projects |
| `tasks:read` | List project tasks |
| `tasks:write` | Create, update and archive tasks |
| `messages:read` | List workspace channels and messages |
| `messages:write` | Send channel messages |
| `resources:read` | List linked resources |
| `resources:write` | Import Figma design selections |

Store API keys in server environment variables or a secret manager. Never embed a workspace API key in public browser code, shipped desktop apps or mobile clients. The first SDK release is designed for trusted server environments.

## API base URL

Default: `https://arcdraw.vercel.app/api/v1/developer/v1`. Set `baseUrl` for a self-hosted ArcDraw API.

## Compatibility

Node.js 18+ and modern runtimes with Fetch support. The SDK exposes the current public Developer API surface; collaboration document streaming, file uploads and branch/merge APIs are not part of this initial SDK release.


The current GitHub resource method links public repository metadata only. It does not authorize access to private repositories or synchronize pull requests and commit events.
