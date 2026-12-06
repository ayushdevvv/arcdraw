# Contributing to ArcDraw

Thanks for helping improve ArcDraw. This repository contains independently deployed web and API applications, an Electron desktop shell, developer SDKs and integrations.

## Before opening a pull request

1. Open an issue or discussion for large changes so the scope and API impact can be agreed first.
2. Keep changes focused and preserve the existing web and desktop interaction patterns.
3. Never commit `.env` files, tokens, API keys, user data, generated installers or `node_modules`.
4. Update the relevant documentation when changing routes, environment variables, SDK behaviour or deployment requirements.
5. Run the checks relevant to the package you changed.

## Repository layout

- `frontend/` — React/Vite web application. This is the Vercel project root; keep this path stable.
- `backend/` — Express API and realtime server. This is the Render service root; keep this path stable.
- `desktop/` — Electron main process, preload bridge, packaging and desktop tests.
- `packages/sdk/` — JavaScript/TypeScript developer SDK.
- `packages/react-sdk/` — React bindings for the SDK.
- `packages/python-sdk/` — Python developer SDK.
- `integrations/figma/` — Figma plugin source.
- `docs/` — architecture, API, operations and product documentation.

There is intentionally no root Node package manifest. Each Node application has its own `package.json` so Vercel and Render can continue installing from their current project roots without deployment-setting changes.

## Local setup

Use Node.js 22 LTS (`.nvmrc`) and npm 10.9.2 or compatible npm 10. Copy `backend/.env.example` to `backend/.env`, configure MongoDB and generate local secrets. The frontend environment file is optional. See the root [README](README.md) for commands and environment-variable descriptions.

## Checks

```powershell
# Repository structure and deployment config
node scripts/check-repository.mjs

# Frontend production build
cd frontend; npm ci; npm run build

# Backend syntax check
cd ../backend; npm install; npm run check

# Desktop unit tests
cd ../desktop; npm test

# JavaScript SDK tests
cd ../packages/sdk; npm test

# Python SDK tests
cd ../packages/python-sdk; $env:PYTHONPATH = "src"; python -m unittest discover -s tests -v
```

## Pull request expectations

- Explain the user-facing or developer-facing problem being solved.
- Include the verification performed and any checks that could not be run.
- Add screenshots or a short recording for visible UI changes.
- Call out API or data-model changes, migration needs and backward-compatibility risks.
- Do not include secrets in screenshots, logs or test fixtures.
