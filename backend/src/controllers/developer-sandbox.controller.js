import { z } from "zod";
import DeveloperSandboxKey from "../models/DeveloperSandboxKey.model.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

function makeId() {
  return `demo_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
async function loadSandbox(req) {
  const sandbox = await DeveloperSandboxKey.findOne({ _id: req.developer.keyId, revokedAt: null, expiresAt: { $gt: new Date() } });
  if (!sandbox) throw new ApiError(401, "Sandbox key expired. Generate a new key in the Developer Portal.", "API_KEY_INVALID");
  return sandbox;
}

export const sandboxOverview = asyncHandler(async (req, res) => {
  const sandbox = await loadSandbox(req);
  res.json({ success: true, data: {
    environment: "sandbox",
    message: "You're connected to an isolated ArcDraw sandbox. No real workspace data is accessible.",
    key: { prefix: sandbox.prefix, expiresAt: sandbox.expiresAt, requestsUsed: sandbox.requestCount, requestLimit: 1000 },
    endpoints: [
      { method: "GET", path: "/sandbox/projects", description: "List demo projects created with this key." },
      { method: "POST", path: "/sandbox/projects", description: "Create an isolated demo project." },
      { method: "GET", path: "/sandbox/tasks", description: "List demo tasks." },
      { method: "POST", path: "/sandbox/tasks", description: "Create a task in a sandbox project." }
    ],
    example: { project: { name: "Product launch", status: "active" }, task: { title: "Prepare launch assets", status: "todo", priority: "medium" } }
  } });
});

export const sandboxProjects = asyncHandler(async (req, res) => {
  const sandbox = await loadSandbox(req);
  res.json({ success: true, data: { projects: sandbox.sandbox?.projects || [] } });
});

export const sandboxCreateProject = asyncHandler(async (req, res) => {
  const parsed = z.object({ name: z.string().trim().min(2).max(100), description: z.string().max(1000).optional().default(""), status: z.enum(["planned", "active", "completed"]).optional().default("planned") }).safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Project details are invalid.", "SANDBOX_PROJECT_INVALID", parsed.error.flatten());
  const sandbox = await loadSandbox(req);
  if ((sandbox.sandbox?.projects || []).length >= 10) throw new ApiError(429, "Sandbox limit reached: up to 10 demo projects per key.", "SANDBOX_PROJECT_LIMIT");
  const project = { id: makeId(), key: `DEMO-${String((sandbox.sandbox?.projects || []).length + 1).padStart(3, "0")}`, ...parsed.data, createdAt: new Date().toISOString() };
  sandbox.sandbox.projects.push(project);
  await sandbox.save();
  res.status(201).json({ success: true, data: { project } });
});

export const sandboxTasks = asyncHandler(async (req, res) => {
  const sandbox = await loadSandbox(req);
  res.json({ success: true, data: { tasks: sandbox.sandbox?.tasks || [] } });
});

export const sandboxCreateTask = asyncHandler(async (req, res) => {
  const parsed = z.object({ projectId: z.string().min(1).max(100), title: z.string().trim().min(2).max(180), status: z.enum(["todo", "in_progress", "done"]).optional().default("todo"), priority: z.enum(["low", "medium", "high", "urgent"]).optional().default("medium") }).safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Task details are invalid.", "SANDBOX_TASK_INVALID", parsed.error.flatten());
  const sandbox = await loadSandbox(req);
  if ((sandbox.sandbox?.tasks || []).length >= 50) throw new ApiError(429, "Sandbox limit reached: up to 50 demo tasks per key.", "SANDBOX_TASK_LIMIT");
  const project = (sandbox.sandbox?.projects || []).find((item) => item.id === parsed.data.projectId);
  if (!project) throw new ApiError(404, "Sandbox project not found. Create a project first.", "SANDBOX_PROJECT_NOT_FOUND");
  const task = { id: makeId(), key: `${project.key}-${(sandbox.sandbox.tasks || []).filter((item) => item.projectId === project.id).length + 1}`, ...parsed.data, createdAt: new Date().toISOString() };
  sandbox.sandbox.tasks.push(task);
  await sandbox.save();
  res.status(201).json({ success: true, data: { task } });
});
