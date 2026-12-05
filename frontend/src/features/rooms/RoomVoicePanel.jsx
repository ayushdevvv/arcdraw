import { useEffect, useMemo, useRef, useState } from "react";
import { AudioLines, Check, LoaderCircle, Mic, MicOff, Pause, Send, Sparkles, Volume2, VolumeX, X } from "lucide-react";
import { generateRoomDesign } from "../../services/agentService.js";
import "./room-voice.css";

const ASR_MODEL_URL = "https://huggingface.co/deeeed/sherpa-voice-models/resolve/main/asr";
const SHERPA_WASM_BASE = "https://cdn.jsdelivr.net/npm/@siteed/sherpa-onnx.rn@2.0.2/wasm/";
const KOKORO_MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";

function resampleTo16k(input, sourceRate) {
  if (sourceRate === 16000) return new Float32Array(input);
  const ratio = sourceRate / 16000;
  const outputLength = Math.max(1, Math.floor(input.length / ratio));
  const output = new Float32Array(outputLength);
  for (let index = 0; index < outputLength; index += 1) {
    const sourceIndex = index * ratio;
    const left = Math.floor(sourceIndex);
    const right = Math.min(input.length - 1, left + 1);
    const fraction = sourceIndex - left;
    output[index] = input[left] * (1 - fraction) + input[right] * fraction;
  }
  return output;
}

function readableError(error) {
  if (error?.name === "NotAllowedError" || error?.name === "PermissionDeniedError") {
    return "Microphone access was blocked. Allow microphone access for ArcDraw and try again.";
  }
  if (error?.name === "NotFoundError") return "No microphone was found on this device.";
  if (error?.name === "NotReadableError") return "The microphone is already being used by another application.";
  return error?.message || "Voice mode could not start. Please try again.";
}

export default function RoomVoicePanel({
  room,
  elements = [],
  selectedElementIds = [],
  readOnly = false,
  isAuthenticated = false,
  onRequireAccount,
  onApplyDesign,
  onClose
}) {
  const [state, setState] = useState("idle");
  const [statusText, setStatusText] = useState("Ready when you are");
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState([]);
  const [error, setError] = useState("");
  const [speechEnabled, setSpeechEnabled] = useState(true);
  const [queuedCount, setQueuedCount] = useState(0);
  const [progress, setProgress] = useState(0);

  const streamRef = useRef(null);
  const audioContextRef = useRef(null);
  const sourceRef = useRef(null);
  const processorRef = useRef(null);
  const silentGainRef = useRef(null);
  const asrRef = useRef(null);
  const asrStartupPromiseRef = useRef(null);
  const sessionRunRef = useRef(0);
  const sessionActiveRef = useRef(false);
  const speakingRef = useRef(false);
  const processingRef = useRef(Promise.resolve());
  const queueRef = useRef([]);
  const queueBusyRef = useRef(false);
  const queueRunnerRef = useRef(null);
  const generationControllerRef = useRef(null);
  const speechAudioRef = useRef(null);
  const speechUrlRef = useRef(null);
  const speechRunIdRef = useRef(0);
  const speechResolveRef = useRef(null);
  const speechInterruptFramesRef = useRef(0);
  const speechInterruptBufferRef = useRef(null);
  const kokoroRef = useRef(null);
  const kokoroPromiseRef = useRef(null);
  const messagesRef = useRef([]);
  const captureCleanupRef = useRef(null);

  const selectedSet = useMemo(() => new Set(selectedElementIds || []), [selectedElementIds]);
  const roomContext = useMemo(() => {
    const live = (elements || []).filter((element) => !element.isDeleted);
    return {
      title: room?.title || "Untitled room",
      kind: room?.kind || "board",
      elementCount: live.length,
      selected: live.filter((element) => selectedSet.has(element.id)).slice(0, 12).map((element) => ({
        id: element.id,
        type: element.type,
        text: element.text || element.originalText || "",
        backgroundColor: element.backgroundColor,
        strokeColor: element.strokeColor,
        fontSize: element.fontSize,
        opacity: element.opacity,
        x: element.x,
        y: element.y,
        width: element.width,
        height: element.height
      }))
    };
  }, [room?.title, room?.kind, elements, selectedSet]);

  function addMessage(role, text, kind = "message") {
    const item = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, role, text, kind };
    messagesRef.current = [...messagesRef.current, item].slice(-10);
    setMessages(messagesRef.current);
  }

  function stopSpeech() {
    speechRunIdRef.current += 1;
    speakingRef.current = false;
    const audio = speechAudioRef.current;
    speechAudioRef.current = null;
    speechResolveRef.current?.();
    speechResolveRef.current = null;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.onpause = null;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    if (speechUrlRef.current) {
      URL.revokeObjectURL(speechUrlRef.current);
      speechUrlRef.current = null;
    }
    if (sessionActiveRef.current) setState("listening");
  }

  async function loadKokoro() {
    if (kokoroRef.current) return kokoroRef.current;
    if (!kokoroPromiseRef.current) {
      kokoroPromiseRef.current = (async () => {
        const { KokoroTTS } = await import("kokoro-js");
        let engine;
        if (navigator.gpu) {
          try {
            engine = await KokoroTTS.from_pretrained(KOKORO_MODEL_ID, { dtype: "fp32", device: "webgpu" });
          } catch {
            // Some desktop drivers expose WebGPU but cannot allocate this model; use portable WASM.
          }
        }
        if (!engine) engine = await KokoroTTS.from_pretrained(KOKORO_MODEL_ID, { dtype: "q8", device: "wasm" });
        kokoroRef.current = engine;
        return engine;
      })().catch((cause) => {
        kokoroPromiseRef.current = null;
        throw cause;
      });
    }
    return kokoroPromiseRef.current;
  }

  async function speakReply(text) {
    if (!speechEnabled || !text) return;
    const runId = speechRunIdRef.current + 1;
    speechRunIdRef.current = runId;
    speakingRef.current = true;
    setState("speaking");
    setStatusText("Preparing voice reply");
    let objectUrl = null;
    try {
      const engine = await loadKokoro();
      if (runId !== speechRunIdRef.current || !sessionActiveRef.current) return;
      const rawAudio = await engine.generate(text, { voice: "af_heart", speed: 1.02 });
      if (runId !== speechRunIdRef.current || !sessionActiveRef.current) return;
      objectUrl = URL.createObjectURL(rawAudio.toBlob());
      speechUrlRef.current = objectUrl;
      const audio = new Audio(objectUrl);
      speechAudioRef.current = audio;
      setStatusText("Speaking · you can talk to interrupt");
      await new Promise((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          if (speechResolveRef.current === finish) speechResolveRef.current = null;
          resolve();
        };
        speechResolveRef.current = finish;
        audio.onended = finish;
        audio.onerror = finish;
        audio.onpause = finish;
        audio.play().catch(finish);
      });
    } catch (cause) {
      if (runId === speechRunIdRef.current) {
        setError(`Local voice playback isn't available: ${cause.message || "model loading failed"}`);
      }
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      if (speechUrlRef.current === objectUrl) speechUrlRef.current = null;
      if (runId === speechRunIdRef.current) {
        speechAudioRef.current = null;
        speakingRef.current = false;
        if (sessionActiveRef.current) {
          setState("listening");
          setStatusText("Listening for your next change");
          try { await asrRef.current?.resetStream?.(); } catch { /* next stream chunk will recover */ }
        } else {
          setState("idle");
        }
      }
    }
  }

  async function runVoiceRequest(command) {
    const transcript = String(command || "").trim();
    if (transcript.length < 8) return;
    if (!isAuthenticated) {
      onRequireAccount?.();
      return;
    }
    if (readOnly) {
      setError("This Board is view-only. Ask the owner for editing access to create designs.");
      return;
    }

    const recentConversation = messagesRef.current.slice(-6).map((message) => {
      const speaker = message.role === "user" ? "User" : "ArcDraw";
      return `${speaker}: ${message.text.slice(0, 220)}`;
    }).join("\n");
    addMessage("user", transcript);
    setError("");
    setProgress(4);
    setState("thinking");
    setStatusText("Sending your instruction to the Design Agent");
    const prompt = (recentConversation ? `Recent voice conversation:\n${recentConversation}\n\nCurrent instruction:\n${transcript}` : transcript).slice(-2000);
    const controller = new AbortController();
    generationControllerRef.current = controller;

    try {
      const response = await generateRoomDesign(prompt, roomContext, {
        signal: controller.signal,
        onProgress: (event) => {
          const title = event?.title || event?.detail || "Working on your design";
          setStatusText(title);
          if (Number.isFinite(Number(event?.progress))) setProgress(Math.max(4, Math.min(100, Number(event.progress))));
        }
      });
      const design = response?.design;
      if (!design) throw new Error("The Design Agent did not return a canvas design.");
      const applied = onApplyDesign?.(design);
      if (applied === false) throw new Error("ArcDraw couldn't apply the design. Check that this Board is still editable.");
      setProgress(100);
      const description = design.mode === "update-selection"
        ? `Updated ${design.edits?.length || "your selected"} selected ${design.edits?.length === 1 ? "element" : "elements"}.`
        : `Added ${design.title || "your design"} to the Board${Array.isArray(design.elements) ? ` with ${design.elements.length} objects` : ""}.`;
      addMessage("assistant", description, "success");
      setStatusText(description);
      if (speechEnabled && sessionActiveRef.current) await speakReply(description);
    } catch (cause) {
      if (cause?.code !== "AGENT_CANCELLED" && cause?.name !== "AbortError") {
        const message = cause?.message || "The Design Agent couldn't finish that request.";
        setError(message);
        addMessage("assistant", message, "error");
        setStatusText("I couldn't complete that change");
        if (speechEnabled && sessionActiveRef.current) await speakReply(message.slice(0, 180));
      }
    } finally {
      if (generationControllerRef.current === controller) generationControllerRef.current = null;
      setProgress(0);
    }
  }

  queueRunnerRef.current = async function drainQueue() {
    if (queueBusyRef.current) return;
    queueBusyRef.current = true;
    setQueuedCount(queueRef.current.length);
    try {
      while (queueRef.current.length) {
        const next = queueRef.current.shift();
        setQueuedCount(queueRef.current.length);
        await runVoiceRequest(next);
      }
    } finally {
      queueBusyRef.current = false;
      setQueuedCount(0);
      if (sessionActiveRef.current && !speakingRef.current) {
        setState("listening");
        setStatusText("Listening for your next change");
      }
    }
  };

  function enqueueRequest(text) {
    const command = String(text || "").trim();
    if (command.length < 8) return;
    queueRef.current.push(command);
    setQueuedCount(queueRef.current.length);
    void queueRunnerRef.current?.();
  }

  async function processAudioChunk(samples) {
    const asr = asrRef.current;
    if (!asr || !sessionActiveRef.current || speakingRef.current || !samples.length) return;
    await asr.acceptWaveform(16000, Array.from(samples));
    const result = await asr.getResult();
    const text = String(result?.text || "").trim();
    if (text) setDraft(text);
    const endpoint = await asr.isEndpoint();
    if (endpoint?.isEndpoint) {
      await asr.resetStream();
      if (text.length >= 8) {
        setDraft("");
        enqueueRequest(text);
      } else if (text.length > 0) {
        setDraft(text);
      }
    }
  }

  captureCleanupRef.current = async function cleanupCapture() {
    sessionRunRef.current += 1;
    sessionActiveRef.current = false;
    speechInterruptFramesRef.current = 0;
    speechInterruptBufferRef.current = null;
    const processor = processorRef.current;
    if (processor) {
      processor.onaudioprocess = null;
      try { processor.disconnect(); } catch { /* already disconnected */ }
      processorRef.current = null;
    }
    try { sourceRef.current?.disconnect(); } catch { /* already disconnected */ }
    sourceRef.current = null;
    try { silentGainRef.current?.disconnect(); } catch { /* already disconnected */ }
    silentGainRef.current = null;
    streamRef.current?.getTracks?.().forEach((track) => track.stop());
    streamRef.current = null;
    const context = audioContextRef.current;
    audioContextRef.current = null;
    if (context && context.state !== "closed") await context.close().catch(() => {});
    await processingRef.current.catch(() => {});
    if (asrStartupPromiseRef.current) {
      await asrStartupPromiseRef.current.catch(() => null);
      asrStartupPromiseRef.current = null;
    }
    if (asrRef.current) {
      const asr = asrRef.current;
      asrRef.current = null;
      await asr.release().catch(() => {});
    }
    stopSpeech();
  };

  async function startSession() {
    if (sessionActiveRef.current || state === "loading") return;
    if (!isAuthenticated) {
      onRequireAccount?.();
      return;
    }
    if (readOnly) {
      setError("This Board is view-only. Ask the owner for editing access to use voice creation.");
      return;
    }
    const runId = ++sessionRunRef.current;
    setError("");
    setState("loading");
    setStatusText("Requesting microphone access");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser doesn't support microphone capture. Open ArcDraw over HTTPS or localhost.");
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      if (runId !== sessionRunRef.current) {
        media.getTracks?.().forEach((track) => track.stop());
        return;
      }
      streamRef.current = media;
      setStatusText("Loading local speech recognition · first run may take a moment");

      const sherpaModule = await import("@siteed/sherpa-onnx.rn");
      if (runId !== sessionRunRef.current) return;
      // Pin the WASM CDN path explicitly; the package's browser runtime then
      // does not depend on Node's require() being available in the renderer.
      sherpaModule.configureSherpaOnnx?.({ wasmBasePath: SHERPA_WASM_BASE });
      const asr = sherpaModule.ASR || sherpaModule.default?.ASR;
      if (!asr) throw new Error("The Sherpa-ONNX browser runtime did not expose its ASR service.");
      const setupPromise = (async () => {
        try {
          const initialized = await asr.initialize({
            modelDir: "/wasm/asr",
            modelType: "zipformer2",
            streaming: true,
            numThreads: 2,
            modelBaseUrl: ASR_MODEL_URL,
            onProgress: (event) => {
              if (runId !== sessionRunRef.current) return;
              if (event?.phase === "wasm-binary") setStatusText("Loading the Sherpa speech engine");
              else if (event?.phase === "module") setStatusText("Preparing local speech recognition model");
            }
          });
          if (initialized?.success === false) throw new Error(initialized.message || "Sherpa-ONNX could not initialize the speech model.");
          if (runId !== sessionRunRef.current) {
            await asr.release().catch(() => {});
            return null;
          }
          await asr.createOnlineStream();
          if (runId !== sessionRunRef.current) {
            await asr.release().catch(() => {});
            return null;
          }
          asrRef.current = asr;
          return asr;
        } catch (cause) {
          await asr.release().catch(() => {});
          throw cause;
        }
      })();
      asrStartupPromiseRef.current = setupPromise;
      let readyAsr = null;
      try { readyAsr = await setupPromise; }
      finally { if (asrStartupPromiseRef.current === setupPromise) asrStartupPromiseRef.current = null; }
      if (!readyAsr || runId !== sessionRunRef.current) return;
      sessionActiveRef.current = true;

      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) throw new Error("This browser doesn't support live audio processing.");
      const audioContext = new AudioContextClass({ sampleRate: 16000 });
      audioContextRef.current = audioContext;
      await audioContext.resume();
      if (runId !== sessionRunRef.current) return;
      const source = audioContext.createMediaStreamSource(media);
      sourceRef.current = source;
      const processor = audioContext.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      const silentGain = audioContext.createGain();
      silentGain.gain.value = 0;
      silentGainRef.current = silentGain;
      processor.onaudioprocess = (event) => {
        if (!sessionActiveRef.current) return;
        const channel = event.inputBuffer.getChannelData(0);
        const samples = resampleTo16k(channel, audioContext.sampleRate);
        let chunks = [samples];
        if (speakingRef.current) {
          // Light-weight barge-in: after two consecutive speech-level mic frames,
          // interrupt Kokoro and feed the buffered lead-in into the ASR stream.
          let energy = 0;
          for (let index = 0; index < channel.length; index += 1) energy += channel[index] * channel[index];
          const rms = Math.sqrt(energy / Math.max(1, channel.length));
          if (rms >= 0.035) {
            speechInterruptFramesRef.current += 1;
            if (speechInterruptFramesRef.current >= 2) {
              const leadIn = speechInterruptBufferRef.current;
              speechInterruptBufferRef.current = null;
              speechInterruptFramesRef.current = 0;
              stopSpeech();
              chunks = leadIn ? [leadIn, samples] : [samples];
            } else {
              speechInterruptBufferRef.current = samples;
              return;
            }
          } else {
            speechInterruptFramesRef.current = 0;
            speechInterruptBufferRef.current = null;
            return;
          }
        }
        chunks.forEach((chunk) => {
          processingRef.current = processingRef.current
            .then(() => processAudioChunk(chunk))
            .catch((cause) => {
              setError(cause?.message || "Speech recognition stopped unexpectedly.");
            });
        });
      };
      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(audioContext.destination);
      setState("listening");
      setStatusText("Listening · speak a design change");
    } catch (cause) {
      if (runId !== sessionRunRef.current) return;
      await captureCleanupRef.current?.();
      setState("idle");
      setStatusText("Voice mode is ready when the microphone is available");
      setError(readableError(cause));
    }
  }

  async function stopSession() {
    generationControllerRef.current?.abort();
    queueRef.current = [];
    setQueuedCount(0);
    await captureCleanupRef.current?.();
    setState("idle");
    setStatusText("Voice session ended");
  }

  async function submitDraft() {
    const command = draft.trim();
    if (command.length < 8) return;
    setDraft("");
    if (asrRef.current) {
      processingRef.current = processingRef.current.then(() => asrRef.current?.resetStream?.());
      await processingRef.current.catch(() => {});
    }
    enqueueRequest(command);
  }

  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape") onClose?.();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => () => {
    sessionActiveRef.current = false;
    generationControllerRef.current?.abort();
    queueRef.current = [];
    stopSpeech();
    void captureCleanupRef.current?.();
  }, []);

  const isBusy = ["loading", "thinking"].includes(state);
  const stateLabel = state === "loading" ? "Preparing" : state === "listening" ? "Listening" : state === "thinking" ? "Designing" : state === "speaking" ? "Speaking" : "Standby";

  return (
    <aside className="room-voice" aria-label="Voice creation panel">
      <header className="rv-head">
        <span className="rv-mark"><AudioLines size={17} /></span>
        <div className="rv-heading">
          <h2>Voice creation</h2>
          <span>Board room assistant</span>
        </div>
        <span className={`rv-state rv-state-${state}`}><i />{stateLabel}</span>
        <button className="rv-close" type="button" onClick={onClose} aria-label="Close voice panel"><X size={17} /></button>
      </header>

      <div className="rv-body">
        <section className={`rv-voice-card rv-voice-${state}`}>
          <div className="rv-orbit rv-orbit-one" />
          <div className="rv-orbit rv-orbit-two" />
          <button
            className={`rv-mic ${sessionActiveRef.current ? "is-on" : ""}`}
            type="button"
            onClick={state === "speaking" ? stopSpeech : (sessionActiveRef.current ? stopSession : startSession)}
            disabled={state === "loading" || readOnly || !isAuthenticated}
            aria-label={sessionActiveRef.current ? "End voice session" : "Start voice session"}
          >
            {isBusy ? <LoaderCircle size={24} className="rv-spin" /> : state === "speaking" ? <Volume2 size={24} /> : sessionActiveRef.current ? <MicOff size={24} /> : <Mic size={24} />}
          </button>
          <strong>{state === "listening" ? "I'm listening" : state === "thinking" ? "Working on your board" : state === "speaking" ? "ArcDraw is speaking" : state === "loading" ? "Getting voice ready" : "Talk to your canvas"}</strong>
          <p>{statusText}</p>
          {state === "speaking" && <button className="rv-interrupt" type="button" onClick={stopSpeech}><Pause size={13} /> Interrupt voice</button>}
          {state === "thinking" && <div className="rv-progress"><span style={{ width: `${Math.max(4, progress)}%` }} /></div>}
          {!isAuthenticated && <button className="rv-signin" type="button" onClick={onRequireAccount}>Sign in to create designs</button>}
          {readOnly && <small className="rv-readonly">This room is currently view-only.</small>}
        </section>

        <div className="rv-section-head">
          <label htmlFor="rv-transcript">Your instruction</label>
          <span>{draft.length ? `${draft.length} characters` : "Live transcript"}</span>
        </div>
        <div className="rv-composer">
          <textarea
            id="rv-transcript"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={sessionActiveRef.current ? "Your words will appear here as you speak…" : "Start voice mode or type a design request…"}
            rows={4}
            maxLength={2000}
            disabled={readOnly}
          />
          <div className="rv-composer-foot">
            <span>{draft.trim().length < 8 ? "Speak naturally or type a command" : "Ready to send to the Design Agent"}</span>
            <button type="button" onClick={submitDraft} disabled={draft.trim().length < 8 || readOnly || !isAuthenticated} aria-label="Create design from transcript"><Send size={15} /></button>
          </div>
        </div>

        {queuedCount > 0 && <div className="rv-queue"><LoaderCircle size={13} className="rv-spin" /> {queuedCount} more {queuedCount === 1 ? "request" : "requests"} queued</div>}

        <div className="rv-section-head rv-history-head">
          <label>Conversation</label>
          <span>{messages.length ? `${messages.length} messages` : "Your design history"}</span>
        </div>
        <div className="rv-history" aria-live="polite">
          {messages.length === 0 ? (
            <div className="rv-empty"><Sparkles size={17} /><span>Try “Create a clean landing page for a coffee brand” or ask to change selected objects.</span></div>
          ) : messages.slice(-6).map((message) => (
            <div key={message.id} className={`rv-message rv-message-${message.role} ${message.kind === "error" ? "is-error" : ""}`}>
              <span>{message.role === "user" ? "YOU" : "ARCDRAW"}</span>
              <p>{message.text}</p>
              {message.kind === "success" && <Check size={13} />}
            </div>
          ))}
        </div>
      </div>

      <footer className="rv-foot">
        <div className="rv-foot-note"><span className="rv-local-dot" /> Speech recognition and voice replies run locally on this device</div>
        <button className={`rv-speech-toggle ${speechEnabled ? "is-on" : ""}`} type="button" onClick={() => { setSpeechEnabled((value) => !value); if (speechEnabled) stopSpeech(); }} aria-label={speechEnabled ? "Mute ArcDraw voice replies" : "Enable ArcDraw voice replies"}>
          {speechEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
          {speechEnabled ? "Voice on" : "Muted"}
        </button>
      </footer>
    </aside>
  );
}
