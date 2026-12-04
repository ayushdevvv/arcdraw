import mongoose from "mongoose";

const projectResourceSchema = new mongoose.Schema({
  workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
  project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", default: null, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  provider: { type: String, enum: ["figma", "github", "url", "upload"], required: true },
  resourceType: { type: String, enum: ["design", "repository", "document", "file"], default: "document" },
  title: { type: String, required: true, trim: true, maxlength: 180 },
  url: { type: String, trim: true, maxlength: 2000, default: "" },
  externalId: { type: String, trim: true, maxlength: 300, default: "" },
  previewUrl: { type: String, trim: true, maxlength: 2000, default: "" },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} }
}, { timestamps: true, versionKey: false });

projectResourceSchema.index({ workspace: 1, createdAt: -1 });
projectResourceSchema.index({ project: 1, provider: 1, externalId: 1 });
export default mongoose.model("ProjectResource", projectResourceSchema);
