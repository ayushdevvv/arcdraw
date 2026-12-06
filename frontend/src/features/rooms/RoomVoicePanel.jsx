import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowUp, AudioLines, Check, LayoutDashboard, LoaderCircle, LogIn, Mic,
  MicOff, Pause, Presentation, ShieldCheck, Smartphone, Sparkles, StickyNote, User,
  Volume2, VolumeX, X
} from "lucide-react";
import { generateRoomDesign, getFriendlyAgentError } from "../../services/agentService.js";
import { askVoiceAssistant } from "../../services/voiceAssistantService.js";
import {
  getRoomVoiceASR,
  setRoomVoiceTranscriptHandlers, startRoomVoiceListening, stopRoomVoiceListening
} from "../../services/roomVoiceRuntime.js";
import { planVoiceAppAction, isVoiceApproval, isVoiceCancellation } from "../../services/voiceActionPlanner.js";
import { createBoard } from "../../database/boardService.js";
import {
  archiveEcosystemProject, archiveEcosystemTask, archiveEcosystemTeam, createEcosystemChannel, createEcosystemMilestone,
  createEcosystemProject, createEcosystemProjectDocument, createEcosystemTask, createEcosystemTeam,
  createEcosystemWorkspace, getEcosystemOverview, getEcosystemWorkspaceTasks, inviteEcosystemMember, listEcosystemBoards,
  setEcosystemLocalMode, updateEcosystemProject, updateEcosystemTask, updateEcosystemWorkspace
} from "../../services/ecosystemService.js";
import { toast } from "../../components/toast/toastStore.js";
import "./room-agent.css";
import "./room-voice.css";

const LOAD_STEPS = [
  { id: "mic", label: "Microphone access", hint: "Allow microphone access when your browser asks" },
  { id: "engine", label: "Local speech engine", hint: "Preparing the streaming recognizer" },
  { id: "model", label: "Speech model", hint: "Cached after the first download" },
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
  if (/^(?:what|why|how|where|when|who|which|explain|tell me|help me understand|do you know|is there|does|can i|how do i|can you explain|could you explain)\b/.test(text)) return false;
  const appObjectRequest = /\b(?:new (?:board|room|project|workspace|team|task|channel)|workspaces?|projects?|teams?|tasks?|channels?|rooms?|folders?|share links?|api keys?)\b/.test(text);
  const visualObject = /\b(?:canvas|sticky notes?|shapes?|elements?|wireframes?|dashboards?|landing pages?|mobile apps?|websites?|diagrams?|posters?|presentations?|mockups?|logos?|icons?|charts?|layouts?|designs?|components?|cards?|frames?|buttons?|screens?|mind maps?)\b/.test(text);
  if (appObjectRequest && !visualObject) return false;
  const directAction = /^(?:(?:hey\s+)?arcdraw[,:]?\s+|please\s+|could you\s+|can you\s+|would you\s+|can we\s+|could we\s+|would we\s+|i want you to\s+|i'd like you to\s+|let's\s+|lets\s+)*(create|draw|design|build|generate|sketch|add|insert|place|put|move|resize|reposition|edit|change|update|remove|delete|erase|group|ungroup|align|connect|duplicate|copy|arrange|make|turn|convert|redesign|colour|color|rotate|flip|crop)\b/;
  if (directAction.test(text)) return true;
  if (/^(?:can|could|would) you (?:please )?(?:help me )?(?:create|draw|design|build|generate|make|add|change|move|resize|edit|remove|delete|redesign)\b/.test(text)) return true;
  if (/^(?:help me|i want|i need|i'd like|i would like)\b.*\b(?:create|draw|design|build|generate|make|add|insert|change|update|redesign)\b/.test(text)) return true;
  if (/^(?:i want|i need|i'd like|i would like|can we|could we|let's|lets|make me|draw me|create me)\b.*\b(?:dashboard|landing page|mobile app|website|wireframe|flowchart|diagram|poster|presentation|mockup|logo|icon|illustration|brand identity|design system)\b/.test(text)) return true;
  return /\b(?:make|change|update|move|resize|recolor|recolour|delete|remove|add|create|draw|design|build|align|group|ungroup)\b.*\b(?:selected|canvas|board|this card|this shape|this text|these objects|the layout|the design|the sidebar|the header|the background)\b/.test(text);
}

function getInstantReply(value) {
  const text = String(value || "").trim().toLowerCase().replace(/[.!?,]+$/g, "");
  if (/^(hello|hello there)( arcdraw)?$/.test(text)) return "Hey! I'm here. Ask me about ArcDraw, your workspace, or tell me what you'd like to create.";
  if (/^(hi|hey|hiya|hi there|hey there)( arcdraw)?$/.test(text)) return "Hey! Good to hear from you. What are we working on today?";
  if (/^good morning$/.test(text)) return "Good morning! I'm here. What are we working on today?";
  if (/^good afternoon$/.test(text)) return "Good afternoon! What would you like to work on?";
  if (/^good evening$/.test(text)) return "Good evening! Ready when you are.";
  if (/^(thanks|thank you|thx|ty)$/.test(text)) return "You're welcome. What should we work on next?";
  if (/^(good|great|okay|ok|awesome)$/.test(text)) return "Sounds good. What would you like to do next?";
  return "";
}

function friendlyVoiceError(error) {
  const status = Number(error?.status || error?.statusCode || 0);
  const code = String(error?.code || "");
  if (error?.name === "NotAllowedError" || error?.name === "PermissionDeniedError") return "Microphone access was blocked. Allow microphone access for ArcDraw and try again.";
  if (error?.name === "NotFoundError") return "No microphone was found on this device.";
  if (error?.name === "NotReadableError") return "The microphone is already being used by another application.";
  if (status === 401 || status === 403 || /AUTH_REQUIRED|UNAUTHORIZED/.test(code)) return "Your session needs to be refreshed. Please sign in again and retry.";
  return getFriendlyAgentError(error, "ArcDraw is busy right now. Please try again in a moment.");
}

function normalizeProjectMatch(projects, requestedName) {
  const candidates = Array.isArray(projects) ? projects : [];
  if (!requestedName) return candidates.length === 1 ? candidates[0] : null;
  const wanted = requestedName.toLowerCase().trim();
  const exact = candidates.filter((project) => String(project.name || "").toLowerCase().trim() === wanted);
  if (exact.length === 1) return exact[0];
  const partial = candidates.filter((project) => String(project.name || "").toLowerCase().includes(wanted));
  return partial.length === 1 ? partial[0] : null;
}

export default function RoomVoicePanel({
  room,
  elements = [],
  selectedElementIds = [],
  guestId,
  readOnly = false,
  isAuthenticated = false,
  onRequireAccount,
  onApplyDesign,
  onNavigate,
  onOpenSection,
  onClose
}) {
  const [state, setState] = useState("idle");
  const [statusText, setStatusText] = useState("Ready when you are");
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState([]);
  const [error, setError] = useState("");
  const [speechEnabled, setSpeechEnabled] = useState(true);
  const [progress, setProgress] = useState(0);
  const [loadStep, setLoadStep] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [pendingAction, setPendingAction] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);

  const historyEndRef = useRef(null);
  const asrRef = useRef(null);
  const sessionActiveRef = useRef(false);
  const listeningRef = useRef(false);
  const speakingRef = useRef(false);
  const busyRef = useRef(false);
  const actionBusyRef = useRef(false);
  const activeTurnRef = useRef(0);
  const queuedTranscriptRef = useRef("");
  const lastLineRef = useRef({ text: "", at: 0 });
  const partialTranscriptRef = useRef("");
  const partialCommitTimerRef = useRef(null);
  const streamSpeechRef = useRef(null);
  const generationControllerRef = useRef(null);
  const utteranceRef = useRef(null);
  const speechResolveRef = useRef(null);
  const messagesRef = useRef([]);
  const runVoiceRequestRef = useRef(null);

  const selectedSet = useMemo(() => new Set(selectedElementIds || []), [selectedElementIds]);

  useEffect(() => { setEcosystemLocalMode(!isAuthenticated); }, [isAuthenticated]);
  const roomContext = useMemo(() => {
    const live = (elements || []).filter((element) => !element.isDeleted);
    return {
      title: String(room?.title || "Untitled room").slice(0, 120),
      kind: room?.kind || "board",
      elementCount: Math.min(500, live.length),
      selected: live.filter((element) => selectedSet.has(element.id)).slice(0, 8).map((element) => ({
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
      overview: live.slice(0, 24).map((element) => ({
        type: element.type,
        text: String(element.text || element.originalText || element.name || element.customData?.name || "").slice(0, 120)
      })).filter((item) => item.text || item.type)
    };
  }, [room?.title, room?.kind, elements, selectedSet]);

  function addMessage(role, text, kind = "message") {
    const item = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, role, text, kind };
    messagesRef.current = [...messagesRef.current, item].slice(-12);
    setMessages(messagesRef.current);
    return item.id;
  }

  function clearPartialCommit() {
    if (partialCommitTimerRef.current !== null) {
      window.clearTimeout(partialCommitTimerRef.current);
      partialCommitTimerRef.current = null;
    }
  }

  function dispatchRecognizedLine(value) {
    const clean = String(value || "").trim();
    if (!clean) return;
    const normalized = clean.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
    const now = Date.now();
    // Moonshine may emit the stable partial first and its VAD-finalized line a
    // moment later. Treat those as one turn rather than double-submitting.
    if (lastLineRef.current.text === normalized && now - lastLineRef.current.at < 4200) return;
    lastLineRef.current = { text: normalized, at: now };
    setDraft("");
    partialTranscriptRef.current = "";
    void runVoiceRequestRef.current?.(clean, { interrupt: true });
  }

  function attachTranscriptHandlers() {
    setRoomVoiceTranscriptHandlers({
      onPartial: (text) => {
        if (!sessionActiveRef.current || speakingRef.current) return;
        const clean = String(text || "").trim();
        if (!clean) return;
        const normalized = clean.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
        if (lastLineRef.current.text === normalized && Date.now() - lastLineRef.current.at < 4200) return;
        const changed = clean !== partialTranscriptRef.current;
        partialTranscriptRef.current = clean;
        setDraft(clean);
        if (!changed && partialCommitTimerRef.current !== null) return;
        clearPartialCommit();
        // Do not wait for the slower VAD line-final callback if recognition has
        // already stabilized through a natural pause. The final callback is
        // deduplicated by dispatchRecognizedLine above.
        partialCommitTimerRef.current = window.setTimeout(() => {
          partialCommitTimerRef.current = null;
          if (!sessionActiveRef.current || speakingRef.current) return;
          const stable = partialTranscriptRef.current;
          if (stable && stable.trim().length >= 3) dispatchRecognizedLine(stable);
        }, 520);
      },
      onLine: (text) => {
        if (!sessionActiveRef.current || speakingRef.current) return;
        clearPartialCommit();
        dispatchRecognizedLine(text || partialTranscriptRef.current);
      },
      onError: (cause) => {
        if (!sessionActiveRef.current) return;
        const message = friendlyVoiceError(cause);
        setError(message);
        setStatusText("Voice recognition paused");
      }
    });
  }

  async function pauseListening() {
    clearPartialCommit();
    if (!listeningRef.current || !asrRef.current) return;
    listeningRef.current = false;
    // Moonshine flushes an active speech segment on stop(). Detach callbacks first
    // so the final assistant-audio segment cannot be mistaken for a new command.
    setRoomVoiceTranscriptHandlers();
    try { await stopRoomVoiceListening(); } catch (cause) { console.warn("[ArcDraw Voice] Could not pause microphone cleanly:", cause?.message || cause); }
  }

  async function resumeListening() {
    if (!sessionActiveRef.current || !asrRef.current || listeningRef.current || speakingRef.current || busyRef.current || actionBusyRef.current) return;
    try {
      attachTranscriptHandlers();
      await startRoomVoiceListening();
      if (!sessionActiveRef.current) return;
      listeningRef.current = true;
      setState("listening");
      setStatusText("Listening · ask about ArcDraw or tell me what to do");
    } catch (cause) {
      setState("idle");
      setStatusText("Voice session paused");
      setError(friendlyVoiceError(cause));
    }
  }

  function stopSpeech() {
    const activeStream = streamSpeechRef.current;
    streamSpeechRef.current = null;
    activeStream?.cancel?.();
    speakingRef.current = false;
    const activeUtterance = utteranceRef.current;
    if (activeUtterance) {
      activeUtterance.onend = null;
      activeUtterance.onerror = null;
      utteranceRef.current = null;
    }
    try { window.speechSynthesis?.cancel(); } catch { /* System speech is optional. */ }
    speechResolveRef.current?.(false);
    speechResolveRef.current = null;
    if (sessionActiveRef.current) {
      setState("listening");
      setStatusText("Listening · ask about ArcDraw or tell me what to do");
      void resumeListening();
    } else {
      setState("idle");
      setStatusText("Ready when you are");
    }
  }

  async function speakAssistantReply(text) {
    if (!speechEnabled || !text || typeof window === "undefined" || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== "function") return false;
    await pauseListening();
    try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
    const utterance = new window.SpeechSynthesisUtterance(String(text).replace(/```[\s\S]*?```/g, "Code is available in the conversation.").slice(0, 700));
    const language = navigator.language || "en-US";
    utterance.lang = language;
    utterance.rate = 1.04;
    utterance.pitch = 1;
    const voices = window.speechSynthesis.getVoices?.() || [];
    const preferred = voices.find((voice) => voice.lang?.toLowerCase() === language.toLowerCase())
      || voices.find((voice) => voice.lang?.toLowerCase().startsWith("en") && /natural|google|microsoft/i.test(voice.name))
      || voices.find((voice) => voice.lang?.toLowerCase().startsWith("en"));
    if (preferred) utterance.voice = preferred;

    speakingRef.current = true;
    setState("speaking");
    setStatusText("Speaking");
    return new Promise((resolve) => {
      let finished = false;
      const finish = (result) => {
        if (finished) return;
        finished = true;
        utterance.onend = null;
        utterance.onerror = null;
        if (utteranceRef.current === utterance) utteranceRef.current = null;
        if (speechResolveRef.current === finish) speechResolveRef.current = null;
        speakingRef.current = false;
        resolve(result);
      };
      utterance.onend = () => finish(true);
      utterance.onerror = () => finish(false);
      utteranceRef.current = utterance;
      speechResolveRef.current = finish;
      try { window.speechSynthesis.speak(utterance); } catch { finish(false); }
    });
  }

  async function respond(text, kind = "message") {
    addMessage("assistant", text, kind);
    setStatusText(text.length > 74 ? `${text.slice(0, 72)}…` : text);
    if (speechEnabled) await speakAssistantReply(text);
  }


  function updateMessage(messageId, text, kind) {
    messagesRef.current = messagesRef.current.map((item) => item.id === messageId
      ? { ...item, text, ...(kind ? { kind } : {}) }
      : item);
    setMessages(messagesRef.current);
  }

  function createStreamingAssistantMessage() {
    const messageId = addMessage("assistant", "", "streaming");
    let fullText = "";
    let buffer = "";
    let queue = [];
    let pumping = false;
    let finished = false;
    let cancelled = false;
    let resolveDone;
    const donePromise = new Promise((resolve) => { resolveDone = resolve; });

    function speakOne(text) {
      return new Promise((resolve) => {
        if (!speechEnabled || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== "function") {
          resolve();
          return;
        }
        const utterance = new window.SpeechSynthesisUtterance(text);
        const language = navigator.language || "en-US";
        utterance.lang = language;
        utterance.rate = 1.04;
        utterance.pitch = 1;
        const voices = window.speechSynthesis.getVoices?.() || [];
        const preferred = voices.find((voice) => voice.lang?.toLowerCase() === language.toLowerCase())
          || voices.find((voice) => voice.lang?.toLowerCase().startsWith("en") && /natural|google|microsoft/i.test(voice.name))
          || voices.find((voice) => voice.lang?.toLowerCase().startsWith("en"));
        if (preferred) utterance.voice = preferred;
        const settle = () => {
          utterance.onend = null;
          utterance.onerror = null;
          if (utteranceRef.current === utterance) utteranceRef.current = null;
          resolve();
        };
        utterance.onend = settle;
        utterance.onerror = settle;
        utteranceRef.current = utterance;
        try { window.speechSynthesis.speak(utterance); } catch { settle(); }
      });
    }

    async function pump() {
      if (pumping || cancelled) return;
      pumping = true;
      if (queue.length && speechEnabled && !speakingRef.current) {
        speakingRef.current = true;
        setState("speaking");
        setStatusText("Speaking");
        await pauseListening();
      }
      while (queue.length && !cancelled) {
        const chunk = queue.shift();
        await speakOne(chunk);
      }
      pumping = false;
      if (finished && !queue.length) {
        speakingRef.current = false;
        updateMessage(messageId, fullText.trim(), "message");
        if (streamSpeechRef.current === api) streamSpeechRef.current = null;
        resolveDone();
      } else if (queue.length && !cancelled) {
        void pump();
      }
    }

    function queueCompleteSentences() {
      let boundary = /[.!?](?:["'”’)]*)?(?=\s|$)/.exec(buffer);
      while (boundary) {
        const end = boundary.index + boundary[0].length;
        const sentence = buffer.slice(0, end).trim();
        buffer = buffer.slice(end).replace(/^\s+/, "");
        if (sentence) queue.push(sentence);
        boundary = /[.!?](?:["'”’)]*)?(?=\s|$)/.exec(buffer);
      }
      // If the model is producing a longer first sentence, speak a natural
      // clause as soon as it is useful rather than waiting for 180 characters.
      if (buffer.length >= 62) {
        const punctuation = [...buffer.matchAll(/[,;:](?=\s)/g)].map((item) => item.index)
          .filter((index) => index >= 30 && index <= 62).pop();
        const splitAt = punctuation !== undefined ? punctuation + 1 : buffer.lastIndexOf(" ", 62);
        if (splitAt >= 30) {
          const sentence = buffer.slice(0, splitAt).trim();
          buffer = buffer.slice(splitAt).replace(/^\s+/, "");
          if (sentence) queue.push(sentence);
        }
      }
    }

    const api = {
      push(delta) {
        if (cancelled || !delta) return;
        fullText += delta;
        buffer += delta;
        updateMessage(messageId, fullText, "streaming");
        queueCompleteSentences();
        if (queue.length) void pump();
      },
      async finish(finalText) {
        if (cancelled) return;
        if (finalText && finalText.length > fullText.length) {
          const remainder = finalText.slice(fullText.length);
          fullText = finalText;
          buffer += remainder;
          updateMessage(messageId, fullText, "streaming");
        }
        if (buffer.trim()) queue.push(buffer.trim());
        buffer = "";
        finished = true;
        if (!speechEnabled || !window.speechSynthesis) queue = [];
        void pump();
        return donePromise;
      },
      cancel() {
        if (cancelled) return;
        cancelled = true;
        queue = [];
        try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
        speakingRef.current = false;
        resolveDone();
      },
      get text() { return fullText; }
    };
    streamSpeechRef.current = api;
    return api;
  }

  async function prepareAppAction(action) {
    if (!action || action.clarification) return action;

    if (action.type === "open-board") {
      const boards = await listEcosystemBoards();
      const wanted = String(action.payload?.name || "").toLowerCase().trim();
      const matches = (boards || []).filter((board) => String(board.title || "").toLowerCase().trim() === wanted
        || String(board.title || "").toLowerCase().includes(wanted));
      if (matches.length !== 1) return { clarification: matches.length > 1
        ? "I found more than one Board with a similar name. Please say the exact Board title."
        : `I couldn't find a Board named “${action.payload.name}”.` };
      action.payload.boardId = matches[0].id;
      action.payload.name = matches[0].title;
      action.description = `I'll open the Board “${matches[0].title}”.`;
      action.title = `Open “${matches[0].title}”?`;
    }

    if (["create-task", "create-milestone", "create-document", "archive-project", "update-project-status"].includes(action.type)) {
      const overview = await getEcosystemOverview();
      const project = normalizeProjectMatch(overview?.projects, action.payload?.projectName || action.payload?.name);
      if (!project) {
        const names = (overview?.projects || []).map((item) => item.name).filter(Boolean);
        if (!names.length) return { clarification: "There isn't a project yet. Create a project first, then I can add items to it." };
        return { clarification: action.payload?.projectName || action.payload?.name
          ? `I couldn't find that project. Your projects are ${names.join(", ")}. Which one did you mean?`
          : `Which project should I use? Your projects are ${names.join(", ")}.` };
      }
      action.payload.projectId = project.id;
      action.payload.projectName = project.name;
      if (action.type === "archive-project") action.description = `I'll archive “${project.name}”. A workspace owner can restore it later.`;
      if (action.type === "create-task") action.description = `I'll add the task “${action.payload.title}” to “${project.name}”.`;
      if (action.type === "create-milestone") action.description = `I'll add the milestone “${action.payload.title}” to “${project.name}”.`;
      if (action.type === "create-document") action.description = `I'll create the document “${action.payload.title}” in “${project.name}”.`;
      if (action.type === "archive-project") action.title = `Archive project “${project.name}”?`;
      if (action.type === "update-project-status") {
        action.payload.projectId = project.id;
        action.payload.projectName = project.name;
        action.description = `I'll update “${project.name}” to ${String(action.payload.status).replace("_", " ")}.`;
        action.title = `Change “${project.name}” to ${String(action.payload.status).replace("_", " ")}?`;
      }
    }

    if (["complete-task", "archive-task", "update-task-status"].includes(action.type)) {
      const tasks = await getEcosystemWorkspaceTasks();
      const requested = String(action.payload?.title || "").toLowerCase().trim();
      const projectName = String(action.payload?.projectName || "").toLowerCase().trim();
      const matches = (tasks || []).filter((task) => {
        const titleMatch = String(task.title || "").toLowerCase().trim() === requested
          || String(task.title || "").toLowerCase().includes(requested);
        const projectMatch = !projectName || String(task.projectName || "").toLowerCase().trim() === projectName;
        return titleMatch && projectMatch;
      });
      if (matches.length !== 1) {
        if (matches.length > 1) return { clarification: "I found more than one matching task. Tell me the project name so I choose the right one." };
        return { clarification: `I couldn't find a task named “${action.payload.title}”. Check its name and try again.` };
      }
      const task = matches[0];
      action.payload.taskId = task.id;
      action.payload.projectId = task.projectId;
      action.payload.projectName = task.projectName;
      action.payload.title = task.title;
      action.description = action.type === "complete-task"
        ? `I'll mark “${task.title}” as done in “${task.projectName}”.`
        : action.type === "archive-task"
          ? `I'll archive “${task.title}” from “${task.projectName}”.`
          : `I'll update “${task.title}” to ${String(action.payload.status).replace("_", " ")} in “${task.projectName}”.`;
    }

    if (action.type === "archive-team") {
      const overview = await getEcosystemOverview();
      const requested = String(action.payload?.name || "").toLowerCase().trim();
      const matches = (overview?.teams || []).filter((team) => String(team.name || "").toLowerCase().trim() === requested
        || String(team.name || "").toLowerCase().includes(requested));
      if (matches.length !== 1) return { clarification: matches.length > 1
        ? "I found multiple teams with similar names. Please say the exact team name."
        : `I couldn't find a team named “${action.payload.name}”.` };
      action.payload.teamId = matches[0].id;
      action.payload.name = matches[0].name;
      action.description = `I'll archive the team “${matches[0].name}”.`;
    }

    return action;
  }

  async function executeAppAction(action) {
    const payload = action.payload || {};
    switch (action.type) {
      case "open-board": {
        toast.success(`Opening Board “${payload.name}”.`);
        onNavigate?.(`/room/${encodeURIComponent(payload.boardId)}`);
        return { navigated: true };
      }
      case "rename-workspace": {
        await updateEcosystemWorkspace({ name: payload.name });
        toast.success(`Workspace renamed to “${payload.name}”.`);
        onNavigate?.("/project");
        return { navigated: true };
      }
      case "invite-member": {
        await inviteEcosystemMember({ email: payload.email, role: payload.role || "member" });
        toast.success(`Invitation sent to ${payload.email}.`);
        return { navigated: false };
      }
      case "navigate": {
        toast.success(`Opening ${payload.label || "that section"}.`);
        setPendingAction(null);
        onNavigate?.(payload.route);
        return { navigated: true };
      }
      case "open-room-section": {
        onOpenSection?.(payload.section);
        toast.success(`Opening ${payload.label || "that section"}.`);
        return { navigated: true };
      }
      case "create-workspace": {
        const created = await createEcosystemWorkspace({ name: payload.name, description: "Created with ArcDraw Voice Agent." });
        toast.success(`Workspace “${created.name || payload.name}” created.`);
        onNavigate?.("/project");
        return { navigated: true };
      }
      case "create-project": {
        const created = await createEcosystemProject({ name: payload.name, description: "Created with ArcDraw Voice Agent.", priority: "medium", status: "planned" });
        toast.success(`Project “${created.name || payload.name}” created.`);
        onNavigate?.("/project");
        return { navigated: true };
      }
      case "update-project-status": {
        const updated = await updateEcosystemProject(payload.projectId, { status: payload.status });
        toast.success(`Project “${updated.name || payload.projectName}” updated.`);
        onNavigate?.("/project");
        return { navigated: true };
      }
      case "update-task-status": {
        const updated = await updateEcosystemTask(payload.taskId, { status: payload.status });
        toast.success(`Task “${updated.title || payload.title}” updated.`);
        onNavigate?.("/project/tasks");
        return { navigated: true };
      }
      case "create-board": {
        if (!guestId) throw new Error("Your local workspace is not ready. Refresh ArcDraw and try again.");
        const created = await createBoard(guestId, payload.name, { kind: payload.kind === "notes" ? "notes" : "board" });
        toast.success(`${payload.kind === "notes" ? "Notes room" : "Board"} “${created.title}” created.`);
        onNavigate?.(`/room/${encodeURIComponent(created.id)}`);
        return { navigated: true };
      }
      case "create-task": {
        const created = await createEcosystemTask(payload.projectId, { title: payload.title, priority: "medium", status: "todo" });
        toast.success(`Task “${created.title || payload.title}” added to ${payload.projectName}.`);
        onNavigate?.("/project");
        return { navigated: true };
      }
      case "create-milestone": {
        const created = await createEcosystemMilestone(payload.projectId, { title: payload.title });
        toast.success(`Milestone “${created.title || payload.title}” added to ${payload.projectName}.`);
        onNavigate?.("/project");
        return { navigated: true };
      }
      case "create-document": {
        const created = await createEcosystemProjectDocument(payload.projectId, { title: payload.title, content: "" });
        toast.success(`Document “${created.title || payload.title}” created.`);
        onNavigate?.("/project");
        return { navigated: true };
      }
      case "complete-task": {
        const updated = await updateEcosystemTask(payload.taskId, { status: "done" });
        toast.success(`Task “${updated.title || payload.title}” marked complete.`);
        onNavigate?.("/project");
        return { navigated: true };
      }
      case "archive-task": {
        await archiveEcosystemTask(payload.taskId);
        toast.success(`Task “${payload.title}” archived.`);
        onNavigate?.("/project");
        return { navigated: true };
      }
      case "create-team": {
        const created = await createEcosystemTeam({ name: payload.name, description: "Created with ArcDraw Voice Agent.", color: "#343434", memberIds: [] });
        toast.success(`Team “${created.name || payload.name}” created.`);
        onNavigate?.("/project");
        return { navigated: true };
      }
      case "create-channel": {
        const created = await createEcosystemChannel({ name: payload.name, type: payload.channelType || "public", memberIds: [] });
        toast.success(`Channel “${created.name || payload.name}” created.`);
        onNavigate?.("/project");
        return { navigated: true };
      }
      case "archive-project": {
        await archiveEcosystemProject(payload.projectId);
        toast.success(`Project “${payload.projectName}” archived.`);
        onNavigate?.("/project");
        return { navigated: true };
      }
      case "archive-team": {
        await archiveEcosystemTeam(payload.teamId);
        toast.success(`Team “${payload.name}” archived.`);
        onNavigate?.("/project");
        return { navigated: true };
      }
      default:
        throw new Error("I don't have that action available yet. I can still guide you through it.");
    }
  }

  async function approvePendingAction() {
    if (!pendingAction || actionBusy) return;
    actionBusyRef.current = true;
    setActionBusy(true);
    await pauseListening();
    setPendingAction(null);
    setState("thinking");
    setStatusText("Applying your approved action");
    try {
      if (pendingAction.type === "apply-design") {
        const applied = onApplyDesign?.(pendingAction.design);
        if (applied === false) throw new Error("This Board is no longer editable. Check your access and try again.");
        const confirmation = pendingAction.successText || "Done. Your approved design is now on this Board.";
        toast.success("Design added to the Board.");
        await respond(confirmation, "success");
      } else {
        const result = await executeAppAction(pendingAction);
        if (!result?.navigated) addMessage("assistant", "Done. Your approved action has been completed.", "success");
      }
    } catch (cause) {
      const message = friendlyVoiceError(cause);
      setError(message);
      addMessage("assistant", message, "error");
      toast.error(message);
      if (speechEnabled) await speakAssistantReply(message);
    } finally {
      actionBusyRef.current = false;
      setActionBusy(false);
      if (sessionActiveRef.current) {
        const queued = queuedTranscriptRef.current;
        queuedTranscriptRef.current = "";
        if (queued) void runVoiceRequestRef.current?.(queued, { interrupt: true });
        else await resumeListening();
      } else setState("idle");
    }
  }

  async function cancelPendingAction() {
    if (!pendingAction) return;
    setPendingAction(null);
    addMessage("assistant", "No problem. I haven't made that change.");
    if (speechEnabled) await speakAssistantReply("No problem. I haven't made that change.");
    if (sessionActiveRef.current) await resumeListening();
  }

  async function runVoiceRequest(command, options = {}) {
    const transcript = String(command || "").trim();
    if (!transcript) return;
    if (actionBusyRef.current) {
      queuedTranscriptRef.current = transcript;
      toast.info("I'll take that next, once this approved change is finished.");
      return;
    }
    if (busyRef.current) {
      if (!options.interrupt) {
        queuedTranscriptRef.current = transcript;
        toast.info("I'll take that next.");
        return;
      }
      generationControllerRef.current?.abort();
      stopSpeech();
    }
    const turnId = ++activeTurnRef.current;
    busyRef.current = true;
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
      if (pendingAction) {
        if (isVoiceApproval(transcript)) {
          busyRef.current = false;
          generationControllerRef.current = null;
          await approvePendingAction();
          return;
        }
        if (isVoiceCancellation(transcript)) {
          busyRef.current = false;
          generationControllerRef.current = null;
          await cancelPendingAction();
          return;
        }
        await respond("I still have an action waiting for your approval. Say approve to continue or cancel to leave it unchanged.");
        return;
      }

      const quickReply = getInstantReply(transcript);
      if (quickReply) {
        await respond(quickReply);
        return;
      }

      let appAction = planVoiceAppAction(transcript);
      if (appAction) {
        appAction = await prepareAppAction(appAction);
        if (controller.signal.aborted || turnId !== activeTurnRef.current) return;
        if (appAction.clarification) {
          await respond(appAction.clarification);
          return;
        }
        setPendingAction(appAction);
        const confirmation = `${appAction.description} Should I go ahead?`;
        await respond(confirmation);
        return;
      }

      if (!isCanvasChangeRequest(transcript)) {
        if (!isAuthenticated) {
          onRequireAccount?.();
          await respond("Sign in to use ArcDraw's full conversational AI. You can still navigate the app and manage your local workspace by voice.");
          return;
        }
        setStatusText("Thinking through your question");
        let streamedAssistant = null;
        const reply = await askVoiceAssistant({
          message: transcript,
          roomContext,
          conversation,
          signal: controller.signal,
          onDelta: (delta) => {
            if (!streamedAssistant) streamedAssistant = createStreamingAssistantMessage();
            streamedAssistant.push(delta);
          }
        });
        if (streamedAssistant) await streamedAssistant.finish(reply);
        else await respond(reply);
        return;
      }

      if (!isAuthenticated) {
        onRequireAccount?.();
        await respond("Sign in to use the Design Agent. Your local workspace actions are still available without signing in.");
        return;
      }
      if (readOnly) {
        await respond("I can answer questions about ArcDraw and this Board, but I can't change the canvas while this room is view-only. Ask the owner for edit access and I'll take care of it.");
        return;
      }
      if (transcript.length < 8) {
        await respond("Tell me a little more about the change you'd like me to make.");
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
      if (controller.signal.aborted || turnId !== activeTurnRef.current) return;
      const design = response?.design;
      if (!design) throw new Error("The Design Agent didn't return a design. Please try a more specific request.");
      const successText = design.mode === "update-selection"
        ? `Done. I updated ${design.edits?.length || "your selected"} selected ${design.edits?.length === 1 ? "object" : "objects"}.`
        : `Done. I added ${design.title || "your design"} to the Board${Array.isArray(design.elements) ? ` with ${design.elements.length} editable objects` : ""}.`;
      const approval = {
        type: "apply-design",
        title: `Apply ${design.title || "this design"} to the Board?`,
        description: design.mode === "update-selection"
          ? `I'll update ${design.edits?.length || "the selected"} selected object(s). Nothing changes until you approve.`
          : `I've prepared ${design.title || "your design"} with ${design.elements?.length || 0} editable objects. Nothing changes until you approve.`,
        design,
        successText
      };
      setPendingAction(approval);
      await respond(`${approval.description} Should I apply it?`);
    } catch (cause) {
      if (streamSpeechRef.current) {
        streamSpeechRef.current.cancel?.();
        streamSpeechRef.current = null;
      }
      if (turnId === activeTurnRef.current && cause?.code !== "AGENT_CANCELLED" && cause?.name !== "AbortError") {
        const message = friendlyVoiceError(cause);
        setError(message);
        addMessage("assistant", message, "error");
        setStatusText("Please try again");
        toast.error(message);
        if (speechEnabled) await speakAssistantReply(message);
      }
    } finally {
      if (turnId !== activeTurnRef.current) return;
      if (generationControllerRef.current === controller) generationControllerRef.current = null;
      setProgress(0);
      busyRef.current = false;
      if (sessionActiveRef.current && !speakingRef.current) {
        const queued = queuedTranscriptRef.current;
        queuedTranscriptRef.current = "";
        if (queued) void runVoiceRequestRef.current?.(queued, { interrupt: true });
        else await resumeListening();
      } else if (!sessionActiveRef.current && !speakingRef.current) {
        setState("idle");
        setStatusText("Ready when you are");
      }
    }
  }

  runVoiceRequestRef.current = runVoiceRequest;

  async function startSession() {
    if (sessionActiveRef.current || state === "loading") return;
    setError("");
    setState("loading");
    setLoadStep(0);
    setStatusText("Preparing local voice recognition");
    try {
      const readyMic = await getRoomVoiceASR((event) => {
        if (event?.engine !== "asr") return;
        if (event.phase === "runtime") setLoadStep(1);
        if (event.phase === "model") {
          setLoadStep(2);
          if (Number.isFinite(Number(event.progress))) setProgress(Number(event.progress));
          setStatusText(event.file ? `Loading ${event.file}` : "Preparing the local speech model");
        }
        if (event.phase === "ready") setLoadStep(3);
      });
      asrRef.current = readyMic;
      sessionActiveRef.current = true;
      attachTranscriptHandlers();
      await startRoomVoiceListening();
      if (!sessionActiveRef.current) return;
      listeningRef.current = true;
      setState("listening");
      setStatusText("Listening · ask about ArcDraw or tell me what to do");
      setProgress(0);
    } catch (cause) {
      sessionActiveRef.current = false;
      listeningRef.current = false;
      setRoomVoiceTranscriptHandlers();
      setState("idle");
      setStatusText("Voice mode is ready when the microphone is available");
      const message = friendlyVoiceError(cause);
      setError(message);
      toast.error(message);
    }
  }

  async function stopSession() {
    activeTurnRef.current += 1;
    generationControllerRef.current?.abort();
    generationControllerRef.current = null;
    busyRef.current = false;
    queuedTranscriptRef.current = "";
    clearPartialCommit();
    partialTranscriptRef.current = "";
    sessionActiveRef.current = false;
    listeningRef.current = false;
    try { await stopRoomVoiceListening({ clearHandlers: true }); } catch { /* the engine remains cached */ }
    stopSpeech();
    setState("idle");
    setStatusText("Voice session ended");
  }

  async function submitDraft() {
    const command = draft.trim();
    if (!command) return;
    setDraft("");
    await runVoiceRequest(command);
  }

  useEffect(() => {
    function onKey(event) { if (event.key === "Escape") onClose?.(); }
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
  }, [messages, state, pendingAction]);

  useEffect(() => () => {
    activeTurnRef.current += 1;
    sessionActiveRef.current = false;
    listeningRef.current = false;
    busyRef.current = false;
    actionBusyRef.current = false;
    if (partialCommitTimerRef.current !== null) window.clearTimeout(partialCommitTimerRef.current);
    generationControllerRef.current?.abort();
    setRoomVoiceTranscriptHandlers();
    try { void stopRoomVoiceListening(); } catch { /* The browser may already be closing. */ }
    try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
  }, []);

  const isBusy = ["loading", "thinking"].includes(state);
  const active = sessionActiveRef.current;
  const stateLabel = state === "loading" ? "Preparing" : state === "listening" ? "Listening" : state === "thinking" ? "Thinking" : state === "speaking" ? "Speaking" : "Standby";
  const loadPercent = Math.max(8, Math.min(100, Math.round(progress || (loadStep + 1) * 22)));
  const headline = state === "listening" ? "I'm listening" : state === "thinking" ? "Thinking with you" : state === "speaking" ? "ArcDraw is speaking" : state === "loading" ? "Getting voice ready" : "Talk to ArcDraw";
  const canSend = draft.trim().length > 0 && !actionBusy;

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
                  disabled={state === "loading"}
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
                  <div className="rv-load-meta"><b>{loadPercent}%</b><span>{elapsed}s elapsed</span></div>
                  <div className="ag-bar-track"><span style={{ width: `${loadPercent}%` }} /></div>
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
                  <div className="rv-first"><ShieldCheck size={15} /><p>Speech is processed on this device. The small model is cached by your browser after its first download and reused on future Board visits.</p></div>
                </div>
              )}

              {state === "thinking" && <div className="rv-think"><div className="ag-bar-track"><span style={{ width: `${Math.max(6, progress)}%` }} /></div><small>{Math.round(progress)}%</small></div>}
              {state === "speaking" && <button className="rv-interrupt" type="button" onClick={stopSpeech}><Pause size={14} /> Interrupt</button>}
              {!isAuthenticated && <small className="rv-readonly">Local voice actions work without an account. Sign in for AI answers and generated designs.</small>}
              {readOnly && <small className="rv-readonly">You can ask questions here. Canvas changes need edit access.</small>}
              {state === "idle" && <button className="ag-go rv-start" type="button" onClick={startSession}><Mic size={16} /> Start talking</button>}
            </div>
          </section>

          <section className="ag-prompt rv-chat" aria-label="Conversation">
            <div className="rv-chat-head"><span className="ag-label">Conversation</span><small>{messages.length ? `${messages.length} messages` : "Microphone audio stays on this device"}</small></div>
            <div className="rv-history" aria-live="polite">
              {messages.length === 0 ? (
                <div className="rv-empty">
                  <span className="rv-empty-icon"><Sparkles size={22} /></span>
                  <strong>Talk about anything in ArcDraw</strong>
                  <p>Ask about the app, open a section, manage projects, or ask me to design something. I'll ask before making changes.</p>
                  <div className="ag-ideas"><div>{VOICE_IDEAS.map((idea) => { const Icon = idea.icon; return <button type="button" key={idea.id} onClick={() => setDraft(idea.prompt)}><Icon size={15} /> {idea.label}</button>; })}</div></div>
                </div>
              ) : messages.map((message) => (
                <div key={message.id} className={`rv-message rv-message-${message.role} ${message.kind === "error" ? "is-error" : ""}`}>
                  <span className="rv-avatar">{message.role === "user" ? <User size={15} /> : <Sparkles size={15} />}</span>
                  <div><b>{message.role === "user" ? "You" : "ArcDraw"}</b><p>{message.text}</p></div>
                  {message.kind === "success" && <Check size={14} className="rv-ok" />}
                </div>
              ))}
              {pendingAction && (
                <div className="rv-action-card" role="group" aria-label="Action approval">
                  <div className="rv-action-card-head"><span><ShieldCheck size={15} /> Approval required</span><small>Nothing changes until you approve</small></div>
                  <strong>{pendingAction.title}</strong>
                  <p>{pendingAction.description}</p>
                  <div className="rv-action-card-buttons">
                    <button type="button" className="ag-go" disabled={actionBusy} onClick={() => void approvePendingAction()}>{actionBusy ? <LoaderCircle size={14} className="rv-spin" /> : <Check size={14} />} Approve</button>
                    <button type="button" className="rv-action-cancel" disabled={actionBusy} onClick={() => void cancelPendingAction()}>Cancel</button>
                  </div>
                </div>
              )}
              {state === "thinking" && messages[messages.length - 1]?.kind !== "streaming" && <div className="rv-message rv-message-assistant"><span className="rv-avatar"><Sparkles size={15} /></span><div><b>ArcDraw</b><p className="rv-typing"><i /><i /><i /></p></div></div>}
              <div ref={historyEndRef} />
            </div>
            {error && <div className="ag-error" role="alert"><strong>Try again</strong><span>{error}</span></div>}
            <div className="ag-composer rv-composer">
              <textarea
                id="rv-transcript"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={onDraftKey}
                placeholder={active ? "Your words appear here as you speak" : "Ask about ArcDraw, open a section, or request a design"}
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
