import * as localEcosystem from "../database/localEcosystemService.js";

let localMode = false;
export function setEcosystemLocalMode(enabled) { localMode = Boolean(enabled); }

import { apiRequest } from "./apiClient.js";

const ACTIVE_WORKSPACE_KEY = "arcdraw.activeWorkspaceId";

export function getActiveEcosystemWorkspace() {
  try { return localStorage.getItem(ACTIVE_WORKSPACE_KEY) || ""; } catch { return ""; }
}

export function setActiveEcosystemWorkspace(workspaceId) {
  try {
    if (workspaceId) localStorage.setItem(ACTIVE_WORKSPACE_KEY, workspaceId);
    else localStorage.removeItem(ACTIVE_WORKSPACE_KEY);
  } catch { /* Storage may be disabled in private browser contexts. */ }
}

function ecosystemRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const workspaceId = getActiveEcosystemWorkspace();
  if (workspaceId) headers.set("X-ArcDraw-Workspace", workspaceId);
  return apiRequest(path, { ...options, headers });
}

export async function getEcosystemOverview() {
  if (localMode) return localEcosystem.getEcosystemOverview();
  try {
    const result = await ecosystemRequest("/ecosystem/overview");
    return result.data;
  } catch (error) {
    if (!["WORKSPACE_ACCESS_DENIED", "WORKSPACE_ID_INVALID"].includes(error?.code)) throw error;
    setActiveEcosystemWorkspace("");
    const result = await ecosystemRequest("/ecosystem/overview");
    return result.data;
  }
}

export async function listEcosystemWorkspaces() {
  if (localMode) return localEcosystem.listEcosystemWorkspaces();
  const result = await ecosystemRequest("/ecosystem/workspaces");
  return result.data.workspaces || [];
}

export async function createEcosystemWorkspace(payload) {
  if (localMode) return localEcosystem.createEcosystemWorkspace(payload);
  const result = await ecosystemRequest("/ecosystem/workspaces", { method: "POST", body: JSON.stringify(payload) });
  return result.data.workspace;
}

export async function updateEcosystemWorkspace(payload) {
  if (localMode) return localEcosystem.updateEcosystemWorkspace(payload);
  const result = await ecosystemRequest("/ecosystem/workspace", { method: "PATCH", body: JSON.stringify(payload) });
  return result.data.workspace;
}

export async function inviteEcosystemMember(payload) {
  if (localMode) return localEcosystem.inviteEcosystemMember(payload);
  const result = await ecosystemRequest("/ecosystem/workspace/members", { method: "POST", body: JSON.stringify(payload) });
  return result.data.member;
}

export async function createEcosystemProject(payload) {
  if (localMode) return localEcosystem.createEcosystemProject(payload);
  const result = await ecosystemRequest("/ecosystem/projects", { method: "POST", body: JSON.stringify(payload) });
  return result.data.project;
}

export async function updateEcosystemProject(projectId, payload) {
  if (localMode) return localEcosystem.updateEcosystemProject(projectId, payload);
  const result = await ecosystemRequest(`/ecosystem/projects/${encodeURIComponent(projectId)}`, { method: "PATCH", body: JSON.stringify(payload) });
  return result.data.project;
}

export async function archiveEcosystemProject(projectId) {
  if (localMode) return localEcosystem.archiveEcosystemProject(projectId);
  return ecosystemRequest(`/ecosystem/projects/${encodeURIComponent(projectId)}`, { method: "DELETE" });
}

export async function getEcosystemProject(projectId) {
  if (localMode) return localEcosystem.getEcosystemProject(projectId);
  const result = await ecosystemRequest(`/ecosystem/projects/${encodeURIComponent(projectId)}`);
  return result.data;
}

export async function getEcosystemWorkspaceTasks(filters = {}) {
  if (localMode) return localEcosystem.getEcosystemWorkspaceTasks(filters);
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  const result = await ecosystemRequest(`/ecosystem/tasks${query.size ? `?${query}` : ""}`);
  return result.data.tasks || [];
}

export async function createEcosystemTask(projectId, payload) {
  if (localMode) return localEcosystem.createEcosystemTask(projectId, payload);
  const result = await ecosystemRequest(`/ecosystem/projects/${encodeURIComponent(projectId)}/tasks`, { method: "POST", body: JSON.stringify(payload) });
  return result.data.task;
}

export async function updateEcosystemTask(taskId, payload) {
  if (localMode) return localEcosystem.updateEcosystemTask(taskId, payload);
  const result = await ecosystemRequest(`/ecosystem/tasks/${encodeURIComponent(taskId)}`, { method: "PATCH", body: JSON.stringify(payload) });
  return result.data.task;
}

export async function archiveEcosystemTask(taskId) {
  if (localMode) return localEcosystem.archiveEcosystemTask(taskId);
  return ecosystemRequest(`/ecosystem/tasks/${encodeURIComponent(taskId)}`, { method: "DELETE" });
}

export async function createEcosystemMilestone(projectId, payload) {
  if (localMode) return localEcosystem.createEcosystemMilestone(projectId, payload);
  const result = await ecosystemRequest(`/ecosystem/projects/${encodeURIComponent(projectId)}/milestones`, { method: "POST", body: JSON.stringify(payload) });
  return result.data.milestone;
}

export async function updateEcosystemMilestone(projectId, milestoneId, payload) {
  if (localMode) return localEcosystem.updateEcosystemMilestone(projectId, milestoneId, payload);
  const result = await ecosystemRequest(`/ecosystem/projects/${encodeURIComponent(projectId)}/milestones/${encodeURIComponent(milestoneId)}`, { method: "PATCH", body: JSON.stringify(payload) });
  return result.data.milestone;
}

export async function sendEcosystemProjectMessage(projectId, payload) {
  if (localMode) return localEcosystem.sendEcosystemProjectMessage(projectId, payload);
  const result = await ecosystemRequest(`/ecosystem/projects/${encodeURIComponent(projectId)}/messages`, { method: "POST", body: JSON.stringify(payload) });
  return result.data.message;
}

export async function getEcosystemChannelMessages(channelId) {
  if (localMode) return localEcosystem.getEcosystemChannelMessages(channelId);
  const result = await ecosystemRequest(`/ecosystem/channels/${encodeURIComponent(channelId)}/messages`);
  return result.data.messages || [];
}

export async function sendEcosystemChannelMessage(channelId, body, parentId = null) {
  if (localMode) return localEcosystem.sendEcosystemChannelMessage(channelId, body, parentId);
  const result = await ecosystemRequest(`/ecosystem/channels/${encodeURIComponent(channelId)}/messages`, { method: "POST", body: JSON.stringify({ body, ...(parentId ? { parentId } : {}) }) });
  return result.data.message;
}

export async function createEcosystemChannel(payload) {
  if (localMode) return localEcosystem.createEcosystemChannel(payload);
  const result = await ecosystemRequest("/ecosystem/channels", { method: "POST", body: JSON.stringify(payload) });
  return result.data.channel;
}

export async function createEcosystemDirectMessage(memberId) {
  if (localMode) return localEcosystem.createEcosystemDirectMessage(memberId);
  const result = await ecosystemRequest("/ecosystem/channels/direct", { method: "POST", body: JSON.stringify({ memberId }) });
  return result.data.channel;
}

export async function listEcosystemApiKeys() {
  if (localMode) return localEcosystem.listEcosystemApiKeys();
  const result = await ecosystemRequest("/ecosystem/developer/keys");
  return result.data.keys || [];
}

export async function createEcosystemApiKey(payload) {
  if (localMode) return localEcosystem.createEcosystemApiKey(payload);
  const result = await ecosystemRequest("/ecosystem/developer/keys", { method: "POST", body: JSON.stringify(payload) });
  return result.data;
}

export async function revokeEcosystemApiKey(keyId) {
  if (localMode) return localEcosystem.revokeEcosystemApiKey(keyId);
  return ecosystemRequest(`/ecosystem/developer/keys/${encodeURIComponent(keyId)}`, { method: "DELETE" });
}

export async function createEcosystemTeam(payload) {
  if (localMode) return localEcosystem.createEcosystemTeam(payload);
  const result = await ecosystemRequest("/ecosystem/teams", { method: "POST", body: JSON.stringify(payload) });
  return result.data.team;
}

export async function updateEcosystemTeam(teamId, payload) {
  if (localMode) return localEcosystem.updateEcosystemTeam(teamId, payload);
  const result = await ecosystemRequest(`/ecosystem/teams/${encodeURIComponent(teamId)}`, { method: "PATCH", body: JSON.stringify(payload) });
  return result.data.team;
}

export async function archiveEcosystemTeam(teamId) {
  if (localMode) return localEcosystem.archiveEcosystemTeam(teamId);
  return ecosystemRequest(`/ecosystem/teams/${encodeURIComponent(teamId)}`, { method: "DELETE" });
}

export async function addEcosystemTeamMember(teamId, payload) {
  if (localMode) return localEcosystem.addEcosystemTeamMember(teamId, payload);
  const result = await ecosystemRequest(`/ecosystem/teams/${encodeURIComponent(teamId)}/members`, { method: "POST", body: JSON.stringify(payload) });
  return result.data.team;
}

export async function removeEcosystemTeamMember(teamId, userId) {
  if (localMode) throw new Error("Removing a teammate requires an ArcDraw account.");
  return ecosystemRequest(`/ecosystem/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(userId)}`, { method: "DELETE" });
}

export async function linkEcosystemGithubRepository(payload) {
  if (localMode) return localEcosystem.linkEcosystemGithubRepository(payload);
  const result = await ecosystemRequest("/ecosystem/resources/github", { method: "POST", body: JSON.stringify(payload) });
  return result.data.resource;
}

export async function createEcosystemProjectDocument(projectId, payload) {
  if (localMode) return localEcosystem.createEcosystemProjectDocument(projectId, payload);
  const result = await ecosystemRequest(`/ecosystem/projects/${encodeURIComponent(projectId)}/documents`, { method: "POST", body: JSON.stringify(payload) });
  return result.data.document;
}

export async function updateEcosystemProjectDocument(documentId, payload) {
  if (localMode) return localEcosystem.updateEcosystemProjectDocument(documentId, payload);
  const result = await ecosystemRequest(`/ecosystem/documents/${encodeURIComponent(documentId)}`, { method: "PATCH", body: JSON.stringify(payload) });
  return result.data.document;
}

export async function archiveEcosystemProjectDocument(documentId) {
  if (localMode) return localEcosystem.archiveEcosystemProjectDocument(documentId);
  return ecosystemRequest(`/ecosystem/documents/${encodeURIComponent(documentId)}`, { method: "DELETE" });
}

export async function listEcosystemBoards(projectId = "") {
  if (localMode) return localEcosystem.listEcosystemBoards(projectId);
  const query = projectId ? `?projectId=${encodeURIComponent(projectId)}` : "";
  const result = await ecosystemRequest(`/ecosystem/boards${query}`);
  return result.data.boards || [];
}

export async function linkEcosystemProjectBoard(projectId, boardId) {
  if (localMode) return localEcosystem.linkEcosystemProjectBoard(projectId, boardId);
  const result = await ecosystemRequest(`/ecosystem/projects/${encodeURIComponent(projectId)}/boards`, { method: "POST", body: JSON.stringify({ boardId }) });
  return result.data.board;
}

export async function unlinkEcosystemProjectBoard(projectId, boardId) {
  if (localMode) return localEcosystem.unlinkEcosystemProjectBoard(projectId, boardId);
  return ecosystemRequest(`/ecosystem/projects/${encodeURIComponent(projectId)}/boards/${encodeURIComponent(boardId)}`, { method: "DELETE" });
}
