import DeveloperApiKey from "../models/DeveloperApiKey.model.js";
import DeveloperSandboxKey from "../models/DeveloperSandboxKey.model.js";
import Workspace from "../models/Workspace.model.js";
import { hashToken } from "../utils/crypto.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const requireDeveloperKey = asyncHandler(async (req, res, next) => {
  const authorization = req.headers.authorization || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (token.startsWith("arc_test_") && token.length >= 32) {
    const key = await DeveloperSandboxKey.findOne({ tokenHash: hashToken(token), revokedAt: null, expiresAt: { $gt: new Date() } }).select("+tokenHash scopes requestCount");
    if (!key) throw new ApiError(401, "Sandbox API key is invalid or expired. Generate another key in the Developer Portal.", "API_KEY_INVALID");
    const updated = await DeveloperSandboxKey.findOneAndUpdate(
      { _id: key._id, revokedAt: null, expiresAt: { $gt: new Date() }, requestCount: { $lt: 1000 } },
      { $inc: { requestCount: 1 }, $set: { lastUsedAt: new Date() } },
      { new: true }
    ).select("scopes requestCount");
    if (!updated) throw new ApiError(429, "This sandbox key has reached its 1,000-request limit. Generate a new key or sign in for a production key.", "SANDBOX_KEY_QUOTA_EXCEEDED");
    req.developer = { mode: "sandbox", keyId: String(key._id), scopes: updated.scopes || ["sandbox:read", "sandbox:write"] };
    return next();
  }
  if (!token.startsWith("arc_live_") || token.length < 32) throw new ApiError(401, "A valid ArcDraw developer API key is required.", "API_KEY_REQUIRED");
  const key = await DeveloperApiKey.findOne({ tokenHash: hashToken(token), revokedAt: null, $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] }).select("+tokenHash workspace user scopes");
  if (!key) throw new ApiError(401, "Developer API key is invalid or expired.", "API_KEY_INVALID");
  const workspace = await Workspace.findById(key.workspace).select("owner members").lean();
  if (!workspace) throw new ApiError(403, "The API key workspace is no longer available.", "API_WORKSPACE_UNAVAILABLE");
  const userId = String(key.user);
  const role = String(workspace.owner) === userId
    ? "owner"
    : (workspace.members || []).find((item) => String(item.user) === userId)?.role || null;
  if (!role) throw new ApiError(403, "The API key owner is no longer a member of this workspace.", "API_WORKSPACE_ACCESS_REVOKED");

  key.lastUsedAt = new Date();
  await key.save();
  req.developer = { keyId: String(key._id), workspaceId: String(key.workspace), userId, workspaceRole: role, scopes: key.scopes || [] };
  next();
});

export function requireDeveloperScope(scope) {
  return (req, res, next) => {
    if (!req.developer?.scopes?.includes(scope)) return next(new ApiError(403, `API key needs the ${scope} scope.`, "API_SCOPE_REQUIRED"));
    if (scope.endsWith(":write") && req.developer.workspaceRole === "guest") {
      return next(new ApiError(403, "Guest workspace members cannot use write scopes.", "API_GUEST_READ_ONLY"));
    }
    if (scope === "teams:write" && !["owner", "admin"].includes(req.developer.workspaceRole)) {
      return next(new ApiError(403, "Workspace admin access is required for team management.", "API_WORKSPACE_ADMIN_REQUIRED"));
    }
    return next();
  };
}
