import mongoose from "mongoose";

const teamMemberSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  role: { type: String, enum: ["lead", "member"], default: "member" },
  joinedAt: { type: Date, default: Date.now }
}, { _id: false });

const teamSchema = new mongoose.Schema({
  workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 90 },
  description: { type: String, trim: true, maxlength: 500, default: "" },
  color: { type: String, match: /^#[0-9a-fA-F]{6}$/, default: "#64748b" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  members: { type: [teamMemberSchema], default: [] },
  archivedAt: { type: Date, default: null }
}, { timestamps: true, versionKey: false });

teamSchema.index({ workspace: 1, slug: 1 }, { unique: true });
teamSchema.index({ workspace: 1, archivedAt: 1, updatedAt: -1 });
teamSchema.index({ "members.user": 1 });

export default mongoose.model("Team", teamSchema);
