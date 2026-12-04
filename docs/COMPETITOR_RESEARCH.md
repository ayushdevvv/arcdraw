# ArcDraw product research and design decisions

Research checked on 4 December 2026. This document captures product patterns, not a claim that ArcDraw has feature parity with these products.

## Figma: workspace hierarchy and creative collaboration

Figma's organization emphasizes teams, projects, files, shared libraries and permission controls. Its Plugin API uses a manifest, plugin runtime, UI iframe and explicit network access domains. Selected nodes can be exported asynchronously in formats such as SVG, PNG and JSON REST representations.

**ArcDraw decisions:**
- Use a workspace → team → project hierarchy for ownership and access.
- Keep board/design assets as project resources instead of scattering links across chat.
- Provide a Figma plugin that only exports an explicitly selected set of layers.
- Treat the current plugin as design handoff, not a full two-way editable converter.

References:
- Figma plugin manifest: https://developers.figma.com/docs/plugins/manifest/
- Figma Plugin API: https://developers.figma.com/docs/plugins/
- Figma `exportAsync`: https://developers.figma.com/docs/plugins/api/properties/nodes-exportasync/

## tldraw: canvas and sync subsystem

tldraw documents a dedicated editor API and sync architecture. Canvas document synchronization is a distinct concern from workspace project management.

**ArcDraw decisions:**
- Keep Yjs as the collaborative document CRDT layer.
- Keep Socket.IO for application events and presence.
- Keep IndexedDB/y-indexeddb for local board persistence.
- Avoid turning the project/task system into another document-sync protocol.

References:
- tldraw documentation: https://tldraw.dev/
- tldraw sync: https://tldraw.dev/docs/sync

## Linear: project execution

Linear focuses on issues, projects, cycles, initiatives, status, priority, ownership and progress updates.

**ArcDraw decisions:**
- Give projects clear status, priority, owner, dates and team assignment.
- Tasks have explicit status, priority, assignee, dates, labels and dependencies.
- Use a project activity stream for auditable progress context.

References:
- Linear projects: https://linear.app/docs/projects
- Linear issues: https://linear.app/docs/issues

## Notion: connected workspace knowledge

Notion's product model demonstrates how documents and databases can live together in a workspace and be connected through relations.

**ArcDraw decisions:**
- Treat notes, canvases, tasks, messages and external references as resources that can be associated with a project.
- Build richer knowledge pages and database relations incrementally rather than introducing a separate document engine in the first expansion.

Reference:
- Notion product guides: https://www.notion.com/help

## Developer ecosystem: npm and PyPI

Modern npm trusted publishing can use GitHub Actions OIDC instead of long-lived npm tokens. PyPI Trusted Publishing supports OIDC-based publishing from supported CI environments.

**ArcDraw decisions:**
- Ship the same versioned developer API contract through JavaScript/TypeScript and Python clients.
- Use GitHub Actions OIDC for publishing after package ownership is verified and trusted publishers are configured.
- Avoid putting workspace API keys in public frontend bundles or distributed desktop applications.

References:
- npm trusted publishers: https://docs.npmjs.com/trusted-publishers/
- PyPI trusted publishing: https://docs.pypi.org/trusted-publishers/

## What this research does not claim

ArcDraw is not a Figma replacement, a complete Linear clone, a full Notion database engine, or a GitHub App yet. The research informs architecture and interaction patterns. Existing source code and endpoint behavior determine what is implemented in this release.
