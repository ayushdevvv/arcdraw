import mongoose from "mongoose";

const projectActivitySchema = new mongoose.Schema({
  workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
  project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", default: null, index: true },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  type: { type: String, required: true, maxlength: 80 },
  entityType: { type: String, maxlength: 40, default: null },
  entityId: { type: String, maxlength: 100, default: null },
  summary: { type: String, required: true, maxlength: 280 },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} }
}, { timestamps: true, versionKey: false });

projectActivitySchema.index({ workspace: 1, createdAt: -1 });
projectActivitySchema.index({ project: 1, createdAt: -1 });
export default mongoose.model("ProjectActivity", projectActivitySchema);
