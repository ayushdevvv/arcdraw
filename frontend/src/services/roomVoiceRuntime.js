const MOONSHINE_MODULE_URL = "https://cdn.jsdelivr.net/npm/@moonshine-ai/moonshine-wasm@0.1.6/dist/index.js";

let modulePromise = null;
let micPromise = null;
let micInstance = null;
let handlers = { onPartial: null, onLine: null, onError: null };
let lastProgressHandler = null;
let persistenceRequested = false;

const ARCDRAW_KEYTERMS = [
  "ArcDraw", "Excalidraw", "Board", "Boards", "Notes", "Projects", "Workspace", "Workspaces",
  "Design Agent", "Voice Agent", "Design Studio", "Yjs", "SDK", "API keys", "Kanban", "milestone",
  "sticky notes", "frame", "component", "commit", "share link"
];

function report(onProgress, payload) {
  try { onProgress?.(payload); } catch { /* UI callbacks must never break model loading. */ }
}

async function loadMoonshineModule() {
  if (!modulePromise) {
    modulePromise = import(/* @vite-ignore */ MOONSHINE_MODULE_URL).catch((error) => {
      modulePromise = null;
      throw error;
    });
  }
  return modulePromise;
}

function wireCallbacks(mic) {
  mic.onText?.((text) => {
    try { handlers.onPartial?.(String(text || "")); } catch { /* Ignore a detached UI callback. */ }
  });
  mic.onLine?.((line) => {
    const text = String(line?.text || line || "").trim();
    if (!text) return;
    try { handlers.onLine?.(text, line); } catch { /* Ignore a detached UI callback. */ }
  });
  mic.onError?.((error) => {
    try { handlers.onError?.(error instanceof Error ? error : new Error(String(error?.message || error || "Speech recognition stopped."))); } catch { /* Ignore a detached UI callback. */ }
  });
  if (lastProgressHandler) mic.onProgress?.(lastProgressHandler);
  return mic;
}

async function ensureMic(onProgress) {
  if (micInstance) return micInstance;
  if (!micPromise) {
    micPromise = (async () => {
      if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        throw new Error("This browser does not support microphone capture. Open ArcDraw over HTTPS or localhost.");
      }
      if (typeof SharedArrayBuffer === "undefined" || !window.crossOriginIsolated) {
        throw new Error("ArcDraw needs cross-origin isolation for fast local voice recognition. Refresh the app and try again.");
      }

      report(onProgress, { engine: "asr", phase: "runtime", progress: 5 });
      const { MicTranscriber, ModelArch } = await loadMoonshineModule();
      if (typeof MicTranscriber !== "function") throw new Error("The local speech engine could not be loaded.");

      const architecture = ModelArch?.TinyStreaming || ModelArch?.SmallStreaming || ModelArch?.MediumStreaming;
      let mic = new MicTranscriber();
      mic = mic.language?.("en") || mic;
      if (architecture !== undefined) mic = mic.modelArch?.(architecture) || mic;
      mic = mic.updateInterval?.(0.15) || mic;
      mic = mic.blocksize?.(320) || mic;
      wireCallbacks(mic);

      report(onProgress, { engine: "asr", phase: "model", progress: 12 });
      lastProgressHandler = (fraction, file, bytes) => {
        const progress = Number.isFinite(Number(fraction)) ? Math.round(Number(fraction) * 100) : null;
        report(onProgress, {
          engine: "asr",
          phase: "model",
          progress,
          file: file || "Speech model",
          loaded: bytes?.loaded,
          total: bytes?.total
        });
      };
      mic.onProgress?.(lastProgressHandler);
      await mic.load();
      mic.setKeyterms?.(ARCDRAW_KEYTERMS);
      micInstance = mic;
      report(onProgress, { engine: "asr", phase: "ready", progress: 100 });
      return mic;
    })().catch(async (error) => {
      try { await micInstance?.close?.(); } catch { /* Failed warm-up cleanup. */ }
      micInstance = null;
      micPromise = null;
      throw error;
    });
  }
  return micPromise;
}

/**
 * Preload the small, streaming English recognizer after a Board has rendered.
 * Moonshine stores model files in browser Cache Storage and reuses them on
 * future visits, so the full first-run download is not repeated every session.
 */
export function preloadRoomVoiceEngines(onProgress) {
  if (!persistenceRequested) {
    persistenceRequested = true;
    try { void navigator.storage?.persist?.(); } catch { /* Persistence is browser-controlled. */ }
  }
  return ensureMic(onProgress).then((mic) => ({ asr: mic, tts: null }));
}

export async function getRoomVoiceASR(onProgress) {
  return ensureMic(onProgress);
}

export function setRoomVoiceTranscriptHandlers(nextHandlers = {}) {
  handlers = {
    onPartial: typeof nextHandlers.onPartial === "function" ? nextHandlers.onPartial : null,
    onLine: typeof nextHandlers.onLine === "function" ? nextHandlers.onLine : null,
    onError: typeof nextHandlers.onError === "function" ? nextHandlers.onError : null
  };
}

export async function startRoomVoiceListening(onProgress, nextHandlers) {
  if (nextHandlers) setRoomVoiceTranscriptHandlers(nextHandlers);
  const mic = await ensureMic(onProgress);
  await mic.start();
  return mic;
}

export async function stopRoomVoiceListening({ clearHandlers = false } = {}) {
  if (clearHandlers) setRoomVoiceTranscriptHandlers();
  if (micInstance) await micInstance.stop();
}

export function getRoomVoiceRuntimeStatus() {
  return {
    speechRecognitionReady: Boolean(micInstance),
    speechSynthesisReady: typeof window !== "undefined" && Boolean(window.speechSynthesis),
    warming: Boolean(micPromise) && !micInstance
  };
}
