import mongoose from "mongoose";

const developerSandboxKeySchema = new mongoose.Schema({
  name: { type: String, default: "ArcDraw browser sandbox", trim: true, maxlength: 80 },
  prefix: { type: String, required: true, maxlength: 24, index: true },
  tokenHash: { type: String, required: true, unique: true, select: false },
  ipHash: { type: String, required: true, index: true },
  scopes: { type: [String], default: ["sandbox:read", "sandbox:write"] },
  requestCount: { type: Number, default: 0, min: 0 },
  lastUsedAt: { type: Date, default: null },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
  sandbox: {
    projects: { type: [mongoose.Schema.Types.Mixed], default: [] },
    tasks: { type: [mongoose.Schema.Types.Mixed], default: [] },
    events: { type: [mongoose.Schema.Types.Mixed], default: [] }
  }
}, { timestamps: true, versionKey: false });

developerSandboxKeySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
developerSandboxKeySchema.index({ ipHash: 1, createdAt: -1 });

export default mongoose.model("DeveloperSandboxKey", developerSandboxKeySchema);
