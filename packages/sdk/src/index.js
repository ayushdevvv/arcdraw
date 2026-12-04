const DEFAULT_BASE_URL = "https://arcdraw.vercel.app/api/v1/developer/v1";

export class ArcDrawError extends Error {
  constructor(message, { status = 0, code = "ARCDRAW_ERROR", details } = {}) {
    super(message);
    this.name = "ArcDrawError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class ArcDraw {
  constructor({ apiKey, baseUrl = DEFAULT_BASE_URL, fetch: fetchImpl = globalThis.fetch, timeout = 30000 } = {}) {
    if (!apiKey || typeof apiKey !== "string") throw new TypeError("ArcDraw requires an API key.");
    if (typeof fetchImpl !== "function") throw new TypeError("A Fetch-compatible implementation is required.");
    this.apiKey = apiKey;
    this.baseUrl = String(baseUrl).replace(/\/$/, "");
    this.fetch = fetchImpl;
    this.timeout = timeout;
    this.teams = {
      list: () => this.request("/teams"),
      create: (input) => this.request("/teams", { method: "POST", body: input }),
      update: (teamId, patch) => this.request(`/teams/${encodeURIComponent(teamId)}`, { method: "PATCH", body: patch }),
      addMember: (teamId, input) => this.request(`/teams/${encodeURIComponent(teamId)}/members`, { method: "POST", body: input }),
      removeMember: (teamId, userId) => this.request(`/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(userId)}`, { method: "DELETE" })
    };
    this.projects = {
      list: () => this.request("/projects"),
      create: (input) => this.request("/projects", { method: "POST", body: input }),
      update: (projectId, patch) => this.request(`/projects/${encodeURIComponent(projectId)}`, { method: "PATCH", body: patch }),
      archive: (projectId) => this.request(`/projects/${encodeURIComponent(projectId)}`, { method: "DELETE" }),
      boards: (projectId) => this.request(`/projects/${encodeURIComponent(projectId)}/boards`),
      linkBoard: (projectId, boardId) => this.request(`/projects/${encodeURIComponent(projectId)}/boards`, { method: "POST", body: { boardId } }),
      unlinkBoard: (projectId, boardId) => this.request(`/projects/${encodeURIComponent(projectId)}/boards/${encodeURIComponent(boardId)}`, { method: "DELETE" }),
      tasks: (projectId) => this.request(`/projects/${encodeURIComponent(projectId)}/tasks`),
      milestones: (projectId) => this.request(`/projects/${encodeURIComponent(projectId)}/milestones`),
      documents: (projectId) => this.request(`/projects/${encodeURIComponent(projectId)}/documents`),
      createDocument: (projectId, input) => this.request(`/projects/${encodeURIComponent(projectId)}/documents`, { method: "POST", body: input }),
      createMilestone: (projectId, input) => this.request(`/projects/${encodeURIComponent(projectId)}/milestones`, { method: "POST", body: input }),
      updateMilestone: (projectId, milestoneId, patch) => this.request(`/projects/${encodeURIComponent(projectId)}/milestones/${encodeURIComponent(milestoneId)}`, { method: "PATCH", body: patch })
    };
    this.boards = { list: () => this.request("/boards") };
    this.tasks = {
      list: (filters = {}) => {
        const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString();
        return this.request(`/tasks${query ? `?${query}` : ""}`);
      },
      create: (projectId, input) => this.request(`/projects/${encodeURIComponent(projectId)}/tasks`, { method: "POST", body: input }),
      update: (taskId, patch) => this.request(`/tasks/${encodeURIComponent(taskId)}`, { method: "PATCH", body: patch }),
      archive: (taskId) => this.request(`/tasks/${encodeURIComponent(taskId)}`, { method: "DELETE" })
    };
    this.documents = {
      update: (documentId, patch) => this.request(`/documents/${encodeURIComponent(documentId)}`, { method: "PATCH", body: patch }),
      archive: (documentId) => this.request(`/documents/${encodeURIComponent(documentId)}`, { method: "DELETE" })
    };
    this.channels = {
      list: () => this.request("/channels"),
      create: (input) => this.request("/channels", { method: "POST", body: input }),
      createDirectMessage: (memberId) => this.request("/channels/direct", { method: "POST", body: { memberId } }),
      messages: (channelId) => this.request(`/channels/${encodeURIComponent(channelId)}/messages`),
      send: (channelId, body, parentId = null) => this.request(`/channels/${encodeURIComponent(channelId)}/messages`, { method: "POST", body: { body, ...(parentId ? { parentId } : {}) } })
    };
    this.activity = { list: (projectId) => this.request(`/activity${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ""}`) };
    this.resources = {
      list: (projectId) => this.request(`/resources${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ""}`),
      importFigmaSelection: (selection) => this.request("/figma/import", { method: "POST", body: selection }),
      linkGithubRepository: (input) => this.request("/resources/github", { method: "POST", body: input })
    };
  }

  async me() { return this.request("/me"); }

  async request(path, { method = "GET", body, headers = {} } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeout);
    try {
      const response = await this.fetch(`${this.baseUrl}${path}`, {
        method,
        headers: { Authorization: `Bearer ${this.apiKey}`, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new ArcDrawError(payload.error?.message || payload.message || `ArcDraw request failed (${response.status}).`, {
          status: response.status,
          code: payload.error?.code || "ARCDRAW_REQUEST_FAILED",
          details: payload.error?.details
        });
      }
      return payload.data;
    } catch (error) {
      if (error instanceof ArcDrawError) throw error;
      if (error?.name === "AbortError") throw new ArcDrawError("ArcDraw request timed out.", { code: "ARCDRAW_TIMEOUT" });
      throw new ArcDrawError(error?.message || "Could not reach ArcDraw.", { code: "ARCDRAW_NETWORK_ERROR" });
    } finally {
      clearTimeout(timer);
    }
  }
}

export function createArcDrawClient(options) { return new ArcDraw(options); }
