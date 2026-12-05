import { API_BASE_URL, apiFetch } from "./apiClient.js";

export async function askVoiceAssistant({ message, roomContext, conversation = [], signal }) {
  const response = await apiFetch(`${API_BASE_URL}/agent/voice`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ message, roomContext, conversation }),
    signal
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error?.message || "ArcDraw couldn't answer that just now.");
    error.status = response.status;
    error.code = payload.error?.code || "VOICE_ASSISTANT_FAILED";
    throw error;
  }
  const reply = String(payload.data?.reply || payload.reply || "").trim();
  if (!reply) throw new Error("ArcDraw returned an empty reply. Please try again.");
  return reply;
}
