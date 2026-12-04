import { db } from "./db.js";

const DEFAULT_WORKSPACE_ID = "local-workspace";
const ACTIVE_WORKSPACE_KEY = "arcdraw.local.activeWorkspaceId";
const now = () => new Date().toISOString();
const id = () => globalThis.crypto?.randomUUID?.() || `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
const readActive = () => {
  try { return localStorage.getItem(ACTIVE_WORKSPACE_KEY) || DEFAULT_WORKSPACE_ID; } catch { return DEFAULT_WORKSPACE_ID; }
};
const writeActive = (value) => {
  try { localStorage.setItem(ACTIVE_WORKSPACE_KEY, value || DEFAULT_WORKSPACE_ID); } catch { /* private storage */ }
};
const guest = { id: "local-guest", name: "You", email: "", avatarUrl: null };
function currentGuestId() {
  try { return JSON.parse(localStorage.getItem("arcdraw:guest-session:v1") || "null")?.guestId || ""; }
  catch { return ""; }
}

function notify(type, detail = {}) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("arcdraw:local-ecosystem-change", { detail: { type, ...detail } }));
}
function workspaceDto(workspace) {
  return { id: workspace.id, name: workspace.name, slug: workspace.slug, description: workspace.description || "", role: "owner", memberCount: 1, members: [{ ...guest, role: "owner", joinedAt: workspace.createdAt }], createdAt: workspace.createdAt, updatedAt: workspace.updatedAt };
}
async function ensureWorkspace(workspaceId = readActive()) {
  let workspace = await db.localWorkspaces.get(workspaceId);
  if (!workspace && workspaceId === DEFAULT_WORKSPACE_ID) {
    const stamp = now();
    workspace = { id: DEFAULT_WORKSPACE_ID, name: "My workspace", slug: "my-workspace-local", description: "A private workspace saved in this browser.", createdAt: stamp, updatedAt: stamp, projectSequence: 0 };
    await db.localWorkspaces.put(workspace);
    await db.localChannels.put({ id: "local-general", workspaceId: workspace.id, name: "general", description: "Your local workspace channel", type: "public", createdAt: stamp, updatedAt: stamp });
    await db.localActivities.put({ id: id(), workspaceId: workspace.id, type: "workspace.created", summary: "Created a local workspace on this device.", createdAt: stamp, actor: guest });
  }
  if (!workspace) throw new Error("This local workspace is unavailable.");
  return workspace;
}
async function activity(workspaceId, summary, type = "project.updated", projectId = null) {
  const entry = { id: id(), workspaceId, projectId, type, summary, actor: guest, createdAt: now() };
  await db.localActivities.put(entry);
  return entry;
}
const sortRecent = (a, b) => String(b.updatedAt || b.createdAt).localeCompare(String(a.updatedAt || a.createdAt));

export async function getEcosystemOverview() {
  const workspace = await ensureWorkspace();
  const [projects, channels, recentActivity, tasks, teams, workspaces] = await Promise.all([
    db.localProjects.where("workspaceId").equals(workspace.id).toArray(),
    db.localChannels.where("workspaceId").equals(workspace.id).toArray(),
    db.localActivities.where("workspaceId").equals(workspace.id).reverse().limit(30).toArray(),
    db.localTasks.where("workspaceId").equals(workspace.id).toArray(),
    db.localTeams.where("workspaceId").equals(workspace.id).toArray(),
    db.localWorkspaces.toArray()
  ]);
  const activeProjects = projects.filter((item) => !item.archivedAt).sort(sortRecent);
  const activeTasks = tasks.filter((item) => !item.archivedAt);
  const statusCounts = activeTasks.reduce((acc, item) => { acc[item.status] = (acc[item.status] || 0) + 1; return acc; }, {});
  const taskStats = Object.entries(statusCounts).map(([status, count]) => ({ status, count }));
  const counts = new Map();
  activeTasks.forEach((task) => { const current = counts.get(task.projectId) || { tasks: 0, completedTasks: 0 }; current.tasks += 1; if (task.status === "done") current.completedTasks += 1; counts.set(task.projectId, current); });
  return {
    workspace: workspaceDto(workspace),
    workspaces: workspaces.map((item) => ({ id: item.id, name: item.name, slug: item.slug, description: item.description || "", role: "owner", memberCount: 1 })),
    projects: activeProjects.map((item) => ({ ...item, counts: counts.get(item.id) || { tasks: 0, completedTasks: 0 } })),
    channels: channels.sort((a, b) => a.name.localeCompare(b.name)),
    recentActivity,
    taskStats,
    taskCounts: { total: activeTasks.length, todo: statusCounts.todo || 0, inProgress: statusCounts.in_progress || 0, inReview: statusCounts.in_review || 0, done: statusCounts.done || 0 },
    activity: recentActivity,
    teams: teams.filter((item) => !item.archivedAt).sort((a, b) => a.name.localeCompare(b.name)),
    localOnly: true
  };
}

export async function listEcosystemWorkspaces() {
  await ensureWorkspace();
  return (await db.localWorkspaces.toArray()).map((item) => ({ id: item.id, name: item.name, slug: item.slug, role: "owner", memberCount: 1 }));
}
export function setActiveEcosystemWorkspace(workspaceId) {
  writeActive(workspaceId);
  return workspaceId;
}
export async function createEcosystemWorkspace(payload) {
  const stamp = now();
  const workspace = { id: id(), name: payload.name.trim(), slug: `${payload.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-local`, description: payload.description || "", createdAt: stamp, updatedAt: stamp, projectSequence: 0 };
  await db.localWorkspaces.add(workspace);
  const channel = { id: id(), workspaceId: workspace.id, name: "general", description: "Workspace conversations", type: "public", createdAt: stamp, updatedAt: stamp };
  await db.localChannels.add(channel);
  await activity(workspace.id, `Created local workspace ${workspace.name}.`, "workspace.created");
  writeActive(workspace.id);
  notify("workspace.created", { workspaceId: workspace.id });
  return workspaceDto(workspace);
}
export async function updateEcosystemWorkspace(payload) {
  const workspace = await ensureWorkspace();
  const updated = { ...workspace, ...payload, updatedAt: now() };
  await db.localWorkspaces.put(updated);
  return workspaceDto(updated);
}
export async function inviteEcosystemMember() { throw new Error("Invitations and shared access require an ArcDraw account. Your local work remains saved on this device."); }

export async function createEcosystemProject(payload) {
  const workspace = await ensureWorkspace();
  const sequence = (workspace.projectSequence || 0) + 1;
  await db.localWorkspaces.update(workspace.id, { projectSequence: sequence, updatedAt: now() });
  const stamp = now();
  const project = { id: id(), workspaceId: workspace.id, key: `ARC-${String(sequence).padStart(3, "0")}`, name: payload.name.trim(), description: payload.description || "", status: payload.status || "planned", priority: payload.priority || "medium", ownerId: guest.id, members: [{ userId: guest.id, role: "owner" }], teamIds: payload.teamIds || [], startDate: payload.startDate || stamp, dueDate: payload.dueDate || null, color: payload.color || "#343434", linkedBoards: [], createdAt: stamp, updatedAt: stamp };
  await db.localProjects.add(project);
  await activity(workspace.id, `Created project ${project.name}.`, "project.created", project.id);
  notify("project.created", { projectId: project.id });
  return project;
}
export async function updateEcosystemProject(projectId, payload) {
  const project = await db.localProjects.get(projectId);
  if (!project) throw new Error("Project not found.");
  const updated = { ...project, ...payload, updatedAt: now() };
  await db.localProjects.put(updated);
  await activity(project.workspaceId, `Updated project ${project.name}.`, "project.updated", project.id);
  notify("project.updated", { projectId });
  return updated;
}
export async function archiveEcosystemProject(projectId) {
  const project = await db.localProjects.get(projectId);
  if (!project) throw new Error("Project not found.");
  await db.localProjects.update(projectId, { archivedAt: now(), updatedAt: now() });
  await activity(project.workspaceId, `Archived project ${project.name}.`, "project.archived", project.id);
  return { success: true };
}
export async function getEcosystemProject(projectId) {
  const project = await db.localProjects.get(projectId);
  if (!project) throw new Error("Project not found.");
  const guestId = currentGuestId();
  const [tasks, milestones, documents, resources, messages, activities, allBoards] = await Promise.all([
    db.localTasks.where("projectId").equals(projectId).toArray(),
    db.localMilestones.where("projectId").equals(projectId).toArray(),
    db.localDocuments.where("projectId").equals(projectId).toArray(),
    db.localResources.where("projectId").equals(projectId).toArray(),
    db.localMessages.where("projectId").equals(projectId).toArray(),
    db.localActivities.where("projectId").equals(projectId).toArray(),
    db.boards.toArray()
  ]);
  const linkedBoardIds = new Set(project.linkedBoards || []);
  const boards = allBoards.filter((board) => guestId && board.guestId === guestId && linkedBoardIds.has(board.id)).map((board) => ({ id: board.id, title: board.title || "Untitled Room", kind: board.kind || "board", workMode: board.workMode || board.mode || "live", role: "owner", linked: true }));
  return {
    project,
    tasks: tasks.filter((item) => !item.archivedAt).sort(sortRecent),
    milestones: milestones.sort(sortRecent),
    documents: documents.filter((item) => !item.archivedAt).sort(sortRecent),
    resources: resources.sort(sortRecent),
    messages: messages.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    boards,
    activity: activities.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  };
}
export async function getEcosystemWorkspaceTasks(filters = {}) {
  const workspace = await ensureWorkspace();
  const [tasks, projects] = await Promise.all([
    db.localTasks.where("workspaceId").equals(workspace.id).toArray(),
    db.localProjects.where("workspaceId").equals(workspace.id).toArray()
  ]);
  const projectMap = new Map(projects.map((project) => [project.id, project]));
  return tasks.filter((item) => !item.archivedAt && (!filters.status || item.status === filters.status) && (!filters.assignee || item.assigneeId === filters.assignee)).map((item) => ({
    ...item,
    projectName: projectMap.get(item.projectId)?.name || "Project",
    projectKey: projectMap.get(item.projectId)?.key || "ARC"
  })).sort(sortRecent);
}
export async function createEcosystemTask(projectId, payload) {
  const project = await db.localProjects.get(projectId);
  if (!project) throw new Error("Project not found.");
  const existing = await db.localTasks.where("projectId").equals(projectId).toArray();
  const sequence = existing.reduce((n, task) => Math.max(n, Number(String(task.key || "").split("-").pop()) || 0), 0) + 1;
  const stamp = now();
  const task = { id: id(), workspaceId: project.workspaceId, projectId, key: `${project.key}-${sequence}`, title: payload.title.trim(), description: payload.description || "", status: payload.status || "todo", priority: payload.priority || "medium", assigneeId: payload.assigneeId || null, assigneeName: payload.assigneeId ? "Workspace member" : null, reporterId: guest.id, milestoneId: payload.milestoneId || null, parentTaskId: null, dependencies: payload.dependencies || [], labels: payload.labels || [], startDate: payload.startDate || null, dueDate: payload.dueDate || null, linkedBoardId: payload.linkedBoardId || null, linkedElementId: payload.linkedElementId || null, createdAt: stamp, updatedAt: stamp };
  await db.localTasks.add(task);
  await activity(project.workspaceId, `Created task ${task.key}: ${task.title}.`, "task.created", project.id);
  notify("task.created", { taskId: task.id, projectId });
  return task;
}
export async function updateEcosystemTask(taskId, payload) {
  const task = await db.localTasks.get(taskId);
  if (!task) throw new Error("Task not found.");
  const updated = { ...task, ...payload, updatedAt: now(), completedAt: payload.status === "done" ? now() : task.completedAt || null };
  await db.localTasks.put(updated);
  await activity(task.workspaceId, `Updated task ${task.key}.`, "task.updated", task.projectId);
  notify("task.updated", { taskId, projectId: task.projectId });
  return updated;
}
export async function archiveEcosystemTask(taskId) {
  const task = await db.localTasks.get(taskId);
  if (!task) throw new Error("Task not found.");
  await db.localTasks.update(taskId, { archivedAt: now(), updatedAt: now() });
  await activity(task.workspaceId, `Archived task ${task.key}.`, "task.archived", task.projectId);
  return { success: true };
}
export async function createEcosystemMilestone(projectId, payload) {
  const project = await db.localProjects.get(projectId);
  if (!project) throw new Error("Project not found.");
  const stamp = now();
  const count = await db.localMilestones.where("projectId").equals(projectId).count();
  const milestone = { id: id(), workspaceId: project.workspaceId, projectId, title: payload.title.trim(), status: "upcoming", dueDate: payload.dueDate || null, sequence: count + 1, createdAt: stamp, updatedAt: stamp };
  await db.localMilestones.add(milestone);
  await activity(project.workspaceId, `Added milestone ${milestone.title}.`, "milestone.created", projectId);
  return milestone;
}
export async function updateEcosystemMilestone(projectId, milestoneId, payload) {
  const milestone = await db.localMilestones.get(milestoneId);
  if (!milestone || milestone.projectId !== projectId) throw new Error("Milestone not found.");
  const updated = { ...milestone, ...payload, updatedAt: now() };
  await db.localMilestones.put(updated);
  return updated;
}
export async function sendEcosystemProjectMessage(projectId, payload) {
  const project = await db.localProjects.get(projectId);
  if (!project) throw new Error("Project not found.");
  const message = { id: id(), projectId, workspaceId: project.workspaceId, body: payload.body.trim(), author: guest, createdAt: now(), parentId: payload.parentId || null };
  await db.localMessages.add(message);
  await activity(project.workspaceId, `Posted a message in ${project.name}.`, "project.message.created", projectId);
  return message;
}
export async function getEcosystemChannelMessages(channelId) {
  return (await db.localMessages.where("channelId").equals(channelId).toArray()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
export async function sendEcosystemChannelMessage(channelId, body, parentId = null) {
  const channel = await db.localChannels.get(channelId);
  if (!channel) throw new Error("Channel not found.");
  const message = { id: id(), channelId, workspaceId: channel.workspaceId, body: String(body).trim(), author: guest, createdAt: now(), parentId };
  await db.localMessages.add(message);
  await activity(channel.workspaceId, `Posted in #${channel.name}.`, "channel.message.created");
  return message;
}
export async function createEcosystemChannel(payload) {
  const workspace = await ensureWorkspace();
  const stamp = now();
  const channel = { id: id(), workspaceId: workspace.id, name: payload.name.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/^-|-$/g, "").slice(0, 48), description: payload.description || "", type: "public", createdAt: stamp, updatedAt: stamp };
  await db.localChannels.add(channel);
  return channel;
}
export async function createEcosystemDirectMessage() { throw new Error("Direct messages between collaborators become available when you sign in. You can use local project discussions without an account."); }
export async function listEcosystemApiKeys() { return []; }
export async function createEcosystemApiKey() { throw new Error("Use the public Developer Portal to create a no-login sandbox key. Sign in only when you need a production workspace key."); }
export async function revokeEcosystemApiKey() { return { revoked: false }; }
export async function createEcosystemTeam(payload) {
  const workspace = await ensureWorkspace();
  const stamp = now();
  const team = { id: id(), workspaceId: workspace.id, name: payload.name.trim(), slug: payload.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), description: payload.description || "", color: payload.color || "#64748b", members: [{ userId: guest.id, name: guest.name, email: "", role: "lead" }], memberCount: 1, createdAt: stamp, updatedAt: stamp };
  await db.localTeams.add(team);
  await activity(workspace.id, `Created team ${team.name}.`, "team.created");
  return team;
}
export async function addEcosystemTeamMember() { throw new Error("Inviting teammates requires an ArcDraw account. Your local team is saved on this device."); }
export async function archiveEcosystemTeam(teamId) {
  await db.localTeams.update(teamId, { archivedAt: now(), updatedAt: now() });
  return { success: true };
}
export async function updateEcosystemTeam(teamId, payload) {
  const team = await db.localTeams.get(teamId);
  if (!team) throw new Error("Team not found.");
  const updated = { ...team, ...payload, updatedAt: now() };
  await db.localTeams.put(updated);
  return updated;
}
export async function linkEcosystemGithubRepository(payload) {
  const workspace = await ensureWorkspace();
  const match = String(payload.url || "").match(/^https:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\/?$/i);
  if (!match) throw new Error("Enter a valid public GitHub repository URL.");
  const project = payload.projectId ? await db.localProjects.get(payload.projectId) : null;
  const resource = { id: id(), workspaceId: workspace.id, projectId: project?.id || null, provider: "github", resourceType: "repository", title: match[1], url: `https://github.com/${match[1]}`, externalId: match[1], createdAt: now(), updatedAt: now() };
  await db.localResources.add(resource);
  return resource;
}
export async function createEcosystemProjectDocument(projectId, payload) {
  const project = await db.localProjects.get(projectId);
  if (!project) throw new Error("Project not found.");
  const stamp = now();
  const document = { id: id(), workspaceId: project.workspaceId, projectId, title: payload.title.trim(), content: payload.content || "", createdBy: guest.id, updatedBy: guest.id, createdAt: stamp, updatedAt: stamp };
  await db.localDocuments.add(document);
  await activity(project.workspaceId, `Created document ${document.title}.`, "document.created", projectId);
  return document;
}
export async function updateEcosystemProjectDocument(documentId, payload) {
  const document = await db.localDocuments.get(documentId);
  if (!document) throw new Error("Document not found.");
  const updated = { ...document, ...payload, updatedBy: guest.id, updatedAt: now() };
  await db.localDocuments.put(updated);
  return updated;
}
export async function archiveEcosystemProjectDocument(documentId) {
  await db.localDocuments.update(documentId, { archivedAt: now(), updatedAt: now() });
  return { success: true };
}
export async function listEcosystemBoards(projectId = "") {
  const guestId = currentGuestId();
  const project = projectId ? await db.localProjects.get(projectId) : null;
  const linked = new Set(project?.linkedBoards || []);
  if (!guestId) return [];
  return (await db.boards.toArray())
    .filter((board) => board.guestId === guestId)
    .map((board) => ({ id: board.id, title: board.title || "Untitled Room", kind: board.kind || "board", workMode: board.workMode || board.mode || "live", role: "owner", linked: linked.has(board.id) }));
}
export async function linkEcosystemProjectBoard(projectId, boardId) {
  const project = await db.localProjects.get(projectId);
  if (!project) throw new Error("Project not found.");
  const board = await db.boards.get(boardId);
  const guestId = currentGuestId();
  if (!board || !guestId || board.guestId !== guestId) throw new Error("This Room is not available in the current local browser session.");
  const linkedBoards = Array.from(new Set([...(project.linkedBoards || []), boardId]));
  await db.localProjects.update(projectId, { linkedBoards, updatedAt: now() });
  return { id: boardId, projectId };
}
export async function unlinkEcosystemProjectBoard(projectId, boardId) {
  const project = await db.localProjects.get(projectId);
  if (!project) throw new Error("Project not found.");
  await db.localProjects.update(projectId, { linkedBoards: (project.linkedBoards || []).filter((item) => item !== boardId), updatedAt: now() });
  return { success: true };
}
