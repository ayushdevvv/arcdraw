import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { createSandboxKey, developerCatalog } from "../controllers/developer-public.controller.js";

const router = Router();
const keyCreationLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { success: false, error: { code: "SANDBOX_KEY_RATE_LIMITED", message: "Too many sandbox keys created from this network. Please try again later." } }
});
router.get("/catalog", developerCatalog);
router.post("/sandbox-keys", keyCreationLimit, createSandboxKey);
export default router;
