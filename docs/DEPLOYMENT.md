# Deployment topology

ArcDraw deliberately keeps the deployed project directories at their current repository paths. This lets the existing Vercel and Render projects continue deploying without changing their Root Directory settings.

| Service | Repository directory | Hosting | Required project root | Config in repository |
| --- | --- | --- | --- | --- |
| Web application | `frontend/` | Vercel | `frontend` | `frontend/vercel.json` |
| API and realtime server | `backend/` | Render | `backend` | `backend/render.yaml` |
| Desktop renderer source | `frontend/` | GitHub Actions / Electron | built by desktop workflow | `desktop/package.json` |
| Desktop main process | `desktop/` | GitHub Actions | `desktop` | `.github/workflows/release-desktop.yml` |

## Existing Vercel project

Keep the current Vercel Root Directory set to `frontend`. The existing `vercel.json` contains the SPA fallback, security headers and same-origin `/api/v1/*` rewrite to the current Render service. Do not move `frontend/` or replace its deployment configuration as part of repository organisation.

## Existing Render service

Keep the current Render Root Directory set to `backend`. The Blueprint at `backend/render.yaml` declares the existing service name, Node runtime, health-check route, start command and environment variable names. Do not move `backend/` or change the service root when reorganising documentation or developer packages.

## Environment variables

Repository templates are examples only:

- `backend/.env.example` → copy to `backend/.env` for local API development.
- `frontend/.env.example` → optional local Vite overrides. Keep server secrets out of all `VITE_*` variables.
- `desktop/.env.example` → optional Electron endpoint overrides.

Production secrets remain configured in the hosting provider dashboards. The templates do not contain real credentials and should never replace production environment values. See [the root README](../README.md#environment-variables) for the variable reference.

## Deployment changes for this repository layout

None are required for the current Vercel and Render roots. The web and API directories remain in their original locations. A desktop release still requires a matching tag for the version in `desktop/package.json`; the current desktop version is `1.1.0`, so the matching release tag is `v1.1.0`.
