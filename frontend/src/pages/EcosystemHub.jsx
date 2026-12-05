import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { SOCKET_URL } from "../services/apiClient.js";
import { getSocketTicket } from "../services/authService.js";
import {
  Activity, ArrowDownLeft, ArrowLeft, ArrowUpRight, Bell, BookOpen, Boxes,
  Check, CheckCircle2, ChevronDown, CircleDot, Clock3, Code2, Copy,
  ExternalLink, FileText, Flag, FolderKanban, GitBranch, Layers3, Link2,
  MessageCircle, MoreHorizontal, Plus, Plug, RefreshCw, Reply, Search, Send,
  Settings2, ShieldCheck, Sparkles, Target, Users, X, Zap, UserPlus, Trash2, CalendarDays
} from "lucide-react";
import { createBoard, findBoardByCloudId, getBoard, setBoardCloudLink } from "../database/boardService.js";
import { createCloudBoard } from "../services/boardCloudService.js";
import { toast } from "../components/toast/toastStore.js";
import {
  archiveEcosystemProject, archiveEcosystemTask,
  createEcosystemChannel, createEcosystemMilestone, createEcosystemProject,
  createEcosystemTask, getEcosystemOverview, getEcosystemProject, updateEcosystemMilestone,
  inviteEcosystemMember,
  sendEcosystemProjectMessage, updateEcosystemProject, updateEcosystemTask,
  updateEcosystemWorkspace, getEcosystemChannelMessages, sendEcosystemChannelMessage,
  createEcosystemWorkspace, createEcosystemDirectMessage, getEcosystemWorkspaceTasks, setActiveEcosystemWorkspace,
  createEcosystemTeam, addEcosystemTeamMember, archiveEcosystemTeam, linkEcosystemGithubRepository, createEcosystemProjectDocument, updateEcosystemProjectDocument, archiveEcosystemProjectDocument, listEcosystemBoards, linkEcosystemProjectBoard, unlinkEcosystemProjectBoard, setEcosystemLocalMode
} from "../services/ecosystemService.js";
import ArcMark from "../components/ArcMark.jsx";
import ThemeToggle from "../components/ThemeToggle.jsx";
import "./ecosystem.css";

const tabs = [
  { id: "overview", label: "Overview", icon: <Activity size={15} /> },
  { id: "boards", label: "Boards", icon: <Layers3 size={15} /> },
  { id: "tasks", label: "Tasks", icon: <CheckCircle2 size={15} /> },
  { id: "docs", label: "Docs", icon: <FileText size={15} /> },
  { id: "teams", label: "Teams", icon: <Users size={15} /> },
  { id: "chat", label: "Discussion", icon: <MessageCircle size={15} /> },
  { id: "channels", label: "Channels", icon: <MessageCircle size={15} /> },
  { id: "integrations", label: "Integrations", icon: <Plug size={15} /> },
];

const statusLabels = { planned: "Planned", active: "Active", on_hold: "On hold", completed: "Completed", cancelled: "Cancelled" };
const taskStatusLabels = { todo: "To do", in_progress: "In progress", in_review: "In review", done: "Done", cancelled: "Cancelled" };
const priorityLabels = { low: "Low", medium: "Medium", high: "High", urgent: "Urgent" };
const timeLabel = (value) => value ? new Date(value).toLocaleDateString([], { month: "short", day: "numeric" }) : "No date";
const initials = (value = "A") => String(value).trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase();

function StatCard({ label, value, note, icon }) {
  return <article className="eco-stat"><span className="eco-stat-icon">{icon}</span><div><small>{label}</small><strong>{value}</strong><em>{note}</em></div></article>;
}

function ActivityList({ items = [] }) {
  return <div className="eco-activity-list">{items.length ? items.map((item) => <article className="eco-activity-item" key={item.id}><span className="eco-activity-avatar">{initials(item.actor?.name || "ArcDraw")}</span><div><p><strong>{item.actor?.name || "ArcDraw"}</strong> {item.summary}</p><time>{new Date(item.createdAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</time></div></article>) : <div className="eco-quiet-empty">Project activity will appear here as your team works.</div>}</div>;
}

export default function EcosystemHub({ user, guestId, localMode = false, onBackWorkspace, onOpenBoard, onOpenDeveloper, onSignIn }) {
  setEcosystemLocalMode(localMode);
  const [overview, setOverview] = useState(null);
  const [projectId, setProjectId] = useState("");
  const [projectData, setProjectData] = useState(null);
  const [workspaceTasks, setWorkspaceTasks] = useState([]);
  const [tab, setTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [projectLoading, setProjectLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [projectPriority, setProjectPriority] = useState("medium");
  const [projectTeamIds, setProjectTeamIds] = useState([]);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskPriority, setTaskPriority] = useState("medium");
  const [taskAssignee, setTaskAssignee] = useState("");
  const [taskDueDate, setTaskDueDate] = useState("");
  const [milestoneTitle, setMilestoneTitle] = useState("");
  const [milestoneDueDate, setMilestoneDueDate] = useState("");
  const [messageDraft, setMessageDraft] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("member");
  const [workspaceName, setWorkspaceName] = useState("");
  const [workspaceEditing, setWorkspaceEditing] = useState(false);
  const [workspaceCreateOpen, setWorkspaceCreateOpen] = useState(false);
  const [workspaceCreateName, setWorkspaceCreateName] = useState("");
  const [search, setSearch] = useState("");
  const [activeChannelId, setActiveChannelId] = useState("");
  const [channelMessages, setChannelMessages] = useState([]);
  const [channelDraft, setChannelDraft] = useState("");
  const [channelReplyTo, setChannelReplyTo] = useState(null);
  const [channelName, setChannelName] = useState("");
  const [showChannelForm, setShowChannelForm] = useState(false);
  const [channelType, setChannelType] = useState("public");
  const [channelMemberIds, setChannelMemberIds] = useState([]);
  const [directMemberId, setDirectMemberId] = useState("");
  const [teamName, setTeamName] = useState("");
  const [teamDescription, setTeamDescription] = useState("");
  const [teamColor, setTeamColor] = useState("#64748b");
  const [teamMemberIds, setTeamMemberIds] = useState([]);
  const [activeTeamId, setActiveTeamId] = useState("");
  const [teamInviteEmail, setTeamInviteEmail] = useState("");
  const [githubRepoUrl, setGithubRepoUrl] = useState("");
  const [documentTitle, setDocumentTitle] = useState("Untitled document");
  const [documentContent, setDocumentContent] = useState("");
  const [activeDocumentId, setActiveDocumentId] = useState("");
  const [documentBusy, setDocumentBusy] = useState(false);
  const [availableBoards, setAvailableBoards] = useState([]);
  const [boardToLink, setBoardToLink] = useState("");
  const [creatingRoom, setCreatingRoom] = useState("");
  const currentProjectId = useRef("");
  const currentChannelId = useRef("");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getEcosystemOverview();
      setOverview(data);
      setWorkspaceName(data.workspace?.name || "");
      if (data.workspace?.id) setActiveEcosystemWorkspace(data.workspace.id);
      setActiveChannelId((current) => current && data.channels.some((channel) => channel.id === current) ? current : data.channels.find((channel) => channel.name === "general")?.id || data.channels[0]?.id || "");
      setProjectId((current) => current && data.projects.some((item) => item.id === current) ? current : "");
    } catch (error) {
      toast.error(error.message || "Couldn't load your workspace.");
    } finally { setLoading(false); }
  }, []);

  const loadProject = useCallback(async (id) => {
    if (!id) { setProjectData(null); return; }
    setProjectLoading(true);
    try { setProjectData(await getEcosystemProject(id)); }
    catch (error) { toast.error(error.message || "Couldn't load this project."); }
    finally { setProjectLoading(false); }
  }, []);

  useEffect(() => { void loadOverview(); }, [loadOverview]);
  useEffect(() => { if (projectId) void loadProject(projectId); else setProjectData(null); }, [projectId, loadProject]);
  useEffect(() => { if (!projectId) { setAvailableBoards([]); setBoardToLink(""); return; } listEcosystemBoards(projectId).then(setAvailableBoards).catch((error) => toast.error(error.message || "Could not load your cloud Rooms.")); }, [projectId]);
  useEffect(() => { setActiveDocumentId(""); setDocumentTitle("Untitled document"); setDocumentContent(""); }, [projectId]);
  useEffect(() => { currentProjectId.current = projectId; }, [projectId]);
  useEffect(() => { currentChannelId.current = activeChannelId; setChannelReplyTo(null); }, [activeChannelId]);
  useEffect(() => {
    if (tab !== "channels" || !activeChannelId) return;
    getEcosystemChannelMessages(activeChannelId).then(setChannelMessages).catch((error) => toast.error(error.message || "Couldn't load channel messages."));
  }, [tab, activeChannelId]);
  useEffect(() => {
    if (tab !== "tasks" || projectId) return;
    getEcosystemWorkspaceTasks().then(setWorkspaceTasks).catch((error) => toast.error(error.message || "Couldn't load workspace tasks."));
  }, [tab, projectId, overview?.workspace?.id]);
  useEffect(() => {
    if (localMode || !user?.id || user.id === "local-guest") return undefined;
    let active = true;
    let socket = null;
    let connecting = false;
    let retryTimer = null;
    const connect = async () => {
      if (!active || connecting || socket?.connected || !navigator.onLine) return;
      connecting = true;
      try {
        const ticket = await getSocketTicket();
        if (!active || !ticket?.socketToken) return;
        socket = io(SOCKET_URL, { withCredentials: false, auth: { socketToken: ticket.socketToken }, transports: ["polling", "websocket"], reconnection: true, reconnectionAttempts: Infinity, reconnectionDelay: 1000, reconnectionDelayMax: 6000 });
        socket.on("ecosystem:message-created", (payload) => {
          if (payload?.projectId !== currentProjectId.current) return;
          setProjectData((current) => current ? { ...current, messages: [...(current.messages || []).filter((item) => item.id !== payload.message?.id), payload.message] } : current);
        });
        socket.on("ecosystem:channel-message", (payload) => {
          if (payload?.channelId !== currentChannelId.current) return;
          setChannelMessages((current) => [...current.filter((item) => item.id !== payload.message?.id), payload.message]);
        });
        socket.on("ecosystem:task-created", (payload) => {
          if (payload?.projectId !== currentProjectId.current) return;
          setProjectData((current) => current ? { ...current, tasks: [...(current.tasks || []).filter((item) => item.id !== payload.task?.id), payload.task] } : current);
          void loadOverview();
        });
        socket.on("ecosystem:task-updated", (payload) => {
          if (payload?.projectId !== currentProjectId.current) return;
          setProjectData((current) => current ? { ...current, tasks: [...(current.tasks || []).filter((item) => item.id !== payload.task?.id), payload.task] } : current);
          void loadOverview();
        });
        socket.on("ecosystem:project-created", () => { void loadOverview(); });
        socket.on("ecosystem:project-updated", () => { void loadOverview(); });
        socket.on("connect_error", () => {
          if (!active || retryTimer) return;
          retryTimer = window.setTimeout(() => { retryTimer = null; if (socket && !socket.connected) socket.connect(); }, 3500);
        });
        socket.on("disconnect", () => {
          if (!active || retryTimer) return;
          retryTimer = window.setTimeout(() => { retryTimer = null; if (socket && !socket.connected) socket.connect(); }, 3500);
        });
      } catch {
        if (active && !retryTimer) retryTimer = window.setTimeout(() => { retryTimer = null; void connect(); }, 5000);
      } finally { connecting = false; }
    };
    const onOnline = () => { if (!socket) void connect(); else if (!socket.connected) socket.connect(); };
    void connect();
    window.addEventListener("online", onOnline);
    return () => { active = false; if (retryTimer) window.clearTimeout(retryTimer); window.removeEventListener("online", onOnline); socket?.removeAllListeners(); socket?.disconnect(); };
  }, [user?.id, loadOverview]);

  const project = projectData?.project || overview?.projects?.find((item) => item.id === projectId) || null;
  const visibleProjects = useMemo(() => (overview?.projects || []).filter((item) => `${item.name} ${item.key} ${item.description}`.toLowerCase().includes(search.toLowerCase())), [overview, search]);
  const doneCount = projectData?.tasks?.filter((item) => item.status === "done").length || 0;
  const totalTasks = projectData?.tasks?.length || 0;
  const progress = totalTasks ? Math.round(doneCount / totalTasks * 100) : 0;

  const handleCreateProject = async (event) => {
    event.preventDefault();
    if (!projectName.trim() || busy) return;
    setBusy(true);
    try {
      const created = await createEcosystemProject({ name: projectName.trim(), description: projectDescription.trim(), priority: projectPriority, status: "active", teamIds: projectTeamIds });
      setProjectName(""); setProjectDescription(""); setProjectPriority("medium"); setProjectTeamIds([]); setShowProjectForm(false);
      await loadOverview(); setProjectId(created.id); setTab("overview");
      toast.success("Project created.");
    } catch (error) { toast.error(error.message || "Couldn't create project."); }
    finally { setBusy(false); }
  };

  const handleCreateTask = async (event) => {
    event.preventDefault();
    if (!taskTitle.trim() || !projectId || busy) return;
    setBusy(true);
    try {
      await createEcosystemTask(projectId, { title: taskTitle.trim(), priority: taskPriority, assigneeId: taskAssignee || null, dueDate: taskDueDate ? new Date(`${taskDueDate}T23:59:00`).toISOString() : null });
      setTaskTitle(""); setTaskPriority("medium"); setTaskAssignee(""); setTaskDueDate("");
      await loadProject(projectId); await loadOverview(); toast.success("Task added to project.");
    } catch (error) { toast.error(error.message || "Couldn't create task."); }
    finally { setBusy(false); }
  };

  const handleTaskStatus = async (task, status) => {
    try { await updateEcosystemTask(task.id, { status }); await loadProject(projectId); await loadOverview(); }
    catch (error) { toast.error(error.message || "Couldn't update task."); }
  };

  const handleTaskPriority = async (task, priority) => {
    try { await updateEcosystemTask(task.id, { priority }); await loadProject(projectId); }
    catch (error) { toast.error(error.message || "Couldn't update task priority."); }
  };

  const handleProjectFieldUpdate = async (patch) => {
    if (!projectId || busy) return;
    setBusy(true);
    try {
      const updated = await updateEcosystemProject(projectId, patch);
      setProjectData((current) => current ? { ...current, project: updated } : current);
      await loadOverview();
      toast.success("Project updated.");
    } catch (error) { toast.error(error.message || "Couldn't update project."); }
    finally { setBusy(false); }
  };

  const handleMilestoneStatus = async (milestoneId, status) => {
    try {
      await updateEcosystemMilestone(projectId, milestoneId, { status });
      await loadProject(projectId);
      toast.success("Milestone updated.");
    } catch (error) { toast.error(error.message || "Couldn't update milestone."); }
  };

  const handleWorkspaceTaskStatus = async (taskId, status) => {
    try {
      const updated = await updateEcosystemTask(taskId, { status });
      setWorkspaceTasks((current) => current.map((item) => item.id === taskId ? { ...item, ...updated } : item));
      await loadOverview();
    } catch (error) { toast.error(error.message || "Couldn't update task."); }
  };

  const handleAddMilestone = async (event) => {
    event.preventDefault();
    if (!milestoneTitle.trim() || !projectId) return;
    try {
      await createEcosystemMilestone(projectId, { title: milestoneTitle.trim(), dueDate: milestoneDueDate ? new Date(`${milestoneDueDate}T23:59:00`).toISOString() : null });
      setMilestoneTitle(""); setMilestoneDueDate("");
      await loadProject(projectId); toast.success("Milestone added.");
    } catch (error) { toast.error(error.message || "Couldn't add milestone."); }
  };

  const handleSendMessage = async (event) => {
    event.preventDefault();
    const body = messageDraft.trim();
    if (!body || !projectId) return;
    try { await sendEcosystemProjectMessage(projectId, { body }); setMessageDraft(""); await loadProject(projectId); }
    catch (error) { toast.error(error.message || "Couldn't send message."); }
  };

  const handleInvite = async (event) => {
    event.preventDefault();
    if (!inviteEmail.trim()) return;
    try { const member = await inviteEcosystemMember({ email: inviteEmail.trim(), role: inviteRole }); setInviteEmail(""); await loadOverview(); toast.success(`${member.name} added to the workspace.`); }
    catch (error) { toast.error(error.message || "Couldn't add this member."); }
  };

  const handleSaveWorkspaceName = async (event) => {
    event.preventDefault();
    try { const updated = await updateEcosystemWorkspace({ name: workspaceName.trim() }); setOverview((current) => ({ ...current, workspace: updated })); setWorkspaceEditing(false); toast.success("Workspace updated."); }
    catch (error) { toast.error(error.message || "Couldn't update workspace."); }
  };

  const handleSwitchWorkspace = async (workspaceId) => {
    if (!workspaceId || workspaceId === overview?.workspace?.id) return;
    setActiveEcosystemWorkspace(workspaceId);
    setProjectId("");
    setProjectData(null);
    setActiveChannelId("");
    setTab("overview");
    await loadOverview();
    toast.success("Workspace switched.");
  };

  const handleCreateWorkspace = async (event) => {
    event.preventDefault();
    const name = workspaceCreateName.trim();
    if (name.length < 2) return;
    try {
      const created = await createEcosystemWorkspace({ name });
      setWorkspaceCreateName("");
      setWorkspaceCreateOpen(false);
      setActiveEcosystemWorkspace(created.id);
      setProjectId("");
      setProjectData(null);
      setTab("overview");
      await loadOverview();
      toast.success("Workspace created.");
    } catch (error) { toast.error(error.message || "Couldn't create workspace."); }
  };

  const handleSendChannelMessage = async (event) => {
    event.preventDefault();
    const body = channelDraft.trim();
    if (!body || !activeChannelId) return;
    try {
      const message = await sendEcosystemChannelMessage(activeChannelId, body, channelReplyTo?.id || null);
      setChannelMessages((current) => [...current.filter((item) => item.id !== message.id), message]);
      setChannelDraft("");
      setChannelReplyTo(null);
    } catch (error) { toast.error(error.message || "Couldn't send channel message."); }
  };

  const handleCreateChannel = async (event) => {
    event.preventDefault();
    if (!channelName.trim()) return;
    try {
      const channel = await createEcosystemChannel({ name: channelName.trim(), type: channelType, memberIds: channelType === "private" ? channelMemberIds : [] });
      setChannelName(""); setChannelType("public"); setChannelMemberIds([]); setShowChannelForm(false);
      await loadOverview(); setActiveChannelId(channel.id); setTab("channels"); toast.success(`Created #${channel.name}.`);
    } catch (error) { toast.error(error.message || "Couldn't create channel."); }
  };

  const handleCreateDirectMessage = async (event) => {
    event.preventDefault();
    if (!directMemberId) return;
    try {
      const channel = await createEcosystemDirectMessage(directMemberId);
      setDirectMemberId("");
      await loadOverview();
      setActiveChannelId(channel.id);
      setTab("channels");
      toast.success(`Opened conversation with ${channel.name}.`);
    } catch (error) { toast.error(error.message || "Couldn't start a direct message."); }
  };

  const handleOpenProjectBoard = async (board) => {
    if (!board?.id || !onOpenBoard) return;
    try {
      let localRoom = await getBoard(guestId, board.id);
      if (!localRoom && !localMode) {
        localRoom = await findBoardByCloudId(guestId, board.id);
        if (!localRoom) {
          localRoom = await createBoard(guestId, board.title || "Untitled board", {
            kind: board.kind === "notes" ? "notes" : "board",
            cloudId: board.id,
            needsInitialCloudFetch: true,
            workMode: board.workMode === "commit" ? "commit" : "live"
          });
        }
      }
      onOpenBoard(localRoom?.id || board.id);
    } catch (error) {
      toast.error(error.message || "Couldn't open this project Room.");
    }
  };

  const handleCreateProjectRoom = async (kind = "board") => {
    if (!projectId || creatingRoom) return;
    const title = kind === "notes" ? "Untitled notes" : "Untitled board";
    setCreatingRoom(kind);
    let localRoom = null;
    try {
      localRoom = await createBoard(guestId, title, { kind });
      if (localMode) {
        await linkEcosystemProjectBoard(projectId, localRoom.id);
        await Promise.all([loadProject(projectId), loadOverview()]);
        toast.success(kind === "notes" ? "Notes room created in this project." : "Board created in this project.");
      } else {
        try {
          const cloud = await createCloudBoard({
            title,
            kind,
            visibility: "private",
            sourceLocalId: localRoom.id,
            scene: { elements: [], appState: {}, files: {}, designStudio: { tokens: [], components: [] } },
            notes: [],
            projectItems: []
          });
          await setBoardCloudLink(guestId, localRoom.id, cloud.board.id);
          await linkEcosystemProjectBoard(projectId, cloud.board.id);
          await Promise.all([loadProject(projectId), loadOverview()]);
          toast.success(kind === "notes" ? "Cloud notes room created." : "Cloud board created.");
        } catch (cloudError) {
          toast.error(`Room saved locally, but cloud linking failed: ${cloudError.message || "try saving it to cloud from the room"}`);
        }
      }
      onOpenBoard?.(localRoom.id);
    } catch (error) {
      toast.error(error.message || "Couldn't create a room for this project.");
    } finally {
      setCreatingRoom("");
    }
  };

  const handleLinkBoard = async (event) => {
    event.preventDefault();
    if (!projectId || !boardToLink) return;
    try {
      await linkEcosystemProjectBoard(projectId, boardToLink);
      setBoardToLink("");
      await loadProject(projectId);
      setAvailableBoards((items) => items.map((item) => item.id === boardToLink ? { ...item, linked: true } : item));
      toast.success("Room linked to project.");
    } catch (error) { toast.error(error.message || "Couldn't link this Room."); }
  };

  const handleUnlinkBoard = async (boardId) => {
    if (!projectId) return;
    try {
      await unlinkEcosystemProjectBoard(projectId, boardId);
      await loadProject(projectId);
      setAvailableBoards((items) => items.map((item) => item.id === boardId ? { ...item, linked: false } : item));
      toast.success("Room removed from project.");
    } catch (error) { toast.error(error.message || "Couldn't unlink this Room."); }
  };

  const handleLinkGithubRepository = async (event) => {
    event.preventDefault();
    if (!githubRepoUrl.trim()) return;
    try {
      const resource = await linkEcosystemGithubRepository({ url: githubRepoUrl.trim(), projectId: projectId || null });
      setGithubRepoUrl("");
      if (projectId) await loadProject(projectId);
      await loadOverview();
      toast.success(`Linked ${resource.title} to ArcDraw.`);
    } catch (error) { toast.error(error.message || "Couldn't link this GitHub repository."); }
  };

  const handleCreateTeam = async (event) => {
    event.preventDefault();
    if (!teamName.trim() || busy) return;
    setBusy(true);
    try {
      const team = await createEcosystemTeam({ name: teamName.trim(), description: teamDescription.trim(), color: teamColor, memberIds: teamMemberIds });
      setOverview((current) => current ? { ...current, teams: [...(current.teams || []).filter((item) => item.id !== team.id), team] } : current);
      setTeamName(""); setTeamDescription(""); setTeamColor("#64748b"); setTeamMemberIds([]);
      toast.success(`${team.name} created.`);
    } catch (error) { toast.error(error.message || "Couldn't create team."); }
    finally { setBusy(false); }
  };

  const handleAddTeamMember = async (event) => {
    event.preventDefault();
    if (!activeTeamId || !teamInviteEmail.trim()) return;
    try {
      const team = await addEcosystemTeamMember(activeTeamId, { email: teamInviteEmail.trim(), role: "member" });
      setOverview((current) => current ? { ...current, teams: (current.teams || []).map((item) => item.id === team.id ? team : item) } : current);
      setTeamInviteEmail(""); toast.success("Member added to team.");
    } catch (error) { toast.error(error.message || "Couldn't add team member."); }
  };

  const handleArchiveTeam = async (team) => {
    if (!window.confirm(`Archive the ${team.name} team? Projects will keep their work but lose this team assignment.`)) return;
    try {
      await archiveEcosystemTeam(team.id);
      setOverview((current) => current ? { ...current, teams: (current.teams || []).filter((item) => item.id !== team.id), projects: (current.projects || []).map((project) => ({ ...project, teamIds: (project.teamIds || []).filter((id) => id !== team.id) })) } : current);
      if (activeTeamId === team.id) setActiveTeamId("");
      toast.success("Team archived.");
    } catch (error) { toast.error(error.message || "Couldn't archive team."); }
  };

  const handleProjectTeams = async (event) => {
    const teamIds = Array.from(event.target.selectedOptions, (option) => option.value);
    setProjectTeamIds(teamIds);
  };

  const handleNewDocument = () => {
    setActiveDocumentId("");
    setDocumentTitle("Untitled document");
    setDocumentContent("");
  };

  const handleOpenDocument = (document) => {
    setActiveDocumentId(document.id);
    setDocumentTitle(document.title || "Untitled document");
    setDocumentContent(document.content || "");
  };

  const handleSaveDocument = async (event) => {
    event.preventDefault();
    if (!projectId || documentBusy || documentTitle.trim().length < 2) return;
    setDocumentBusy(true);
    try {
      let saved;
      if (activeDocumentId) saved = await updateEcosystemProjectDocument(activeDocumentId, { title: documentTitle.trim(), content: documentContent });
      else saved = await createEcosystemProjectDocument(projectId, { title: documentTitle.trim(), content: documentContent });
      await loadProject(projectId);
      handleOpenDocument(saved);
      toast.success(activeDocumentId ? "Document saved." : "Document created.");
    } catch (error) { toast.error(error.message || "Couldn't save document."); }
    finally { setDocumentBusy(false); }
  };

  const handleArchiveDocument = async () => {
    if (!activeDocumentId || !window.confirm("Archive this project document?")) return;
    try {
      await archiveEcosystemProjectDocument(activeDocumentId);
      setActiveDocumentId(""); setDocumentTitle("Untitled document"); setDocumentContent("");
      await loadProject(projectId);
      toast.success("Document archived.");
    } catch (error) { toast.error(error.message || "Couldn't archive document."); }
  };

  const handleArchiveProject = async () => {
    if (!project || !window.confirm(`Archive ${project.name}?`)) return;
    try { await archiveEcosystemProject(project.id); setProjectId(""); setProjectData(null); await loadOverview(); toast.success("Project archived."); }
    catch (error) { toast.error(error.message || "Couldn't archive project."); }
  };

  const handleCopy = async (value, message = "Copied.") => {
    try { await navigator.clipboard.writeText(value); toast.success(message); }
    catch { toast.error("Clipboard access was blocked by your browser."); }
  };

  const wsNav = [
    { id: "overview", label: "Home", icon: <Activity size={15}/> },
    { id: "tasks", label: "All tasks", icon: <CheckCircle2 size={15}/> },
    { id: "channels", label: "Channels", icon: <MessageCircle size={15}/> },
    { id: "teams", label: "Teams", icon: <Users size={15}/> },
    { id: "integrations", label: "Integrations", icon: <Plug size={15}/> },
  ];
  const projectNav = tabs.filter((item) => ["overview", "boards", "tasks", "docs", "chat"].includes(item.id));

  if (loading) return <main className="eco-loading"><span className="loading-line"/><p>Opening your projects…</p></main>;

  return <main className="eco-shell">
    <aside className="eco-sidebar">
      <button className="brand-lockup wk-brand" type="button" onClick={onBackWorkspace}><ArcMark /><span>arcdraw</span></button>
      <button className="primary-button wk-new" type="button" onClick={() => setShowProjectForm((value) => !value)}><Plus size={16}/> New project</button>
      <div className="eco-workspace-card"><div className="eco-workspace-avatar">{initials(overview?.workspace?.name)}</div><div><strong>{overview?.workspace?.name || "My workspace"}</strong><small>{overview?.workspace?.memberCount || 1} members · {overview?.workspace?.role || "member"}</small></div><button type="button" onClick={() => setWorkspaceEditing((value) => !value)} aria-label="Edit workspace"><Settings2 size={15}/></button></div>
      <div className="eco-workspace-switch"><select aria-label="Switch workspace" value={overview?.workspace?.id || ""} onChange={(event) => void handleSwitchWorkspace(event.target.value)}>{(overview?.workspaces || []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><button type="button" onClick={() => setWorkspaceCreateOpen((value) => !value)} title="Create workspace" aria-label="Create workspace"><Plus size={14}/></button></div>
      {workspaceCreateOpen && <form className="eco-inline-workspace" onSubmit={handleCreateWorkspace}><input autoFocus value={workspaceCreateName} onChange={(event) => setWorkspaceCreateName(event.target.value)} placeholder="New workspace name" maxLength={80} aria-label="New workspace name"/><button type="submit" aria-label="Create workspace"><Check size={15}/></button></form>}
      {workspaceEditing && <form className="eco-inline-workspace" onSubmit={handleSaveWorkspaceName}><input value={workspaceName} onChange={(event) => setWorkspaceName(event.target.value)} maxLength={80} aria-label="Workspace name"/><button type="submit" aria-label="Save workspace name"><Check size={15}/></button></form>}
      <nav className="eco-nav" aria-label="Workspace">
        <p className="wk-group-title">Workspace</p>
        {wsNav.map((item) => <button key={item.id} type="button" className={!projectId && tab === item.id ? "active" : ""} onClick={() => { setProjectId(""); setTab(item.id); }}>{item.icon}<span>{item.label}</span></button>)}
        <button type="button" onClick={onOpenDeveloper}><Code2 size={15}/><span>Developers</span><ArrowUpRight size={12}/></button>
      </nav>
      <div className="eco-sidebar-section"><div className="eco-sidebar-head"><p className="wk-group-title">Projects</p><button className="wk-mini" type="button" onClick={() => setShowProjectForm((value) => !value)} aria-label="New project"><Plus size={14}/></button></div><label className="eco-project-search"><Search size={13}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a project"/></label>
        <div className="eco-project-list">{visibleProjects.map((item) => <div key={item.id} className="eco-project-group"><button type="button" className={`eco-project-nav ${item.id === projectId ? "active" : ""}`} onClick={() => { setProjectId(item.id); setTab("overview"); }}><span className="eco-project-dot" style={{ background: item.color || "#555" }}/><span>{item.name}</span><small>{item.key}</small></button>{item.id === projectId && <div className="eco-subnav">{projectNav.map((entry) => <button key={entry.id} type="button" className={tab === entry.id ? "active" : ""} onClick={() => setTab(entry.id)}>{entry.icon}<span>{entry.label}</span></button>)}</div>}</div>)}{!visibleProjects.length && <p className="eco-sidebar-empty">No projects yet.</p>}</div>
      </div>
      <div className="eco-sidebar-bottom"><div className="wk-status"><ThemeToggle compact /></div><div className="eco-user-chip"><span>{initials(user?.name || user?.email)}</span><div><strong>{user?.name || "Your account"}</strong><small>{user?.email || "Browser workspace"}</small></div></div></div>
    </aside>

    <section className="eco-main">
      <header className="eco-topbar"><div className="eco-breadcrumb"><button type="button" className="eco-back" onClick={onBackWorkspace}><ArrowLeft size={14}/> Boards</button><span>/</span><strong>{project?.name || "Projects"}</strong>{localMode && <span className="eco-local-pill">Local workspace · saved in this browser</span>}</div><div className="eco-top-actions"><span className="eco-online-pill"><i/>{localMode ? "Local mode" : "Connected"}</span><button className="eco-icon-button" type="button" onClick={() => { void loadOverview(); if (projectId) void loadProject(projectId); }} aria-label="Refresh"><RefreshCw size={15}/></button>{localMode && <button className="eco-signin-button" type="button" onClick={onSignIn}>Sign in for collaboration</button>}<button className="eco-avatar-button" type="button" title={user?.name || user?.email}>{initials(user?.name || user?.email)}</button></div></header>

      <div className="eco-content">
        {localMode && <div className="eco-local-notice"><span><ShieldCheck size={16}/> No account needed. Projects, tasks, notes, teams and discussions are saved in this browser on this device. Private sharing and cross-device collaboration require an account.</span><button type="button" onClick={onSignIn}>Sign in for shared workspaces <ArrowUpRight size={14}/></button></div>}
        {showProjectForm && <form className="eco-create-project" onSubmit={handleCreateProject}><div><span className="eco-eyebrow">NEW PROJECT</span><h2>Give the work a home.</h2><p>Projects connect tasks, rooms, conversations and shared resources.</p></div><div className="eco-form-grid"><input autoFocus value={projectName} onChange={(event) => setProjectName(event.target.value)} placeholder="Project name" maxLength={120} required/><input value={projectDescription} onChange={(event) => setProjectDescription(event.target.value)} placeholder="What are you building?" maxLength={500}/><select value={projectPriority} onChange={(event) => setProjectPriority(event.target.value)}><option value="low">Low priority</option><option value="medium">Medium priority</option><option value="high">High priority</option><option value="urgent">Urgent</option></select>{(overview?.teams || []).length > 0 && <select multiple value={projectTeamIds} onChange={handleProjectTeams} aria-label="Assign project teams">{overview.teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select>}<button className="eco-primary" type="submit" disabled={busy || !projectName.trim()}>{busy ? "Creating…" : "Create project"}</button><button className="eco-quiet-button" type="button" onClick={() => setShowProjectForm(false)}>Cancel</button></div></form>}

        {!project && !["integrations", "channels", "overview", "tasks", "chat", "teams"].includes(tab) ? <section className="eco-welcome"><span className="eco-welcome-icon"><Boxes size={24}/></span><span className="eco-eyebrow">YOUR PROJECT SPACE</span><h1>Make work move<br/>in one place.</h1><p>Bring plans, boards, tasks and conversations into a shared workspace. Start by creating your first project.</p><button className="eco-primary" type="button" onClick={() => setShowProjectForm(true)}><Plus size={16}/> Create a project</button><div className="eco-welcome-capabilities"><span><Layers3 size={14}/> Design</span><span><CheckCircle2 size={14}/> Execution</span><span><MessageCircle size={14}/> Communication</span><span><Sparkles size={14}/> AI</span></div></section> : <>
          <div className="eco-page-heading"><div><span className="eco-eyebrow">{project ? `${project.key} · PROJECT SPACE` : localMode ? "LOCAL WORKSPACE" : "ARCDRAW WORKSPACE"}</span><h1>{tab === "integrations" ? "Connected tools" : tab === "channels" ? "Workspace conversations" : tab === "overview" ? "Projects" : tab === "tasks" ? "All workspace tasks" : tab === "boards" ? "Boards and notes" : tab === "docs" ? "Project documents" : tab === "chat" ? "Project discussion" : tab === "teams" ? "Teams and ownership" : project?.name || "Your workspace"}</h1><p>{tab === "integrations" ? "Connect the tools your team already uses." : tab === "channels" ? "Keep team conversations connected to the projects they move forward." : !project && tab === "overview" ? overview?.workspace?.description || (localMode ? "A private workspace stored in this browser. Create projects, tasks and docs without an account." : "A shared home for planning, design, communication and execution.") : !project && tab === "tasks" ? "See and update work across every project in this workspace." : tab === "boards" ? "Create or open boards for this project. Everything stays linked." : tab === "docs" ? "Keep briefs, specs and project knowledge alongside the work." : !project && tab === "chat" ? "Open workspace channels or select a project to see its discussion." : project?.description || "A shared home for planning, design and execution."}</p></div>{project && <div className="eco-project-heading-actions"><select value={project.status} aria-label="Project status" onChange={(event) => void handleProjectFieldUpdate({ status: event.target.value })}>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><select value={project.priority} aria-label="Project priority" onChange={(event) => void handleProjectFieldUpdate({ priority: event.target.value })}>{Object.entries(priorityLabels).map(([value, label]) => <option key={value} value={value}>{label} priority</option>)}</select><button className="eco-primary eco-header-new-room" type="button" onClick={() => void handleCreateProjectRoom("board")} disabled={Boolean(creatingRoom)}><Plus size={14}/>{creatingRoom === "board" ? "Creating…" : "New room"}</button><button className="eco-icon-button" type="button" onClick={handleArchiveProject} title="Archive project"><MoreHorizontal size={16}/></button></div>}</div>


          {tab === "overview" && !project && <>
            <div className="eco-project-stats">
              <StatCard label="Projects" value={overview?.projects?.length || 0} note="Active workspace projects" icon={<FolderKanban size={16}/>} />
              <StatCard label="Tasks" value={overview?.taskCounts?.total || 0} note={`${overview?.taskCounts?.done || 0} completed`} icon={<CheckCircle2 size={16}/>} />
              <StatCard label="People" value={overview?.workspace?.memberCount || 1} note="Workspace members" icon={<Users size={16}/>} />
              <StatCard label="Channels" value={overview?.channels?.length || 0} note="Team conversations" icon={<MessageCircle size={16}/>} />
            </div>
            <section className="eco-overview-grid">
              <article className="eco-panel"><div className="eco-panel-head"><div><span className="eco-eyebrow">PROJECT PORTFOLIO</span><h2>Projects across the workspace</h2><p>Each project brings tasks, designs, discussions and milestones together.</p></div><button className="eco-primary" type="button" onClick={() => setShowProjectForm(true)}><Plus size={14}/> New project</button></div>
                <div className="eco-portfolio-list">{(overview?.projects || []).map((item) => <button key={item.id} type="button" onClick={() => { setProjectId(item.id); setTab("overview"); }}><span className="eco-project-dot" style={{background:item.color || "#555"}}/><span><strong>{item.name}</strong><small>{item.key} · {statusLabels[item.status] || item.status}</small></span><em>{item.counts?.completedTasks || 0}/{item.counts?.tasks || 0} tasks</em><ArrowUpRight size={14}/></button>)}{!overview?.projects?.length && <p className="eco-quiet-empty">No projects yet. Create the first project to give your team's work a shared home.</p>}</div>
              </article>
              <article className="eco-panel"><div className="eco-panel-head"><div><span className="eco-eyebrow">WORKSPACE ACTIVITY</span><h2>Latest updates</h2></div><Activity size={16}/></div><ActivityList items={overview?.activity || []}/></article>
            </section>
            <section className="eco-team-grid"><article className="eco-panel"><div className="eco-panel-head"><div><span className="eco-eyebrow">PEOPLE</span><h2>Workspace team</h2><p>Invite existing ArcDraw accounts to collaborate.</p></div><Users size={17}/></div>{!localMode ? <form className="eco-invite-form" onSubmit={handleInvite}><input type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="teammate@example.com" required/><select value={inviteRole} onChange={(event) => setInviteRole(event.target.value)}><option value="member">Member</option><option value="admin">Admin</option><option value="guest">Guest</option></select><button className="eco-primary" type="submit"><Plus size={14}/> Add</button></form> : <div className="eco-auth-prompt"><span>You're working locally. Sign in only when you're ready to invite people and share this workspace.</span><button type="button" className="eco-secondary" onClick={onSignIn}>Sign in to invite teammates</button></div>}<div className="eco-member-list">{(overview?.workspace?.members || []).map((member) => <div key={member.id}><span className="eco-chat-avatar">{initials(member.name)}</span><div><strong>{member.name}</strong><small>{member.email}</small></div><em>{member.role}</em></div>)}</div></article><article className="eco-panel"><div className="eco-panel-head"><div><span className="eco-eyebrow">TEAM COMMUNICATION</span><h2>Channels</h2><p>Project and workspace conversation in one place.</p></div><MessageCircle size={17}/></div><div className="eco-channel-preview">{(overview?.channels || []).slice(0, 8).map((channel) => <button key={channel.id} type="button" onClick={() => { setActiveChannelId(channel.id); setTab("channels"); }}><span>{channel.type === "direct" ? "@" : "#"} {channel.name}</span><ArrowUpRight size={13}/></button>)}</div><button type="button" className="eco-text-link" onClick={() => setTab("channels")}>Open conversations <ArrowUpRight size={13}/></button></article></section>
          </>}

          {tab === "teams" && <section className="eco-teams-layout"><div className="eco-panel eco-team-list-panel"><div className="eco-panel-head"><div><span className="eco-eyebrow">WORKSPACE STRUCTURE</span><h2>Teams</h2><p>Organize members around functions and shared ownership.</p></div><Users size={18}/></div><form className="eco-team-create" onSubmit={handleCreateTeam}><input value={teamName} onChange={(event) => setTeamName(event.target.value)} placeholder="Team name" maxLength={80} required/><input value={teamDescription} onChange={(event) => setTeamDescription(event.target.value)} placeholder="What does this team own?" maxLength={500}/><div className="eco-team-create-foot"><label>Team color <input type="color" value={teamColor} onChange={(event) => setTeamColor(event.target.value)}/></label><select multiple value={teamMemberIds} onChange={(event) => setTeamMemberIds(Array.from(event.target.selectedOptions, (option) => option.value))} aria-label="Initial team members">{(overview?.workspace?.members || []).map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select><button className="eco-primary" type="submit" disabled={busy || !teamName.trim()}><Plus size={14}/> Create team</button></div></form><div className="eco-team-cards">{(overview?.teams || []).map((team) => <button type="button" className={`eco-team-card ${activeTeamId === team.id ? "active" : ""}`} key={team.id} onClick={() => setActiveTeamId(team.id)}><span className="eco-team-color" style={{ background: team.color }}/><span className="eco-team-card-copy"><strong>{team.name}</strong><small>{team.description || "Workspace team"}</small><em>{team.memberCount} members · {team.slug}</em></span><ChevronDown size={15}/></button>)}{!(overview?.teams || []).length && <div className="eco-quiet-empty">Create the first team to start organizing ownership across projects.</div>}</div></div><div className="eco-panel eco-team-detail-panel">{(() => { const team = (overview?.teams || []).find((item) => item.id === activeTeamId); return team ? <><div className="eco-panel-head"><div><span className="eco-eyebrow">TEAM DETAILS</span><h2>{team.name}</h2><p>{team.description || "Manage this team's membership."}</p></div><button className="eco-icon-button" type="button" title="Archive team" onClick={() => void handleArchiveTeam(team)}><Trash2 size={15}/></button></div><div className="eco-member-list">{team.members.map((member) => <div key={member.userId}><span className="eco-chat-avatar">{initials(member.name || "A")}</span><div><strong>{member.name || "Workspace member"}</strong><small>{member.email || member.userId}</small></div><em>{member.role}</em></div>)}</div>{!localMode ? <><form className="eco-invite-form" onSubmit={handleAddTeamMember}><input type="email" value={teamInviteEmail} onChange={(event) => setTeamInviteEmail(event.target.value)} placeholder="Existing workspace member email" required/><button className="eco-primary" type="submit"><UserPlus size={14}/> Add member</button></form><small>Members must already belong to this workspace. Invite them from the Overview first.</small></> : <div className="eco-auth-prompt"><span>Local teams are saved in this browser. Sign in to add collaborators.</span><button type="button" className="eco-secondary" onClick={onSignIn}>Sign in to add members</button></div>}</> : <div className="eco-team-empty"><Users size={24}/><strong>Select a team</strong><span>Choose a team to inspect membership and manage its people.</span></div>; })()}</div></section>}

          {tab === "tasks" && !project && <section className="eco-panel eco-tasks-panel"><div className="eco-panel-head"><div><span className="eco-eyebrow">WORKSPACE EXECUTION</span><h2>All tasks</h2><p>One view across every project in this workspace.</p></div><span className="eco-count-pill">{workspaceTasks.length} tasks</span></div><div className="eco-task-list">{workspaceTasks.map((task) => <article key={task.id} className="eco-task-row"><span className={`eco-priority-indicator priority-${task.priority}`}/><div className="eco-task-copy"><strong>{task.title}</strong><small>{task.projectKey} · {task.projectName} · {task.key}{task.assigneeName ? ` · ${task.assigneeName}` : " · Unassigned"}</small></div><select value={task.status} onChange={(event) => handleWorkspaceTaskStatus(task.id, event.target.value)} aria-label={`Status for ${task.title}`}>{Object.entries(taskStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><button className="eco-quiet-button" type="button" onClick={() => { setProjectId(task.projectId); setTab("tasks"); }}>Open project</button></article>)}{!workspaceTasks.length && <div className="eco-quiet-empty">No tasks found. Create a project and add your first task.</div>}</div><button type="button" className="eco-secondary" onClick={() => setTab("overview")}>Back to workspace overview</button></section>}

          {tab === "chat" && !project && <section className="eco-panel eco-chat-panel"><div className="eco-chat-empty"><MessageCircle size={24}/><strong>Choose a project discussion</strong><span>Project discussions stay attached to the project. Workspace channels are available in Channels.</span><button className="eco-primary" type="button" onClick={() => setTab("channels")}>Open channels</button></div></section>}

          {tab === "overview" && project && <>
            {projectLoading ? <div className="eco-panel-loading">Loading project…</div> : <>
              <div className="eco-project-stats"><StatCard label="Tasks" value={totalTasks} note={`${doneCount} completed`} icon={<CheckCircle2 size={16}/>} /><StatCard label="Progress" value={`${progress}%`} note="Based on completed tasks" icon={<Target size={16}/>} /><StatCard label="Milestones" value={projectData?.milestones?.length || 0} note="Project checkpoints" icon={<Flag size={16}/>} /><StatCard label="Connected work" value={(projectData?.resources?.length || 0) + (projectData?.boards?.length || 0)} note={`${projectData?.boards?.length || 0} ArcDraw Rooms · ${projectData?.resources?.length || 0} external resources`} icon={<Link2 size={16}/>} /></div>
              <div className="eco-overview-grid"><section className="eco-panel"><div className="eco-panel-head"><div><span className="eco-eyebrow">EXECUTION</span><h2>Project progress</h2></div><button type="button" className="eco-text-link" onClick={() => setTab("tasks")}>View tasks <ArrowUpRight size={13}/></button></div><div className="eco-progress-row"><div className="eco-progress"><span style={{ width: `${progress}%` }}/></div><strong>{progress}%</strong></div><div className="eco-task-summary"><span><i className="dot-todo"/> {projectData?.tasks?.filter((item) => item.status === "todo").length || 0} to do</span><span><i className="dot-progress"/> {projectData?.tasks?.filter((item) => item.status === "in_progress").length || 0} in progress</span><span><i className="dot-done"/> {doneCount} done</span></div><div className="eco-upcoming"><div className="eco-panel-subhead"><strong>Milestones</strong><button type="button" onClick={() => setTab("tasks")}>Manage</button></div>{projectData?.milestones?.length ? projectData.milestones.map((item) => <div className="eco-milestone-row" key={item.id}><span className="eco-milestone-dot"/><div><strong>{item.title}</strong><small>{timeLabel(item.dueDate)}</small></div><select value={item.status} aria-label={`Status for milestone ${item.title}`} onChange={(event) => void handleMilestoneStatus(item.id, event.target.value)}><option value="upcoming">Upcoming</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="at_risk">At risk</option></select></div>) : <p className="eco-quiet-empty">No milestones yet. Add checkpoints from Tasks.</p>}</div></section><section className="eco-panel"><div className="eco-panel-head"><div><span className="eco-eyebrow">LATEST CHANGES</span><h2>Project activity</h2></div><Activity size={16}/></div><ActivityList items={projectData?.activity || []}/></section></div>
              <section className="eco-panel eco-project-teams-panel"><div className="eco-panel-head"><div><span className="eco-eyebrow">OWNERSHIP</span><h2>Teams on this project</h2><p>Assign a workspace team to keep project ownership visible.</p></div><Users size={17}/></div>{(overview?.teams || []).length ? <select multiple value={project?.teamIds || []} aria-label="Project teams" onChange={async (event) => { const teamIds = Array.from(event.target.selectedOptions, (option) => option.value); try { const updated = await updateEcosystemProject(project.id, { teamIds }); setProjectData((current) => current ? { ...current, project: updated } : current); await loadOverview(); toast.success("Project teams updated."); } catch (error) { toast.error(error.message || "Could not update project teams."); } }}><option disabled value="">Select teams</option>{overview.teams.map((team) => <option key={team.id} value={team.id}>{team.name} · {team.memberCount} members</option>)}</select> : <p className="eco-quiet-empty">Create a team first to assign ownership here.</p>}<button className="eco-text-link" type="button" onClick={() => setTab("teams")}>Manage teams <ArrowUpRight size={13}/></button></section><section className="eco-panel"><div className="eco-panel-head"><div><span className="eco-eyebrow">PROJECT CANVAS</span><h2>Boards</h2><p>{projectData?.boards?.length || 0} linked to this project.</p></div><div className="eco-room-create-actions"><button type="button" className="eco-primary" onClick={() => void handleCreateProjectRoom("board")} disabled={Boolean(creatingRoom)}><Plus size={14}/> New board</button><button type="button" className="eco-secondary" onClick={() => setTab("boards")}>Open boards <ArrowUpRight size={13}/></button></div></div></section>
              <section className="eco-team-grid"><article className="eco-panel"><div className="eco-panel-head"><div><span className="eco-eyebrow">PEOPLE</span><h2>Workspace team</h2><p>Invite existing ArcDraw accounts by email.</p></div><Users size={17}/></div>{!localMode ? <form className="eco-invite-form" onSubmit={handleInvite}><input type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="teammate@example.com" required/><select value={inviteRole} onChange={(event) => setInviteRole(event.target.value)}><option value="member">Member</option><option value="admin">Admin</option><option value="guest">Guest</option></select><button className="eco-primary" type="submit"><Plus size={14}/> Add</button></form> : <div className="eco-auth-prompt"><span>You're working locally. Sign in only when you're ready to invite people and share this workspace.</span><button type="button" className="eco-secondary" onClick={onSignIn}>Sign in to invite teammates</button></div>}<div className="eco-member-list">{(overview?.workspace?.members || []).map((member) => <div key={member.id}><span className="eco-chat-avatar">{initials(member.name)}</span><div><strong>{member.name}</strong><small>{member.email}</small></div><em>{member.role}</em></div>)}</div></article><article className="eco-panel"><div className="eco-panel-head"><div><span className="eco-eyebrow">WORKSPACE CHAT</span><h2>Team channels</h2><p>Conversations stay close to the work.</p></div><MessageCircle size={17}/></div><div className="eco-channel-preview">{(overview?.channels || []).slice(0, 6).map((channel) => <button key={channel.id} type="button" onClick={() => { setActiveChannelId(channel.id); setTab("channels"); }}><span># {channel.name}</span><ArrowUpRight size={13}/></button>)}</div><button type="button" className="eco-text-link" onClick={() => setTab("channels")}>Open workspace chat <ArrowUpRight size={13}/></button></article></section>
            </>}
          </>}

          {tab === "boards" && project && <section className="eco-panel eco-resources-panel"><div className="eco-panel-head"><div><span className="eco-eyebrow">PROJECT CANVAS</span><h2>Boards and notes</h2><p>Create a new canvas here or attach an existing ArcDraw Room.</p></div><div className="eco-room-create-actions"><button type="button" className="eco-primary" onClick={() => void handleCreateProjectRoom("board")} disabled={Boolean(creatingRoom)}><Plus size={14}/>{creatingRoom === "board" ? "Creating…" : "New board"}</button><button type="button" className="eco-secondary" onClick={() => void handleCreateProjectRoom("notes")} disabled={Boolean(creatingRoom)}><FileText size={14}/>{creatingRoom === "notes" ? "Creating…" : "New notes"}</button></div></div><form className="eco-board-link-form" onSubmit={handleLinkBoard}><select value={boardToLink} onChange={(event) => setBoardToLink(event.target.value)} aria-label="Choose an ArcDraw Room to link"><option value="">{localMode ? "Link an existing local Room…" : "Link an existing cloud Room…"}</option>{availableBoards.filter((item) => !item.linked).map((item) => <option key={item.id} value={item.id}>{item.title} · {item.kind} · {item.role || "Owner"}</option>)}</select><button type="submit" className="eco-secondary" disabled={!boardToLink}><Link2 size={14}/> Link Room</button></form>{projectData?.boards?.length ? <div className="eco-board-grid">{projectData.boards.map((board) => <div className="eco-linked-board" key={board.id}><span className="eco-resource-icon"><Layers3 size={16}/></span><button type="button" className="eco-linked-board-open" onClick={() => void handleOpenProjectBoard(board)}><strong>{board.title}</strong><small>{board.kind === "notes" ? "Notes Room" : "Design Room"} · {board.workMode === "commit" ? "Commit mode" : "Live mode"} · {board.role || "Owner"}</small></button><button type="button" className="eco-quiet-button" onClick={() => void handleUnlinkBoard(board.id)}>Unlink</button></div>)}</div> : <p className="eco-quiet-empty">No Rooms linked yet. Create a board above or attach an existing Room to bring its design context into this project.</p>}{projectData?.resources?.length ? <div className="eco-resource-list eco-external-resources">{projectData.resources.slice(0, 8).map((item) => <a key={item.id} href={item.url || "#"} target="_blank" rel="noreferrer"><span className="eco-resource-icon">{item.provider === "figma" ? <Plug size={16}/> : <Link2 size={16}/>}</span><span><strong>{item.title}</strong><small>{item.provider} · {item.resourceType}</small></span><ExternalLink size={14}/></a>)}</div> : <p className="eco-quiet-empty">Figma designs and other linked resources will appear here.</p>}</section>}

          {tab === "docs" && project && <section className="eco-docs-layout">
            <aside className="eco-panel eco-docs-sidebar">
              <div className="eco-panel-head"><div><span className="eco-eyebrow">PROJECT KNOWLEDGE</span><h2>Documents</h2><p>Briefs, specs and decisions.</p></div><button className="eco-icon-button" type="button" onClick={handleNewDocument} aria-label="New document"><Plus size={15}/></button></div>
              <div className="eco-doc-list">{(projectData?.documents || []).map((document) => <button key={document.id} type="button" className={activeDocumentId === document.id ? "active" : ""} onClick={() => handleOpenDocument(document)}><FileText size={14}/><span><strong>{document.title}</strong><small>Updated {timeLabel(document.updatedAt)}</small></span></button>)}{!projectData?.documents?.length && <p className="eco-quiet-empty">No documents yet. Start with a project brief or technical spec.</p>}</div>
            </aside>
            <form className="eco-panel eco-doc-editor" onSubmit={handleSaveDocument}>
              <div className="eco-doc-editor-head"><div><span className="eco-eyebrow">{activeDocumentId ? "EDIT DOCUMENT" : "NEW DOCUMENT"}</span><h2>{activeDocumentId ? "Project knowledge" : "Create a document"}</h2></div><div className="eco-doc-actions">{activeDocumentId && <button className="eco-quiet-button" type="button" onClick={handleArchiveDocument}>Archive</button>}<button className="eco-primary" type="submit" disabled={documentBusy || documentTitle.trim().length < 2}>{documentBusy ? "Saving…" : "Save document"}</button></div></div>
              <input className="eco-doc-title" value={documentTitle} onChange={(event) => setDocumentTitle(event.target.value)} placeholder="Document title" maxLength={180} required/>
              <textarea className="eco-doc-content" value={documentContent} onChange={(event) => setDocumentContent(event.target.value)} placeholder="# Project brief\n\nWhat are we building?\n\n## Goals\n- ...\n\n## Decisions\n- ..." maxLength={50000}/>
              <div className="eco-doc-foot"><span>Markdown and plain text · 50,000 character limit</span><span>{documentContent.length.toLocaleString()} / 50,000</span></div>
            </form>
          </section>}

          {tab === "tasks" && project && <section className="eco-panel eco-tasks-panel"><div className="eco-panel-head"><div><span className="eco-eyebrow">PROJECT EXECUTION</span><h2>Tasks and milestones</h2><p>Turn the plan into clear, owned work.</p></div><span className="eco-count-pill">{totalTasks} tasks</span></div><form className="eco-task-create" onSubmit={handleCreateTask}><input value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} placeholder="Add a task…" maxLength={180} required/><select value={taskPriority} onChange={(event) => setTaskPriority(event.target.value)} aria-label="Task priority"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select><select value={taskAssignee} onChange={(event) => setTaskAssignee(event.target.value)} aria-label="Assign task"><option value="">Unassigned</option>{(overview?.workspace?.members || []).map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select><label className="eco-date-input"><CalendarDays size={14}/><input type="date" value={taskDueDate} onChange={(event) => setTaskDueDate(event.target.value)} aria-label="Task due date"/></label><button className="eco-primary" type="submit" disabled={busy || !taskTitle.trim()}><Plus size={14}/> Add task</button></form><div className="eco-task-list">{(projectData?.tasks || []).map((task) => <article key={task.id} className="eco-task-row"><span className={`eco-priority-indicator priority-${task.priority}`}/><div className="eco-task-copy"><strong>{task.title}</strong><small>{task.key} · {task.assigneeName ? `${task.assigneeName} · ` : "Unassigned · "}{timeLabel(task.dueDate)}</small></div><select value={task.priority} onChange={(event) => handleTaskPriority(task, event.target.value)} aria-label={`Priority for ${task.title}`}>{Object.entries(priorityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><select value={task.status} onChange={(event) => handleTaskStatus(task, event.target.value)} aria-label={`Status for ${task.title}`}>{Object.entries(taskStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><button className="eco-icon-button" type="button" title="Archive task" onClick={async () => { if (window.confirm(`Archive ${task.title}?`)) { try { await archiveEcosystemTask(task.id); await loadProject(projectId); await loadOverview(); } catch (error) { toast.error(error.message); } } }}><X size={14}/></button></article>)}{!projectData?.tasks?.length && <p className="eco-quiet-empty">No tasks yet. Add the first action above.</p>}</div><form className="eco-milestone-create" onSubmit={handleAddMilestone}><input value={milestoneTitle} onChange={(event) => setMilestoneTitle(event.target.value)} placeholder="Add a milestone checkpoint…" maxLength={140}/><label className="eco-date-input"><CalendarDays size={14}/><input type="date" value={milestoneDueDate} onChange={(event) => setMilestoneDueDate(event.target.value)} aria-label="Milestone due date"/></label><button className="eco-secondary" type="submit" disabled={!milestoneTitle.trim()}><Flag size={14}/> Add milestone</button></form>{projectData?.milestones?.length > 0 && <div className="eco-milestone-list">{projectData.milestones.map((item) => <div className="eco-milestone-row" key={item.id}><span className="eco-milestone-dot"/><div><strong>{item.title}</strong><small>{timeLabel(item.dueDate)}</small></div><select value={item.status} aria-label={`Status for milestone ${item.title}`} onChange={(event) => void handleMilestoneStatus(item.id, event.target.value)}><option value="upcoming">Upcoming</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="at_risk">At risk</option></select></div>)}</div>}</section>}

          {tab === "chat" && project && <section className="eco-panel eco-chat-panel"><div className="eco-panel-head"><div><span className="eco-eyebrow">PROJECT DISCUSSION</span><h2>Keep the conversation with the work.</h2><p>Decisions and context stay attached to this project.</p></div><span className="eco-chat-status"><i/> Project chat</span></div><div className="eco-chat-feed">{(projectData?.messages || []).map((message) => <article key={message.id} className={`eco-chat-message ${message.author?.id === user?.id ? "mine" : ""}`}><span className="eco-chat-avatar">{initials(message.author?.name)}</span><div><div className="eco-chat-message-meta"><strong>{message.author?.name || "Collaborator"}</strong><time>{new Date(message.createdAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</time></div><p>{message.body}</p></div></article>)}{!projectData?.messages?.length && <div className="eco-chat-empty"><MessageCircle size={24}/><strong>Start the project conversation</strong><span>Share a decision, ask a question or post an update.</span></div>}</div><form className="eco-chat-composer" onSubmit={handleSendMessage}><textarea value={messageDraft} onChange={(event) => setMessageDraft(event.target.value)} placeholder="Message this project…" rows={2} maxLength={8000}/><button className="eco-primary" type="submit" disabled={!messageDraft.trim()}><Send size={15}/> Send</button></form></section>}

          {tab === "channels" && <section className="eco-panel eco-channel-layout"><div className="eco-channel-sidebar"><div className="eco-panel-head"><div><span className="eco-eyebrow">WORKSPACE CHAT</span><h2>Channels</h2></div><button className="eco-icon-button" type="button" onClick={() => setShowChannelForm((value) => !value)} aria-label="Create channel"><Plus size={15}/></button></div>{showChannelForm && <form className="eco-channel-create" onSubmit={handleCreateChannel}><input value={channelName} onChange={(event) => setChannelName(event.target.value)} placeholder="channel-name" maxLength={60}/><select value={channelType} onChange={(event) => { setChannelType(event.target.value); setChannelMemberIds([]); }}><option value="public">Public</option>{!localMode && <option value="private">Private</option>}</select>{channelType === "private" && <select multiple value={channelMemberIds} onChange={(event) => setChannelMemberIds(Array.from(event.target.selectedOptions, (option) => option.value))} aria-label="Private channel members">{(overview?.workspace?.members || []).filter((member) => member.id !== user?.id).map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select>}<button className="eco-primary" type="submit" disabled={!channelName.trim()}>Create</button></form>}{!localMode ? <form className="eco-direct-create" onSubmit={handleCreateDirectMessage}><select aria-label="Start direct message" value={directMemberId} onChange={(event) => setDirectMemberId(event.target.value)}><option value="">Start a direct message…</option>{(overview?.workspace?.members || []).filter((member) => member.id !== user?.id).map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select><button className="eco-secondary" type="submit" disabled={!directMemberId}>Open</button></form> : <div className="eco-auth-prompt compact"><span>Direct messages unlock with shared workspaces.</span><button type="button" className="eco-text-link" onClick={onSignIn}>Sign in</button></div>}<div className="eco-channel-list">{(overview?.channels || []).map((channel) => <button key={channel.id} className={channel.id === activeChannelId ? "active" : ""} type="button" onClick={() => setActiveChannelId(channel.id)}><span>{channel.type === "direct" ? "@" : "#"}</span>{channel.name}</button>)}</div></div><div className="eco-channel-conversation"><div className="eco-channel-heading"><div><strong>{overview?.channels?.find((item) => item.id === activeChannelId)?.type === "direct" ? "@ " : "# "}{overview?.channels?.find((item) => item.id === activeChannelId)?.name || "general"}</strong><small>{overview?.channels?.find((item) => item.id === activeChannelId)?.description || "Workspace-wide conversations"}</small></div><span>{channelMessages.length} messages</span></div><div className="eco-chat-feed">{channelMessages.map((message) => <article key={message.id} className={`eco-chat-message ${message.author?.id === user?.id ? "mine" : ""}`}><span className="eco-chat-avatar">{initials(message.author?.name)}</span><div><div className="eco-chat-message-meta"><strong>{message.author?.name || "Collaborator"}</strong><time>{new Date(message.createdAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</time></div>{message.parentId && <small className="eco-reply-context">Replying to: {channelMessages.find((item) => item.id === message.parentId)?.body?.slice(0, 100) || "previous message"}</small>}<p>{message.body}</p><button className="eco-message-reply" type="button" onClick={() => setChannelReplyTo(message)}><Reply size={12}/> Reply</button></div></article>)}{!channelMessages.length && <div className="eco-chat-empty"><MessageCircle size={24}/><strong>Start the conversation</strong><span>Share an update with your workspace.</span></div>}</div><form className="eco-chat-composer" onSubmit={handleSendChannelMessage}>{channelReplyTo && <div className="eco-reply-banner"><span>Replying to <strong>{channelReplyTo.author?.name || "Collaborator"}</strong>: {channelReplyTo.body.slice(0, 90)}</span><button type="button" onClick={() => setChannelReplyTo(null)} aria-label="Cancel reply"><X size={13}/></button></div>}<textarea value={channelDraft} onChange={(event) => setChannelDraft(event.target.value)} rows={2} maxLength={8000} placeholder={`Message ${overview?.channels?.find((item) => item.id === activeChannelId)?.type === "direct" ? "@" : "#"}${overview?.channels?.find((item) => item.id === activeChannelId)?.name || "general"}…`}/><button className="eco-primary" type="submit" disabled={!channelDraft.trim()}><Send size={15}/> Send</button></form></div></section>}

          {tab === "integrations" && <section className="eco-integration-grid"><article className="eco-integration-card"><div className="eco-integration-icon figma"><Plug size={22}/></div><span className="eco-eyebrow">DESIGN HANDOFF</span><h2>Figma</h2><p>Send selected Figma layers into an ArcDraw project as linked design resources. The included plugin captures selected layer metadata and SVG previews.</p><a className="eco-primary" href="https://github.com/ayushdevvv/arcdraw/tree/main/integrations/figma" target="_blank" rel="noreferrer">Plugin source <ExternalLink size={14}/></a><small>Requires an ArcDraw developer API key with resources:write.</small></article><article className="eco-integration-card"><div className="eco-integration-icon github"><GitBranch size={22}/></div><span className="eco-eyebrow">ENGINEERING WORKFLOW</span><h2>GitHub</h2><p>Attach a public repository to the current project or workspace so source context stays alongside design and execution. Private repository OAuth, pull request sync and commit webhooks are not enabled yet.</p><form className="eco-github-link-form" onSubmit={handleLinkGithubRepository}><input type="url" value={githubRepoUrl} onChange={(event) => setGithubRepoUrl(event.target.value)} placeholder="https://github.com/owner/repository" aria-label="Public GitHub repository URL" required/><button className="eco-primary" type="submit" disabled={!githubRepoUrl.trim()}>Link repository <Link2 size={14}/></button></form><small>{localMode ? "Saved as a local project resource in this browser." : project ? `Will be attached to ${project.name}.` : "Will be added to this workspace. Select a project to attach it directly."}</small></article><article className="eco-integration-card"><div className="eco-integration-icon webhooks"><Zap size={22}/></div><span className="eco-eyebrow">AUTOMATION</span><h2>Automation API</h2><p>Build your own workflows with scoped API keys and project operations. Signed outbound webhooks and event subscriptions are on the developer roadmap, not enabled in this release.</p><small>Open Developer tools from the &lt;/&gt; shortcut at the bottom of the sidebar.</small></article></section>}


        </>}
      </div>
    </section>
  </main>;
}
