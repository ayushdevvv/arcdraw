import mongoose from "mongoose";

const workspaceMemberSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  role: { type: String, enum: ["owner", "admin", "member", "guest"], default: "member" },
  joinedAt: { type: Date, default: Date.now }
}, { _id: false });

const workspaceSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  slug: { type: String, required: true, lowercase: true, trim: true, unique: true, index: true },
  description: { type: String, trim: true, maxlength: 500, default: "" },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  projectSequence: { type: Number, min: 0, default: 0 },
  members: { type: [workspaceMemberSchema], default: [] },
  avatarColor: { type: String, default: "#292929" },
  settings: {
    defaultProjectView: { type: String, enum: ["overview", "list", "board"], default: "overview" },
    allowGuestInvites: { type: Boolean, default: false }
  }
}, { timestamps: true, versionKey: false });

workspaceSchema.index({ "members.user": 1 });
export default mongoose.model("Workspace", workspaceSchema);
