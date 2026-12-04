# ArcDraw for Figma

ArcDraw for Figma sends explicitly selected Figma layers to an ArcDraw project as a linked design resource. It stores node IDs, labels, types, dimensions and bounded SVG previews. It does not clone a whole file, sync Figma comments, or convert Figma elements into editable ArcDraw canvas shapes.

## Develop locally

1. Open the Figma desktop application or editor.
2. Open the Figma menu → Plugins → Development → New Plugin… to create a plugin entry and obtain a Figma-assigned plugin ID.
3. Copy the generated `id` into `manifest.json` in this folder. Keep `documentAccess: "dynamic-page"` and `networkAccess.allowedDomains` limited to ArcDraw's API origin.
4. Alternatively, choose Plugins → Development → Import plugin from manifest… and select this folder's manifest to test the development plugin.
5. Select frames/layers in a Figma design file and run ArcDraw from Development plugins.
6. Generate an ArcDraw Developer API key with `resources:write` scope and paste it into the plugin UI.
7. Optionally provide a project ID, then send the selected design context.

Figma assigns the permanent plugin ID through its Create new plugin flow. The placeholder in the development manifest is not a publishable ID.

## API behavior

`POST https://arcdraw.vercel.app/api/v1/developer/v1/figma/import`

The plugin calls the endpoint with a bearer API key. Only the selected nodes are exported. Each SVG is bounded before transmission; the API also validates the payload and limits the total node count.

The key is persisted using Figma's plugin-local client storage. Treat it as a credential: use a dedicated, least-privilege key and revoke it when no longer needed.

## Publish to Figma Community

Before publishing, use the Figma-generated plugin ID, verify the manifest and allowed network domains, test in files with multiple pages, and follow Figma's plugin review and community publishing rules.
