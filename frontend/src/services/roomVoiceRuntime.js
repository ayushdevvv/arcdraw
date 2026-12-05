const ASR_MODEL_URL = "https://huggingface.co/deeeed/sherpa-voice-models/resolve/main/asr";
const SHERPA_WASM_BASE = "https://cdn.jsdelivr.net/npm/@siteed/sherpa-onnx.rn@2.0.2/wasm/";
const KOKORO_MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";

let sherpaModulePromise = null;
let asrPromise = null;
let kokoroPromise = null;
let preloadPromise = null;
let asrInstance = null;
let kokoroInstance = null;

function report(onProgress, payload) {
  try { onProgress?.(payload); } catch { /* UI progress must never break model loading. */ }
}

async function loadSherpaModule(onProgress) {
  if (!sherpaModulePromise) {
    sherpaModulePromise = (async () => {
      const module = await import("@siteed/sherpa-onnx.rn");
      module.configureSherpaOnnx?.({ wasmBasePath: SHERPA_WASM_BASE });
      const loadWasmModule = module.loadWasmModule || module.default?.loadWasmModule;
      if (typeof loadWasmModule === "function") {
        await loadWasmModule({
          debug: false,
          onProgress: (event) => report(onProgress, {
            engine: "asr",
            phase: event?.phase || "wasm",
            progress: event?.loaded && event?.total ? Math.round((event.loaded / event.total) * 100) : null
          })
        });
      }
      return module;
    })().catch((error) => {
      sherpaModulePromise = null;
      throw error;
    });
  }
  return sherpaModulePromise;
}

async function ensureASR(onProgress) {
  if (asrInstance) return asrInstance;
  if (!asrPromise) {
    asrPromise = (async () => {
      report(onProgress, { engine: "asr", phase: "runtime", progress: 8 });
      const module = await loadSherpaModule(onProgress);
      const asr = module.ASR || module.default?.ASR;
      if (!asr) throw new Error("Sherpa-ONNX did not expose its browser speech recognizer.");

      report(onProgress, { engine: "asr", phase: "model", progress: 16 });
      const initialized = await asr.initialize({
        modelDir: "/wasm/asr",
        modelType: "zipformer2",
        streaming: true,
        numThreads: Math.min(4, Math.max(2, Number(navigator.hardwareConcurrency) || 2)),
        modelBaseUrl: ASR_MODEL_URL,
        onProgress: (event) => report(onProgress, {
          engine: "asr",
          phase: event?.phase || "model",
          progress: Number.isFinite(Number(event?.progress)) ? Number(event.progress) : null,
          loaded: event?.loaded,
          total: event?.total
        })
      });
      if (initialized?.success === false) throw new Error(initialized.message || "Sherpa-ONNX could not initialize the speech model.");
      await asr.createOnlineStream();
      asrInstance = asr;
      report(onProgress, { engine: "asr", phase: "ready", progress: 100 });
      return asrInstance;
    })().catch(async (error) => {
      try {
        const module = await sherpaModulePromise;
        const asr = module?.ASR || module?.default?.ASR;
        await asr?.release?.();
      } catch { /* The runtime did not finish initializing. */ }
      asrInstance = null;
      asrPromise = null;
      throw error;
    });
  }
  return asrPromise;
}

async function ensureKokoro(onProgress) {
  if (kokoroInstance) return kokoroInstance;
  if (!kokoroPromise) {
    kokoroPromise = (async () => {
      report(onProgress, { engine: "tts", phase: "runtime", progress: 4 });
      const transformers = await import("@huggingface/transformers");
      // Keep model weights and ONNX WASM in persistent browser Cache Storage.
      if (transformers.env) {
        transformers.env.useBrowserCache = true;
        transformers.env.useWasmCache = true;
        transformers.env.cacheKey = "arcdraw-voice-v1";
      }
      const { KokoroTTS } = await import("kokoro-js");
      const progress_callback = (event) => report(onProgress, {
        engine: "tts",
        phase: event?.status || "model",
        progress: Number.isFinite(Number(event?.progress)) ? Math.round(Number(event.progress)) : null,
        file: event?.file
      });

      let engine = null;
      if (navigator.gpu) {
        try {
          report(onProgress, { engine: "tts", phase: "webgpu", progress: 8 });
          engine = await KokoroTTS.from_pretrained(KOKORO_MODEL_ID, {
            dtype: "q8",
            device: "webgpu",
            progress_callback
          });
        } catch {
          // Fall back to the quantized WASM backend on unsupported or low-memory GPUs.
        }
      }
      if (!engine) {
        report(onProgress, { engine: "tts", phase: "wasm", progress: 12 });
        engine = await KokoroTTS.from_pretrained(KOKORO_MODEL_ID, {
          dtype: "q8",
          device: "wasm",
          progress_callback
        });
      }
      kokoroInstance = engine;
      report(onProgress, { engine: "tts", phase: "ready", progress: 100 });
      return engine;
    })().catch((error) => {
      kokoroInstance = null;
      kokoroPromise = null;
      throw error;
    });
  }
  return kokoroPromise;
}

/**
 * Warm both voice engines after a Board room is opened. This is deliberately
 * non-blocking from the room's point of view; browser caches retain the model
 * files across reloads, while these singleton instances stay ready while the
 * app remains open.
 */
export function preloadRoomVoiceEngines(onProgress) {
  if (!preloadPromise) {
    preloadPromise = (async () => {
      try { await navigator.storage?.persist?.(); } catch { /* Browser may decline persistent storage. */ }
      const asr = await ensureASR(onProgress);
      report(onProgress, { engine: "asr", phase: "ready", progress: 100 });
      const tts = await ensureKokoro(onProgress);
      report(onProgress, { engine: "all", phase: "ready", progress: 100 });
      return { asr, tts };
    })().catch((error) => {
      preloadPromise = null;
      throw error;
    });
  }
  return preloadPromise;
}

export async function getRoomVoiceASR(onProgress) {
  const asr = await ensureASR(onProgress);
  await asr.resetStream?.();
  return asr;
}

export function getRoomVoiceTTS(onProgress) {
  return ensureKokoro(onProgress);
}

export function getRoomVoiceRuntimeStatus() {
  return {
    speechRecognitionReady: Boolean(asrInstance),
    speechSynthesisReady: Boolean(kokoroInstance),
    warming: Boolean(preloadPromise) && (!asrInstance || !kokoroInstance)
  };
}
