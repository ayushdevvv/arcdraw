# Historical release notes: ArcDraw Workspace Ecosystem v0.16.8

This release adds a workspace and project-management layer around the existing ArcDraw creative Rooms. It keeps the React/Vite frontend, Express/MongoDB backend, Excalidraw canvas, Yjs document sync, Socket.IO collaboration and Electron desktop architecture.

## Desktop OAuth reliability update

- Fixed the system-browser OAuth return path. Chrome/Edge mark the provider-to-loopback callback as `Sec-Fetch-Site: cross-site`; the desktop server now permits only the exact `GET /oauth/callback` navigation from a loopback peer and exact `127.0.0.1:43127` Host.
- The callback still requires an active pending attempt and constant-time state validation. The state is claimed once, duplicate callback requests are rejected, and the exchange code remains short-lived and one-time on the backend. All other cross-origin and cross-site requests to the local bridge remain blocked.
- Fixed the pending OAuth promise cleanup if the system browser cannot be opened.
- Added desktop OAuth security tests for Fetch Metadata, Host, loopback, path/method, constant-time state comparison, duplicate parameters and callback replay.
- Corrected tagged desktop publishing so electron-builder generates and publishes the installer with its matching `latest.yml` and NSIS blockmap. Manual workflow runs only build an artifact.

## Included in this source release

- Multiple workspaces per account, workspace roles, existing-account member onboarding and workspace selection.
- First-class teams that can contain workspace members and be assigned to projects.
- Projects with stable project keys, owner, status, priority, dates, team assignments and activity.
- Tasks with stable task keys, status, priority, assignee, labels, milestones, dates, dependencies and archive state.
- Milestones with due dates and delivery states.
- Markdown/plain-text project documents (50 KB limit).
- Workspace channels, private channels, direct conversations and threaded replies, with authenticated Socket.IO delivery.
- Project activity feed and linked resources.
- Permission-checked links between existing cloud ArcDraw Rooms and projects. A link does not expand the underlying Room's access permissions.
- Figma selection import plugin that sends selected layer metadata and bounded SVG previews.
- Public GitHub repository references attached to projects.
- Scoped Developer API keys and versioned REST API.
- TypeScript SDK `@arcdraw/sdk`, React SDK `@arcdraw/react`, and Python distribution `arcdraw-workspace-sdk` (import name `arcdraw`).
- OpenAPI contract, SDK tests, Figma plugin source and OIDC publishing workflow.
- Electron Windows release workflow with separated installer build, artifact upload and GitHub Release publication.

## Deployment

1. Deploy `backend/` to the existing backend service. Keep existing environment variables and MongoDB configuration. No additional secret is required for signed-in ecosystem use.
2. Deploy `frontend/` to the existing Vercel project. The frontend uses the existing same-origin `/api` proxy and authentication session.
3. Ensure the production MongoDB user may create collections and indexes. Mongoose creates the new ecosystem collections/indexes as models are used.
4. Generate a developer key from **Projects → Developer tools (`</>`)**. Select only the scopes needed by the integration and store the token in a backend secret manager.
5. For the Figma plugin, create a Figma development plugin using `integrations/figma/manifest.json`, replace `REPLACE_WITH_FIGMA_ASSIGNED_PLUGIN_ID` with the ID assigned by Figma, and follow the plugin README. Use a key with `resources:write`.
6. To publish npm packages, reserve/verify the `@arcdraw` scope and package names, then configure npm trusted publishing for the repository and `.github/workflows/publish-sdks.yml` environment. To publish Python, verify `arcdraw-workspace-sdk` is available and configure the `pypi` trusted publisher environment. Publishing is deliberately not triggered by the desktop release tag.
7. Historical release procedure: the Windows installer for that release was built from tag `v0.16.8`. The release workflow first runs the renderer build, then packages Electron, uploads the installer and updater metadata as an Actions artifact, and publishes the installer plus updater metadata to the GitHub Release. A manual `workflow_dispatch` run on `main` builds and uploads the artifact without publishing a release.

## Package commands

Frontend:

```powershell
cd frontend
npm ci
npm run build
```

Backend:

```powershell
cd backend
npm install
npm start
```

Desktop:

```powershell
cd frontend
npm ci
npm run build:desktop
cd ..\desktop
npm install
npm run dist:win
```

JavaScript SDK tests:

```powershell
cd packages\sdk
npm test
```

Python SDK tests:

```powershell
cd packages/python-sdk
python -m unittest discover -s tests -v
```

## Known integration boundaries

- Workspace onboarding adds an existing ArcDraw account by email. Invitations for unregistered people with email acceptance flows are not implemented.
- Figma imports selected layer metadata and bounded SVG previews. The plugin does not yet convert those SVG payloads into editable Excalidraw elements, and it does not provide bidirectional Figma synchronization.
- GitHub currently links public repository context only. Private repository OAuth, pull-request synchronization, commit webhooks and GitHub App installation are not implemented.
- Project documents are Markdown/plain text, not collaborative rich text. They do not yet have a version-history editor.
- Messaging includes public/private channels, DMs and threaded replies. Attachments, reactions, message editing/deletion UI, full-text search and moderation tools are not part of this source release.
- The Developer API and SDKs are HTTP-based. A public real-time WebSocket SDK, outbound webhook subscriptions and branch/merge APIs are not included.
- Existing Board/Notes local persistence remains. Project metadata, tasks, channels and chat are server-backed and require connectivity. Full offline project/task/chat sync is not claimed by this release.
- SDK source packages are included but are not published until registry names and trusted publishers are configured and verified.
- The Figma manifest contains a development placeholder plugin ID that must be replaced before distributing the plugin.
- The Windows installer is packaged by GitHub Actions. Windows Store MSIX packaging, Store identity, certification and distribution are a separate submission path and are not claimed as complete here.

## Validation performed for this source archive

- Backend JavaScript syntax checks.
- Electron main/preload syntax checks.
- Frontend JS/JSX parser checks.
- JavaScript SDK tests.
- Python SDK tests and bytecode compilation.
- Package and Figma manifest JSON validation.
- GitHub Actions and OpenAPI YAML validation.
- npm pack dry-runs for both JavaScript packages.

A full Vite/Electron production build and live MongoDB multi-account end-to-end test were not completed in this environment because the uploaded frontend dependency tree did not contain Vite and Excalidraw's font assets. Run the production build in CI or after a clean `npm ci` before publishing the release.
