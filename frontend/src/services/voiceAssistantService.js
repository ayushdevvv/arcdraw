import { API_BASE_URL, apiFetch } from "./apiClient.js";

function makeVoiceError(message, extra = {}) {
  return Object.assign(new Error(message || "ArcDraw is busy right now. Please try again in a moment."), extra);
}

function readSseBlock(block, callbacks, state) {
  let event = "message";
  const data = [];
  for (const line of block.split(/\r?\n/)) {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) data.push(line.slice(5).trim());
  }
  if (!data.length) return;
  let payload;
  try { payload = JSON.parse(data.join("\n")); } catch { return; }

  if (event === "delta" && typeof payload.text === "string") {
    state.reply += payload.text;
    try { callbacks.onDelta?.(payload.text); } catch { /* Presentation callbacks must not break the stream. */ }
  } else if (event === "done") {
    state.finalReply = String(payload.reply || "");
    state.done = true;
  } else if (event === "error") {
    throw makeVoiceError(payload.message || "ArcDraw is busy right now. Please try again in a moment.", {
      status: payload.status,
      code: payload.code || "VOICE_AGENT_FAILED"
    });
  }
}

export async function askVoiceAssistant({ message, roomContext, conversation = [], signal, onDelta }) {
  const streaming = typeof onDelta === "function";
  const response = await apiFetch(`${API_BASE_URL}/agent/voice`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", Accept: streaming ? "text/event-stream" : "application/json" },
    body: JSON.stringify({ message, roomContext, conversation, stream: streaming }),
    signal
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw makeVoiceError(payload.error?.message || "ArcDraw is busy right now. Please try again in a moment.", {
      status: response.status,
      code: payload.error?.code || "VOICE_ASSISTANT_FAILED"
    });
  }

  if (!streaming) {
    const payload = await response.json().catch(() => ({}));
    const reply = String(payload.data?.reply || payload.reply || "").trim();
    if (!reply) throw makeVoiceError("ArcDraw couldn't prepare a reply just now. Please try again.", { code: "VOICE_OUTPUT_EMPTY" });
    return reply;
  }

  if (!response.body?.getReader) throw makeVoiceError("Live replies aren't available right now. Please try again.", { code: "VOICE_STREAM_UNAVAILABLE" });
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const state = { reply: "", finalReply: "", done: false };
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() || "";
    for (const block of blocks) {
      readSseBlock(block, { onDelta }, state);
      if (state.done) break;
    }
    if (done || state.done) break;
  }
  if (buffer.trim() && !state.done) readSseBlock(buffer, { onDelta }, state);
  if (state.done) void reader.cancel().catch(() => {});
  const reply = String(state.finalReply || state.reply).trim();
  if (!reply) throw makeVoiceError("ArcDraw couldn't prepare a reply just now. Please try again.", { code: "VOICE_OUTPUT_EMPTY" });
  return reply;
}
