import mongoose from "mongoose";

const developerApiKeySchema = new mongoose.Schema({
  workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  prefix: { type: String, required: true, maxlength: 24, index: true },
  tokenHash: { type: String, required: true, unique: true, select: false },
  scopes: { type: [String], default: ["projects:read", "tasks:read", "resources:write"] },
  lastUsedAt: { type: Date, default: null },
  expiresAt: { type: Date, default: null },
  revokedAt: { type: Date, default: null }
}, { timestamps: true, versionKey: false });

developerApiKeySchema.index({ workspace: 1, createdAt: -1 });
export default mongoose.model("DeveloperApiKey", developerApiKeySchema);
