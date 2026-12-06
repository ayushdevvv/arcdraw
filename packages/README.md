# ArcDraw developer packages

The `packages/` directory contains source packages for developers building against the ArcDraw Developer API. The web app, API and desktop app remain separate projects at the repository root so existing Vercel and Render deployment roots do not change.

| Package | Registry name | Source | Notes |
| --- | --- | --- | --- |
| JavaScript / TypeScript | `@arcdraw/sdk` | [`sdk/`](sdk/) | Fetch-based client with TypeScript declarations. |
| React | `@arcdraw/react` | [`react-sdk/`](react-sdk/) | React provider and hooks; peer dependency on React. |
| Python | `arcdraw-workspace-sdk` | [`python-sdk/`](python-sdk/) | Python client importing as `arcdraw`. |

Package installation instructions and API examples are in each package README. Package publishing is controlled by `.github/workflows/publish-sdks.yml`. Do not publish a package until its registry ownership, version and GitHub Actions trusted publisher configuration have been verified.
