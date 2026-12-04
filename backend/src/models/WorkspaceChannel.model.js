import mongoose from "mongoose";

const workspaceChannelSchema = new mongoose.Schema({
  workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
  project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", default: null, index: true },
  name: { type: String, required: true, trim: true, lowercase: true, minlength: 1, maxlength: 60 },
  description: { type: String, trim: true, maxlength: 300, default: "" },
  type: { type: String, enum: ["public", "private", "direct"], default: "public" },
  members: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  archivedAt: { type: Date, default: null }
}, { timestamps: true, versionKey: false });

workspaceChannelSchema.index({ workspace: 1, name: 1 }, { unique: true, partialFilterExpression: { project: null, archivedAt: null } });
workspaceChannelSchema.index({ project: 1, name: 1 }, { unique: true, partialFilterExpression: { project: { $type: "objectId" }, archivedAt: null } });
export default mongoose.model("WorkspaceChannel", workspaceChannelSchema);
