import mongoose from "mongoose";

const projectDocumentSchema = new mongoose.Schema({
  workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
  project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true, index: true },
  title: { type: String, required: true, trim: true, minlength: 2, maxlength: 180 },
  content: { type: String, trim: false, maxlength: 50000, default: "" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  archivedAt: { type: Date, default: null }
}, { timestamps: true, versionKey: false });

projectDocumentSchema.index({ project: 1, archivedAt: 1, updatedAt: -1 });
projectDocumentSchema.index({ workspace: 1, updatedAt: -1 });
export default mongoose.model("ProjectDocument", projectDocumentSchema);
