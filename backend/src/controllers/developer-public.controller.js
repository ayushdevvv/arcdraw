import { z } from "zod";
import DeveloperSandboxKey from "../models/DeveloperSandboxKey.model.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { createOpaqueToken, hashToken } from "../utils/crypto.js";
import { env } from "../config/env.js";

const SANDBOX_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_KEYS_PER_IP_PER_HOUR = 3;

export const createSandboxKey = asyncHandler(async (req, res) => {
  const parsed = z.object({ name: z.string().trim().min(2).max(80).optional().default("Browser quickstart") }).safeParse(req.body || {});
  if (!parsed.success) throw new ApiError(400, "Sandbox key details are invalid.", "SANDBOX_KEY_INVALID");

  const ipHash = hashToken(`${req.ip || req.socket?.remoteAddress || "unknown"}:${env.JWT_ACCESS_SECRET}`);
  const since = new Date(Date.now() - 60 * 60 * 1000);
  const recentKeys = await DeveloperSandboxKey.countDocuments({ ipHash, createdAt: { $gte: since }, expiresAt: { $gt: new Date() }, revokedAt: null });
  if (recentKeys >= MAX_KEYS_PER_IP_PER_HOUR) {
    throw new ApiError(429, "You've created the maximum number of browser sandbox keys for this hour. Try again later or sign in for a production key.", "SANDBOX_KEY_RATE_LIMITED");
  }

  const token = `arc_test_${createOpaqueToken(32)}`;
  const expiresAt = new Date(Date.now() + SANDBOX_TTL_MS);
  const key = await DeveloperSandboxKey.create({
    name: parsed.data.name,
    prefix: token.slice(0, 18),
    tokenHash: hashToken(token),
    ipHash,
    scopes: ["sandbox:read", "sandbox:write"],
    expiresAt,
    sandbox: { projects: [], tasks: [], events: [] }
  });

  res.status(201).json({
    success: true,
    data: {
      token,
      key: { id: String(key._id), prefix: key.prefix, name: key.name, scopes: key.scopes, expiresAt: key.expiresAt },
      environment: "sandbox",
      limits: { expiresInHours: 24, requests: 1000, projects: 10, tasks: 50, requestsPerMinute: 30 },
      productionKeyRequired: true
    }
  });
});

export const developerCatalog = asyncHandler(async (_req, res) => {
  res.set("Cache-Control", "public, max-age=300").json({
    success: true,
    data: {
      apiVersion: "v1",
      baseUrl: "/api/v1/developer/v1",
      environments: {
        sandbox: { keyPrefix: "arc_test_", description: "Temporary isolated data. No account or workspace access.", expiresInHours: 24 },
        production: { keyPrefix: "arc_live_", description: "Account-bound access to your workspace. Requires sign in." }
      },
      scopes: ["projects:read", "projects:write", "tasks:read", "tasks:write", "messages:read", "messages:write", "resources:read", "resources:write", "teams:read", "teams:write", "documents:read", "documents:write"],
      packages: { javascript: "@arcdraw/sdk", react: "@arcdraw/react", python: "arcdraw-workspace-sdk" },
      docs: ["quickstart", "authentication", "projects", "tasks", "teams", "channels", "documents", "figma"]
    }
  });
});
