import express from "express";
import { requireAccount } from "../middlewares/auth.middleware.js";
import { agentRateLimiter, voiceRateLimiter } from "../middlewares/rate-limit.middleware.js";
import { answerVoiceAgent, generateAgentDesign } from "../controllers/agent.controller.js";

const router = express.Router();
router.use(requireAccount);
router.post("/design", agentRateLimiter, generateAgentDesign);
router.post("/voice", voiceRateLimiter, answerVoiceAgent);
export default router;
