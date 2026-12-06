import { z } from "zod";
import { ApiError } from "../utils/ApiError.js";
import { generateRoomDesign, replyToVoiceMessage } from "../agent/agent.service.js";

const requestSchema = z.object({
  prompt: z.string().trim().min(8).max(2000),
  roomContext: z.object({
    title: z.string().max(120).optional(),
    kind: z.enum(["board", "notes"]).optional(),
    elementCount: z.number().int().min(0).max(500).optional(),
    selected: z.array(z.object({
      id: z.string().max(100),
      type: z.string().max(30).optional(),
      text: z.string().max(140).optional(),
      backgroundColor: z.string().max(20).optional(),
      strokeColor: z.string().max(20).optional(),
      fontSize: z.number().optional(),
      opacity: z.number().optional(),
      x: z.number().optional(), y: z.number().optional(),
      width: z.number().optional(), height: z.number().optional()
    })).max(12).optional()
  }).optional().default({})
});

function writeEvent(res, event, data) {
  if (res.destroyed || res.writableEnded) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function generateAgentDesign(req, res) {
  const parsed = requestSchema.safeParse(req.body);
  if (!parsed.success) {
    const error = new ApiError(400, "Describe the design in 8 to 2,000 characters.", "AGENT_PROMPT_INVALID", parsed.error.flatten());
    return res.status(error.statusCode || 400).json({ success: false, error: { code: error.code, message: error.message, details: error.details } });
  }

  const generationAbort = new AbortController();
  const abortGeneration = () => {
    if (!res.writableEnded && !generationAbort.signal.aborted) generationAbort.abort();
  };
  req.once("aborted", abortGeneration);
  res.once("close", abortGeneration);
  const heartbeat = setInterval(() => {
    if (!res.destroyed && !res.writableEnded) res.write(": keep-alive\n\n");
  }, 15000);
  heartbeat.unref?.();

  res.status(200);
  res.set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no"
  });
  res.flushHeaders?.();
  writeEvent(res, "progress", { stage: "queued", title: "Warming up the design studio", detail: "Preparing your room context.", progress: 4 });

  try {
    const result = await generateRoomDesign({
      ...parsed.data,
      signal: generationAbort.signal,
      onProgress: (progress) => writeEvent(res, "progress", progress)
    });
    writeEvent(res, "result", result);
  } catch (error) {
    const statusCode = Number(error?.statusCode) || 500;
    writeEvent(res, "error", {
      code: error?.code || "AGENT_FAILED",
      message: error?.message || "The Design Agent could not complete this request.",
      status: statusCode
    });
  } finally {
    clearInterval(heartbeat);
    req.removeListener("aborted", abortGeneration);
    res.removeListener("close", abortGeneration);
    if (!res.writableEnded && !res.destroyed) res.end();
  }
}


const voiceRequestSchema = z.object({
  message: z.string().trim().min(1).max(1600),
  roomContext: z.object({
    title: z.string().max(120).optional(),
    kind: z.enum(["board", "notes"]).optional(),
    elementCount: z.number().int().min(0).max(500).optional(),
    selected: z.array(z.object({ type: z.string().max(30).optional(), text: z.string().max(180).optional(), name: z.string().max(180).optional() })).max(12).optional(),
    overview: z.array(z.object({ type: z.string().max(30).optional(), text: z.string().max(120).optional(), name: z.string().max(120).optional() })).max(45).optional()
  }).optional().default({}),
  conversation: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(500) })).max(8).optional().default([]),
  stream: z.boolean().optional().default(false)
});

function writeVoiceEvent(res, event, data) {
  if (res.destroyed || res.writableEnded) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function answerVoiceAgent(req, res) {
  const parsed = voiceRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    const error = new ApiError(400, "Send a voice message between 1 and 1,600 characters.", "VOICE_MESSAGE_INVALID", parsed.error.flatten());
    return res.status(error.statusCode || 400).json({ success: false, error: { code: error.code, message: error.message, details: error.details } });
  }

  const controller = new AbortController();
  const abort = () => { if (!res.writableEnded && !controller.signal.aborted) controller.abort(); };
  req.once("aborted", abort);
  res.once("close", abort);
  let heartbeat = null;

  try {
    if (parsed.data.stream) {
      res.status(200);
      res.set({
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no"
      });
      res.flushHeaders?.();
      heartbeat = setInterval(() => {
        if (!res.destroyed && !res.writableEnded) res.write(": keep-alive\n\n");
      }, 12000);
      heartbeat.unref?.();
      const data = await replyToVoiceMessage({
        ...parsed.data,
        signal: controller.signal,
        onDelta: (text) => writeVoiceEvent(res, "delta", { text })
      });
      writeVoiceEvent(res, "done", { reply: data.reply });
      res.end();
      return;
    }

    const data = await replyToVoiceMessage({ ...parsed.data, signal: controller.signal });
    if (!res.destroyed && !res.writableEnded) res.json({ success: true, data });
  } catch (error) {
    if (res.destroyed || res.writableEnded) return;
    const status = Number(error?.statusCode) || 500;
    if (parsed.data.stream && res.headersSent) {
      writeVoiceEvent(res, "error", {
        code: error?.code || "VOICE_AGENT_FAILED",
        message: error?.message || "ArcDraw is busy right now. Please try again in a moment.",
        status
      });
      res.end();
    } else {
      res.status(status).json({ success: false, error: {
        code: error?.code || "VOICE_AGENT_FAILED",
        message: error?.message || "ArcDraw is busy right now. Please try again in a moment."
      } });
    }
  } finally {
    if (heartbeat) clearInterval(heartbeat);
    req.removeListener("aborted", abort);
    res.removeListener("close", abort);
    if (parsed.data.stream && !res.writableEnded && !res.destroyed) res.end();
  }
}
