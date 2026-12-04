import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { requireDeveloperKey, requireDeveloperScope } from "../middlewares/developer-key.middleware.js";
import { ApiError } from "../utils/ApiError.js";
import * as ecosystem from "../controllers/ecosystem.controller.js";
import * as sandbox from "../controllers/developer-sandbox.controller.js";

const router = Router();
const developerRateLimit = rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: "draft-8", legacyHeaders: false, message: { success: false, error: { code: "API_RATE_LIMITED", message: "ArcDraw API rate limit exceeded. Retry shortly." } } });
router.use(developerRateLimit);
router.use(requireDeveloperKey);
// Anonymous `arc_test_` keys are permanently restricted to the isolated
// sandbox namespace. They must never reach a production workspace endpoint,
// including the unscoped /me route.
router.use((req, res, next) => {
  const isSandboxRoute = req.path === "/sandbox" || req.path.startsWith("/sandbox/");
  if (req.developer?.mode === "sandbox" && !isSandboxRoute) {
    return next(new ApiError(403, "Sandbox keys can only access /sandbox endpoints. Sign in and create a production key for workspace data.", "SANDBOX_SCOPE_RESTRICTED"));
  }
  if (req.developer?.mode !== "sandbox" && isSandboxRoute) {
    return next(new ApiError(403, "Sandbox endpoints require a temporary arc_test_ key.", "SANDBOX_KEY_REQUIRED"));
  }
  return next();
});
router.get("/sandbox", requireDeveloperScope("sandbox:read"), sandbox.sandboxOverview);
router.get("/sandbox/projects", requireDeveloperScope("sandbox:read"), sandbox.sandboxProjects);
router.post("/sandbox/projects", requireDeveloperScope("sandbox:write"), sandbox.sandboxCreateProject);
router.get("/sandbox/tasks", requireDeveloperScope("sandbox:read"), sandbox.sandboxTasks);
router.post("/sandbox/tasks", requireDeveloperScope("sandbox:write"), sandbox.sandboxCreateTask);
router.get("/me", ecosystem.developerMe);
router.get("/boards", requireDeveloperScope("projects:read"), ecosystem.developerBoards);
router.get("/projects", requireDeveloperScope("projects:read"), ecosystem.developerProjects);
router.get("/teams", requireDeveloperScope("teams:read"), ecosystem.developerTeams);
router.post("/teams", requireDeveloperScope("teams:write"), ecosystem.developerCreateTeam);
router.patch("/teams/:teamId", requireDeveloperScope("teams:write"), ecosystem.developerUpdateTeam);
router.post("/teams/:teamId/members", requireDeveloperScope("teams:write"), ecosystem.developerAddTeamMember);
router.delete("/teams/:teamId/members/:userId", requireDeveloperScope("teams:write"), ecosystem.developerRemoveTeamMember);
router.get("/activity", requireDeveloperScope("projects:read"), ecosystem.developerActivity);
router.get("/resources", requireDeveloperScope("resources:read"), ecosystem.developerResources);
router.post("/resources/github", requireDeveloperScope("resources:write"), ecosystem.developerLinkGithubRepository);
router.get("/channels", requireDeveloperScope("messages:read"), ecosystem.developerChannels);
router.get("/channels/:channelId/messages", requireDeveloperScope("messages:read"), ecosystem.developerChannelMessages);
router.post("/channels", requireDeveloperScope("messages:write"), ecosystem.developerCreateChannel);
router.post("/channels/direct", requireDeveloperScope("messages:write"), ecosystem.developerCreateDirectMessage);
router.post("/channels/:channelId/messages", requireDeveloperScope("messages:write"), ecosystem.developerSendChannelMessage);
router.post("/projects", requireDeveloperScope("projects:write"), ecosystem.developerCreateProject);
router.patch("/projects/:projectId", requireDeveloperScope("projects:write"), ecosystem.developerUpdateProject);
router.delete("/projects/:projectId", requireDeveloperScope("projects:write"), ecosystem.developerArchiveProject);
router.get("/projects/:projectId/tasks", requireDeveloperScope("tasks:read"), ecosystem.developerProjectTasks);
router.get("/projects/:projectId/boards", requireDeveloperScope("projects:read"), ecosystem.developerProjectBoards);
router.post("/projects/:projectId/boards", requireDeveloperScope("projects:write"), ecosystem.developerLinkProjectBoard);
router.delete("/projects/:projectId/boards/:boardId", requireDeveloperScope("projects:write"), ecosystem.developerUnlinkProjectBoard);
router.get("/projects/:projectId/documents", requireDeveloperScope("documents:read"), ecosystem.developerProjectDocuments);
router.post("/projects/:projectId/documents", requireDeveloperScope("documents:write"), ecosystem.developerCreateProjectDocument);
router.patch("/documents/:documentId", requireDeveloperScope("documents:write"), ecosystem.developerUpdateProjectDocument);
router.delete("/documents/:documentId", requireDeveloperScope("documents:write"), ecosystem.developerArchiveProjectDocument);
router.get("/projects/:projectId/milestones", requireDeveloperScope("projects:read"), ecosystem.developerProjectMilestones);
router.post("/projects/:projectId/milestones", requireDeveloperScope("projects:write"), ecosystem.developerCreateMilestone);
router.patch("/projects/:projectId/milestones/:milestoneId", requireDeveloperScope("projects:write"), ecosystem.developerUpdateMilestone);
router.post("/projects/:projectId/tasks", requireDeveloperScope("tasks:write"), ecosystem.developerCreateTask);
router.get("/tasks", requireDeveloperScope("tasks:read"), ecosystem.developerTasks);
router.patch("/tasks/:taskId", requireDeveloperScope("tasks:write"), ecosystem.developerUpdateTask);
router.delete("/tasks/:taskId", requireDeveloperScope("tasks:write"), ecosystem.developerArchiveTask);
router.post("/figma/import", requireDeveloperScope("resources:write"), ecosystem.importFigmaResource);
export default router;
