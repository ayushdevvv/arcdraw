import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ArcDraw } from "@arcdraw/sdk";

const ArcDrawContext = createContext(null);

export function ArcDrawProvider({ apiKey, baseUrl, client: suppliedClient, children }) {
  const client = useMemo(() => suppliedClient || new ArcDraw({ apiKey, baseUrl }), [suppliedClient, apiKey, baseUrl]);
  return React.createElement(ArcDrawContext.Provider, { value: client }, children);
}

export function useArcDraw() {
  const client = useContext(ArcDrawContext);
  if (!client) throw new Error("useArcDraw must be used inside ArcDrawProvider.");
  return client;
}

export function useArcDrawProjects({ enabled = true } = {}) {
  const client = useArcDraw();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [error, setError] = useState(null);
  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await client.projects.list();
      setProjects(result.projects || []);
      return result.projects || [];
    } catch (cause) { setError(cause); throw cause; }
    finally { setLoading(false); }
  }, [client]);
  useEffect(() => { if (enabled) void refresh().catch(() => {}); }, [enabled, refresh]);
  const createProject = useCallback(async (input) => {
    const result = await client.projects.create(input);
    setProjects((current) => [result.project, ...current.filter((item) => item.id !== result.project.id)]);
    return result.project;
  }, [client]);
  return { projects, loading, error, refresh, createProject };
}

export function useArcDrawProjectTasks(projectId, { enabled = true } = {}) {
  const client = useArcDraw();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled && projectId));
  const [error, setError] = useState(null);
  const refresh = useCallback(async () => {
    if (!projectId) { setTasks([]); return []; }
    setLoading(true); setError(null);
    try { const result = await client.projects.tasks(projectId); setTasks(result.tasks || []); return result.tasks || []; }
    catch (cause) { setError(cause); throw cause; }
    finally { setLoading(false); }
  }, [client, projectId]);
  useEffect(() => { if (enabled && projectId) void refresh().catch(() => {}); }, [enabled, projectId, refresh]);
  const createTask = useCallback(async (input) => {
    if (!projectId) throw new Error("A projectId is required to create a task.");
    const result = await client.tasks.create(projectId, input);
    setTasks((current) => [...current.filter((item) => item.id !== result.task.id), result.task]);
    return result.task;
  }, [client, projectId]);
  const updateTask = useCallback(async (taskId, patch) => {
    const result = await client.tasks.update(taskId, patch);
    setTasks((current) => current.map((item) => item.id === taskId ? result.task : item));
    return result.task;
  }, [client]);
  return { tasks, loading, error, refresh, createTask, updateTask };
}

export function useArcDrawTeams({ enabled = true } = {}) {
  const client = useArcDraw();
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [error, setError] = useState(null);
  const refresh = useCallback(async () => {
    setLoading(true); setError(null);
    try { const result = await client.teams.list(); setTeams(result.teams || []); return result.teams || []; }
    catch (cause) { setError(cause); throw cause; }
    finally { setLoading(false); }
  }, [client]);
  useEffect(() => { if (enabled) void refresh().catch(() => {}); }, [enabled, refresh]);
  const createTeam = useCallback(async (input) => {
    const result = await client.teams.create(input);
    setTeams((current) => [result.team, ...current.filter((item) => item.id !== result.team.id)]);
    return result.team;
  }, [client]);
  return { teams, loading, error, refresh, createTeam };
}

export function useArcDrawProjectDocuments(projectId, { enabled = true } = {}) {
  const client = useArcDraw();
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled && projectId));
  const [error, setError] = useState(null);
  const refresh = useCallback(async () => {
    if (!projectId) { setDocuments([]); return []; }
    setLoading(true); setError(null);
    try { const result = await client.projects.documents(projectId); setDocuments(result.documents || []); return result.documents || []; }
    catch (cause) { setError(cause); throw cause; }
    finally { setLoading(false); }
  }, [client, projectId]);
  useEffect(() => { if (enabled && projectId) void refresh().catch(() => {}); }, [enabled, projectId, refresh]);
  const createDocument = useCallback(async (input) => {
    if (!projectId) throw new Error("A projectId is required to create a document.");
    const result = await client.projects.createDocument(projectId, input);
    setDocuments((current) => [result.document, ...current.filter((item) => item.id !== result.document.id)]);
    return result.document;
  }, [client, projectId]);
  const updateDocument = useCallback(async (documentId, patch) => {
    const result = await client.documents.update(documentId, patch);
    setDocuments((current) => current.map((item) => item.id === documentId ? result.document : item));
    return result.document;
  }, [client]);
  return { documents, loading, error, refresh, createDocument, updateDocument };
}

export function useArcDrawProjectMilestones(projectId, { enabled = true } = {}) {
  const client = useArcDraw();
  const [milestones, setMilestones] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled && projectId));
  const [error, setError] = useState(null);
  const refresh = useCallback(async () => {
    if (!projectId) { setMilestones([]); return []; }
    setLoading(true); setError(null);
    try { const result = await client.projects.milestones(projectId); setMilestones(result.milestones || []); return result.milestones || []; }
    catch (cause) { setError(cause); throw cause; }
    finally { setLoading(false); }
  }, [client, projectId]);
  useEffect(() => { if (enabled && projectId) void refresh().catch(() => {}); }, [enabled, projectId, refresh]);
  const createMilestone = useCallback(async (input) => {
    if (!projectId) throw new Error("A projectId is required to create a milestone.");
    const result = await client.projects.createMilestone(projectId, input);
    setMilestones((current) => [...current.filter((item) => item.id !== result.milestone.id), result.milestone]);
    return result.milestone;
  }, [client, projectId]);
  const updateMilestone = useCallback(async (milestoneId, patch) => {
    const result = await client.projects.updateMilestone(projectId, milestoneId, patch);
    setMilestones((current) => current.map((item) => item.id === milestoneId ? result.milestone : item));
    return result.milestone;
  }, [client, projectId]);
  return { milestones, loading, error, refresh, createMilestone, updateMilestone };
}


export function useArcDrawChannels({ enabled = true } = {}) {
  const client = useArcDraw();
  const [channels, setChannels] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [error, setError] = useState(null);
  const refresh = useCallback(async () => {
    setLoading(true); setError(null);
    try { const result = await client.channels.list(); setChannels(result.channels || []); return result.channels || []; }
    catch (cause) { setError(cause); throw cause; }
    finally { setLoading(false); }
  }, [client]);
  useEffect(() => { if (enabled) void refresh().catch(() => {}); }, [enabled, refresh]);
  const createChannel = useCallback(async (input) => {
    const result = await client.channels.create(input);
    setChannels((current) => [result.channel, ...current.filter((item) => item.id !== result.channel.id)]);
    return result.channel;
  }, [client]);
  const createDirectMessage = useCallback(async (memberId) => {
    const result = await client.channels.createDirectMessage(memberId);
    setChannels((current) => [result.channel, ...current.filter((item) => item.id !== result.channel.id)]);
    return result.channel;
  }, [client]);
  return { channels, loading, error, refresh, createChannel, createDirectMessage };
}

export function useArcDrawChannelMessages(channelId, { enabled = true } = {}) {
  const client = useArcDraw();
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled && channelId));
  const [error, setError] = useState(null);
  const refresh = useCallback(async () => {
    if (!channelId) { setMessages([]); return []; }
    setLoading(true); setError(null);
    try { const result = await client.channels.messages(channelId); setMessages(result.messages || []); return result.messages || []; }
    catch (cause) { setError(cause); throw cause; }
    finally { setLoading(false); }
  }, [client, channelId]);
  useEffect(() => { if (enabled && channelId) void refresh().catch(() => {}); }, [enabled, channelId, refresh]);
  const sendMessage = useCallback(async (body, parentId = null) => {
    if (!channelId) throw new Error("A channelId is required to send a message.");
    const result = await client.channels.send(channelId, body, parentId);
    setMessages((current) => [...current.filter((item) => item.id !== result.message.id), result.message]);
    return result.message;
  }, [client, channelId]);
  return { messages, loading, error, refresh, sendMessage };
}

export function useArcDrawActivity({ projectId, enabled = true } = {}) {
  const client = useArcDraw();
  const [activity, setActivity] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [error, setError] = useState(null);
  const refresh = useCallback(async () => {
    setLoading(true); setError(null);
    try { const result = await client.activity.list(projectId); setActivity(result.activity || []); return result.activity || []; }
    catch (cause) { setError(cause); throw cause; }
    finally { setLoading(false); }
  }, [client, projectId]);
  useEffect(() => { if (enabled) void refresh().catch(() => {}); }, [enabled, refresh]);
  return { activity, loading, error, refresh };
}

export function useArcDrawResources({ projectId, enabled = true } = {}) {
  const client = useArcDraw();
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [error, setError] = useState(null);
  const refresh = useCallback(async () => {
    setLoading(true); setError(null);
    try { const result = await client.resources.list(projectId); setResources(result.resources || []); return result.resources || []; }
    catch (cause) { setError(cause); throw cause; }
    finally { setLoading(false); }
  }, [client, projectId]);
  useEffect(() => { if (enabled) void refresh().catch(() => {}); }, [enabled, refresh]);
  const linkGithubRepository = useCallback(async (input) => {
    const result = await client.resources.linkGithubRepository({ ...input, projectId: input.projectId ?? projectId });
    setResources((current) => [result.resource, ...current.filter((item) => item.id !== result.resource.id)]);
    return result.resource;
  }, [client, projectId]);
  const importFigmaSelection = useCallback(async (input) => {
    const result = await client.resources.importFigmaSelection({ ...input, projectId: input.projectId ?? projectId });
    if (result.resource) setResources((current) => [result.resource, ...current.filter((item) => item.id !== result.resource.id)]);
    return result.resource;
  }, [client, projectId]);
  return { resources, loading, error, refresh, linkGithubRepository, importFigmaSelection };
}


export function useArcDrawProjectBoards(projectId, { enabled = true } = {}) {
  const client = useArcDraw();
  const [boards, setBoards] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled && projectId));
  const [error, setError] = useState(null);
  const refresh = useCallback(async () => {
    if (!projectId) { setBoards([]); return []; }
    setLoading(true); setError(null);
    try { const result = await client.projects.boards(projectId); setBoards(result.boards || []); return result.boards || []; }
    catch (cause) { setError(cause); throw cause; }
    finally { setLoading(false); }
  }, [client, projectId]);
  useEffect(() => { if (enabled && projectId) void refresh().catch(() => {}); }, [enabled, projectId, refresh]);
  const linkBoard = useCallback(async (boardId) => {
    if (!projectId) throw new Error("A projectId is required to link a Room.");
    const result = await client.projects.linkBoard(projectId, boardId);
    setBoards((current) => [result.board, ...current.filter((item) => item.id !== result.board.id)]);
    return result.board;
  }, [client, projectId]);
  const unlinkBoard = useCallback(async (boardId) => {
    if (!projectId) throw new Error("A projectId is required to unlink a Room.");
    await client.projects.unlinkBoard(projectId, boardId);
    setBoards((current) => current.filter((item) => item.id !== boardId));
  }, [client, projectId]);
  return { boards, loading, error, refresh, linkBoard, unlinkBoard };
}
