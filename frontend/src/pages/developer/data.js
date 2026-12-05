export const API_BASE = "https://arcdraw.vercel.app/api/v1/developer/v1";

export const NAV = [
  { group: "Get started", items: [
    { id: "overview", path: "/developer", label: "Overview", icon: "layers" },
    { id: "quickstart", path: "/developer/quickstart", label: "Quickstart", icon: "zap" },
    { id: "authentication", path: "/developer/authentication", label: "Authentication", icon: "lock" }
  ] },
  { group: "Reference", items: [
    { id: "api", path: "/developer/api", label: "API reference", icon: "braces" },
    { id: "playground", path: "/developer/playground", label: "Playground", icon: "play" }
  ] },
  { group: "Libraries", items: [
    { id: "sdks", path: "/developer/sdks", label: "SDKs", icon: "code", children: [
      { id: "sdk-javascript", path: "/developer/sdks/javascript", label: "JavaScript" },
      { id: "sdk-react", path: "/developer/sdks/react", label: "React" },
      { id: "sdk-python", path: "/developer/sdks/python", label: "Python" }
    ] },
    { id: "integrations", path: "/developer/integrations", label: "Integrations", icon: "plug" }
  ] },
  { group: "Resources", items: [
    { id: "changelog", path: "/developer/changelog", label: "Changelog", icon: "activity" },
    { id: "keys", path: "/developer/keys", label: "Production keys", icon: "key", authenticated: true }
  ] }
];

export const FLAT_NAV = NAV.flatMap((g) => g.items.flatMap((i) => [i, ...(i.children || [])]));

export function resolvePage(route) {
  const path = route.replace(/\/+$/, "") || "/";
  return FLAT_NAV.find((item) => item.path === path) || FLAT_NAV[0];
}

export const SCOPES = [
  ["projects:read", "List projects, linked boards, milestones and the activity feed."],
  ["projects:write", "Create, update and archive projects, milestones and board links."],
  ["tasks:read", "List workspace and project tasks."],
  ["tasks:write", "Create, update and archive tasks."],
  ["documents:read", "Read project documents."],
  ["documents:write", "Create, update and archive project documents."],
  ["teams:read", "List teams and their members."],
  ["teams:write", "Manage teams. Requires an owner or admin account."],
  ["messages:read", "List channels and channel messages."],
  ["messages:write", "Create channels and send messages."],
  ["resources:read", "List linked design and repository resources."],
  ["resources:write", "Link GitHub repositories and import Figma selections."]
];

export const ERRORS = [
  ["400", "VALIDATION_ERROR", "A field in the request body failed validation. See error.details."],
  ["401", "API_KEY_INVALID", "The key is missing, expired, revoked or malformed."],
  ["403", "API_SCOPE_REQUIRED", "The key does not carry the scope the endpoint needs."],
  ["403", "API_GUEST_READ_ONLY", "Guest workspace members cannot use write scopes."],
  ["403", "SANDBOX_SCOPE_RESTRICTED", "A sandbox key tried to reach a non-sandbox endpoint."],
  ["404", "SANDBOX_PROJECT_NOT_FOUND", "The referenced sandbox project does not exist."],
  ["429", "API_RATE_LIMITED", "More than 120 requests in one minute. Retry shortly."]
];

const PROJECT = { id: "prj_8f2a1c", key: "ARC", name: "Product launch", description: "Plan and ship the next release", status: "active", priority: "high", ownerId: "usr_41c9", dueDate: null };
const TASK = { id: "tsk_5d03b7", projectId: "prj_8f2a1c", key: "ARC-1", title: "Prepare release notes", description: "", status: "todo", priority: "medium", assigneeId: null, dueDate: null };
const TEAM = { id: "tem_71aa90", name: "Platform", slug: "platform", description: "Platform engineering", color: "#64748b", memberCount: 1 };
const CHANNEL = { id: "chn_02be44", name: "general", type: "public", description: "", projectId: null };
const MESSAGE = { id: "msg_c91e07", body: "Release candidate is ready for review.", parentId: null, author: { id: "usr_41c9", name: "Ada" }, createdAt: "2026-12-04T09:30:00.000Z" };
const DOC = { id: "doc_3a7f12", projectId: "prj_8f2a1c", title: "Product brief", content: "# Goal\nShip the next experience." };
const MILESTONE = { id: "mls_90d1c4", projectId: "prj_8f2a1c", title: "Beta", description: "", status: "upcoming", dueDate: "2026-12-20" };
const RESOURCE = { id: "res_ab12ef", projectId: "prj_8f2a1c", provider: "github", resourceType: "repository", title: "acme/product", url: "https://github.com/acme/product" };
const BOARD = { id: "brd_17c3aa", title: "Launch wall", kind: "board", workMode: "live", role: "owner" };
const ACTIVITY = { id: "act_e44b10", projectId: "prj_8f2a1c", type: "task.created", summary: "Ada created ARC-1", createdAt: "2026-12-04T09:31:00.000Z" };

const ok = (data) => JSON.stringify({ success: true, data }, null, 2);

// [method, path, scope, summary, js call, python call, body, response]
const E = (method, path, scope, summary, js, py, body, res) => ({ method, path, scope, summary, js, py, body, res });

export const API_GROUPS = [
  { id: "account", title: "Account", blurb: "Identify the key you are calling with.", endpoints: [
    E("GET", "/me", "any key", "Return the user, workspace and scopes tied to the current production key.", "arc.me()", "arc.me()", null, ok({ user: { id: "usr_41c9", name: "Ada", email: "ada@acme.dev" }, workspaceId: "wsp_20ff", scopes: ["projects:read", "tasks:read"] }))
  ] },
  { id: "sandbox", title: "Sandbox", blurb: "Isolated demo data for arc_test_ keys. No account required.", endpoints: [
    E("GET", "/sandbox", "sandbox:read", "Key metadata, usage counters and the available demo operations.", null, null, null, ok({ environment: "sandbox", key: { prefix: "arc_test_a1b2", requestsUsed: 3, requestLimit: 1000 } })),
    E("GET", "/sandbox/projects", "sandbox:read", "List the demo projects created with this key.", null, null, null, ok({ projects: [{ id: "demo_lx9", key: "DEMO-001", name: "Product launch", status: "active" }] })),
    E("POST", "/sandbox/projects", "sandbox:write", "Create a demo project. Up to 10 per key.", null, null, { name: "Product launch", description: "Created from the docs", status: "active" }, ok({ project: { id: "demo_lx9", key: "DEMO-001", name: "Product launch", status: "active" } })),
    E("GET", "/sandbox/tasks", "sandbox:read", "List the demo tasks created with this key.", null, null, null, ok({ tasks: [] })),
    E("POST", "/sandbox/tasks", "sandbox:write", "Create a demo task inside a sandbox project. Up to 50 per key.", null, null, { projectId: "demo_lx9", title: "Prepare launch assets", status: "todo", priority: "medium" }, ok({ task: { id: "demo_t41", key: "DEMO-001-1", title: "Prepare launch assets", status: "todo" } }))
  ] },
  { id: "projects", title: "Projects", blurb: "The top-level container for tasks, documents, milestones and linked boards.", endpoints: [
    E("GET", "/projects", "projects:read", "List the projects in the workspace.", "arc.projects.list()", "arc.list_projects()", null, ok({ projects: [PROJECT] })),
    E("POST", "/projects", "projects:write", "Create a project.", "arc.projects.create({ name: \"Product launch\", priority: \"high\" })", "arc.create_project(\"Product launch\", priority=\"high\")", { name: "Product launch", description: "Plan and ship the next release", status: "active", priority: "high" }, ok({ project: PROJECT })),
    E("PATCH", "/projects/:projectId", "projects:write", "Update project fields.", "arc.projects.update(projectId, { status: \"completed\" })", "arc.update_project(project_id, status=\"completed\")", { status: "completed" }, ok({ project: { ...PROJECT, status: "completed" } })),
    E("DELETE", "/projects/:projectId", "projects:write", "Archive a project.", "arc.projects.archive(projectId)", "arc.archive_project(project_id)", null, ok({ archived: true })),
    E("GET", "/projects/:projectId/tasks", "tasks:read", "List the tasks in one project.", "arc.projects.tasks(projectId)", "arc.list_tasks(project_id=project_id)", null, ok({ tasks: [TASK] })),
    E("POST", "/projects/:projectId/tasks", "tasks:write", "Create a task in a project.", "arc.tasks.create(projectId, { title: \"Prepare release notes\" })", "arc.create_task(project_id, \"Prepare release notes\")", { title: "Prepare release notes", priority: "medium", labels: ["docs"] }, ok({ task: TASK })),
    E("GET", "/projects/:projectId/boards", "projects:read", "List the boards linked to a project.", "arc.projects.boards(projectId)", "arc.list_project_boards(project_id)", null, ok({ boards: [BOARD] })),
    E("POST", "/projects/:projectId/boards", "projects:write", "Link an existing board you can access to a project.", "arc.projects.linkBoard(projectId, boardId)", "arc.link_project_board(project_id, board_id)", { boardId: "brd_17c3aa" }, ok({ board: BOARD })),
    E("DELETE", "/projects/:projectId/boards/:boardId", "projects:write", "Remove a board link. The board itself is untouched.", "arc.projects.unlinkBoard(projectId, boardId)", "arc.unlink_project_board(project_id, board_id)", null, ok({ unlinked: true })),
    E("GET", "/projects/:projectId/milestones", "projects:read", "List milestones.", "arc.projects.milestones(projectId)", "arc.list_milestones(project_id)", null, ok({ milestones: [MILESTONE] })),
    E("POST", "/projects/:projectId/milestones", "projects:write", "Create a milestone.", "arc.projects.createMilestone(projectId, { title: \"Beta\" })", "arc.create_milestone(project_id, \"Beta\")", { title: "Beta", dueDate: "2026-12-20" }, ok({ milestone: MILESTONE })),
    E("PATCH", "/projects/:projectId/milestones/:milestoneId", "projects:write", "Update a milestone, including its delivery state.", "arc.projects.updateMilestone(projectId, milestoneId, { status: \"at_risk\" })", "arc.update_milestone(project_id, milestone_id, status=\"at_risk\")", { status: "at_risk" }, ok({ milestone: { ...MILESTONE, status: "at_risk" } })),
    E("GET", "/projects/:projectId/documents", "documents:read", "List project documents.", "arc.projects.documents(projectId)", "arc.list_documents(project_id)", null, ok({ documents: [DOC] })),
    E("POST", "/projects/:projectId/documents", "documents:write", "Create a Markdown document (50 KB limit).", "arc.projects.createDocument(projectId, { title: \"Product brief\" })", "arc.create_document(project_id, \"Product brief\")", { title: "Product brief", content: "# Goal\nShip the next experience." }, ok({ document: DOC }))
  ] },
  { id: "tasks", title: "Tasks", blurb: "Work items with status, priority, assignee, labels and dependencies.", endpoints: [
    E("GET", "/tasks", "tasks:read", "List tasks across the workspace. Filter with projectId and status.", "arc.tasks.list({ status: \"todo\" })", "arc.list_tasks(status=\"todo\")", null, ok({ tasks: [{ ...TASK, projectName: "Product launch", projectKey: "ARC" }] })),
    E("PATCH", "/tasks/:taskId", "tasks:write", "Update a task.", "arc.tasks.update(taskId, { status: \"in_progress\" })", "arc.update_task(task_id, status=\"in_progress\")", { status: "in_progress" }, ok({ task: { ...TASK, status: "in_progress" } })),
    E("DELETE", "/tasks/:taskId", "tasks:write", "Archive a task.", "arc.tasks.archive(taskId)", "arc.archive_task(task_id)", null, ok({ archived: true }))
  ] },
  { id: "documents", title: "Documents", blurb: "Edit or archive a document by its id.", endpoints: [
    E("PATCH", "/documents/:documentId", "documents:write", "Update a document title or content.", "arc.documents.update(documentId, { content: \"# Updated\" })", "arc.update_document(document_id, content=\"# Updated\")", { content: "# Goal\nShip the updated experience." }, ok({ document: DOC })),
    E("DELETE", "/documents/:documentId", "documents:write", "Archive a document.", "arc.documents.archive(documentId)", "arc.archive_document(document_id)", null, ok({ archived: true }))
  ] },
  { id: "teams", title: "Teams", blurb: "Groups of workspace members that can be assigned to projects.", endpoints: [
    E("GET", "/teams", "teams:read", "List teams and members.", "arc.teams.list()", "arc.list_teams()", null, ok({ teams: [TEAM] })),
    E("POST", "/teams", "teams:write", "Create a team.", "arc.teams.create({ name: \"Platform\" })", "arc.create_team(\"Platform\")", { name: "Platform", description: "Platform engineering" }, ok({ team: TEAM })),
    E("PATCH", "/teams/:teamId", "teams:write", "Update a team.", "arc.teams.update(teamId, { description: \"Infra\" })", "arc.update_team(team_id, description=\"Infra\")", { description: "Infra" }, ok({ team: TEAM })),
    E("POST", "/teams/:teamId/members", "teams:write", "Add an existing workspace member by email.", "arc.teams.addMember(teamId, { email, role: \"member\" })", "arc.add_team_member(team_id, email)", { email: "grace@acme.dev", role: "member" }, ok({ team: TEAM })),
    E("DELETE", "/teams/:teamId/members/:userId", "teams:write", "Remove a team member.", "arc.teams.removeMember(teamId, userId)", "arc.remove_team_member(team_id, user_id)", null, ok({ removed: true }))
  ] },
  { id: "channels", title: "Channels", blurb: "Workspace conversations: public, private and direct.", endpoints: [
    E("GET", "/channels", "messages:read", "List the channels the key can access.", "arc.channels.list()", "arc.list_channels()", null, ok({ channels: [CHANNEL] })),
    E("POST", "/channels", "messages:write", "Create a public or private channel.", "arc.channels.create({ name: \"releases\" })", "arc.create_channel(\"releases\")", { name: "releases", type: "public" }, ok({ channel: { ...CHANNEL, name: "releases" } })),
    E("POST", "/channels/direct", "messages:write", "Open a direct conversation with a member.", "arc.channels.createDirectMessage(memberId)", "arc.create_direct_message(member_id)", { memberId: "usr_77ab" }, ok({ channel: { ...CHANNEL, type: "direct" } })),
    E("GET", "/channels/:channelId/messages", "messages:read", "List messages in a channel.", "arc.channels.messages(channelId)", "arc.list_channel_messages(channel_id)", null, ok({ messages: [MESSAGE] })),
    E("POST", "/channels/:channelId/messages", "messages:write", "Send a message, optionally as a threaded reply.", "arc.channels.send(channelId, \"Shipped!\")", "arc.send_channel_message(channel_id, \"Shipped!\")", { body: "Release candidate is ready for review." }, ok({ message: MESSAGE }))
  ] },
  { id: "activity", title: "Activity and boards", blurb: "The project feed and the boards you can link.", endpoints: [
    E("GET", "/activity", "projects:read", "Recent workspace activity. Filter with projectId.", "arc.activity.list(projectId)", "arc.list_activity(project_id)", null, ok({ activity: [ACTIVITY] })),
    E("GET", "/boards", "projects:read", "Boards available to link, with a linked flag.", "arc.boards.list()", "arc.list_boards()", null, ok({ boards: [{ ...BOARD, linked: false }] }))
  ] },
  { id: "resources", title: "Resources", blurb: "Linked design files and repositories.", endpoints: [
    E("GET", "/resources", "resources:read", "List linked resources. Filter with projectId.", "arc.resources.list(projectId)", "arc.list_resources(project_id)", null, ok({ resources: [RESOURCE] })),
    E("POST", "/resources/github", "resources:write", "Link a public GitHub repository. Stores public metadata only.", "arc.resources.linkGithubRepository({ url })", "arc.link_github_repository(url)", { url: "https://github.com/acme/product", projectId: "prj_8f2a1c" }, ok({ resource: RESOURCE })),
    E("POST", "/figma/import", "resources:write", "Import selected Figma layers as a project resource.", "arc.resources.importFigmaSelection(selection)", "arc.import_figma_selection(selection)", { projectId: "prj_8f2a1c", fileKey: "FIGMA_FILE_KEY", fileName: "Product exploration", selectedNodes: [{ id: "12:34", name: "Hero", type: "FRAME", width: 1440, height: 900 }] }, ok({ resource: { id: "res_f1a9", title: "Product exploration", provider: "figma" } }))
  ] }
];

export const ENDPOINT_COUNT = API_GROUPS.reduce((n, g) => n + g.endpoints.length, 0);
