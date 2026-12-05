import test from "node:test";
import assert from "node:assert/strict";
import {
  claimDesktopOAuthCallback,
  desktopRequestBlockReason,
  equalOAuthState,
  isLoopbackAddress,
  isTrustedDesktopOAuthCallbackNavigation
} from "../src/oauth-callback-security.mjs";

const expectedHost = "127.0.0.1:43127";
const localOrigin = "http://127.0.0.1:43127";
const oauthState = "fY0ywmj-2pDPv0jZlE9QTXS3zw7HvJ5wJccvCYULeYw";

function request(overrides = {}) {
  return {
    method: "GET",
    headers: { host: expectedHost },
    socket: { remoteAddress: "127.0.0.1" },
    ...overrides
  };
}

function callbackUrl(query = "") {
  return new URL(`${localOrigin}/oauth/callback${query}`);
}

test("recognizes IPv4, IPv6 and IPv4-mapped loopback clients", () => {
  assert.equal(isLoopbackAddress("127.0.0.1"), true);
  assert.equal(isLoopbackAddress("::1"), true);
  assert.equal(isLoopbackAddress("::ffff:127.0.0.1"), true);
  assert.equal(isLoopbackAddress("192.168.1.20"), false);
});

test("compares OAuth state without accepting mismatched or missing values", () => {
  assert.equal(equalOAuthState(oauthState, oauthState), true);
  assert.equal(equalOAuthState(oauthState, `${oauthState}x`), false);
  assert.equal(equalOAuthState("", oauthState), false);
  assert.equal(equalOAuthState(null, oauthState), false);
});

test("allows the exact loopback GET OAuth callback despite cross-site browser metadata", () => {
  const incoming = request({
    headers: {
      host: expectedHost,
      origin: "https://accounts.google.com",
      "sec-fetch-site": "cross-site",
      "sec-fetch-mode": "navigate",
      "sec-fetch-dest": "document"
    }
  });
  const url = callbackUrl(`?state=${oauthState}&code=provider-code`);
  assert.equal(isTrustedDesktopOAuthCallbackNavigation(incoming, url, expectedHost), true);
  assert.equal(desktopRequestBlockReason(incoming, url, localOrigin, expectedHost), null);
});

test("does not exempt API requests from cross-site protections", () => {
  const incoming = request({
    headers: { host: expectedHost, origin: "https://evil.example", "sec-fetch-site": "cross-site" }
  });
  const url = new URL(`${localOrigin}/api/v1/auth/me`);
  assert.equal(isTrustedDesktopOAuthCallbackNavigation(incoming, url, expectedHost), false);
  assert.equal(desktopRequestBlockReason(incoming, url, localOrigin, expectedHost), "Cross-origin desktop request blocked.");
});

test("rejects POST and non-exact OAuth callback paths", () => {
  const postRequest = request({ method: "POST", headers: { host: expectedHost, "sec-fetch-site": "cross-site" } });
  const getRequest = request({ headers: { host: expectedHost, "sec-fetch-site": "cross-site" } });
  assert.equal(isTrustedDesktopOAuthCallbackNavigation(postRequest, callbackUrl(), expectedHost), false);
  assert.equal(isTrustedDesktopOAuthCallbackNavigation(getRequest, new URL(`${localOrigin}/oauth/callback/extra`), expectedHost), false);
  assert.equal(desktopRequestBlockReason(postRequest, callbackUrl(), localOrigin, expectedHost), "Cross-site desktop request blocked.");
});

test("rejects wrong hosts and non-loopback clients", () => {
  const wrongHost = request({ headers: { host: "localhost:43127" } });
  const remoteClient = request({ socket: { remoteAddress: "192.168.1.20" } });
  assert.equal(isTrustedDesktopOAuthCallbackNavigation(wrongHost, callbackUrl(), expectedHost), false);
  assert.equal(isTrustedDesktopOAuthCallbackNavigation(remoteClient, callbackUrl(), expectedHost), false);
  assert.equal(desktopRequestBlockReason(wrongHost, callbackUrl(), localOrigin, expectedHost), "Invalid desktop host.");
});

test("retains same-origin policy for normal app requests", () => {
  const sameOrigin = request({ headers: { host: expectedHost, origin: localOrigin, "sec-fetch-site": "same-origin" } });
  const crossSite = request({ headers: { host: expectedHost, "sec-fetch-site": "cross-site" } });
  assert.equal(desktopRequestBlockReason(sameOrigin, new URL(`${localOrigin}/`), localOrigin, expectedHost), null);
  assert.equal(desktopRequestBlockReason(crossSite, new URL(`${localOrigin}/`), localOrigin, expectedHost), "Cross-site desktop request blocked.");
});

test("claims a matching OAuth callback only once", () => {
  const pending = { state: oauthState, processing: false };
  const url = callbackUrl(`?state=${oauthState}&code=one-time-code`);
  const first = claimDesktopOAuthCallback(pending, url);
  assert.equal(first.ok, true);
  assert.equal(first.code, "one-time-code");
  assert.equal(pending.processing, true);
  const second = claimDesktopOAuthCallback(pending, url);
  assert.equal(second.ok, false);
  assert.equal(second.statusCode, 409);
});

test("a bad or duplicated state does not consume the pending OAuth attempt", () => {
  const pending = { state: oauthState, processing: false };
  const bad = claimDesktopOAuthCallback(pending, callbackUrl("?state=wrong&code=x"));
  assert.equal(bad.ok, false);
  assert.equal(bad.statusCode, 400);
  assert.equal(pending.processing, false);
  const duplicate = claimDesktopOAuthCallback(pending, callbackUrl(`?state=${oauthState}&state=${oauthState}&code=x`));
  assert.equal(duplicate.ok, false);
  assert.equal(pending.processing, false);
});
