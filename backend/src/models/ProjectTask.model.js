import mongoose from "mongoose";

const projectTaskSchema = new mongoose.Schema({
  workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
  project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true, index: true },
  key: { type: String, required: true, trim: true, uppercase: true },
  title: { type: String, required: true, trim: true, minlength: 1, maxlength: 180 },
  description: { type: String, trim: true, maxlength: 10000, default: "" },
  status: { type: String, enum: ["todo", "in_progress", "in_review", "done", "cancelled"], default: "todo", index: true },
  priority: { type: String, enum: ["low", "medium", "high", "urgent"], default: "medium", index: true },
  assignee: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
  reporter: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  milestone: { type: mongoose.Schema.Types.ObjectId, ref: "ProjectMilestone", default: null },
  parentTask: { type: mongoose.Schema.Types.ObjectId, ref: "ProjectTask", default: null },
  dependencies: [{ type: mongoose.Schema.Types.ObjectId, ref: "ProjectTask" }],
  labels: [{ type: String, trim: true, maxlength: 32 }],
  startDate: { type: Date, default: null },
  dueDate: { type: Date, default: null },
  linkedBoard: { type: mongoose.Schema.Types.ObjectId, ref: "Board", default: null },
  linkedElementId: { type: String, default: null, maxlength: 120 },
  position: { type: Number, default: 0 },
  archivedAt: { type: Date, default: null },
  completedAt: { type: Date, default: null }
}, { timestamps: true, versionKey: false });

projectTaskSchema.index({ project: 1, key: 1 }, { unique: true });
projectTaskSchema.index({ workspace: 1, assignee: 1, status: 1, dueDate: 1 });
projectTaskSchema.index({ project: 1, status: 1, position: 1 });
export default mongoose.model("ProjectTask", projectTaskSchema);
