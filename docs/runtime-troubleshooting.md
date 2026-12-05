# Runtime troubleshooting

## React `Maximum update depth exceeded` in the room editor

The Excalidraw API callback must keep a stable identity. Passing an inline
`excalidrawAPI` callback from `RoomEditor` caused Excalidraw to unregister and
register it on every parent render. The callback is now memoized with
`useCallback`; the initial scene and UI options are also kept stable, and
selection state is only updated when the selected IDs actually change.

## React error #310 when opening a room

React error #310 means a component rendered a different number of hooks than
it did on its previous render. In v0.11.0, `RoomEditor` declared the image
picker's `useRef` after its loading and error early returns. The initial
loading render skipped that hook; the loaded render reached it and crashed.
The ref now lives with the other top-level hooks, before either early return.
Keep every React hook unconditional and above loading/error returns when
adding future room-editor controls.

## `/auth/me` and `/auth/refresh` return 401

At startup the web client checks `/auth/me`, then tries `/auth/refresh` if the
access session is missing or expired. Both returning 401 is expected for a
signed-out visitor with no valid refresh cookie; the app should continue as a
guest. It is an authentication issue only when a user expects to remain signed
in.

For production, REST requests use the same-origin Vercel proxy:
`https://arcdraw.vercel.app/api/v1/*` is rewritten to
`https://arcdraw.onrender.com/api/v1/*`. This keeps the session cookie first-party
on the app hostname instead of depending on third-party cookie support in
mobile Chrome. Confirm Render has:

```env
COOKIE_SAME_SITE=none
COOKIE_SECURE=true
CORS_ORIGINS=https://arcdraw.vercel.app
CLIENT_URL=https://arcdraw.vercel.app
```

Remove the old `VITE_API_BASE_URL` override from Vercel so REST calls use the
same-origin proxy. The app uses a session-bound Socket.IO ticket for realtime
connections to Render, so live collaboration does not depend on third-party
cookies. Do not set `COOKIE_DOMAIN` to the Render hostname. After deploying the
proxy, sign in again once so the new first-party cookies are issued on the app
hostname. For Google/GitHub OAuth, use the Vercel callback URLs described in
`google-oauth.md` and `github-oauth.md`.

## Socket.IO connection failures

Cloud collaboration requires the Express API and MongoDB-backed server to be
running. Start the server from `backend/` and check that it reports that it is
listening on port `5000` (or the configured `PORT`). The client defaults to
`http://localhost:5000/api/v1`; set `VITE_API_BASE_URL` in `frontend/.env` if the
API is hosted elsewhere. The client starts with Socket.IO polling and upgrades
to WebSocket when available, so networks or reverse proxies that block WebSocket
upgrades can still use polling.

For a different device on the same Wi-Fi, do not use `localhost` in the client
URL. Use the LAN address of the machine running the API, and allow the client
origin in the server's `CORS_ORIGINS`. Both devices must be able to reach the
API host and port. Cloud collaboration also requires an authenticated session;
local guest rooms remain available without the cloud socket.

## Non-fatal browser messages

- The React DevTools message is an optional development suggestion.
- Chrome's slow-network font message means a fallback font is displayed while
  Excalidraw's Assistant font files load; it is not itself a React crash.
- The `unload` permissions-policy warning is emitted by browser/library code
  attempting to use a restricted unload behavior. It is separate from the
  React render loop and normally does not prevent editing.


## Google or GitHub returns to sign-in instead of the workspace

- Confirm `CLIENT_URL` is the exact production frontend origin. In production, ArcDraw keeps OAuth callbacks on that origin and sends them through the Vercel `/api/v1` rewrite.
- Register `https://<your-vercel-domain>/api/v1/auth/google/callback` and `https://<your-vercel-domain>/api/v1/auth/github/callback` as the exact provider callback URLs. Do not register the Render API host as the production callback.
- Keep `COOKIE_SECURE=true` and use the supplied Render configuration (`COOKIE_SAME_SITE=none`). The short-lived OAuth attempt cookie uses `SameSite=None; Secure` in production and `SameSite=Lax` on local HTTP.
- Redeploy the backend after changing callback URLs or OAuth credentials.
- A successful callback redirects to `/?signedIn=google` or `/?signedIn=github`; the app then restores the account from `/api/v1/auth/me`.

### OAuth returns to the home page only in Chrome

ArcDraw is also a PWA. Older service-worker builds used the SPA navigation
fallback for every same-origin navigation, which could intercept `/api/v1/auth/google`,
`/api/v1/auth/github`, or their callback URLs and serve `index.html` instead of
letting Vercel proxy the request to the API. The current Workbox config excludes
all `/api/*` and Socket.IO navigations from that fallback. Deploy the frontend
and reload Chrome once so the updated service worker can take control.

Production OAuth attempt cookies use `SameSite=None; Secure` and local HTTP
uses `SameSite=Lax`; their callback path and expiry are preserved and cleared
with matching cookie attributes.


## Desktop Google/GitHub OAuth shows "Cross-site desktop request blocked"

The desktop OAuth flow uses the system browser and returns through the exact
loopback URL `http://127.0.0.1:43127/oauth/callback`. Chromium correctly marks
that navigation as `Sec-Fetch-Site: cross-site` because it came from Google or
GitHub. The desktop bridge therefore exempts only this exact GET navigation
when its Host header is `127.0.0.1:43127` and the network peer is loopback.
The callback must still match the in-memory, one-time OAuth state using a
constant-time comparison before the desktop handoff code is exchanged. All
other cross-origin and cross-site requests remain blocked.

If sign-in fails after an upgrade, install the matching desktop release and
confirm the backend deployment contains `POST /api/v1/auth/desktop/exchange`.
Do not expose port 43127 to the LAN or change the loopback Host validation.
