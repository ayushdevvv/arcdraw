const REQUIRED_UPDATER_METHODS = [
  "checkForUpdates",
  "checkForUpdatesAndNotify",
  "quitAndInstall",
  "on"
];

/**
 * Resolve electron-updater across Node's ESM-to-CommonJS interop shapes.
 * electron-updater currently exposes `autoUpdater` from its CommonJS entry;
 * named ESM imports can fail before Electron's main process starts.
 */
export function resolveAutoUpdater(moduleValue) {
  const candidates = [
    moduleValue?.autoUpdater,
    moduleValue?.default?.autoUpdater
  ];

  for (const candidate of candidates) {
    if (candidate && REQUIRED_UPDATER_METHODS.every((method) => typeof candidate[method] === "function")) {
      return candidate;
    }
  }

  return null;
}
