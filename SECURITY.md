# Security policy

## Reporting a vulnerability

Please do not publish exploitable security details in a public issue. Use GitHub's private vulnerability reporting for this repository if it is enabled. Otherwise, contact the repository maintainer through the GitHub profile and request a private security channel.

Include the affected component, impact, reproduction steps and any relevant version or commit. Please avoid including real user data, production credentials or access tokens.

## Supported release

Security fixes are prioritised for the latest published ArcDraw release and the current `main` branch. Older builds may not receive backports.

## Secret handling

- Keep backend provider keys and database credentials in Render environment variables or a secret manager.
- Never place server secrets in `VITE_*` variables, browser code or desktop renderer bundles.
- Revoke and rotate any credential that is accidentally committed or exposed.
