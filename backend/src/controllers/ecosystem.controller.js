import mongoose from "mongoose";
import { z } from "zod";
import Workspace from "../models/Workspace.model.js";
import Project from "../models/Project.model.js";
import ProjectTask from "../models/ProjectTask.model.js";
import ProjectMilestone from "../models/ProjectMilestone.model.js";
import WorkspaceChannel from "../models/WorkspaceChannel.model.js";
import WorkspaceMessage from "../models/WorkspaceMessage.model.js";
import ProjectActivity from "../models/ProjectActivity.model.js";
import ProjectResource from "../models/ProjectResource.model.js";
import ProjectDocument from "../models/ProjectDocument.model.js";
import DeveloperApiKey from "../models/DeveloperApiKey.model.js";
import Team from "../models/Team.model.js";
import Board from "../models/Board.model.js";
import User from "../models/User.model.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { createOpaqueToken, hashToken } from "../utils/crypto.js";

const objectId = (value) => mongoose.isValidObjectId(value);
const slugify = (value) => String(value || "workspace").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 42) || "workspace";

async function ensureWorkspace(userId) {
  let workspace = await Workspace.findOne({ owner: userId }) || await Workspace.findOne({ "members.user": userId });
  if (!workspace) {
    const user = await User.findById(userId).select("name email").lean();
  const name = `${user?.name || "My"} Workspace`.slice(0, 80);
  const suffix = String(userId).slice(-6).toLowerCase();
    try {
      workspace = await Workspace.create({
        name,
        slug: `${slugify(user?.name || "workspace")}-${suffix}`,
        owner: userId,
        members: [{ user: userId, role: "owner" }]
      });
    } catch (error) {
      if (error?.code !== 11000) throw error;
      workspace = await Workspace.findOne({ owner: userId }) || await Workspace.findOne({ "members.user": userId });
      if (!workspace) throw error;
    }
  }
  await WorkspaceChannel.updateOne(
    { workspace: workspace._id, project: null, name: "general" },
    { $setOnInsert: { workspace: workspace._id, name: "general", description: "Workspace-wide conversations", type: "public", createdBy: userId, members: [userId] } },
    { upsert: true }
  );
  return workspace;
}

function membershipList(workspace) {
  const members = [...(workspace.members || [])];
  if (workspace.owner && !members.some((item) => String(item.user) === String(workspace.owner))) {
    members.unshift({ user: workspace.owner, role: "owner", joinedAt: workspace.createdAt || null });
  }
  return members;
}

function memberRole(workspace, userId) {
  if (String(workspace.owner) === String(userId)) return "owner";
  return (workspace.members || []).find((item) => String(item.user) === String(userId))?.role || null;
}

async function getWorkspace(userId, requestedWorkspaceId = null) {
  if (requestedWorkspaceId) {
    if (!objectId(requestedWorkspaceId)) throw new ApiError(400, "Workspace selection is invalid.", "WORKSPACE_ID_INVALID");
    const selected = await Workspace.findById(requestedWorkspaceId);
    if (!selected || !memberRole(selected, userId)) throw new ApiError(403, "You are not a member of this workspace.", "WORKSPACE_ACCESS_DENIED");
    return selected;
  }
  const workspace = await ensureWorkspace(userId);
  if (!memberRole(workspace, userId)) throw new ApiError(403, "You are not a member of this workspace.", "WORKSPACE_ACCESS_DENIED");
  return workspace;
}

function assertCanManage(role) {
  if (!role || !["owner", "admin"].includes(role)) throw new ApiError(403, "Workspace admin access is required.", "WORKSPACE_ADMIN_REQUIRED");
}

function assertCanContribute(role) {
  if (!role || role === "guest") throw new ApiError(403, "Workspace contributor access is required.", "WORKSPACE_CONTRIBUTOR_REQUIRED");
}

async function getProject(workspaceId, projectId) {
  if (!objectId(projectId)) throw new ApiError(404, "Project not found.", "PROJECT_NOT_FOUND");
  const project = await Project.findOne({ _id: projectId, workspace: workspaceId, archivedAt: null });
  if (!project) throw new ApiError(404, "Project not found.", "PROJECT_NOT_FOUND");
  return project;
}

async function allocateProjectKey(workspaceId) {
  const existing = await Project.find({ workspace: workspaceId }).select("key").lean();
  const highestExisting = existing.reduce((highest, item) => {
    const match = /^ARC-(\d+)$/i.exec(String(item.key || ""));
    return match ? Math.max(highest, Number(match[1]) || 0) : highest;
  }, 0);

  await Workspace.updateOne(
    { _id: workspaceId, $or: [{ projectSequence: { $lt: highestExisting } }, { projectSequence: { $exists: false } }] },
    { $set: { projectSequence: highestExisting } }
  );
  const workspace = await Workspace.findByIdAndUpdate(workspaceId, { $inc: { projectSequence: 1 } }, { new: true }).select("projectSequence").lean();
  if (!workspace) throw new ApiError(404, "Workspace not found.", "WORKSPACE_NOT_FOUND");
  return `ARC-${String(workspace.projectSequence).padStart(3, "0")}`;
}

async function allocateTaskKey(project) {
  const prefix = `${project.key}-`;
  const existing = await ProjectTask.find({ project: project._id }).select("key").lean();
  const highestExisting = existing.reduce((highest, item) => {
    const value = String(item.key || "");
    if (!value.startsWith(prefix)) return highest;
    const sequence = Number(value.slice(prefix.length));
    return Number.isSafeInteger(sequence) && sequence > 0 ? Math.max(highest, sequence) : highest;
  }, 0);

  await Project.updateOne(
    { _id: project._id, $or: [{ taskSequence: { $lt: highestExisting } }, { taskSequence: { $exists: false } }] },
    { $set: { taskSequence: highestExisting } }
  );
  const updated = await Project.findByIdAndUpdate(project._id, { $inc: { taskSequence: 1 } }, { new: true }).select("taskSequence key").lean();
  if (!updated) throw new ApiError(404, "Project not found.", "PROJECT_NOT_FOUND");
  return `${updated.key}-${updated.taskSequence}`;
}

async function addActivity({ workspace, project = null, actor = null, type, entityType = null, entityId = null, summary, metadata = {} }) {
  return ProjectActivity.create({ workspace, project, actor, type, entityType, entityId: entityId ? String(entityId) : null, summary, metadata });
}

function emitWorkspace(io, workspace, event, payload) {
  if (!io) return;
  const memberIds = new Set(membershipList(workspace).map((item) => String(item.user)));
  for (const userId of memberIds) io.to(`user:${userId}`).emit(event, payload);
}

function emitChannelMessage(io, workspace, channel, payload) {
  if (channel.type === "public") {
    emitWorkspace(io, workspace, "ecosystem:channel-message", payload);
    return;
  }
  if (!io) return;
  const userIds = new Set([String(channel.createdBy), ...(channel.members || []).map((item) => String(item))]);
  for (const userId of userIds) io.to(`user:${userId}`).emit("ecosystem:channel-message", payload);
}

function workspaceDto(workspace, role) {
  return {
    id: String(workspace._id), name: workspace.name, slug: workspace.slug,
    description: workspace.description || "", role,
    memberCount: membershipList(workspace).length,
    members: membershipList(workspace).map((item) => ({ id: String(item.user), role: item.role, joinedAt: item.joinedAt })),
    createdAt: workspace.createdAt, updatedAt: workspace.updatedAt
  };
}

function projectDto(project, counts = {}) {
  return {
    id: String(project._id), workspaceId: String(project.workspace), key: project.key,
    name: project.name, description: project.description || "", status: project.status,
    priority: project.priority, ownerId: String(project.owner),
    members: (project.members || []).map((item) => ({ userId: String(item.user), role: item.role })),
    startDate: project.startDate, dueDate: project.dueDate, color: project.color,
    linkedBoards: (project.linkedBoards || []).map(String),
    teamIds: (project.teams || []).map((item) => String(item._id || item)),
    createdAt: project.createdAt, updatedAt: project.updatedAt,
    counts
  };
}

function taskDto(task) {
  return {
    id: String(task._id), projectId: String(task.project), key: task.key,
    title: task.title, description: task.description || "", status: task.status,
    priority: task.priority, assigneeId: task.assignee ? String(task.assignee._id || task.assignee) : null,
    assigneeName: task.assignee?.name || null,
    reporterId: String(task.reporter), milestoneId: task.milestone ? String(task.milestone._id || task.milestone) : null,
    parentTaskId: task.parentTask ? String(task.parentTask) : null,
    dependencies: (task.dependencies || []).map((item) => String(item._id || item)),
    labels: task.labels || [], startDate: task.startDate, dueDate: task.dueDate,
    linkedBoardId: task.linkedBoard ? String(task.linkedBoard) : null,
    linkedElementId: task.linkedElementId || null,
    completedAt: task.completedAt, createdAt: task.createdAt, updatedAt: task.updatedAt
  };
}

function projectDocumentDto(document) {
  return {
    id: String(document._id), projectId: String(document.project),
    title: document.title, content: document.content || "",
    createdBy: String(document.createdBy), updatedBy: String(document.updatedBy),
    createdAt: document.createdAt, updatedAt: document.updatedAt
  };
}

const projectCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().max(4000).optional().default(""),
  status: z.enum(["planned", "active", "on_hold", "completed", "cancelled"]).optional().default("planned"),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional().default("medium"),
  dueDate: z.string().datetime().nullable().optional(),
  startDate: z.string().datetime().nullable().optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default("#343434"),
  teamIds: z.array(z.string()).max(50).optional().default([])
});

const taskCreateSchema = z.object({
  title: z.string().trim().min(1).max(180),
  description: z.string().max(10000).optional().default(""),
  status: z.enum(["todo", "in_progress", "in_review", "done", "cancelled"]).optional().default("todo"),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional().default("medium"),
  assigneeId: z.string().nullable().optional(),
  milestoneId: z.string().nullable().optional(),
  dueDate: z.string().datetime().nullable().optional(),
  startDate: z.string().datetime().nullable().optional(),
  labels: z.array(z.string().trim().min(1).max(32)).max(20).optional().default([]),
  dependencies: z.array(z.string()).max(50).optional().default([])
});

const messageSchema = z.object({ body: z.string().trim().min(1).max(8000), parentId: z.string().nullable().optional() });

export const listWorkspaces = asyncHandler(async (req, res) => {
  const workspaces = await Workspace.find({ $or: [{ owner: req.auth.userId }, { "members.user": req.auth.userId }] }).sort({ updatedAt: -1 }).lean();
  res.json({ success: true, data: { workspaces: workspaces.map((item) => ({ id: String(item._id), name: item.name, slug: item.slug, role: memberRole(item, req.auth.userId) || "member", memberCount: membershipList(item).length })) } });
});

export const createWorkspace = asyncHandler(async (req, res) => {
  const parsed = z.object({ name: z.string().trim().min(2).max(80), description: z.string().max(500).optional().default("") }).safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Workspace details are invalid.", "WORKSPACE_PAYLOAD_INVALID");
  const suffix = createOpaqueToken(6).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8);
  const workspace = await Workspace.create({ name: parsed.data.name, description: parsed.data.description, slug: `${slugify(parsed.data.name)}-${suffix}`, owner: req.auth.userId, members: [{ user: req.auth.userId, role: "owner" }] });
  await WorkspaceChannel.create({ workspace: workspace._id, name: "general", description: "Workspace-wide conversations", type: "public", createdBy: req.auth.userId, members: [req.auth.userId] });
  await addActivity({ workspace: workspace._id, actor: req.auth.userId, type: "workspace.created", summary: `Created workspace ${workspace.name}.` });
  res.status(201).json({ success: true, data: { workspace: workspaceDto(workspace, "owner") } });
});

export const overview = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  const [projects, channels, recentActivity, taskStats, memberUsers, userWorkspaces, teams] = await Promise.all([
    Project.find({ workspace: workspace._id, archivedAt: null }).sort({ updatedAt: -1 }).limit(100).lean(),
    WorkspaceChannel.find({ workspace: workspace._id, archivedAt: null, $or: [{ type: "public" }, { members: req.auth.userId }, { createdBy: req.auth.userId }] }).sort({ name: 1 }).populate("members", "name").lean(),
    ProjectActivity.find({ workspace: workspace._id }).sort({ createdAt: -1 }).limit(12).populate("actor", "name avatarUrl").lean(),
    ProjectTask.aggregate([{ $match: { workspace: workspace._id, archivedAt: null } }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    User.find({ _id: { $in: [...new Set([String(workspace.owner), ...(workspace.members || []).map((item) => String(item.user))])] } }).select("name email avatarUrl").lean(),
    Workspace.find({ $or: [{ owner: req.auth.userId }, { "members.user": req.auth.userId }] }).sort({ updatedAt: -1 }).limit(100).lean(),
    Team.find({ workspace: workspace._id, archivedAt: null }).sort({ name: 1 }).populate("members.user", "name email avatarUrl").lean()
  ]);
  const counts = new Map(taskStats.map((item) => [item._id, item.count]));
  const projectCounts = await ProjectTask.aggregate([
    { $match: { workspace: workspace._id, archivedAt: null } },
    { $group: { _id: "$project", total: { $sum: 1 }, done: { $sum: { $cond: [{ $eq: ["$status", "done"] }, 1, 0] } } } }
  ]);
  const byProject = new Map(projectCounts.map((item) => [String(item._id), { tasks: item.total, completedTasks: item.done }]));
  const workspaceData = workspaceDto(workspace, memberRole(workspace, req.auth.userId));
  const userById = new Map(memberUsers.map((item) => [String(item._id), item]));
  workspaceData.members = membershipList(workspace).map((item) => {
    const member = userById.get(String(item.user));
    return { id: String(item.user), name: member?.name || "Workspace member", email: member?.email || "", avatarUrl: member?.avatarUrl || null, role: item.role, joinedAt: item.joinedAt };
  });
  res.set("Cache-Control", "no-store").json({ success: true, data: {
    workspace: workspaceData,
    workspaces: userWorkspaces.map((item) => ({ id: String(item._id), name: item.name, slug: item.slug, description: item.description || "", role: memberRole(item, req.auth.userId) || "member", memberCount: membershipList(item).length })),
    projects: projects.map((item) => projectDto(item, byProject.get(String(item._id)) || { tasks: 0, completedTasks: 0 })),
    teams: teams.map((item) => teamDto(item)),
    channels: channels.map((item) => ({ id: String(item._id), name: item.type === "direct" ? (item.members || []).filter((member) => String(member._id) !== String(req.auth.userId)).map((member) => member.name).join(", ") || "Direct message" : item.name, description: item.description, type: item.type, projectId: item.project ? String(item.project) : null })),
    activity: recentActivity.map((item) => ({ id: String(item._id), type: item.type, summary: item.summary, projectId: item.project ? String(item.project) : null, actor: item.actor ? { id: String(item.actor._id), name: item.actor.name, avatarUrl: item.actor.avatarUrl || null } : null, createdAt: item.createdAt })),
    taskCounts: { total: [...counts.values()].reduce((a, b) => a + b, 0), todo: counts.get("todo") || 0, inProgress: counts.get("in_progress") || 0, inReview: counts.get("in_review") || 0, done: counts.get("done") || 0 }
  } });
});

export const updateWorkspace = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanManage(memberRole(workspace, req.auth.userId));
  const parsed = z.object({ name: z.string().trim().min(2).max(80).optional(), description: z.string().max(500).optional() }).safeParse(req.body);
  if (!parsed.success || !Object.keys(parsed.data || {}).length) throw new ApiError(400, "Provide a valid workspace name or description.", "WORKSPACE_PAYLOAD_INVALID");
  if (parsed.data.name) workspace.name = parsed.data.name;
  if (parsed.data.description !== undefined) workspace.description = parsed.data.description;
  await workspace.save();
  res.json({ success: true, data: { workspace: workspaceDto(workspace, memberRole(workspace, req.auth.userId)) } });
});

export const inviteWorkspaceMember = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanManage(memberRole(workspace, req.auth.userId));
  const parsed = z.object({ email: z.string().email().transform((value) => value.toLowerCase()), role: z.enum(["admin", "member", "guest"]).default("member") }).safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Enter a valid email address and role.", "WORKSPACE_INVITE_INVALID");
  const user = await User.findOne({ email: parsed.data.email }).select("name email avatarUrl");
  if (!user) throw new ApiError(404, "This person needs an ArcDraw account before they can be added.", "WORKSPACE_USER_NOT_FOUND");
  const existing = workspace.members.find((item) => String(item.user) === String(user._id));
  if (!existing && String(workspace.owner) !== String(user._id)) workspace.members.push({ user: user._id, role: parsed.data.role });
  else if (existing && String(workspace.owner) !== String(user._id)) existing.role = parsed.data.role;
  await workspace.save();
  await addActivity({ workspace: workspace._id, actor: req.auth.userId, type: "workspace.member.added", summary: `${user.name} was added to the workspace.`, metadata: { memberId: String(user._id), role: parsed.data.role } });
  req.app.get("io")?.to(`user:${String(user._id)}`).emit("workspace:invited", { workspaceId: String(workspace._id), workspaceName: workspace.name, role: parsed.data.role });
  res.status(200).json({ success: true, data: { member: { id: String(user._id), name: user.name, email: user.email, avatarUrl: user.avatarUrl, role: parsed.data.role } } });
});

function teamDto(team, memberProfiles = null) {
  const members = (team.members || []).map((item) => {
    const profile = memberProfiles?.get(String(item.user?._id || item.user));
    return { userId: String(item.user?._id || item.user), role: item.role, name: profile?.name || item.user?.name || null, email: profile?.email || item.user?.email || null, avatarUrl: profile?.avatarUrl || item.user?.avatarUrl || null };
  });
  return { id: String(team._id), workspaceId: String(team.workspace), name: team.name, slug: team.slug, description: team.description || "", color: team.color || "#64748b", members, memberCount: members.length, createdAt: team.createdAt, updatedAt: team.updatedAt };
}

async function assertTeamIds(workspaceId, teamIds = []) {
  const uniqueIds = [...new Set(teamIds.map(String))];
  if (uniqueIds.some((id) => !objectId(id))) throw new ApiError(400, "One or more teams are invalid.", "PROJECT_TEAMS_INVALID");
  if (!uniqueIds.length) return [];
  const teams = await Team.find({ _id: { $in: uniqueIds }, workspace: workspaceId, archivedAt: null }).select("_id").lean();
  if (teams.length !== uniqueIds.length) throw new ApiError(400, "Every assigned team must belong to this workspace.", "PROJECT_TEAMS_INVALID");
  return teams.map((team) => team._id);
}

export const listTeams = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  const teams = await Team.find({ workspace: workspace._id, archivedAt: null }).sort({ name: 1 }).populate("members.user", "name email avatarUrl").lean();
  res.json({ success: true, data: { teams: teams.map((team) => teamDto(team)) } });
});

export const createTeam = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanManage(memberRole(workspace, req.auth.userId));
  const parsed = z.object({ name: z.string().trim().min(2).max(80), description: z.string().max(500).optional().default(""), color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default("#64748b"), memberIds: z.array(z.string()).max(100).optional().default([]) }).safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Team details are invalid.", "TEAM_INVALID", parsed.error.flatten());
  const memberIds = [...new Set([String(req.auth.userId), ...parsed.data.memberIds])];
  if (memberIds.some((id) => !objectId(id) || !membershipList(workspace).some((member) => String(member.user) === id))) throw new ApiError(400, "Every team member must belong to this workspace.", "TEAM_MEMBER_INVALID");
  const slugBase = slugify(parsed.data.name).slice(0, 60);
  const slug = `${slugBase}-${createOpaqueToken(3).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5)}`;
  const team = await Team.create({ workspace: workspace._id, name: parsed.data.name, slug, description: parsed.data.description, color: parsed.data.color, createdBy: req.auth.userId, members: memberIds.map((user, index) => ({ user, role: index === 0 ? "lead" : "member" })) });
  await addActivity({ workspace: workspace._id, actor: req.auth.userId, type: "team.created", entityType: "team", entityId: team._id, summary: `Created team ${team.name}.` });
  const populated = await Team.findById(team._id).populate("members.user", "name email avatarUrl").lean();
  res.status(201).json({ success: true, data: { team: teamDto(populated) } });
});

export const updateTeam = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanManage(memberRole(workspace, req.auth.userId));
  const team = await Team.findOne({ _id: req.params.teamId, workspace: workspace._id, archivedAt: null });
  if (!team) throw new ApiError(404, "Team not found.", "TEAM_NOT_FOUND");
  const parsed = z.object({ name: z.string().trim().min(2).max(80).optional(), description: z.string().max(500).optional(), color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional() }).safeParse(req.body);
  if (!parsed.success || !Object.keys(parsed.data || {}).length) throw new ApiError(400, "Team changes are invalid.", "TEAM_UPDATE_INVALID");
  if (parsed.data.name) team.name = parsed.data.name;
  if (parsed.data.description !== undefined) team.description = parsed.data.description;
  if (parsed.data.color) team.color = parsed.data.color;
  await team.save();
  const populated = await Team.findById(team._id).populate("members.user", "name email avatarUrl").lean();
  res.json({ success: true, data: { team: teamDto(populated) } });
});

export const addTeamMember = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanManage(memberRole(workspace, req.auth.userId));
  const team = await Team.findOne({ _id: req.params.teamId, workspace: workspace._id, archivedAt: null });
  if (!team) throw new ApiError(404, "Team not found.", "TEAM_NOT_FOUND");
  const parsed = z.object({ email: z.string().email().transform((value) => value.toLowerCase()), role: z.enum(["lead", "member"]).optional().default("member") }).safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Enter a valid account email.", "TEAM_MEMBER_INVALID");
  const user = await User.findOne({ email: parsed.data.email }).select("name email avatarUrl");
  if (!user || !membershipList(workspace).some((member) => String(member.user) === String(user._id))) throw new ApiError(404, "This person must first be a workspace member.", "TEAM_WORKSPACE_MEMBER_REQUIRED");
  const existing = team.members.find((item) => String(item.user) === String(user._id));
  if (existing) existing.role = parsed.data.role;
  else team.members.push({ user: user._id, role: parsed.data.role });
  await team.save();
  const populated = await Team.findById(team._id).populate("members.user", "name email avatarUrl").lean();
  res.json({ success: true, data: { team: teamDto(populated) } });
});

export const removeTeamMember = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanManage(memberRole(workspace, req.auth.userId));
  const team = await Team.findOne({ _id: req.params.teamId, workspace: workspace._id, archivedAt: null });
  if (!team) throw new ApiError(404, "Team not found.", "TEAM_NOT_FOUND");
  if (String(team.createdBy) === String(req.params.userId)) throw new ApiError(400, "The team creator cannot be removed.", "TEAM_LEAD_REQUIRED");
  team.members = team.members.filter((item) => String(item.user) !== String(req.params.userId));
  await team.save();
  res.json({ success: true, data: { removed: true } });
});

export const archiveTeam = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanManage(memberRole(workspace, req.auth.userId));
  const team = await Team.findOne({ _id: req.params.teamId, workspace: workspace._id, archivedAt: null });
  if (!team) throw new ApiError(404, "Team not found.", "TEAM_NOT_FOUND");
  team.archivedAt = new Date();
  await team.save();
  await Project.updateMany({ workspace: workspace._id }, { $pull: { teams: team._id } });
  await addActivity({ workspace: workspace._id, actor: req.auth.userId, type: "team.archived", entityType: "team", entityId: team._id, summary: `Archived team ${team.name}.` });
  res.json({ success: true, data: { archived: true } });
});

export const listLinkableBoards = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  const boards = await Board.find({ $or: [{ owner: req.auth.userId }, { "members.user": req.auth.userId }] })
    .sort({ updatedAt: -1 }).limit(200).select("title kind workMode owner members createdAt updatedAt lastCommitAt").lean();
  const linkedIds = req.query.projectId && objectId(req.query.projectId)
    ? (await getProject(workspace._id, req.query.projectId)).linkedBoards.map(String)
    : [];
  res.set("Cache-Control", "no-store").json({ success: true, data: { boards: boards.map((board) => {
    const member = (board.members || []).find((item) => String(item.user) === String(req.auth.userId));
    return { id: String(board._id), title: board.title, kind: board.kind || "board", workMode: board.workMode || "live", role: String(board.owner) === String(req.auth.userId) ? "owner" : (member?.role || "viewer"), updatedAt: board.updatedAt, lastCommitAt: board.lastCommitAt, linked: linkedIds.includes(String(board._id)) };
  }) } });
});

export const linkProjectBoard = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanContribute(memberRole(workspace, req.auth.userId));
  const project = await getProject(workspace._id, req.params.projectId);
  const parsed = z.object({ boardId: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success || !objectId(parsed.data?.boardId)) throw new ApiError(400, "Choose a valid ArcDraw Room.", "PROJECT_BOARD_INVALID");
  const board = await Board.findOne({ _id: parsed.data.boardId, $or: [{ owner: req.auth.userId }, { "members.user": req.auth.userId }] }).select("title kind workMode owner members updatedAt lastCommitAt").lean();
  if (!board) throw new ApiError(404, "Room not found or you do not have access to it.", "PROJECT_BOARD_NOT_ACCESSIBLE");
  await Project.updateOne({ _id: project._id, workspace: workspace._id }, { $addToSet: { linkedBoards: board._id } });
  await addActivity({ workspace: workspace._id, project: project._id, actor: req.auth.userId, type: "board.linked", entityType: "board", entityId: board._id, summary: `Linked the Room ${board.title} to ${project.name}.` });
  emitWorkspace(req.app.get("io"), workspace, "ecosystem:project-updated", { projectId: String(project._id) });
  res.status(200).json({ success: true, data: { board: { id: String(board._id), title: board.title, kind: board.kind || "board", workMode: board.workMode || "live", updatedAt: board.updatedAt, lastCommitAt: board.lastCommitAt } } });
});

export const unlinkProjectBoard = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanContribute(memberRole(workspace, req.auth.userId));
  const project = await getProject(workspace._id, req.params.projectId);
  if (!objectId(req.params.boardId)) throw new ApiError(400, "Room ID is invalid.", "PROJECT_BOARD_INVALID");
  const result = await Project.updateOne({ _id: project._id, workspace: workspace._id }, { $pull: { linkedBoards: req.params.boardId } });
  if (!result.modifiedCount) throw new ApiError(404, "Linked Room not found.", "PROJECT_BOARD_NOT_LINKED");
  await addActivity({ workspace: workspace._id, project: project._id, actor: req.auth.userId, type: "board.unlinked", entityType: "board", entityId: req.params.boardId, summary: `Removed a linked Room from ${project.name}.` });
  emitWorkspace(req.app.get("io"), workspace, "ecosystem:project-updated", { projectId: String(project._id) });
  res.json({ success: true, data: { unlinked: true } });
});

export const listProjects = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  const projects = await Project.find({ workspace: workspace._id, archivedAt: null }).sort({ updatedAt: -1 }).limit(200).lean();
  const counts = await ProjectTask.aggregate([
    { $match: { workspace: workspace._id, archivedAt: null } },
    { $group: { _id: "$project", tasks: { $sum: 1 }, completedTasks: { $sum: { $cond: [{ $eq: ["$status", "done"] }, 1, 0] } } } }
  ]);
  const byProject = new Map(counts.map((item) => [String(item._id), { tasks: item.tasks, completedTasks: item.completedTasks }]));
  res.json({ success: true, data: { projects: projects.map((item) => projectDto(item, byProject.get(String(item._id)) || { tasks: 0, completedTasks: 0 })) } });
});

export const createProject = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanContribute(memberRole(workspace, req.auth.userId));
  const parsed = projectCreateSchema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Project details are invalid.", "PROJECT_PAYLOAD_INVALID", parsed.error.flatten());
  const assignedTeams = await assertTeamIds(workspace._id, parsed.data.teamIds);
  const key = await allocateProjectKey(workspace._id);
  const project = await Project.create({
    workspace: workspace._id, key, ...parsed.data, teams: assignedTeams,
    startDate: parsed.data.startDate || null, dueDate: parsed.data.dueDate || null,
    owner: req.auth.userId,
    members: [{ user: req.auth.userId, role: "lead" }]
  });
  await addActivity({ workspace: workspace._id, project: project._id, actor: req.auth.userId, type: "project.created", entityType: "project", entityId: project._id, summary: `Created project ${project.name}.` });
  const io = req.app.get("io");
  emitWorkspace(io, workspace, "ecosystem:project-created", { project: projectDto(project) });
  res.status(201).json({ success: true, data: { project: projectDto(project) } });
});

export const updateProject = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanContribute(memberRole(workspace, req.auth.userId));
  const project = await getProject(workspace._id, req.params.projectId);
  const parsed = z.object({ name: z.string().trim().min(2).max(120).optional(), description: z.string().max(4000).optional(), status: z.enum(["planned", "active", "on_hold", "completed", "cancelled"]).optional(), priority: z.enum(["low", "medium", "high", "urgent"]).optional(), dueDate: z.string().datetime().nullable().optional(), startDate: z.string().datetime().nullable().optional(), color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(), teamIds: z.array(z.string()).max(50).optional() }).safeParse(req.body);
  if (!parsed.success || !Object.keys(parsed.data || {}).length) throw new ApiError(400, "Project changes are invalid.", "PROJECT_UPDATE_INVALID");
  const { teamIds, ...projectChanges } = parsed.data;
  if (teamIds) project.teams = await assertTeamIds(workspace._id, teamIds);
  Object.assign(project, projectChanges);
  await project.save();
  await addActivity({ workspace: workspace._id, project: project._id, actor: req.auth.userId, type: "project.updated", entityType: "project", entityId: project._id, summary: `Updated project ${project.name}.` });
  emitWorkspace(req.app.get("io"), workspace, "ecosystem:project-updated", { project: projectDto(project) });
  res.json({ success: true, data: { project: projectDto(project) } });
});

export const archiveProject = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanContribute(memberRole(workspace, req.auth.userId));
  const project = await getProject(workspace._id, req.params.projectId);
  project.archivedAt = new Date();
  await project.save();
  await ProjectTask.updateMany({ project: project._id, archivedAt: null }, { $set: { archivedAt: new Date() } });
  await addActivity({ workspace: workspace._id, project: project._id, actor: req.auth.userId, type: "project.archived", summary: `Archived project ${project.name}.` });
  res.json({ success: true, data: { archived: true } });
});

export const getProjectDetails = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  const project = await getProject(workspace._id, req.params.projectId);
  const [tasks, milestones, resources, activity, channel, documents] = await Promise.all([
    ProjectTask.find({ project: project._id, archivedAt: null }).sort({ position: 1, createdAt: 1 }).populate("assignee", "name email avatarUrl").lean(),
    ProjectMilestone.find({ project: project._id }).sort({ position: 1, dueDate: 1 }).lean(),
    ProjectResource.find({ project: project._id }).sort({ createdAt: -1 }).limit(100).lean(),
    ProjectActivity.find({ project: project._id }).sort({ createdAt: -1 }).limit(30).populate("actor", "name avatarUrl").lean(),
    WorkspaceChannel.findOne({ workspace: workspace._id, project: project._id, archivedAt: null }).lean(),
    ProjectDocument.find({ project: project._id, archivedAt: null }).sort({ updatedAt: -1 }).limit(100).lean()
  ]);
  let messages = [];
  if (channel) messages = await WorkspaceMessage.find({ channel: channel._id, deletedAt: null }).sort({ createdAt: -1 }).limit(80).populate("author", "name avatarUrl").lean();
  const linkedBoards = await Board.find({ _id: { $in: project.linkedBoards || [] }, $or: [{ owner: req.auth.userId }, { "members.user": req.auth.userId }] })
    .select("title kind workMode owner members updatedAt lastCommitAt").lean();
  res.set("Cache-Control", "no-store").json({ success: true, data: {
    project: projectDto(project),
    tasks: tasks.map(taskDto),
    milestones: milestones.map((item) => ({ id: String(item._id), title: item.title, description: item.description || "", status: item.status, dueDate: item.dueDate, position: item.position, createdAt: item.createdAt })),
    resources: resources.map((item) => ({
      id: String(item._id), provider: item.provider, resourceType: item.resourceType,
      title: item.title, url: item.url, externalId: item.externalId, previewUrl: item.previewUrl,
      metadata: item.provider === "figma" ? {
        pageName: item.metadata?.pageName || "",
        selectedNodes: (item.metadata?.selectedNodes || []).map(({ id, name, type, width, height, svg }) => ({
          id, name, type, width, height, hasPreview: Boolean(svg)
        }))
      } : item.metadata,
      createdAt: item.createdAt
    })),
    boards: linkedBoards.map((board) => ({ id: String(board._id), title: board.title, kind: board.kind || "board", workMode: board.workMode || "live", role: String(board.owner) === String(req.auth.userId) ? "owner" : ((board.members || []).find((item) => String(item.user) === String(req.auth.userId))?.role || "viewer"), updatedAt: board.updatedAt, lastCommitAt: board.lastCommitAt })),
    documents: documents.map(projectDocumentDto),
    activity: activity.map((item) => ({ id: String(item._id), type: item.type, summary: item.summary, actor: item.actor ? { id: String(item.actor._id), name: item.actor.name, avatarUrl: item.actor.avatarUrl || null } : null, createdAt: item.createdAt })),
    channel: channel ? { id: String(channel._id), name: channel.name } : null,
    messages: messages.reverse().map((item) => ({ id: String(item._id), body: item.body, parentId: item.parent ? String(item.parent) : null, author: item.author ? { id: String(item.author._id), name: item.author.name, avatarUrl: item.author.avatarUrl || null } : null, createdAt: item.createdAt, editedAt: item.editedAt }))
  } });
});


export const createProjectDocument = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanContribute(memberRole(workspace, req.auth.userId));
  const project = await getProject(workspace._id, req.params.projectId);
  const parsed = z.object({ title: z.string().trim().min(2).max(180), content: z.string().max(50000).optional().default("") }).safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Document details are invalid.", "PROJECT_DOCUMENT_INVALID", parsed.error.flatten());
  const document = await ProjectDocument.create({ workspace: workspace._id, project: project._id, createdBy: req.auth.userId, updatedBy: req.auth.userId, ...parsed.data });
  await addActivity({ workspace: workspace._id, project: project._id, actor: req.auth.userId, type: "document.created", entityType: "document", entityId: document._id, summary: `Created document ${document.title}.` });
  res.status(201).json({ success: true, data: { document: projectDocumentDto(document) } });
});

export const updateProjectDocument = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanContribute(memberRole(workspace, req.auth.userId));
  const parsed = z.object({ title: z.string().trim().min(2).max(180).optional(), content: z.string().max(50000).optional() }).safeParse(req.body);
  if (!parsed.success || !Object.keys(parsed.data || {}).length) throw new ApiError(400, "Document changes are invalid.", "PROJECT_DOCUMENT_UPDATE_INVALID", parsed.error?.flatten?.());
  const document = await ProjectDocument.findOne({ _id: req.params.documentId, workspace: workspace._id, archivedAt: null });
  if (!document) throw new ApiError(404, "Document not found.", "PROJECT_DOCUMENT_NOT_FOUND");
  Object.assign(document, parsed.data, { updatedBy: req.auth.userId });
  await document.save();
  await addActivity({ workspace: workspace._id, project: document.project, actor: req.auth.userId, type: "document.updated", entityType: "document", entityId: document._id, summary: `Updated document ${document.title}.` });
  res.json({ success: true, data: { document: projectDocumentDto(document) } });
});

export const archiveProjectDocument = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanContribute(memberRole(workspace, req.auth.userId));
  const document = await ProjectDocument.findOne({ _id: req.params.documentId, workspace: workspace._id, archivedAt: null });
  if (!document) throw new ApiError(404, "Document not found.", "PROJECT_DOCUMENT_NOT_FOUND");
  document.archivedAt = new Date();
  await document.save();
  await addActivity({ workspace: workspace._id, project: document.project, actor: req.auth.userId, type: "document.archived", entityType: "document", entityId: document._id, summary: `Archived document ${document.title}.` });
  res.json({ success: true, data: { archived: true } });
});

export const listWorkspaceTasks = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  const activeProjects = await Project.find({ workspace: workspace._id, archivedAt: null }).select("_id").lean();
  const filter = { workspace: workspace._id, project: { $in: activeProjects.map((item) => item._id) }, archivedAt: null };
  if (req.query.status && ["todo", "in_progress", "in_review", "done", "cancelled"].includes(req.query.status)) filter.status = req.query.status;
  if (req.query.assigneeId && objectId(req.query.assigneeId)) filter.assignee = req.query.assigneeId;
  const tasks = await ProjectTask.find(filter).sort({ dueDate: 1, updatedAt: -1 }).limit(500).populate("assignee", "name email avatarUrl").populate("project", "name key").lean();
  res.json({ success: true, data: { tasks: tasks.map((item) => ({ ...taskDto(item), projectName: item.project?.name || "Project", projectKey: item.project?.key || "" })) } });
});

export const createTask = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanContribute(memberRole(workspace, req.auth.userId));
  const project = await getProject(workspace._id, req.params.projectId);
  const parsed = taskCreateSchema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Task details are invalid.", "TASK_PAYLOAD_INVALID", parsed.error.flatten());
  const data = parsed.data;
  if (data.assigneeId && !objectId(data.assigneeId)) throw new ApiError(400, "Choose a valid workspace member as assignee.", "TASK_ASSIGNEE_INVALID");
  if (data.assigneeId && !membershipList(workspace).some((item) => String(item.user) === data.assigneeId)) throw new ApiError(400, "Assignee must be a workspace member.", "TASK_ASSIGNEE_INVALID");
  if (data.milestoneId && !objectId(data.milestoneId)) throw new ApiError(400, "Choose a valid milestone.", "TASK_MILESTONE_INVALID");
  if (data.milestoneId && !(await ProjectMilestone.exists({ _id: data.milestoneId, project: project._id }))) throw new ApiError(400, "Milestone does not belong to this project.", "TASK_MILESTONE_INVALID");
  const dependencyIds = [...new Set(data.dependencies.map(String))];
  if (dependencyIds.some((id) => !objectId(id))) throw new ApiError(400, "One or more task dependencies are invalid.", "TASK_DEPENDENCY_INVALID");
  if (dependencyIds.length && (await ProjectTask.countDocuments({ _id: { $in: dependencyIds }, project: project._id, archivedAt: null })) !== dependencyIds.length) throw new ApiError(400, "Every dependency must be an active task in this project.", "TASK_DEPENDENCY_INVALID");
  const count = await ProjectTask.countDocuments({ project: project._id, archivedAt: null });
  const taskKey = await allocateTaskKey(project);
  const task = await ProjectTask.create({
    workspace: workspace._id, project: project._id, key: taskKey,
    title: data.title, description: data.description, status: data.status, priority: data.priority,
    assignee: data.assigneeId || null, reporter: req.auth.userId,
    milestone: data.milestoneId || null, dueDate: data.dueDate || null, startDate: data.startDate || null,
    labels: data.labels, dependencies: dependencyIds,
    completedAt: data.status === "done" ? new Date() : null,
    position: count
  });
  await addActivity({ workspace: workspace._id, project: project._id, actor: req.auth.userId, type: "task.created", entityType: "task", entityId: task._id, summary: `Created task ${task.title}.`, metadata: { taskKey: task.key } });
  const populated = await ProjectTask.findById(task._id).populate("assignee", "name email avatarUrl").lean();
  emitWorkspace(req.app.get("io"), workspace, "ecosystem:task-created", { projectId: String(project._id), task: taskDto(populated) });
  res.status(201).json({ success: true, data: { task: taskDto(populated) } });
});

export const updateTask = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanContribute(memberRole(workspace, req.auth.userId));
  const parsed = z.object({ title: z.string().trim().min(1).max(180).optional(), description: z.string().max(10000).optional(), status: z.enum(["todo", "in_progress", "in_review", "done", "cancelled"]).optional(), priority: z.enum(["low", "medium", "high", "urgent"]).optional(), assigneeId: z.string().nullable().optional(), milestoneId: z.string().nullable().optional(), dueDate: z.string().datetime().nullable().optional(), labels: z.array(z.string().trim().min(1).max(32)).max(20).optional() }).safeParse(req.body);
  if (!parsed.success || !Object.keys(parsed.data || {}).length) throw new ApiError(400, "Task changes are invalid.", "TASK_UPDATE_INVALID");
  const task = await ProjectTask.findOne({ _id: req.params.taskId, workspace: workspace._id, archivedAt: null });
  if (!task) throw new ApiError(404, "Task not found.", "TASK_NOT_FOUND");
  if (parsed.data.assigneeId && !objectId(parsed.data.assigneeId)) throw new ApiError(400, "Choose a valid workspace member as assignee.", "TASK_ASSIGNEE_INVALID");
  if (parsed.data.assigneeId && !membershipList(workspace).some((item) => String(item.user) === parsed.data.assigneeId)) throw new ApiError(400, "Assignee must be a workspace member.", "TASK_ASSIGNEE_INVALID");
  if (parsed.data.milestoneId && !objectId(parsed.data.milestoneId)) throw new ApiError(400, "Choose a valid milestone.", "TASK_MILESTONE_INVALID");
  if (parsed.data.milestoneId && !(await ProjectMilestone.exists({ _id: parsed.data.milestoneId, project: task.project }))) throw new ApiError(400, "Milestone does not belong to this project.", "TASK_MILESTONE_INVALID");
  Object.assign(task, parsed.data);
  if (parsed.data.status === "done" && !task.completedAt) task.completedAt = new Date();
  if (parsed.data.status && parsed.data.status !== "done") task.completedAt = null;
  if (Object.hasOwn(parsed.data, "assigneeId")) task.assignee = parsed.data.assigneeId || null;
  if (Object.hasOwn(parsed.data, "milestoneId")) task.milestone = parsed.data.milestoneId || null;
  await task.save();
  await addActivity({ workspace: workspace._id, project: task.project, actor: req.auth.userId, type: "task.updated", entityType: "task", entityId: task._id, summary: `Updated task ${task.title}.` });
  const populated = await ProjectTask.findById(task._id).populate("assignee", "name email avatarUrl").lean();
  emitWorkspace(req.app.get("io"), workspace, "ecosystem:task-updated", { projectId: String(task.project), task: taskDto(populated) });
  res.json({ success: true, data: { task: taskDto(populated) } });
});

export const archiveTask = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanContribute(memberRole(workspace, req.auth.userId));
  const task = await ProjectTask.findOne({ _id: req.params.taskId, workspace: workspace._id, archivedAt: null });
  if (!task) throw new ApiError(404, "Task not found.", "TASK_NOT_FOUND");
  task.archivedAt = new Date();
  await task.save();
  await addActivity({ workspace: workspace._id, project: task.project, actor: req.auth.userId, type: "task.archived", entityType: "task", entityId: task._id, summary: `Archived task ${task.title}.` });
  res.json({ success: true, data: { archived: true } });
});

export const createMilestone = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanContribute(memberRole(workspace, req.auth.userId));
  const project = await getProject(workspace._id, req.params.projectId);
  const parsed = z.object({ title: z.string().trim().min(1).max(140), description: z.string().max(2000).optional().default(""), dueDate: z.string().datetime().nullable().optional() }).safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Milestone details are invalid.", "MILESTONE_INVALID");
  const position = await ProjectMilestone.countDocuments({ project: project._id });
  const milestone = await ProjectMilestone.create({ workspace: workspace._id, project: project._id, createdBy: req.auth.userId, position, ...parsed.data, dueDate: parsed.data.dueDate || null });
  await addActivity({ workspace: workspace._id, project: project._id, actor: req.auth.userId, type: "milestone.created", entityType: "milestone", entityId: milestone._id, summary: `Added milestone ${milestone.title}.` });
  res.status(201).json({ success: true, data: { milestone: { id: String(milestone._id), title: milestone.title, description: milestone.description, status: milestone.status, dueDate: milestone.dueDate } } });
});

export const updateMilestone = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanContribute(memberRole(workspace, req.auth.userId));
  const project = await getProject(workspace._id, req.params.projectId);
  const parsed = z.object({
    title: z.string().trim().min(1).max(140).optional(),
    description: z.string().max(2000).optional(),
    status: z.enum(["upcoming", "in_progress", "completed", "at_risk"]).optional(),
    dueDate: z.string().datetime().nullable().optional()
  }).safeParse(req.body);
  if (!parsed.success || !Object.keys(parsed.data || {}).length) throw new ApiError(400, "Milestone changes are invalid.", "MILESTONE_UPDATE_INVALID", parsed.error?.flatten?.());
  const milestone = await ProjectMilestone.findOne({ _id: req.params.milestoneId, workspace: workspace._id, project: project._id });
  if (!milestone) throw new ApiError(404, "Milestone not found.", "MILESTONE_NOT_FOUND");
  Object.assign(milestone, parsed.data);
  if (Object.hasOwn(parsed.data, "dueDate")) milestone.dueDate = parsed.data.dueDate || null;
  await milestone.save();
  await addActivity({ workspace: workspace._id, project: project._id, actor: req.auth.userId, type: "milestone.updated", entityType: "milestone", entityId: milestone._id, summary: `Updated milestone ${milestone.title}.` });
  res.json({ success: true, data: { milestone: { id: String(milestone._id), projectId: String(project._id), title: milestone.title, description: milestone.description || "", status: milestone.status, dueDate: milestone.dueDate, position: milestone.position, createdAt: milestone.createdAt } } });
});

async function getOrCreateProjectChannel(workspace, project, userId) {
  const name = `project-${String(project._id).slice(-8)}`;
  return WorkspaceChannel.findOneAndUpdate(
    { workspace: workspace._id, project: project._id, name, archivedAt: null },
    { $setOnInsert: { workspace: workspace._id, project: project._id, name, description: `${project.name} discussion`, type: "public", createdBy: userId, members: [userId] } },
    { new: true, upsert: true }
  );
}

export const listProjectMessages = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  const project = await getProject(workspace._id, req.params.projectId);
  const channel = await getOrCreateProjectChannel(workspace, project, req.auth.userId);
  const messages = await WorkspaceMessage.find({ channel: channel._id, deletedAt: null }).sort({ createdAt: -1 }).limit(100).populate("author", "name avatarUrl").lean();
  res.json({ success: true, data: { channelId: String(channel._id), messages: messages.reverse().map((item) => ({ id: String(item._id), body: item.body, parentId: item.parent ? String(item.parent) : null, author: { id: String(item.author._id), name: item.author.name, avatarUrl: item.author.avatarUrl || null }, createdAt: item.createdAt })) } });
});

export const createProjectMessage = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanContribute(memberRole(workspace, req.auth.userId));
  const project = await getProject(workspace._id, req.params.projectId);
  const parsed = messageSchema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Message is invalid.", "MESSAGE_INVALID");
  const channel = await getOrCreateProjectChannel(workspace, project, req.auth.userId);
  let parent = null;
  if (parsed.data.parentId) {
    parent = await WorkspaceMessage.findOne({ _id: parsed.data.parentId, channel: channel._id, deletedAt: null }).select("_id");
    if (!parent) throw new ApiError(404, "Parent message not found.", "MESSAGE_PARENT_NOT_FOUND");
  }
  const message = await WorkspaceMessage.create({ workspace: workspace._id, channel: channel._id, author: req.auth.userId, body: parsed.data.body, parent: parent?._id || null });
  const populated = await WorkspaceMessage.findById(message._id).populate("author", "name avatarUrl").lean();
  await addActivity({ workspace: workspace._id, project: project._id, actor: req.auth.userId, type: "message.created", entityType: "message", entityId: message._id, summary: `Posted in ${project.name}.` });
  const dto = { id: String(message._id), body: message.body, parentId: message.parent ? String(message.parent) : null, author: { id: String(populated.author._id), name: populated.author.name, avatarUrl: populated.author.avatarUrl || null }, createdAt: message.createdAt };
  emitWorkspace(req.app.get("io"), workspace, "ecosystem:message-created", { projectId: String(project._id), message: dto });
  res.status(201).json({ success: true, data: { message: dto } });
});

export const listWorkspaceChannels = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  const channels = await WorkspaceChannel.find({ workspace: workspace._id, archivedAt: null, $or: [{ type: "public" }, { members: req.auth.userId }, { createdBy: req.auth.userId }] }).sort({ name: 1 }).populate("members", "name").lean();
  res.json({ success: true, data: { channels: channels.map((item) => ({ id: String(item._id), name: item.type === "direct" ? (item.members || []).filter((member) => String(member._id) !== String(req.auth.userId)).map((member) => member.name).join(", ") || "Direct message" : item.name, description: item.description, type: item.type, projectId: item.project ? String(item.project) : null })) } });
});

export const createWorkspaceChannel = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanContribute(memberRole(workspace, req.auth.userId));
  const parsed = z.object({ name: z.string().trim().min(1).max(60).regex(/^[a-zA-Z0-9][a-zA-Z0-9 _-]*$/), description: z.string().max(300).optional().default(""), type: z.enum(["public", "private"]).optional().default("public"), memberIds: z.array(z.string()).max(100).optional().default([]) }).safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Channel details are invalid.", "CHANNEL_INVALID");
  const requestedMembers = [...new Set([String(req.auth.userId), ...parsed.data.memberIds])];
  if (requestedMembers.some((id) => !objectId(id) || !membershipList(workspace).some((member) => String(member.user) === id))) throw new ApiError(400, "Every private channel member must belong to this workspace.", "CHANNEL_MEMBER_INVALID");
  const channel = await WorkspaceChannel.create({ workspace: workspace._id, name: parsed.data.name.toLowerCase().replace(/\s+/g, "-"), description: parsed.data.description, type: parsed.data.type, createdBy: req.auth.userId, members: requestedMembers });
  await addActivity({ workspace: workspace._id, actor: req.auth.userId, type: "channel.created", entityType: "channel", entityId: channel._id, summary: `Created #${channel.name}.` });
  res.status(201).json({ success: true, data: { channel: { id: String(channel._id), name: channel.name, description: channel.description, type: channel.type } } });
});

export const createDirectMessage = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanContribute(memberRole(workspace, req.auth.userId));
  const parsed = z.object({ memberId: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success || !objectId(parsed.data?.memberId)) throw new ApiError(400, "Choose a valid workspace member.", "DIRECT_MESSAGE_MEMBER_INVALID");
  const recipientId = parsed.data.memberId;
  if (String(recipientId) === String(req.auth.userId)) throw new ApiError(400, "You cannot start a direct message with yourself.", "DIRECT_MESSAGE_SELF_INVALID");
  const allowed = membershipList(workspace).some((item) => String(item.user) === String(recipientId));
  if (!allowed) throw new ApiError(403, "Direct messages are limited to workspace members.", "DIRECT_MESSAGE_ACCESS_DENIED");
  const members = [String(req.auth.userId), String(recipientId)].sort();
  const name = `dm-${members.join("-")}`;
  let channel = await WorkspaceChannel.findOne({ workspace: workspace._id, type: "direct", members: { $all: members, $size: 2 }, archivedAt: null });
  if (!channel) {
    try {
      channel = await WorkspaceChannel.create({ workspace: workspace._id, name, description: "Direct conversation", type: "direct", createdBy: req.auth.userId, members });
    } catch (error) {
      if (error?.code !== 11000) throw error;
      channel = await WorkspaceChannel.findOne({ workspace: workspace._id, type: "direct", members: { $all: members, $size: 2 }, archivedAt: null });
      if (!channel) throw error;
    }
  }
  const populated = await WorkspaceChannel.findById(channel._id).populate("members", "name").lean();
  const displayName = (populated.members || []).filter((member) => String(member._id) !== String(req.auth.userId)).map((member) => member.name).join(", ") || "Direct message";
  res.status(200).json({ success: true, data: { channel: { id: String(channel._id), name: displayName, type: "direct", description: channel.description } } });
});

export const listChannelMessages = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  const channel = await WorkspaceChannel.findOne({ _id: req.params.channelId, workspace: workspace._id, archivedAt: null });
  if (!channel) throw new ApiError(404, "Channel not found.", "CHANNEL_NOT_FOUND");
  if (["private", "direct"].includes(channel.type) && !channel.members.some((id) => String(id) === String(req.auth.userId)) && String(channel.createdBy) !== String(req.auth.userId)) throw new ApiError(403, "You cannot access this channel.", "CHANNEL_ACCESS_DENIED");
  const messages = await WorkspaceMessage.find({ channel: channel._id, deletedAt: null }).sort({ createdAt: -1 }).limit(100).populate("author", "name avatarUrl").lean();
  res.json({ success: true, data: { messages: messages.reverse().map((item) => ({ id: String(item._id), body: item.body, parentId: item.parent ? String(item.parent) : null, author: { id: String(item.author._id), name: item.author.name, avatarUrl: item.author.avatarUrl || null }, createdAt: item.createdAt })) } });
});

export const createChannelMessage = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanContribute(memberRole(workspace, req.auth.userId));
  const channel = await WorkspaceChannel.findOne({ _id: req.params.channelId, workspace: workspace._id, archivedAt: null });
  if (!channel) throw new ApiError(404, "Channel not found.", "CHANNEL_NOT_FOUND");
  if (["private", "direct"].includes(channel.type) && !channel.members.some((id) => String(id) === String(req.auth.userId)) && String(channel.createdBy) !== String(req.auth.userId)) throw new ApiError(403, "You cannot access this channel.", "CHANNEL_ACCESS_DENIED");
  const parsed = messageSchema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Message is invalid.", "MESSAGE_INVALID");
  let parent = null;
  if (parsed.data.parentId) {
    parent = await WorkspaceMessage.findOne({ _id: parsed.data.parentId, channel: channel._id, deletedAt: null }).select("_id");
    if (!parent) throw new ApiError(404, "Parent message not found.", "MESSAGE_PARENT_NOT_FOUND");
  }
  const message = await WorkspaceMessage.create({ workspace: workspace._id, channel: channel._id, author: req.auth.userId, body: parsed.data.body, parent: parent?._id || null });
  const populated = await WorkspaceMessage.findById(message._id).populate("author", "name avatarUrl").lean();
  const dto = { id: String(message._id), body: message.body, parentId: message.parent ? String(message.parent) : null, author: { id: String(populated.author._id), name: populated.author.name, avatarUrl: populated.author.avatarUrl || null }, createdAt: message.createdAt };
  emitChannelMessage(req.app.get("io"), workspace, channel, { channelId: String(channel._id), message: dto });
  res.status(201).json({ success: true, data: { message: dto } });
});

export const listActivity = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  const items = await ProjectActivity.find({ workspace: workspace._id }).sort({ createdAt: -1 }).limit(100).populate("actor", "name avatarUrl").lean();
  res.json({ success: true, data: { activity: items.map((item) => ({ id: String(item._id), projectId: item.project ? String(item.project) : null, type: item.type, summary: item.summary, actor: item.actor ? { id: String(item.actor._id), name: item.actor.name, avatarUrl: item.actor.avatarUrl || null } : null, createdAt: item.createdAt })) } });
});

export const linkGithubRepository = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanContribute(memberRole(workspace, req.auth.userId));
  const parsed = z.object({ url: z.string().url().max(2000), projectId: z.string().nullable().optional(), title: z.string().trim().max(180).optional() }).safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Repository details are invalid.", "GITHUB_RESOURCE_INVALID");
  const url = new URL(parsed.data.url);
  const segments = url.pathname.split("/").filter(Boolean);
  if (url.protocol !== "https:" || url.hostname.toLowerCase() !== "github.com" || segments.length < 2 || !/^[A-Za-z0-9_.-]+$/.test(segments[0]) || !/^[A-Za-z0-9_.-]+$/.test(segments[1])) throw new ApiError(400, "Use a public GitHub repository URL such as https://github.com/owner/repository.", "GITHUB_REPOSITORY_URL_INVALID");
  const repository = `${segments[0]}/${segments[1].replace(/\.git$/i, "")}`;
  const project = parsed.data.projectId ? await getProject(workspace._id, parsed.data.projectId) : null;
  const resource = await ProjectResource.findOneAndUpdate(
    { workspace: workspace._id, project: project?._id || null, provider: "github", externalId: repository },
    { $set: { title: parsed.data.title?.trim() || repository, url: `https://github.com/${repository}`, resourceType: "repository", createdBy: req.auth.userId } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  if (project) await addActivity({ workspace: workspace._id, project: project._id, actor: req.auth.userId, type: "resource.github.linked", entityType: "resource", entityId: resource._id, summary: `Linked GitHub repository ${repository}.` });
  res.status(201).json({ success: true, data: { resource: { id: String(resource._id), projectId: resource.project ? String(resource.project) : null, provider: "github", title: resource.title, url: resource.url, externalId: resource.externalId } } });
});

export const listResources = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  const filter = { workspace: workspace._id };
  if (req.query.projectId && objectId(req.query.projectId)) filter.project = req.query.projectId;
  const items = await ProjectResource.find(filter).sort({ createdAt: -1 }).limit(200).lean();
  res.json({ success: true, data: { resources: items.map((item) => ({ id: String(item._id), projectId: item.project ? String(item.project) : null, provider: item.provider, resourceType: item.resourceType, title: item.title, url: item.url, externalId: item.externalId, previewUrl: item.previewUrl, createdAt: item.createdAt })) } });
});

export const listApiKeys = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  const keys = await DeveloperApiKey.find({ workspace: workspace._id, user: req.auth.userId, revokedAt: null }).sort({ createdAt: -1 }).lean();
  res.json({ success: true, data: { keys: keys.map((item) => ({ id: String(item._id), name: item.name, prefix: item.prefix, scopes: item.scopes, lastUsedAt: item.lastUsedAt, createdAt: item.createdAt, expiresAt: item.expiresAt })) } });
});

export const createApiKey = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanManage(memberRole(workspace, req.auth.userId));
  const parsed = z.object({ name: z.string().trim().min(2).max(80), scopes: z.array(z.enum(["projects:read", "projects:write", "tasks:read", "tasks:write", "messages:read", "messages:write", "resources:read", "resources:write", "teams:read", "teams:write", "documents:read", "documents:write"])).min(1).max(12).optional() }).safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "API key details are invalid.", "API_KEY_INVALID");
  const token = `arc_live_${createOpaqueToken(36)}`;
  const prefix = token.slice(0, 16);
  const key = await DeveloperApiKey.create({ workspace: workspace._id, user: req.auth.userId, name: parsed.data.name, prefix, tokenHash: hashToken(token), scopes: parsed.data.scopes || ["projects:read", "tasks:read", "resources:write"] });
  await addActivity({ workspace: workspace._id, actor: req.auth.userId, type: "developer.api_key.created", summary: `Created developer API key ${key.name}.` });
  res.status(201).json({ success: true, data: { key: { id: String(key._id), name: key.name, prefix: key.prefix, scopes: key.scopes, createdAt: key.createdAt }, token } });
});

export const revokeApiKey = asyncHandler(async (req, res) => {
  const workspace = await getWorkspace(req.auth.userId, req.headers["x-arcdraw-workspace"]);
  assertCanManage(memberRole(workspace, req.auth.userId));
  const key = await DeveloperApiKey.findOne({ _id: req.params.keyId, workspace: workspace._id, user: req.auth.userId, revokedAt: null });
  if (!key) throw new ApiError(404, "API key not found.", "API_KEY_NOT_FOUND");
  key.revokedAt = new Date();
  await key.save();
  res.json({ success: true, data: { revoked: true } });
});

export const importFigmaResource = asyncHandler(async (req, res) => {
  const workspaceId = req.developer?.workspaceId || req.auth?.workspaceId;
  const userId = req.developer?.userId || req.auth?.userId;
  if (!workspaceId || !userId) throw new ApiError(401, "Developer API key required.", "API_KEY_REQUIRED");
  const parsed = z.object({ projectId: z.string().nullable().optional(), fileKey: z.string().min(1).max(200), fileName: z.string().min(1).max(180), pageName: z.string().max(180).optional().default(""), url: z.string().url().max(2000).optional().default(""), selectedNodes: z.array(z.object({ id: z.string().max(200), name: z.string().max(180), type: z.string().max(40), width: z.number().nonnegative().optional(), height: z.number().nonnegative().optional(), svg: z.string().max(450000).optional() })).max(20).default([]) }).safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Figma selection payload is invalid.", "FIGMA_IMPORT_INVALID", parsed.error.flatten());
  if (parsed.data.url) {
    let figmaUrl;
    try { figmaUrl = new URL(parsed.data.url); } catch { throw new ApiError(400, "Use a valid Figma file URL.", "FIGMA_URL_INVALID"); }
    if (figmaUrl.protocol !== "https:" || !["figma.com", "www.figma.com"].includes(figmaUrl.hostname.toLowerCase())) {
      throw new ApiError(400, "Only HTTPS Figma file URLs can be imported.", "FIGMA_URL_INVALID");
    }
  }
  const project = parsed.data.projectId ? await Project.findOne({ _id: parsed.data.projectId, workspace: workspaceId, archivedAt: null }) : null;
  if (parsed.data.projectId && !project) throw new ApiError(404, "Project not found in this workspace.", "PROJECT_NOT_FOUND");
  const resource = await ProjectResource.create({
    workspace: workspaceId, project: project?._id || null, createdBy: userId,
    provider: "figma", resourceType: "design", title: parsed.data.fileName,
    url: parsed.data.url, externalId: parsed.data.fileKey,
    metadata: { pageName: parsed.data.pageName, selectedNodes: parsed.data.selectedNodes.map(({ id, name, type, width, height, svg }) => ({ id, name, type, width, height, svg })) }
  });
  if (project) await addActivity({ workspace: workspaceId, project: project._id, actor: userId, type: "resource.figma.imported", entityType: "resource", entityId: resource._id, summary: `Imported ${parsed.data.fileName} from Figma.` });
  res.status(201).json({ success: true, data: { resource: { id: String(resource._id), projectId: resource.project ? String(resource.project) : null, title: resource.title, provider: resource.provider, url: resource.url, selectedCount: parsed.data.selectedNodes.length } } });
});

export const developerBoards = asyncHandler(async (req, res) => {
  const boards = await Board.find({ $or: [{ owner: req.developer.userId }, { "members.user": req.developer.userId }] })
    .sort({ updatedAt: -1 }).limit(200)
    .select("title kind workMode owner members updatedAt lastCommitAt").lean();
  res.set("Cache-Control", "no-store").json({ success: true, data: { boards: boards.map((board) => {
    const member = (board.members || []).find((item) => String(item.user) === String(req.developer.userId));
    return {
      id: String(board._id), title: board.title, kind: board.kind || "board",
      workMode: board.workMode || "live",
      role: String(board.owner) === String(req.developer.userId) ? "owner" : (member?.role || "viewer"),
      updatedAt: board.updatedAt, lastCommitAt: board.lastCommitAt
    };
  }) } });
});

export const developerProjectBoards = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ _id: req.params.projectId, workspace: req.developer.workspaceId, archivedAt: null }).select("linkedBoards").lean();
  if (!project) throw new ApiError(404, "Project not found.", "PROJECT_NOT_FOUND");
  const boards = await Board.find({ _id: { $in: project.linkedBoards || [] }, $or: [{ owner: req.developer.userId }, { "members.user": req.developer.userId }] }).select("title kind workMode updatedAt lastCommitAt").lean();
  res.json({ success: true, data: { boards: boards.map((board) => ({ id: String(board._id), title: board.title, kind: board.kind || "board", workMode: board.workMode || "live", updatedAt: board.updatedAt, lastCommitAt: board.lastCommitAt })) } });
});

export const developerLinkProjectBoard = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ _id: req.params.projectId, workspace: req.developer.workspaceId, archivedAt: null });
  if (!project) throw new ApiError(404, "Project not found.", "PROJECT_NOT_FOUND");
  const parsed = z.object({ boardId: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success || !objectId(parsed.data?.boardId)) throw new ApiError(400, "Choose a valid ArcDraw Room.", "PROJECT_BOARD_INVALID");
  const board = await Board.findOne({ _id: parsed.data.boardId, $or: [{ owner: req.developer.userId }, { "members.user": req.developer.userId }] }).select("title kind workMode updatedAt").lean();
  if (!board) throw new ApiError(404, "Room not found or API key owner cannot access it.", "PROJECT_BOARD_NOT_ACCESSIBLE");
  await Project.updateOne({ _id: project._id, workspace: project.workspace }, { $addToSet: { linkedBoards: board._id } });
  await addActivity({ workspace: project.workspace, project: project._id, actor: req.developer.userId, type: "board.linked", entityType: "board", entityId: board._id, summary: `Linked the Room ${board.title} through the Developer API.` });
  res.status(200).json({ success: true, data: { board: { id: String(board._id), title: board.title, kind: board.kind || "board", workMode: board.workMode || "live" } } });
});

export const developerUnlinkProjectBoard = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ _id: req.params.projectId, workspace: req.developer.workspaceId, archivedAt: null });
  if (!project) throw new ApiError(404, "Project not found.", "PROJECT_NOT_FOUND");
  if (!objectId(req.params.boardId)) throw new ApiError(400, "Room ID is invalid.", "PROJECT_BOARD_INVALID");
  const result = await Project.updateOne({ _id: project._id, workspace: project.workspace }, { $pull: { linkedBoards: req.params.boardId } });
  if (!result.modifiedCount) throw new ApiError(404, "Linked Room not found.", "PROJECT_BOARD_NOT_LINKED");
  await addActivity({ workspace: project.workspace, project: project._id, actor: req.developer.userId, type: "board.unlinked", entityType: "board", entityId: req.params.boardId, summary: "Unlinked a Room through the Developer API." });
  res.json({ success: true, data: { unlinked: true } });
});

export const developerCreateProject = asyncHandler(async (req, res) => {
  if (!req.developer.scopes.includes("projects:write")) throw new ApiError(403, "API key needs the projects:write scope.", "API_SCOPE_REQUIRED");
  const parsed = projectCreateSchema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Project details are invalid.", "PROJECT_PAYLOAD_INVALID", parsed.error.flatten());
  const workspace = await Workspace.findById(req.developer.workspaceId);
  if (!workspace) throw new ApiError(404, "Workspace not found.", "WORKSPACE_NOT_FOUND");
  const teams = await assertTeamIds(workspace._id, parsed.data.teamIds);
  const projectKey = await allocateProjectKey(workspace._id);
  const project = await Project.create({ workspace: workspace._id, key: projectKey, ...parsed.data, teams, startDate: parsed.data.startDate || null, dueDate: parsed.data.dueDate || null, owner: req.developer.userId, members: [{ user: req.developer.userId, role: "lead" }] });
  await addActivity({ workspace: workspace._id, project: project._id, actor: req.developer.userId, type: "project.created", entityType: "project", entityId: project._id, summary: `Created project ${project.name} through the Developer API.` });
  emitWorkspace(req.app.get("io"), workspace, "ecosystem:project-created", { project: projectDto(project) });
  res.status(201).json({ success: true, data: { project: projectDto(project) } });
});

export const developerUpdateProject = asyncHandler(async (req, res) => {
  if (!req.developer.scopes.includes("projects:write")) throw new ApiError(403, "API key needs the projects:write scope.", "API_SCOPE_REQUIRED");
  const project = await Project.findOne({ _id: req.params.projectId, workspace: req.developer.workspaceId, archivedAt: null });
  if (!project) throw new ApiError(404, "Project not found.", "PROJECT_NOT_FOUND");
  const parsed = z.object({ name: z.string().trim().min(2).max(120).optional(), description: z.string().max(4000).optional(), status: z.enum(["planned", "active", "on_hold", "completed", "cancelled"]).optional(), priority: z.enum(["low", "medium", "high", "urgent"]).optional(), dueDate: z.string().datetime().nullable().optional(), startDate: z.string().datetime().nullable().optional(), color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(), teamIds: z.array(z.string()).max(50).optional() }).safeParse(req.body);
  if (!parsed.success || !Object.keys(parsed.data || {}).length) throw new ApiError(400, "Project changes are invalid.", "PROJECT_UPDATE_INVALID");
  const { teamIds, ...projectChanges } = parsed.data;
  if (teamIds) project.teams = await assertTeamIds(project.workspace, teamIds);
  Object.assign(project, projectChanges);
  await project.save();
  await addActivity({ workspace: project.workspace, project: project._id, actor: req.developer.userId, type: "project.updated", entityType: "project", entityId: project._id, summary: `Updated project ${project.name} through the Developer API.` });
  res.json({ success: true, data: { project: projectDto(project) } });
});

export const developerArchiveProject = asyncHandler(async (req, res) => {
  if (!req.developer.scopes.includes("projects:write")) throw new ApiError(403, "API key needs the projects:write scope.", "API_SCOPE_REQUIRED");
  const project = await Project.findOne({ _id: req.params.projectId, workspace: req.developer.workspaceId, archivedAt: null });
  if (!project) throw new ApiError(404, "Project not found.", "PROJECT_NOT_FOUND");
  project.archivedAt = new Date();
  await project.save();
  await ProjectTask.updateMany({ project: project._id, archivedAt: null }, { $set: { archivedAt: new Date() } });
  await addActivity({ workspace: project.workspace, project: project._id, actor: req.developer.userId, type: "project.archived", summary: `Archived project ${project.name} through the Developer API.` });
  res.json({ success: true, data: { archived: true } });
});

export const developerCreateTask = asyncHandler(async (req, res) => {
  if (!req.developer.scopes.includes("tasks:write")) throw new ApiError(403, "API key needs the tasks:write scope.", "API_SCOPE_REQUIRED");
  const project = await Project.findOne({ _id: req.params.projectId, workspace: req.developer.workspaceId, archivedAt: null });
  if (!project) throw new ApiError(404, "Project not found.", "PROJECT_NOT_FOUND");
  const parsed = taskCreateSchema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Task details are invalid.", "TASK_PAYLOAD_INVALID", parsed.error.flatten());
  const data = parsed.data;
  if (data.milestoneId && !objectId(data.milestoneId)) throw new ApiError(400, "Choose a valid milestone.", "TASK_MILESTONE_INVALID");
  if (data.milestoneId && !(await ProjectMilestone.exists({ _id: data.milestoneId, project: project._id }))) throw new ApiError(400, "Milestone does not belong to this project.", "TASK_MILESTONE_INVALID");
  if (data.assigneeId && !objectId(data.assigneeId)) throw new ApiError(400, "Choose a valid workspace member as assignee.", "TASK_ASSIGNEE_INVALID");
  if (data.assigneeId && !(await Workspace.exists({ _id: project.workspace, $or: [{ owner: data.assigneeId }, { "members.user": data.assigneeId }] }))) throw new ApiError(400, "Assignee must be a workspace member.", "TASK_ASSIGNEE_INVALID");
  const dependencyIds = data.dependencies.filter(objectId);
  if (dependencyIds.length !== data.dependencies.length) throw new ApiError(400, "One or more task dependencies are invalid.", "TASK_DEPENDENCY_INVALID");
  if (dependencyIds.length && (await ProjectTask.countDocuments({ _id: { $in: dependencyIds }, project: project._id, archivedAt: null })) !== dependencyIds.length) throw new ApiError(400, "Dependencies must reference active tasks in this project.", "TASK_DEPENDENCY_INVALID");
  const count = await ProjectTask.countDocuments({ project: project._id, archivedAt: null });
  const taskKey = await allocateTaskKey(project);
  const task = await ProjectTask.create({ workspace: project.workspace, project: project._id, key: taskKey, title: data.title, description: data.description, status: data.status, priority: data.priority, assignee: data.assigneeId || null, reporter: req.developer.userId, milestone: data.milestoneId || null, dueDate: data.dueDate || null, startDate: data.startDate || null, labels: data.labels, dependencies: dependencyIds, completedAt: data.status === "done" ? new Date() : null, position: count });
  await addActivity({ workspace: project.workspace, project: project._id, actor: req.developer.userId, type: "task.created", entityType: "task", entityId: task._id, summary: `Created task ${task.title} through the Developer API.` });
  const workspace = await Workspace.findById(project.workspace).lean();
  const populated = await ProjectTask.findById(task._id).populate("assignee", "name email avatarUrl").lean();
  emitWorkspace(req.app.get("io"), workspace, "ecosystem:task-created", { projectId: String(project._id), task: taskDto(populated) });
  res.status(201).json({ success: true, data: { task: taskDto(populated) } });
});

export const developerUpdateTask = asyncHandler(async (req, res) => {
  if (!req.developer.scopes.includes("tasks:write")) throw new ApiError(403, "API key needs the tasks:write scope.", "API_SCOPE_REQUIRED");
  const parsed = z.object({ title: z.string().trim().min(1).max(180).optional(), description: z.string().max(10000).optional(), status: z.enum(["todo", "in_progress", "in_review", "done", "cancelled"]).optional(), priority: z.enum(["low", "medium", "high", "urgent"]).optional(), assigneeId: z.string().nullable().optional(), milestoneId: z.string().nullable().optional(), dueDate: z.string().datetime().nullable().optional(), labels: z.array(z.string().trim().min(1).max(32)).max(20).optional() }).safeParse(req.body);
  if (!parsed.success || !Object.keys(parsed.data || {}).length) throw new ApiError(400, "Task changes are invalid.", "TASK_UPDATE_INVALID");
  const task = await ProjectTask.findOne({ _id: req.params.taskId, workspace: req.developer.workspaceId, archivedAt: null });
  if (!task) throw new ApiError(404, "Task not found.", "TASK_NOT_FOUND");
  if (parsed.data.assigneeId && !objectId(parsed.data.assigneeId)) throw new ApiError(400, "Choose a valid workspace member as assignee.", "TASK_ASSIGNEE_INVALID");
  if (parsed.data.assigneeId && !(await Workspace.exists({ _id: task.workspace, $or: [{ owner: parsed.data.assigneeId }, { "members.user": parsed.data.assigneeId }] }))) throw new ApiError(400, "Assignee must be a workspace member.", "TASK_ASSIGNEE_INVALID");
  if (parsed.data.milestoneId && !objectId(parsed.data.milestoneId)) throw new ApiError(400, "Choose a valid milestone.", "TASK_MILESTONE_INVALID");
  if (parsed.data.milestoneId && !(await ProjectMilestone.exists({ _id: parsed.data.milestoneId, project: task.project }))) throw new ApiError(400, "Milestone does not belong to this project.", "TASK_MILESTONE_INVALID");
  Object.assign(task, parsed.data);
  if (Object.hasOwn(parsed.data, "assigneeId")) task.assignee = parsed.data.assigneeId || null;
  if (Object.hasOwn(parsed.data, "milestoneId")) task.milestone = parsed.data.milestoneId || null;
  if (parsed.data.status === "done") task.completedAt = new Date();
  if (parsed.data.status && parsed.data.status !== "done") task.completedAt = null;
  await task.save();
  await addActivity({ workspace: task.workspace, project: task.project, actor: req.developer.userId, type: "task.updated", entityType: "task", entityId: task._id, summary: `Updated task ${task.title} through the Developer API.` });
  const workspace = await Workspace.findById(task.workspace).lean();
  const populated = await ProjectTask.findById(task._id).populate("assignee", "name email avatarUrl").lean();
  emitWorkspace(req.app.get("io"), workspace, "ecosystem:task-updated", { projectId: String(task.project), task: taskDto(populated) });
  res.json({ success: true, data: { task: taskDto(populated) } });
});

export const developerArchiveTask = asyncHandler(async (req, res) => {
  if (!req.developer.scopes.includes("tasks:write")) throw new ApiError(403, "API key needs the tasks:write scope.", "API_SCOPE_REQUIRED");
  const task = await ProjectTask.findOne({ _id: req.params.taskId, workspace: req.developer.workspaceId, archivedAt: null });
  if (!task) throw new ApiError(404, "Task not found.", "TASK_NOT_FOUND");
  task.archivedAt = new Date();
  await task.save();
  await addActivity({ workspace: task.workspace, project: task.project, actor: req.developer.userId, type: "task.archived", entityType: "task", entityId: task._id, summary: `Archived task ${task.title} through the Developer API.` });
  res.json({ success: true, data: { archived: true } });
});

export const developerChannels = asyncHandler(async (req, res) => {
  if (!req.developer.scopes.includes("messages:read")) throw new ApiError(403, "API key needs the messages:read scope.", "API_SCOPE_REQUIRED");
  const channels = await WorkspaceChannel.find({ workspace: req.developer.workspaceId, archivedAt: null, $or: [{ type: "public" }, { members: req.developer.userId }, { createdBy: req.developer.userId }] }).sort({ name: 1 }).lean();
  res.json({ success: true, data: { channels: channels.map((item) => ({ id: String(item._id), name: item.name, type: item.type, description: item.description, projectId: item.project ? String(item.project) : null })) } });
});

export const developerCreateChannel = asyncHandler(async (req, res) => {
  const workspace = await Workspace.findById(req.developer.workspaceId);
  if (!workspace) throw new ApiError(404, "Workspace not found.", "WORKSPACE_NOT_FOUND");
  const parsed = z.object({ name: z.string().trim().min(1).max(60).regex(/^[a-zA-Z0-9][a-zA-Z0-9 _-]*$/), description: z.string().max(300).optional().default(""), type: z.enum(["public", "private"]).optional().default("public"), memberIds: z.array(z.string()).max(100).optional().default([]) }).safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Channel details are invalid.", "CHANNEL_INVALID");
  const members = [...new Set([String(req.developer.userId), ...parsed.data.memberIds])];
  if (members.some((id) => !objectId(id) || !membershipList(workspace).some((member) => String(member.user) === id))) throw new ApiError(400, "Every channel member must belong to this workspace.", "CHANNEL_MEMBER_INVALID");
  const channel = await WorkspaceChannel.create({ workspace: workspace._id, name: parsed.data.name.toLowerCase().replace(/\s+/g, "-"), description: parsed.data.description, type: parsed.data.type, createdBy: req.developer.userId, members });
  await addActivity({ workspace: workspace._id, actor: req.developer.userId, type: "channel.created", entityType: "channel", entityId: channel._id, summary: `Created #${channel.name} through the Developer API.` });
  res.status(201).json({ success: true, data: { channel: { id: String(channel._id), name: channel.name, type: channel.type, description: channel.description } } });
});

export const developerCreateDirectMessage = asyncHandler(async (req, res) => {
  const workspace = await Workspace.findById(req.developer.workspaceId);
  const parsed = z.object({ memberId: z.string().min(1) }).safeParse(req.body);
  if (!workspace || !parsed.success || !objectId(parsed.data?.memberId)) throw new ApiError(400, "Choose a valid workspace member.", "DIRECT_MESSAGE_MEMBER_INVALID");
  const recipientId = String(parsed.data.memberId);
  if (recipientId === String(req.developer.userId)) throw new ApiError(400, "You cannot start a direct message with yourself.", "DIRECT_MESSAGE_SELF_INVALID");
  if (!membershipList(workspace).some((member) => String(member.user) === recipientId)) throw new ApiError(403, "Direct messages are limited to workspace members.", "DIRECT_MESSAGE_ACCESS_DENIED");
  const members = [String(req.developer.userId), recipientId].sort();
  let channel = await WorkspaceChannel.findOne({ workspace: workspace._id, type: "direct", members: { $all: members, $size: 2 }, archivedAt: null });
  if (!channel) {
    try {
      channel = await WorkspaceChannel.create({ workspace: workspace._id, name: `dm-${members.join("-")}`, description: "Direct conversation", type: "direct", createdBy: req.developer.userId, members });
    } catch (error) {
      if (error?.code !== 11000) throw error;
      channel = await WorkspaceChannel.findOne({ workspace: workspace._id, type: "direct", members: { $all: members, $size: 2 }, archivedAt: null });
      if (!channel) throw error;
    }
  }
  const populated = await WorkspaceChannel.findById(channel._id).populate("members", "name").lean();
  const displayName = (populated.members || []).filter((member) => String(member._id) !== String(req.developer.userId)).map((member) => member.name).join(", ") || "Direct message";
  res.status(200).json({ success: true, data: { channel: { id: String(channel._id), name: displayName, type: "direct", description: channel.description } } });
});

export const developerChannelMessages = asyncHandler(async (req, res) => {
  if (!req.developer.scopes.includes("messages:read")) throw new ApiError(403, "API key needs the messages:read scope.", "API_SCOPE_REQUIRED");
  const channel = await WorkspaceChannel.findOne({ _id: req.params.channelId, workspace: req.developer.workspaceId, archivedAt: null });
  if (!channel) throw new ApiError(404, "Channel not found.", "CHANNEL_NOT_FOUND");
  if (["private", "direct"].includes(channel.type) && !channel.members.some((id) => String(id) === String(req.developer.userId)) && String(channel.createdBy) !== String(req.developer.userId)) throw new ApiError(403, "API key owner cannot access this channel.", "CHANNEL_ACCESS_DENIED");
  const messages = await WorkspaceMessage.find({ channel: channel._id, deletedAt: null }).sort({ createdAt: -1 }).limit(100).populate("author", "name avatarUrl").lean();
  res.json({ success: true, data: { messages: messages.reverse().map((item) => ({ id: String(item._id), body: item.body, parentId: item.parent ? String(item.parent) : null, author: item.author ? { id: String(item.author._id), name: item.author.name } : null, createdAt: item.createdAt })) } });
});

export const developerSendChannelMessage = asyncHandler(async (req, res) => {
  if (!req.developer.scopes.includes("messages:write")) throw new ApiError(403, "API key needs the messages:write scope.", "API_SCOPE_REQUIRED");
  const channel = await WorkspaceChannel.findOne({ _id: req.params.channelId, workspace: req.developer.workspaceId, archivedAt: null });
  if (!channel) throw new ApiError(404, "Channel not found.", "CHANNEL_NOT_FOUND");
  if (["private", "direct"].includes(channel.type) && !channel.members.some((id) => String(id) === String(req.developer.userId)) && String(channel.createdBy) !== String(req.developer.userId)) throw new ApiError(403, "API key owner cannot access this channel.", "CHANNEL_ACCESS_DENIED");
  const parsed = messageSchema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Message is invalid.", "MESSAGE_INVALID");
  let parent = null;
  if (parsed.data.parentId) {
    parent = await WorkspaceMessage.findOne({ _id: parsed.data.parentId, channel: channel._id, deletedAt: null }).select("_id");
    if (!parent) throw new ApiError(404, "Parent message not found.", "MESSAGE_PARENT_NOT_FOUND");
  }
  const message = await WorkspaceMessage.create({ workspace: channel.workspace, channel: channel._id, author: req.developer.userId, body: parsed.data.body, parent: parent?._id || null });
  const populated = await WorkspaceMessage.findById(message._id).populate("author", "name avatarUrl").lean();
  const dto = { id: String(message._id), body: message.body, parentId: message.parent ? String(message.parent) : null, author: populated.author ? { id: String(populated.author._id), name: populated.author.name } : null, createdAt: message.createdAt };
  const workspace = await Workspace.findById(channel.workspace).lean();
  emitChannelMessage(req.app.get("io"), workspace, channel, { channelId: String(channel._id), message: dto });
  res.status(201).json({ success: true, data: { message: dto } });
});

export const developerLinkGithubRepository = asyncHandler(async (req, res) => {
  if (!req.developer.scopes.includes("resources:write")) throw new ApiError(403, "API key needs the resources:write scope.", "API_SCOPE_REQUIRED");
  const parsed = z.object({ url: z.string().url().max(2000), projectId: z.string().nullable().optional(), title: z.string().trim().max(180).optional() }).safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Repository details are invalid.", "GITHUB_RESOURCE_INVALID");
  const url = new URL(parsed.data.url);
  const segments = url.pathname.split("/").filter(Boolean);
  if (url.protocol !== "https:" || url.hostname.toLowerCase() !== "github.com" || segments.length < 2 || !/^[A-Za-z0-9_.-]+$/.test(segments[0]) || !/^[A-Za-z0-9_.-]+$/.test(segments[1])) throw new ApiError(400, "Use a public GitHub repository URL.", "GITHUB_REPOSITORY_URL_INVALID");
  const repository = `${segments[0]}/${segments[1].replace(/\.git$/i, "")}`;
  const project = parsed.data.projectId ? await Project.findOne({ _id: parsed.data.projectId, workspace: req.developer.workspaceId, archivedAt: null }) : null;
  if (parsed.data.projectId && !project) throw new ApiError(404, "Project not found.", "PROJECT_NOT_FOUND");
  const resource = await ProjectResource.findOneAndUpdate(
    { workspace: req.developer.workspaceId, project: project?._id || null, provider: "github", externalId: repository },
    { $set: { title: parsed.data.title?.trim() || repository, url: `https://github.com/${repository}`, resourceType: "repository", createdBy: req.developer.userId } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  if (project) await addActivity({ workspace: req.developer.workspaceId, project: project._id, actor: req.developer.userId, type: "resource.github.linked", entityType: "resource", entityId: resource._id, summary: `Linked GitHub repository ${repository} through the Developer API.` });
  res.status(201).json({ success: true, data: { resource: { id: String(resource._id), projectId: resource.project ? String(resource.project) : null, provider: "github", title: resource.title, url: resource.url, externalId: resource.externalId } } });
});

export const developerActivity = asyncHandler(async (req, res) => {
  if (!req.developer.scopes.includes("projects:read")) throw new ApiError(403, "API key needs the projects:read scope.", "API_SCOPE_REQUIRED");
  const filter = { workspace: req.developer.workspaceId };
  if (req.query.projectId && objectId(req.query.projectId)) filter.project = req.query.projectId;
  const items = await ProjectActivity.find(filter).sort({ createdAt: -1 }).limit(100).populate("actor", "name avatarUrl").lean();
  res.json({ success: true, data: { activity: items.map((item) => ({ id: String(item._id), projectId: item.project ? String(item.project) : null, type: item.type, summary: item.summary, actor: item.actor ? { id: String(item.actor._id), name: item.actor.name } : null, createdAt: item.createdAt })) } });
});

export const developerResources = asyncHandler(async (req, res) => {
  if (!req.developer.scopes.includes("resources:read")) throw new ApiError(403, "API key needs the resources:read scope.", "API_SCOPE_REQUIRED");
  const filter = { workspace: req.developer.workspaceId };
  if (req.query.projectId && objectId(req.query.projectId)) filter.project = req.query.projectId;
  const items = await ProjectResource.find(filter).sort({ createdAt: -1 }).limit(200).lean();
  res.json({ success: true, data: { resources: items.map((item) => ({ id: String(item._id), projectId: item.project ? String(item.project) : null, provider: item.provider, resourceType: item.resourceType, title: item.title, url: item.url, externalId: item.externalId, createdAt: item.createdAt })) } });
});

export const developerMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.developer.userId).select("name email").lean();
  res.json({ success: true, data: { user: user ? { id: String(user._id), name: user.name, email: user.email } : null, workspaceId: String(req.developer.workspaceId), scopes: req.developer.scopes } });
});


export const developerProjectDocuments = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ _id: req.params.projectId, workspace: req.developer.workspaceId, archivedAt: null }).lean();
  if (!project) throw new ApiError(404, "Project not found.", "PROJECT_NOT_FOUND");
  const documents = await ProjectDocument.find({ project: project._id, archivedAt: null }).sort({ updatedAt: -1 }).limit(100).lean();
  res.json({ success: true, data: { documents: documents.map(projectDocumentDto) } });
});

export const developerCreateProjectDocument = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ _id: req.params.projectId, workspace: req.developer.workspaceId, archivedAt: null });
  if (!project) throw new ApiError(404, "Project not found.", "PROJECT_NOT_FOUND");
  const parsed = z.object({ title: z.string().trim().min(2).max(180), content: z.string().max(50000).optional().default("") }).safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Document details are invalid.", "PROJECT_DOCUMENT_INVALID", parsed.error.flatten());
  const document = await ProjectDocument.create({ workspace: project.workspace, project: project._id, createdBy: req.developer.userId, updatedBy: req.developer.userId, ...parsed.data });
  await addActivity({ workspace: project.workspace, project: project._id, actor: req.developer.userId, type: "document.created", entityType: "document", entityId: document._id, summary: `Created document ${document.title} through the Developer API.` });
  res.status(201).json({ success: true, data: { document: projectDocumentDto(document) } });
});

export const developerUpdateProjectDocument = asyncHandler(async (req, res) => {
  const parsed = z.object({ title: z.string().trim().min(2).max(180).optional(), content: z.string().max(50000).optional() }).safeParse(req.body);
  if (!parsed.success || !Object.keys(parsed.data || {}).length) throw new ApiError(400, "Document changes are invalid.", "PROJECT_DOCUMENT_UPDATE_INVALID");
  const document = await ProjectDocument.findOne({ _id: req.params.documentId, workspace: req.developer.workspaceId, archivedAt: null });
  if (!document) throw new ApiError(404, "Document not found.", "PROJECT_DOCUMENT_NOT_FOUND");
  Object.assign(document, parsed.data, { updatedBy: req.developer.userId });
  await document.save();
  await addActivity({ workspace: document.workspace, project: document.project, actor: req.developer.userId, type: "document.updated", entityType: "document", entityId: document._id, summary: `Updated document ${document.title} through the Developer API.` });
  res.json({ success: true, data: { document: projectDocumentDto(document) } });
});

export const developerArchiveProjectDocument = asyncHandler(async (req, res) => {
  const document = await ProjectDocument.findOne({ _id: req.params.documentId, workspace: req.developer.workspaceId, archivedAt: null });
  if (!document) throw new ApiError(404, "Document not found.", "PROJECT_DOCUMENT_NOT_FOUND");
  document.archivedAt = new Date();
  await document.save();
  await addActivity({ workspace: document.workspace, project: document.project, actor: req.developer.userId, type: "document.archived", entityType: "document", entityId: document._id, summary: `Archived document ${document.title} through the Developer API.` });
  res.json({ success: true, data: { archived: true } });
});

export const developerProjectMilestones = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ _id: req.params.projectId, workspace: req.developer.workspaceId, archivedAt: null }).lean();
  if (!project) throw new ApiError(404, "Project not found.", "PROJECT_NOT_FOUND");
  const milestones = await ProjectMilestone.find({ project: project._id }).sort({ position: 1, dueDate: 1 }).lean();
  res.json({ success: true, data: { milestones: milestones.map((item) => ({ id: String(item._id), projectId: String(item.project), title: item.title, description: item.description || "", status: item.status, dueDate: item.dueDate, createdAt: item.createdAt })) } });
});

export const developerCreateMilestone = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ _id: req.params.projectId, workspace: req.developer.workspaceId, archivedAt: null });
  if (!project) throw new ApiError(404, "Project not found.", "PROJECT_NOT_FOUND");
  const parsed = z.object({ title: z.string().trim().min(1).max(140), description: z.string().max(2000).optional().default(""), dueDate: z.string().datetime().nullable().optional() }).safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Milestone details are invalid.", "MILESTONE_INVALID", parsed.error.flatten());
  const position = await ProjectMilestone.countDocuments({ project: project._id });
  const milestone = await ProjectMilestone.create({ workspace: project.workspace, project: project._id, createdBy: req.developer.userId, position, ...parsed.data, dueDate: parsed.data.dueDate || null });
  await addActivity({ workspace: project.workspace, project: project._id, actor: req.developer.userId, type: "milestone.created", entityType: "milestone", entityId: milestone._id, summary: `Added milestone ${milestone.title} through the Developer API.` });
  res.status(201).json({ success: true, data: { milestone: { id: String(milestone._id), projectId: String(project._id), title: milestone.title, description: milestone.description, status: milestone.status, dueDate: milestone.dueDate, createdAt: milestone.createdAt } } });
});

export const developerUpdateMilestone = asyncHandler(async (req, res) => {
  const parsed = z.object({
    title: z.string().trim().min(1).max(140).optional(),
    description: z.string().max(2000).optional(),
    status: z.enum(["upcoming", "in_progress", "completed", "at_risk"]).optional(),
    dueDate: z.string().datetime().nullable().optional()
  }).safeParse(req.body);
  if (!parsed.success || !Object.keys(parsed.data || {}).length) throw new ApiError(400, "Milestone changes are invalid.", "MILESTONE_UPDATE_INVALID", parsed.error?.flatten?.());
  const project = await Project.findOne({ _id: req.params.projectId, workspace: req.developer.workspaceId, archivedAt: null }).select("_id workspace").lean();
  if (!project) throw new ApiError(404, "Project not found.", "PROJECT_NOT_FOUND");
  const milestone = await ProjectMilestone.findOne({ _id: req.params.milestoneId, project: project._id, workspace: project.workspace });
  if (!milestone) throw new ApiError(404, "Milestone not found.", "MILESTONE_NOT_FOUND");
  Object.assign(milestone, parsed.data);
  if (Object.hasOwn(parsed.data, "dueDate")) milestone.dueDate = parsed.data.dueDate || null;
  await milestone.save();
  await addActivity({ workspace: project.workspace, project: project._id, actor: req.developer.userId, type: "milestone.updated", entityType: "milestone", entityId: milestone._id, summary: `Updated milestone ${milestone.title} through the Developer API.` });
  res.json({ success: true, data: { milestone: { id: String(milestone._id), projectId: String(project._id), title: milestone.title, description: milestone.description || "", status: milestone.status, dueDate: milestone.dueDate, position: milestone.position, createdAt: milestone.createdAt } } });
});

export const developerTeams = asyncHandler(async (req, res) => {
  if (!req.developer.scopes.includes("teams:read")) throw new ApiError(403, "API key needs the teams:read scope.", "API_SCOPE_REQUIRED");
  const teams = await Team.find({ workspace: req.developer.workspaceId, archivedAt: null }).sort({ name: 1 }).populate("members.user", "name email avatarUrl").lean();
  res.json({ success: true, data: { teams: teams.map((team) => teamDto(team)) } });
});

export const developerCreateTeam = asyncHandler(async (req, res) => {
  if (!req.developer.scopes.includes("teams:write")) throw new ApiError(403, "API key needs the teams:write scope.", "API_SCOPE_REQUIRED");
  const workspace = await Workspace.findById(req.developer.workspaceId);
  if (!workspace) throw new ApiError(404, "Workspace not found.", "WORKSPACE_NOT_FOUND");
  const parsed = z.object({ name: z.string().trim().min(2).max(80), description: z.string().max(500).optional().default(""), color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default("#64748b") }).safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Team details are invalid.", "TEAM_INVALID");
  const slug = `${slugify(parsed.data.name).slice(0, 60)}-${createOpaqueToken(3).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5)}`;
  const team = await Team.create({ workspace: workspace._id, ...parsed.data, slug, createdBy: req.developer.userId, members: [{ user: req.developer.userId, role: "lead" }] });
  await addActivity({ workspace: workspace._id, actor: req.developer.userId, type: "team.created", entityType: "team", entityId: team._id, summary: `Created team ${team.name} through the Developer API.` });
  res.status(201).json({ success: true, data: { team: teamDto(team) } });
});

export const developerUpdateTeam = asyncHandler(async (req, res) => {
  const team = await Team.findOne({ _id: req.params.teamId, workspace: req.developer.workspaceId, archivedAt: null });
  if (!team) throw new ApiError(404, "Team not found.", "TEAM_NOT_FOUND");
  const parsed = z.object({ name: z.string().trim().min(2).max(80).optional(), description: z.string().max(500).optional(), color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional() }).safeParse(req.body);
  if (!parsed.success || !Object.keys(parsed.data || {}).length) throw new ApiError(400, "Team changes are invalid.", "TEAM_UPDATE_INVALID");
  Object.assign(team, parsed.data);
  await team.save();
  const populated = await Team.findById(team._id).populate("members.user", "name email avatarUrl").lean();
  await addActivity({ workspace: team.workspace, actor: req.developer.userId, type: "team.updated", entityType: "team", entityId: team._id, summary: `Updated team ${team.name} through the Developer API.` });
  res.json({ success: true, data: { team: teamDto(populated) } });
});

export const developerAddTeamMember = asyncHandler(async (req, res) => {
  const team = await Team.findOne({ _id: req.params.teamId, workspace: req.developer.workspaceId, archivedAt: null });
  if (!team) throw new ApiError(404, "Team not found.", "TEAM_NOT_FOUND");
  const parsed = z.object({ email: z.string().email().transform((value) => value.toLowerCase()), role: z.enum(["lead", "member"]).optional().default("member") }).safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Enter a valid account email.", "TEAM_MEMBER_INVALID");
  const user = await User.findOne({ email: parsed.data.email }).select("name email avatarUrl");
  const workspace = await Workspace.findById(req.developer.workspaceId);
  if (!user || !workspace || !membershipList(workspace).some((member) => String(member.user) === String(user._id))) throw new ApiError(404, "This person must first belong to the workspace.", "TEAM_WORKSPACE_MEMBER_REQUIRED");
  const existing = team.members.find((item) => String(item.user) === String(user._id));
  if (existing) existing.role = parsed.data.role;
  else team.members.push({ user: user._id, role: parsed.data.role });
  await team.save();
  const populated = await Team.findById(team._id).populate("members.user", "name email avatarUrl").lean();
  await addActivity({ workspace: team.workspace, actor: req.developer.userId, type: "team.member.added", entityType: "team", entityId: team._id, summary: `Added ${user.name} to ${team.name} through the Developer API.` });
  res.status(200).json({ success: true, data: { team: teamDto(populated) } });
});

export const developerRemoveTeamMember = asyncHandler(async (req, res) => {
  const team = await Team.findOne({ _id: req.params.teamId, workspace: req.developer.workspaceId, archivedAt: null });
  if (!team) throw new ApiError(404, "Team not found.", "TEAM_NOT_FOUND");
  if (String(team.createdBy) === String(req.params.userId)) throw new ApiError(400, "The team creator cannot be removed.", "TEAM_LEAD_REQUIRED");
  team.members = team.members.filter((item) => String(item.user) !== String(req.params.userId));
  await team.save();
  await addActivity({ workspace: team.workspace, actor: req.developer.userId, type: "team.member.removed", entityType: "team", entityId: team._id, summary: `Removed a member from ${team.name} through the Developer API.` });
  res.json({ success: true, data: { removed: true } });
});

export const developerProjects = asyncHandler(async (req, res) => {
  const projects = await Project.find({ workspace: req.developer.workspaceId, archivedAt: null }).sort({ updatedAt: -1 }).limit(100).lean();
  res.json({ success: true, data: { projects: projects.map((item) => projectDto(item)) } });
});

export const developerTasks = asyncHandler(async (req, res) => {
  if (!req.developer.scopes.includes("tasks:read")) throw new ApiError(403, "API key needs the tasks:read scope.", "API_SCOPE_REQUIRED");
  const activeProjects = await Project.find({ workspace: req.developer.workspaceId, archivedAt: null }).select("_id").lean();
  const filter = { workspace: req.developer.workspaceId, project: { $in: activeProjects.map((item) => item._id) }, archivedAt: null };
  if (req.query.projectId && objectId(req.query.projectId)) filter.project = req.query.projectId;
  if (req.query.status && ["todo", "in_progress", "in_review", "done", "cancelled"].includes(req.query.status)) filter.status = req.query.status;
  const tasks = await ProjectTask.find(filter).sort({ dueDate: 1, updatedAt: -1 }).limit(500).populate("assignee", "name").populate("project", "name key").lean();
  res.json({ success: true, data: { tasks: tasks.map((item) => ({ ...taskDto(item), projectName: item.project?.name || "Project", projectKey: item.project?.key || "" })) } });
});

export const developerProjectTasks = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ _id: req.params.projectId, workspace: req.developer.workspaceId, archivedAt: null }).lean();
  if (!project) throw new ApiError(404, "Project not found.", "PROJECT_NOT_FOUND");
  const tasks = await ProjectTask.find({ project: project._id, archivedAt: null }).sort({ position: 1 }).lean();
  res.json({ success: true, data: { tasks: tasks.map(taskDto) } });
});
