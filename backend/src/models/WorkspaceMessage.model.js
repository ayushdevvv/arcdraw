import mongoose from "mongoose";

const workspaceMessageSchema = new mongoose.Schema({
  workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
  channel: { type: mongoose.Schema.Types.ObjectId, ref: "WorkspaceChannel", required: true, index: true },
  author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  body: { type: String, required: true, trim: true, minlength: 1, maxlength: 8000 },
  parent: { type: mongoose.Schema.Types.ObjectId, ref: "WorkspaceMessage", default: null, index: true },
  mentions: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  editedAt: { type: Date, default: null },
  deletedAt: { type: Date, default: null }
}, { timestamps: true, versionKey: false });

workspaceMessageSchema.index({ channel: 1, createdAt: -1 });
export default mongoose.model("WorkspaceMessage", workspaceMessageSchema);
