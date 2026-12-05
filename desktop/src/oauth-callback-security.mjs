import { timingSafeEqual } from "node:crypto";

const OAUTH_CALLBACK_PATH = "/oauth/callback";

export function isLoopbackAddress(address) {
  const remote = String(address || "").toLowerCase();
  return remote === "127.0.0.1" || remote === "::1" || remote === "::ffff:127.0.0.1";
}

export function equalOAuthState(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * The only cross-site navigation allowed by the local desktop bridge.
 * OAuth providers redirect the system browser to this exact loopback URL.
 * The handler still has to claim the active one-time state before exchanging
 * the server-side desktop handoff code.
 */
export function isTrustedDesktopOAuthCallbackNavigation(request, url, expectedHost) {
  return Boolean(
    request &&
    url &&
    request.method === "GET" &&
    request.headers?.host === expectedHost &&
    url.pathname === OAUTH_CALLBACK_PATH &&
    isLoopbackAddress(request.socket?.remoteAddress)
  );
}

/**
 * Enforce Fetch Metadata and Origin on every local bridge request except the
 * narrowly scoped top-level OAuth callback navigation described above.
 */
export function desktopRequestBlockReason(request, url, localOrigin, expectedHost) {
  if (!request || request.headers?.host !== expectedHost) return "Invalid desktop host.";
  if (isTrustedDesktopOAuthCallbackNavigation(request, url, expectedHost)) return null;
  const origin = request.headers?.origin;
  if (origin && origin !== localOrigin) return "Cross-origin desktop request blocked.";
  const fetchSite = request.headers?.["sec-fetch-site"];
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") return "Cross-site desktop request blocked.";
  return null;
}

/**
 * Claims a callback once. A bad state does not consume a legitimate pending
 * sign-in, and a duplicate valid callback cannot race the exchange request.
 */
export function claimDesktopOAuthCallback(pending, url) {
  if (!pending) {
    return { ok: false, statusCode: 404, message: "No desktop sign-in is waiting." };
  }

  const stateValues = url.searchParams.getAll("state");
  if (stateValues.length !== 1 || !equalOAuthState(stateValues[0], pending.state)) {
    return { ok: false, statusCode: 400, message: "The sign-in response could not be verified. Start again from ArcDraw Desktop." };
  }

  if (pending.processing) {
    return { ok: false, statusCode: 409, message: "This sign-in response is already being processed. Return to ArcDraw Desktop." };
  }

  pending.processing = true;
  const errorValues = url.searchParams.getAll("error");
  const codeValues = url.searchParams.getAll("code");
  return {
    ok: true,
    invalidParameters: errorValues.length > 1 || codeValues.length > 1,
    providerError: errorValues[0] || "",
    code: codeValues[0] || ""
  };
}
