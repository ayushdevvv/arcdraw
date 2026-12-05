import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUp, AudioLines, Check, Download, LayoutDashboard, LoaderCircle, LogIn, Mic, MicOff, Pause, Presentation, Smartphone, Sparkles, StickyNote, User, Volume2, VolumeX, X } from "lucide-react";
import { generateRoomDesign } from "../../services/agentService.js";
import { askVoiceAssistant } from "../../services/voiceAssistantService.js";
import { getRoomVoiceASR, getRoomVoiceTTS, getRoomVoiceRuntimeStatus } from "../../services/roomVoiceRuntime.js";
import "./room-agent.css";
import "./room-voice.css";

const LOAD_STEPS = [
  { id: "mic", label: "Microphone access", hint: "Allow the microphone when your browser asks" },
  { id: "engine", label: "Speech engine", hint: "Downloading the on device engine" },
  { id: "model", label: "Speech model", hint: "Downloading the recognition model, first time only" },
  { id: "ready", label: "Ready to listen", hint: "Starting your session" }
];

const VOICE_IDEAS = [
  { id: "dash", label: "Dashboard", icon: LayoutDashboard, prompt: "Design a premium dark analytics dashboard with a sidebar, revenue chart and recent activity." },
  { id: "mobile", label: "Mobile app", icon: Smartphone, prompt: "Create a polished mobile app screen with a balance card, spending chart and transaction list." },
  { id: "landing", label: "Landing page", icon: Presentation, prompt: "Build a clean landing page with a bold hero, feature grid and pricing section." },
  { id: "board", label: "Brainstorm", icon: StickyNote, prompt: "Create a brainstorm board with grouped sticky notes, priorities and connecting arrows." }
];


function isCanvasChangeRequest(value) {
  const text = String(value || "").trim().toLowerCase().replace(/[’]/g, "'");
  if (!text) return false;
  // Question phrasing is intentionally kept out of the design route unless it
  // contains a direct imperative, so "how do I add a note?" stays conversational.
  if (/^(?:what|why|how|where|when|who|which|explain|tell me|help me understand|do you know|is there|does|can i|how do i|can you explain|could you explain)\b/.test(text)) return false;
  const appObjectRequest = /\b(?:new (?:board|room|project|workspace|team|task|channel)|workspaces?|projects?|teams?|tasks?|channels?|rooms?|folders?|share links?|api keys?)\b/.test(text);
  const visualObject = /\b(?:canvas|sticky notes?|shapes?|elements?|wireframes?|dashboards?|landing pages?|mobile apps?|websites?|diagrams?|posters?|presentations?|mockups?|logos?|icons?|charts?|layouts?|designs?|components?|cards?|frames?|buttons?|screens?|mind maps?)\b/.test(text);
  if (appObjectRequest && !visualObject) return false;
  const directAction = /^(?:(?:hey\s+)?arcdraw[,:]?\s+|please\s+|could you\s+|can you\s+|would you\s+|can we\s+|could we\s+|would we\s+|i want you to\s+|i'd like you to\s+|let's\s+|lets\s+)*(create|draw|design|build|generate|sketch|add|insert|place|put|move|resize|reposition|edit|change|update|remove|delete|erase|group|ungroup|align|connect|duplicate|copy|arrange|make|turn|convert|redesign|colour|color|rotate|flip|crop)\b/;
  if (directAction.test(text)) return true;
  if (/^(?:can|could|would) you (?:please )?(?:help me )?(?:create|draw|design|build|generate|make|add|change|move|resize|edit|remove|delete|redesign)\b/.test(text)) return true;
  if (/^(?:help me|i want|i need|i'd like|i would like)\b.*\b(?:create|draw|design|build|generate|make|add|insert|change|update|redesign)\b/.test(text)) return true;
  if (/^(?:i want|i need|i'd like|i would like|can we|could we|let's|lets|make me|draw me|create me)\b.*\b(?:dashboard|landing page|mobile app|website|wireframe|flowchart|diagram|poster|presentation|mockup|kanban|layout|interface|ui|screen|mind map|sidebar|navbar|header|footer|card|chart|button|menu|form|logo|icon|illustration|brand identity|design system)\b/.test(text)) return true;
  return /\b(?:make|change|update|move|resize|recolor|recolour|delete|remove|add|create|draw|design|build|align|group|ungroup)\b.*\b(?:selected|canvas|board|this card|this shape|this text|these objects|the layout|the design|the sidebar|the header|the background)\b/.test(text);
}

function getInstantReply(value) {
  const text = String(value || "").trim().toLowerCase().replace(/[.!?,]+$/g, "");
  if (/^(hello|hello there)( arcdraw)?$/.test(text)) {
    return "Hello! I'm here. Ask me about ArcDraw or this Board, or tell me what you'd like to create.";
  }
  if (/^(hi|hey|hiya|hi there|hey there)( arcdraw)?$/.test(text)) {
    return "Hey! I'm here. Ask me about ArcDraw or this Board, or tell me what you'd like to create.";
  }
  if (/^good morning$/.test(text)) return "Good morning! I'm here. What are we working on today?";
  if (/^good afternoon$/.test(text)) return "Good afternoon! What would you like to work on?";
  if (/^good evening$/.test(text)) return "Good evening! Ready when you are.";
  if (/^(thanks|thank you|thx|ty)$/.test(text)) return "You're welcome. What should we work on next?";
  if (/^(good|great|okay|ok|awesome)$/.test(text)) return "Sounds good. What would you like to do next?";
  return "";
}

function splitSpeechIntoChunks(value, maxLength = 105) {
  const normalized = String(value || "").replace(/```[\s\S]*?```/g, "Code is available in the conversation.").replace(/\s+/g, " ").trim();
  if (!normalized) return [];
  const sentences = normalized.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [normalized];
  const chunks = [];
  let current = "";
  for (const sentence of sentences) {
    const clean = sentence.trim();
    if (!clean) continue;
    if (clean.length > maxLength) {
      if (current) { chunks.push(current); current = ""; }
      for (let index = 0; index < clean.length; index += maxLength) chunks.push(clean.slice(index, index + maxLength));
      continue;
    }
    if (current && `${current} ${clean}`.length > maxLength) {
      chunks.push(current);
      current = clean;
    } else {
      current = current ? `${current} ${clean}` : clean;
    }
  }
  if (current) chunks.push(current);
  return chunks.slice(0, 8);
}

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
  const [loadStep, setLoadStep] = useState(0);
  const [ttsState, setTtsState] = useState("idle");
  const [elapsed, setElapsed] = useState(0);
  const historyEndRef = useRef(null);

  const streamRef = useRef(null);
  const audioContextRef = useRef(null);
  const sourceRef = useRef(null);
  const processorRef = useRef(null);
  const silentGainRef = useRef(null);
  const asrRef = useRef(null);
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
  const systemUtteranceRef = useRef(null);
  const systemResolveRef = useRef(null);
  const speechInterruptFramesRef = useRef(0);
  const speechInterruptBufferRef = useRef(null);
  const messagesRef = useRef([]);
  const captureCleanupRef = useRef(null);

  const selectedSet = useMemo(() => new Set(selectedElementIds || []), [selectedElementIds]);
  const roomContext = useMemo(() => {
    const live = (elements || []).filter((element) => !element.isDeleted);
    return {
      title: String(room?.title || "Untitled room").slice(0, 120),
      kind: room?.kind || "board",
      elementCount: Math.min(500, live.length),
      selected: live.filter((element) => selectedSet.has(element.id)).slice(0, 12).map((element) => ({
        id: element.id,
        type: element.type,
        text: String(element.text || element.originalText || element.name || "").slice(0, 140),
        backgroundColor: element.backgroundColor,
        strokeColor: element.strokeColor,
        fontSize: element.fontSize,
        opacity: element.opacity,
        x: element.x,
        y: element.y,
        width: element.width,
        height: element.height
      })),
      overview: live.slice(0, 45).map((element) => ({
        type: element.type,
        text: String(element.text || element.originalText || element.name || element.customData?.name || "").slice(0, 120)
      })).filter((item) => item.text || item.type)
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
    const systemUtterance = systemUtteranceRef.current;
    if (systemUtterance) {
      systemUtterance.onend = null;
      systemUtterance.onerror = null;
      systemUtteranceRef.current = null;
      systemResolveRef.current?.(null);
      systemResolveRef.current = null;
      try { window.speechSynthesis?.cancel(); } catch { /* system speech is optional */ }
    }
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
    setState(sessionActiveRef.current ? "listening" : "idle");
  }

  async function loadKokoro() {
    return getRoomVoiceTTS((event) => {
      if (event?.engine === "tts" && event?.phase === "ready") setTtsState("ready");
    });
  }

  async function playSpeechChunk(blob, runId) {
    const objectUrl = URL.createObjectURL(blob);
    speechUrlRef.current = objectUrl;
    const audio = new Audio(objectUrl);
    speechAudioRef.current = audio;
    setStatusText("Speaking · you can interrupt me");
    await new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        if (speechResolveRef.current === finish) speechResolveRef.current = null;
        audio.onended = null;
        audio.onerror = null;
        audio.onpause = null;
        if (speechAudioRef.current === audio) speechAudioRef.current = null;
        if (speechUrlRef.current === objectUrl) speechUrlRef.current = null;
        URL.revokeObjectURL(objectUrl);
        resolve();
      };
      speechResolveRef.current = finish;
      audio.onended = finish;
      audio.onerror = finish;
      audio.onpause = finish;
      audio.play().catch(finish);
    });
    return runId === speechRunIdRef.current;
  }

  function speakSystemReply(text) {
    if (typeof window === "undefined" || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== "function") {
      return Promise.resolve(false);
    }
    stopSpeech();
    const runId = speechRunIdRef.current;
    return new Promise((resolve) => {
      const utterance = new window.SpeechSynthesisUtterance(String(text).slice(0, 900));
      utterance.lang = navigator.language || "en-US";
      utterance.rate = 1.04;
      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        utterance.onend = null;
        utterance.onerror = null;
        if (systemUtteranceRef.current === utterance) systemUtteranceRef.current = null;
        if (systemResolveRef.current === finish) systemResolveRef.current = null;
        if (runId === speechRunIdRef.current) {
          speakingRef.current = false;
          if (sessionActiveRef.current) {
            setState("listening");
            setStatusText("Listening · ask about ArcDraw or tell me what to create");
            void asrRef.current?.resetStream?.();
          } else {
            setState("idle");
            setStatusText("Ready when you are");
          }
        }
        resolve(result);
      };
      systemUtteranceRef.current = utterance;
      systemResolveRef.current = finish;
      speakingRef.current = true;
      setState("speaking");
      setStatusText("Speaking · you can interrupt me");
      utterance.onend = () => finish(true);
      utterance.onerror = () => finish(false);
      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        finish(false);
      }
    });
  }

  async function speakAssistantReply(text) {
    if (!speechEnabled || !text) return;
    // The operating system voice is a fast first-run fallback while Kokoro is
    // still warming. Once Kokoro is ready, all normal replies use local TTS.
    if (!getRoomVoiceRuntimeStatus().speechSynthesisReady) {
      const systemResult = await speakSystemReply(text);
      if (systemResult !== false) return;
    }
    await speakReply(text);
  }

  async function speakReply(text) {
    if (!speechEnabled || !text) return;
    const runId = speechRunIdRef.current + 1;
    speechRunIdRef.current = runId;
    speakingRef.current = true;
    setState("speaking");
    setStatusText("Preparing my reply");
    try {
      const engine = await loadKokoro();
      if (runId !== speechRunIdRef.current) return;
      const chunks = splitSpeechIntoChunks(text);
      let nextAudio = chunks.length ? engine.generate(chunks[0], { voice: "af_heart", speed: 1.04 }) : null;
      for (let index = 0; index < chunks.length; index += 1) {
        const rawAudio = await nextAudio;
        if (runId !== speechRunIdRef.current) return;
        nextAudio = index + 1 < chunks.length
          ? engine.generate(chunks[index + 1], { voice: "af_heart", speed: 1.04 })
          : null;
        const played = await playSpeechChunk(rawAudio.toBlob(), runId);
        if (!played) return;
      }
    } catch (cause) {
      if (runId === speechRunIdRef.current) {
        setError(`Local voice playback isn't available: ${cause.message || "model loading failed"}`);
      }
    } finally {
      if (runId === speechRunIdRef.current) {
        speechAudioRef.current = null;
        speakingRef.current = false;
        if (sessionActiveRef.current) {
          setState("listening");
          setStatusText("Listening · ask about ArcDraw or tell me what to create");
          try { await asrRef.current?.resetStream?.(); } catch { /* next stream chunk will recover */ }
        } else {
          setState("idle");
          setStatusText("Ready when you are");
        }
      }
    }
  }

  async function runVoiceRequest(command) {
    const transcript = String(command || "").trim();
    if (!transcript) return;
    if (!isAuthenticated) {
      onRequireAccount?.();
      return;
    }

    const conversation = messagesRef.current.slice(-8).map((message) => ({
      role: message.role === "user" ? "user" : "assistant",
      content: message.text.slice(0, 500)
    }));
    addMessage("user", transcript);
    setError("");
    setProgress(4);
    setState("thinking");
    const controller = new AbortController();
    generationControllerRef.current = controller;

    try {
      const quickReply = getInstantReply(transcript);
      if (quickReply) {
        addMessage("assistant", quickReply);
        setStatusText("Here for a chat");
        if (speechEnabled) await speakAssistantReply(quickReply);
        return;
      }

      if (!isCanvasChangeRequest(transcript)) {
        setStatusText("Thinking through your question");
        const reply = await askVoiceAssistant({
          message: transcript,
          roomContext,
          conversation,
          signal: controller.signal
        });
        addMessage("assistant", reply);
        setStatusText("Here's what I found");
        if (speechEnabled) await speakAssistantReply(reply);
        return;
      }

      if (readOnly) {
        const reply = "I can answer questions about ArcDraw and this Board, but I can't change the canvas while this room is view-only. Ask the owner for edit access and I'll take care of it.";
        addMessage("assistant", reply);
        setStatusText("This room is view-only");
        if (speechEnabled) await speakAssistantReply(reply);
        return;
      }
      if (transcript.length < 8) {
        const reply = "Tell me a little more about the change you'd like me to make.";
        addMessage("assistant", reply);
        setStatusText("Need a little more detail");
        if (speechEnabled) await speakAssistantReply(reply);
        return;
      }

      setStatusText("Handing the canvas change to the Design Agent");
      const response = await generateRoomDesign(transcript, roomContext, {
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
        ? `Done. I updated ${design.edits?.length || "your selected"} selected ${design.edits?.length === 1 ? "object" : "objects"}.`
        : `Done. I added ${design.title || "your design"} to the Board${Array.isArray(design.elements) ? ` with ${design.elements.length} editable objects` : ""}.`;
      addMessage("assistant", description, "success");
      setStatusText(description);
      if (speechEnabled) await speakAssistantReply(description);
    } catch (cause) {
      if (cause?.code !== "AGENT_CANCELLED" && cause?.name !== "AbortError") {
        const message = cause?.message || "ArcDraw couldn't finish that request.";
        setError(message);
        addMessage("assistant", message, "error");
        setStatusText("I couldn't complete that request");
        if (speechEnabled) await speakAssistantReply(message.slice(0, 180));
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
        setStatusText("Listening · ask about ArcDraw or tell me what to create");
      } else if (!speakingRef.current) {
        setState((current) => current === "thinking" ? "idle" : current);
        setStatusText("Ready when you are");
      }
    }
  };

  function enqueueRequest(text) {
    const command = String(text || "").trim();
    if (command.length < 2) return;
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
      if (text.length >= 2) {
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
    if (asrRef.current) {
      try { await asrRef.current.resetStream?.(); } catch { /* the singleton stays warm for the next session */ }
    }
    stopSpeech();
  };

  async function startSession() {
    if (sessionActiveRef.current || state === "loading") return;
    if (!isAuthenticated) {
      onRequireAccount?.();
      return;
    }
    const runId = ++sessionRunRef.current;
    setError("");
    setState("loading");
    setLoadStep(0);
    setTtsState("idle");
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
      setLoadStep(1);
      setStatusText("Loading local speech recognition · first run may take a moment");

      const asr = await getRoomVoiceASR((event) => {
        if (runId !== sessionRunRef.current) return;
        setLoadStep(event?.phase === "ready" ? 3 : event?.engine === "asr" ? 2 : 1);
        if (event?.phase === "ready") setStatusText("Speech recognition is ready");
        else if (event?.phase === "wasm" || event?.phase === "runtime") setStatusText("Preparing the local speech engine");
        else setStatusText("Preparing the speech model");
      });
      if (runId !== sessionRunRef.current) return;
      asrRef.current = asr;
      setLoadStep(3);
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
      setStatusText("Listening · ask about ArcDraw or tell me what to create");
      if (speechEnabled) {
        setTtsState("loading");
        loadKokoro().then(() => setTtsState("ready")).catch(() => setTtsState("error"));
      }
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
    if (command.length < 1) return;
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

  useEffect(() => {
    if (state !== "loading") { setElapsed(0); return undefined; }
    const started = Date.now();
    const id = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 500);
    return () => window.clearInterval(id);
  }, [state]);

  useEffect(() => {
    historyEndRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [messages, state]);

  useEffect(() => () => {
    sessionActiveRef.current = false;
    generationControllerRef.current?.abort();
    queueRef.current = [];
    stopSpeech();
    void captureCleanupRef.current?.();
  }, []);

  const isBusy = ["loading", "thinking"].includes(state);
  const active = sessionActiveRef.current;
  const stateLabel = state === "loading" ? "Preparing" : state === "listening" ? "Listening" : state === "thinking" ? "Thinking" : state === "speaking" ? "Speaking" : "Standby";
  const loadPercent = Math.round(((loadStep + 1) / LOAD_STEPS.length) * 100) - (state === "loading" && loadStep < 3 ? 12 : 0);
  const headline = state === "listening" ? "I'm listening" : state === "thinking" ? "Thinking with you" : state === "speaking" ? "ArcDraw is speaking" : state === "loading" ? "Getting voice ready" : "Talk to ArcDraw";
  const canSend = draft.trim().length > 0 && isAuthenticated;

  function onDraftKey(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (canSend) void submitDraft();
    }
  }

  const node = (
    <div className="ag-overlay" role="dialog" aria-modal="true" aria-label="Voice Agent">
      <div className="ag-sheet rv-sheet">
        <header className="ag-head">
          <span className="ag-mark"><AudioLines size={17} /></span>
          <h2>Voice Agent</h2>
          <span className={`rv-state rv-state-${state}`}><i />{stateLabel}</span>
          {!isAuthenticated && <button className="ag-signin" type="button" onClick={onRequireAccount}><LogIn size={14} /> Sign in</button>}
          <button className={`rv-speech-toggle ${speechEnabled ? "is-on" : ""} ${isAuthenticated ? "rv-push" : ""}`} type="button" onClick={() => { setSpeechEnabled((value) => !value); if (speechEnabled) stopSpeech(); }} aria-label={speechEnabled ? "Mute voice replies" : "Enable voice replies"}>
            {speechEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}<span>{speechEnabled ? "Voice replies on" : "Muted"}</span>
          </button>
          <button className="ag-close rv-close-btn" type="button" onClick={onClose} aria-label="Close Voice Agent"><X size={18} /></button>
        </header>

        <div className="ag-split">
          <section className={`ag-stage rv-stage rv-voice-${state}`} aria-label="Voice stage">
            <div className="rv-stage-inner">
              <div className="rv-orb-wrap">
                <span className="rv-ring rv-ring-1" /><span className="rv-ring rv-ring-2" /><span className="rv-ring rv-ring-3" />
                <button
                  className={`rv-mic ${active ? "is-on" : ""}`}
                  type="button"
                  onClick={state === "speaking" ? stopSpeech : (active ? stopSession : startSession)}
                  disabled={state === "loading" || !isAuthenticated}
                  aria-label={active ? "End voice session" : "Start voice session"}
                >
                  {isBusy ? <LoaderCircle size={44} className="rv-spin" /> : state === "speaking" ? <Volume2 size={44} /> : active ? <MicOff size={44} /> : <Mic size={44} />}
                </button>
              </div>
              <div className="rv-eq" aria-hidden="true">{Array.from({ length: 21 }).map((_, index) => <i key={index} style={{ animationDelay: `${(index % 7) * 0.09}s` }} />)}</div>
              <h3 className="rv-headline">{headline}</h3>
              <p className="rv-status">{statusText}</p>

              {state === "loading" && (
                <div className="rv-load" role="status" aria-live="polite">
                  <div className="rv-load-meta"><b>{Math.max(8, loadPercent)}%</b><span>{elapsed}s elapsed</span></div>
                  <div className="ag-bar-track"><span style={{ width: `${Math.max(8, loadPercent)}%` }} /></div>
                  <ol className="ag-steps">
                    {LOAD_STEPS.map((step, index) => {
                      const done = index < loadStep || loadStep === 3;
                      const current = index === loadStep && loadStep < 3;
                      return (
                        <li key={step.id} className={(done ? "is-done " : "") + (current ? "is-active" : "")}>
                          <i>{done ? <Check size={11} /> : current ? <LoaderCircle size={11} className="ag-rot" /> : null}</i>
                          <span>{step.label}{current && <small>{step.hint}</small>}</span>
                        </li>
                      );
                    })}
                  </ol>
                  <div className="rv-first"><Download size={15} /><p>First use downloads the local speech models. Your browser caches them for future Board visits; clearing browser storage may require another download.</p></div>
                </div>
              )}

              {state === "thinking" && <div className="rv-think"><div className="ag-bar-track"><span style={{ width: `${Math.max(6, progress)}%` }} /></div><small>{Math.round(progress)}%</small></div>}
              {state === "speaking" && <button className="rv-interrupt" type="button" onClick={stopSpeech}><Pause size={14} /> Interrupt</button>}
              {active && ttsState === "loading" && state !== "speaking" && <div className="rv-tts-note"><LoaderCircle size={13} className="rv-spin" /> Loading the reply voice in the background. You can already talk.</div>}
              {!isAuthenticated && <button className="ag-go rv-signin-big" type="button" onClick={onRequireAccount}><LogIn size={15} /> Sign in to use the Voice Agent</button>}
              {readOnly && <small className="rv-readonly">You can ask questions here. Canvas changes need edit access.</small>}
              {state === "idle" && isAuthenticated && <button className="ag-go rv-start" type="button" onClick={startSession}><Mic size={16} /> Start talking</button>}
            </div>
          </section>

          <section className="ag-prompt rv-chat" aria-label="Conversation">
            <div className="rv-chat-head"><span className="ag-label">Conversation</span><small>{messages.length ? `${messages.length} messages` : "Microphone audio stays on this device"}</small></div>
            <div className="rv-history" aria-live="polite">
              {messages.length === 0 ? (
                <div className="rv-empty">
                  <span className="rv-empty-icon"><Sparkles size={22} /></span>
                  <strong>Talk about anything in ArcDraw</strong>
                  <p>Ask questions about the app or this Board, or tell me what you want to create and change. I can do both.</p>
                  <div className="ag-ideas"><div>{VOICE_IDEAS.map((idea) => { const Icon = idea.icon; return <button type="button" key={idea.id} onClick={() => setDraft(idea.prompt)}><Icon size={15} /> {idea.label}</button>; })}</div></div>
                </div>
              ) : messages.map((message) => (
                <div key={message.id} className={`rv-message rv-message-${message.role} ${message.kind === "error" ? "is-error" : ""}`}>
                  <span className="rv-avatar">{message.role === "user" ? <User size={15} /> : <Sparkles size={15} />}</span>
                  <div><b>{message.role === "user" ? "You" : "ArcDraw"}</b><p>{message.text}</p></div>
                  {message.kind === "success" && <Check size={15} className="rv-ok" />}
                </div>
              ))}
              {state === "thinking" && <div className="rv-message rv-message-assistant"><span className="rv-avatar"><Sparkles size={15} /></span><div><b>ArcDraw</b><p className="rv-typing"><i /><i /><i /></p></div></div>}
              <div ref={historyEndRef} />
            </div>
            {queuedCount > 0 && <div className="rv-queue"><LoaderCircle size={13} className="rv-spin" /> {queuedCount} more {queuedCount === 1 ? "request" : "requests"} queued</div>}
            {error && <div className="ag-error" role="alert"><strong>Couldn't finish</strong><span>{error}</span></div>}
            <div className="ag-composer rv-composer">
              <textarea
                id="rv-transcript"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={onDraftKey}
                placeholder={active ? "Your words appear here as you speak" : "Ask about ArcDraw, this Board, or request a design"}
                rows={3}
                maxLength={1600}
                disabled={false}
              />
              <div className="ag-composer-foot">
                <span>{draft.length ? `${draft.length} / 1600` : "Live transcript"}</span>
                <button className="ag-go" type="button" onClick={submitDraft} disabled={!canSend}>Send <ArrowUp size={14} /></button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );

  return createPortal(node, document.body);
}
