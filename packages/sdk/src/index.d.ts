export interface ArcDrawOptions {
  apiKey: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  timeout?: number;
}
export interface ArcDrawUser { id: string; name: string; email: string; }
export type ArcDrawProjectStatus = "planned" | "active" | "on_hold" | "completed" | "cancelled";
export type ArcDrawTaskStatus = "todo" | "in_progress" | "in_review" | "done" | "cancelled";
export type ArcDrawPriority = "low" | "medium" | "high" | "urgent";
export interface ArcDrawProjectInput { name: string; description?: string; status?: ArcDrawProjectStatus; priority?: ArcDrawPriority; startDate?: string | null; dueDate?: string | null; color?: string; teamIds?: string[]; }
export interface ArcDrawProjectPatch { name?: string; description?: string; status?: ArcDrawProjectStatus; priority?: ArcDrawPriority; startDate?: string | null; dueDate?: string | null; color?: string; teamIds?: string[]; }
export interface ArcDrawProject {
  id: string; workspaceId: string; key: string; name: string; description: string;
  status: ArcDrawProjectStatus; priority: ArcDrawPriority; ownerId: string; dueDate: string | null;
  counts?: { tasks: number; completedTasks: number };
}
export interface ArcDrawProjectDocument { id: string; projectId: string; title: string; content: string; createdBy: string; updatedBy: string; createdAt?: string; updatedAt?: string; }
export interface ArcDrawProjectDocumentInput { title: string; content?: string; }
export interface ArcDrawMilestone { id: string; projectId: string; title: string; description: string; status: string; dueDate: string | null; createdAt?: string; }
export interface ArcDrawMilestoneInput { title: string; description?: string; dueDate?: string | null; }
export interface ArcDrawTaskInput { title: string; description?: string; status?: ArcDrawTaskStatus; priority?: ArcDrawPriority; assigneeId?: string | null; milestoneId?: string | null; dueDate?: string | null; startDate?: string | null; labels?: string[]; dependencies?: string[]; }
export interface ArcDrawTaskPatch { title?: string; description?: string; status?: ArcDrawTaskStatus; priority?: ArcDrawPriority; assigneeId?: string | null; milestoneId?: string | null; dueDate?: string | null; labels?: string[]; }
export interface ArcDrawTask {
  id: string; projectId: string; key: string; title: string; description: string;
  status: ArcDrawTaskStatus; priority: ArcDrawPriority; assigneeId: string | null; dueDate: string | null;
}
export interface ArcDrawChannel { id: string; name: string; type: "public" | "private" | "direct"; description: string; projectId: string | null; }
export interface ArcDrawMessage { id: string; body: string; parentId: string | null; author: { id: string; name: string } | null; createdAt: string; }
export interface ArcDrawActivity { id: string; projectId: string | null; type: string; summary: string; createdAt: string; }
export interface ArcDrawResource { id: string; projectId: string | null; provider: string; resourceType: string; title: string; url: string; externalId: string; }
export interface FigmaSelectionNode { id: string; name: string; type: string; width?: number; height?: number; svg?: string; }
export interface FigmaImportInput { projectId?: string | null; fileKey: string; fileName: string; pageName?: string; url?: string; selectedNodes?: FigmaSelectionNode[]; }
export class ArcDrawError extends Error { status: number; code: string; details?: unknown; }
export class ArcDraw {
  constructor(options: ArcDrawOptions);
  me(): Promise<{ user: ArcDrawUser | null; workspaceId: string; scopes: string[] }>;
  request<T = unknown>(path: string, options?: { method?: string; body?: unknown; headers?: Record<string,string> }): Promise<T>;
  projects: {
    list(): Promise<{ projects: ArcDrawProject[] }>;
    create(input: ArcDrawProjectInput): Promise<{ project: ArcDrawProject }>;
    update(projectId: string, patch: ArcDrawProjectPatch): Promise<{ project: ArcDrawProject }>;
    archive(projectId: string): Promise<{ archived: boolean }>;
    boards(projectId: string): Promise<{ boards: ArcDrawLinkedBoard[] }>;
    linkBoard(projectId: string, boardId: string): Promise<{ board: ArcDrawLinkedBoard }>;
    unlinkBoard(projectId: string, boardId: string): Promise<{ unlinked: boolean }>;
    tasks(projectId: string): Promise<{ tasks: ArcDrawTask[] }>;
    milestones(projectId: string): Promise<{ milestones: ArcDrawMilestone[] }>;
    createMilestone(projectId: string, input: ArcDrawMilestoneInput): Promise<{ milestone: ArcDrawMilestone }>;
    updateMilestone(projectId: string, milestoneId: string, patch: Partial<ArcDrawMilestoneInput & { status: "upcoming" | "in_progress" | "completed" | "at_risk" }>): Promise<{ milestone: ArcDrawMilestone }>;
    documents(projectId: string): Promise<{ documents: ArcDrawProjectDocument[] }>;
    createDocument(projectId: string, input: ArcDrawProjectDocumentInput): Promise<{ document: ArcDrawProjectDocument }>;
  };
  boards: { list(): Promise<{ boards: ArcDrawAvailableBoard[] }> };
  teams: {
    list(): Promise<{ teams: ArcDrawTeam[] }>;
    create(input: ArcDrawTeamCreateInput): Promise<{ team: ArcDrawTeam }>;
    update(teamId: string, patch: Partial<ArcDrawTeamCreateInput>): Promise<{ team: ArcDrawTeam }>;
    addMember(teamId: string, input: { email: string; role?: "lead" | "member" }): Promise<{ team: ArcDrawTeam }>;
    removeMember(teamId: string, userId: string): Promise<{ removed: boolean }>;
  };
  tasks: {
    list(filters?: { projectId?: string; status?: ArcDrawTaskStatus }): Promise<{ tasks: Array<ArcDrawTask & { projectName?: string; projectKey?: string }> }>;
    create(projectId: string, input: ArcDrawTaskInput): Promise<{ task: ArcDrawTask }>;
    update(taskId: string, patch: ArcDrawTaskPatch): Promise<{ task: ArcDrawTask }>;
    archive(taskId: string): Promise<{ archived: boolean }>;
  };
  documents: { update(documentId: string, patch: Partial<ArcDrawProjectDocumentInput>): Promise<{ document: ArcDrawProjectDocument }>; archive(documentId: string): Promise<{ archived: boolean }> };
  channels: {
    list(): Promise<{ channels: ArcDrawChannel[] }>;
    create(input: { name: string; description?: string; type?: "public" | "private"; memberIds?: string[] }): Promise<{ channel: ArcDrawChannel }>;
    createDirectMessage(memberId: string): Promise<{ channel: ArcDrawChannel }>;
    messages(channelId: string): Promise<{ messages: ArcDrawMessage[] }>;
    send(channelId: string, body: string, parentId?: string | null): Promise<{ message: ArcDrawMessage }>;
  };
  activity: { list(projectId?: string): Promise<{ activity: ArcDrawActivity[] }> };
  resources: {
    list(projectId?: string): Promise<{ resources: ArcDrawResource[] }>;
    importFigmaSelection(input: FigmaImportInput): Promise<{ resource: { id: string; title: string; provider: "figma" } }>;
    linkGithubRepository(input: { url: string; projectId?: string | null; title?: string }): Promise<{ resource: ArcDrawResource }>;
  };
}
export function createArcDrawClient(options: ArcDrawOptions): ArcDraw;

export interface ArcDrawTeam {
  id: string;
  workspaceId: string;
  name: string;
  slug: string;
  description: string;
  color: string;
  memberCount: number;
  members: Array<{ userId: string; role: "lead" | "member"; name?: string | null; email?: string | null; avatarUrl?: string | null }>;
}

export interface ArcDrawTeamCreateInput { name: string; description?: string; color?: string }

export interface ArcDrawLinkedBoard { id: string; title: string; kind: "board" | "notes"; workMode: "live" | "commit"; role?: "owner" | "editor" | "viewer"; updatedAt?: string; lastCommitAt?: string | null; }
export interface ArcDrawAvailableBoard extends ArcDrawLinkedBoard { linked: boolean; }
