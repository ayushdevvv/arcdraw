import test from "node:test";
import assert from "node:assert/strict";
import { resolveAutoUpdater } from "../src/updater-interop.mjs";

function fakeUpdater() {
  return {
    checkForUpdates() {},
    checkForUpdatesAndNotify() {},
    quitAndInstall() {},
    on() {}
  };
}

test("resolves CommonJS default-import shape", () => {
  const updater = fakeUpdater();
  assert.equal(resolveAutoUpdater({ autoUpdater: updater }), updater);
});

test("resolves nested default interop shape", () => {
  const updater = fakeUpdater();
  assert.equal(resolveAutoUpdater({ default: { autoUpdater: updater } }), updater);
});

test("returns null for a missing or incompatible updater instead of crashing startup", () => {
  assert.equal(resolveAutoUpdater({}), null);
  assert.equal(resolveAutoUpdater({ autoUpdater: { on() {} } }), null);
});
