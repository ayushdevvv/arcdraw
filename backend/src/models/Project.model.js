import mongoose from "mongoose";

const projectMemberSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  role: { type: String, enum: ["lead", "editor", "viewer"], default: "editor" },
  addedAt: { type: Date, default: Date.now }
}, { _id: false });

const projectSchema = new mongoose.Schema({
  workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
  key: { type: String, required: true, trim: true, uppercase: true },
  taskSequence: { type: Number, min: 0, default: 0 },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 4000, default: "" },
  status: { type: String, enum: ["planned", "active", "on_hold", "completed", "cancelled"], default: "planned", index: true },
  priority: { type: String, enum: ["low", "medium", "high", "urgent"], default: "medium" },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  members: { type: [projectMemberSchema], default: [] },
  teams: [{ type: mongoose.Schema.Types.ObjectId, ref: "Team" }],
  startDate: { type: Date, default: null },
  dueDate: { type: Date, default: null },
  color: { type: String, default: "#343434" },
  icon: { type: String, default: "layers" },
  linkedBoards: [{ type: mongoose.Schema.Types.ObjectId, ref: "Board" }],
  archivedAt: { type: Date, default: null }
}, { timestamps: true, versionKey: false });

projectSchema.index({ workspace: 1, key: 1 }, { unique: true });
projectSchema.index({ workspace: 1, updatedAt: -1 });
projectSchema.index({ "members.user": 1 });
export default mongoose.model("Project", projectSchema);
