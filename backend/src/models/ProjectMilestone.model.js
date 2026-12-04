import mongoose from "mongoose";

const projectMilestoneSchema = new mongoose.Schema({
  workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
  project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true, index: true },
  title: { type: String, required: true, trim: true, minlength: 1, maxlength: 140 },
  description: { type: String, trim: true, maxlength: 2000, default: "" },
  dueDate: { type: Date, default: null },
  status: { type: String, enum: ["upcoming", "in_progress", "completed", "at_risk"], default: "upcoming" },
  position: { type: Number, default: 0 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true, versionKey: false });

projectMilestoneSchema.index({ project: 1, position: 1 });
export default mongoose.model("ProjectMilestone", projectMilestoneSchema);
