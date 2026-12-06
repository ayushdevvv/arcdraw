import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { SOCKET_URL } from "../services/apiClient.js";
import { getSocketTicket } from "../services/authService.js";
import {
  Activity, Home, ArrowDownLeft, ArrowLeft, ArrowUpRight, Bell, BookOpen, Boxes,
  Check, CheckCircle2, ChevronDown, CircleDot, Clock3, Code2, Copy,
  ExternalLink, FileText, Flag, FolderKanban, GitBranch, Layers3, Link2,
  MessageCircle, MoreHorizontal, Plus, Plug, RefreshCw, Reply, Search, Send,
  Settings2, ShieldCheck, Sparkles, Target, Users, X, Zap, UserPlus, Trash2, CalendarDays,
  Archive, AtSign, Hash, Menu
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
import Spinner from "../components/Spinner.jsx";

const tabs = [
  { id: "overview", label: "Overview", icon: <Home size={15} /> },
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

const PROJECT_TABS = ["overview", "boards", "tasks", "docs", "chat"];
const fullTime = (value) => new Date(value).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function StatCard({ label, value, note, icon }) {
  return <article className="ps-stat"><span className="ps-stat-icon">{icon}</span><div><small>{label}</small><strong>{value}</strong><em>{note}</em></div></article>;
}

function EmptyState({ icon, title, text, action }) {
  return <div className="ps-empty">{icon ? <span className="ps-empty-icon">{icon}</span> : null}<strong>{title}</strong>{text ? <span>{text}</span> : null}{action}</div>;
}

// Card with a fixed header and a body that scrolls on its own, so every page fills its height.
function Panel({ eyebrow, title, text, actions, children, fill = false, className = "" }) {
  return <section className={`ps-panel ${fill ? "ps-fill" : ""} ${className}`}>
    <div className="ps-panel-head"><div>{eyebrow ? <span className="ps-eyebrow">{eyebrow}</span> : null}<h2>{title}</h2>{text ? <p>{text}</p> : null}</div>{actions}</div>
    <div className="ps-panel-body">{children}</div>
  </section>;
}

function ActivityList({ items = [] }) {
  if (!items.length) return <EmptyState title="Nothing yet" text="Project activity will appear here as your team works." />;
  return <div className="ps-activity">{items.map((item) => <article className="ps-activity-item" key={item.id}><span className="ps-avatar">{initials(item.actor?.name || "ArcDraw")}</span><div><p><strong>{item.actor?.name || "ArcDraw"}</strong> {item.summary}</p><time>{fullTime(item.createdAt)}</time></div></article>)}</div>;
}

function MemberList({ members = [] }) {
  return <div className="ps-members">{members.map((member) => <div key={member.id}><span className="ps-avatar">{initials(member.name)}</span><div><strong>{member.name}</strong><small>{member.email}</small></div><em>{member.role}</em></div>)}</div>;
}

function MilestoneList({ items = [], onStatus, emptyText }) {
  if (!items.length) return <p className="ps-quiet">{emptyText}</p>;
  return <div className="ps-milestones">{items.map((item) => <div className="ps-milestone" key={item.id}><span className="ps-milestone-dot"/><div><strong>{item.title}</strong><small>{timeLabel(item.dueDate)}</small></div><select className="ps-input is-small" value={item.status} aria-label={`Status for milestone ${item.title}`} onChange={(event) => void onStatus(item.id, event.target.value)}><option value="upcoming">Upcoming</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="at_risk">At risk</option></select></div>)}</div>;
}

function MessageFeed({ messages = [], userId, onReply, allMessages, emptyTitle, emptyText }) {
  const feedRef = useRef(null);
  const lastId = messages[messages.length - 1]?.id;
  useEffect(() => { const node = feedRef.current; if (node) node.scrollTop = node.scrollHeight; }, [lastId, messages.length]);
  return <div className="ps-feed" ref={feedRef}>
    {messages.map((message) => <article key={message.id} className={`ps-message ${message.author?.id === userId ? "is-mine" : ""}`}>
      <span className="ps-avatar">{initials(message.author?.name)}</span>
      <div className="ps-message-body">
        <div className="ps-message-meta"><strong>{message.author?.name || "Collaborator"}</strong><time>{fullTime(message.createdAt)}</time></div>
        {message.parentId && <small className="ps-reply-context">Replying to: {(allMessages || messages).find((item) => item.id === message.parentId)?.body?.slice(0, 100) || "previous message"}</small>}
        <p>{message.body}</p>
        {onReply && <button className="ps-message-reply" type="button" onClick={() => onReply(message)}><Reply size={12}/> Reply</button>}
      </div>
    </article>)}
    {!messages.length && <EmptyState icon={<MessageCircle size={24}/>} title={emptyTitle} text={emptyText} />}
  </div>;
}

function Composer({ value, onChange, onSubmit, placeholder, replyTo, onCancelReply }) {
  const handleKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (value.trim()) event.currentTarget.form?.requestSubmit();
    }
  };
  return <form className="ps-composer" onSubmit={onSubmit}>
    {replyTo && <div className="ps-reply-banner"><span>Replying to <strong>{replyTo.author?.name || "Collaborator"}</strong>: {replyTo.body.slice(0, 90)}</span><button type="button" onClick={onCancelReply} aria-label="Cancel reply"><X size={14}/></button></div>}
    <div className="ps-composer-row"><textarea value={value} onChange={(event) => onChange(event.target.value)} onKeyDown={handleKeyDown} placeholder={placeholder} rows={2} maxLength={8000}/><button className="ps-btn is-primary" type="submit" disabled={!value.trim()}><Send size={15}/> Send</button></div>
    <small className="ps-composer-hint">Enter to send · Shift+Enter for a new line</small>
  </form>;
}

export default function EcosystemHub({ user, guestId, localMode = false, initialTab = "overview", onBackWorkspace, onOpenBoard, onOpenDeveloper, onSignIn }) {
  setEcosystemLocalMode(localMode);
  const [overview, setOverview] = useState(null);
  const [projectId, setProjectId] = useState("");
  const [projectData, setProjectData] = useState(null);
  const [workspaceTasks, setWorkspaceTasks] = useState([]);
  const [tab, setTab] = useState(initialTab);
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
  const [navOpen, setNavOpen] = useState(false);
  const [projectErrorId, setProjectErrorId] = useState("");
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
    setProjectErrorId("");
    try { setProjectData(await getEcosystemProject(id)); }
    catch (error) { setProjectErrorId(id); toast.error(error.message || "Couldn't load this project."); }
    finally { setProjectLoading(false); }
  }, []);

  useEffect(() => { void loadOverview(); }, [loadOverview]);
  useEffect(() => {
    const supported = ["overview", "boards", "tasks", "docs", "chat", "channels", "teams", "integrations"];
    if (!supported.includes(initialTab)) return;
    setProjectId("");
    setTab(initialTab);
  }, [initialTab]);
  useEffect(() => { if (projectId) { setProjectData((current) => current?.project?.id === projectId ? current : null); void loadProject(projectId); } else setProjectData(null); }, [projectId, loadProject]);
  useEffect(() => {
    if (!showProjectForm) return undefined;
    const onKey = (event) => { if (event.key === "Escape") setShowProjectForm(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showProjectForm]);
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

  const data = projectData?.project?.id === projectId ? projectData : null;
  const project = data?.project || overview?.projects?.find((item) => item.id === projectId) || null;
  const visibleProjects = useMemo(() => (overview?.projects || []).filter((item) => `${item.name} ${item.key} ${item.description}`.toLowerCase().includes(search.toLowerCase())), [overview, search]);
  const doneCount = data?.tasks?.filter((item) => item.status === "done").length || 0;
  const totalTasks = data?.tasks?.length || 0;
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
    try { await archiveEcosystemProject(project.id); setProjectId(""); setProjectData(null); setTab("overview"); await loadOverview(); toast.success("Project archived."); }
    catch (error) { toast.error(error.message || "Couldn't archive project."); }
  };

  const handleToggleProjectTeam = async (teamId) => {
    if (!project) return;
    const current = project.teamIds || [];
    const teamIds = current.includes(teamId) ? current.filter((id) => id !== teamId) : [...current, teamId];
    try {
      const updated = await updateEcosystemProject(project.id, { teamIds });
      setProjectData((value) => value ? { ...value, project: updated } : value);
      await loadOverview();
      toast.success("Project teams updated.");
    } catch (error) { toast.error(error.message || "Could not update project teams."); }
  };

  const handleArchiveTask = async (task) => {
    if (!window.confirm(`Archive ${task.title}?`)) return;
    try { await archiveEcosystemTask(task.id); await loadProject(projectId); await loadOverview(); }
    catch (error) { toast.error(error.message || "Couldn't archive task."); }
  };

  const handleCopy = async (value, message = "Copied.") => {
    try { await navigator.clipboard.writeText(value); toast.success(message); }
    catch { toast.error("Clipboard access was blocked by your browser."); }
  };

  const goWorkspaceTab = (id) => { setProjectId(""); setTab(id); setNavOpen(false); };
  const openProject = (id) => { setProjectId(id); setTab("overview"); setNavOpen(false); };
  const goProjectTab = (id) => { setTab(id); setNavOpen(false); };

  const wsNav = [
    { id: "overview", label: "Home", icon: <Home size={16}/> },
    { id: "tasks", label: "All tasks", icon: <CheckCircle2 size={16}/>, count: overview?.taskCounts?.total },
    { id: "channels", label: "Channels", icon: <MessageCircle size={16}/>, count: overview?.channels?.length },
    { id: "teams", label: "Teams", icon: <Users size={16}/>, count: overview?.teams?.length },
    { id: "integrations", label: "Integrations", icon: <Plug size={16}/> },
  ];
  const projectNav = tabs.filter((item) => PROJECT_TABS.includes(item.id));

  if (loading) return <main className="ps-loading"><Spinner size={40} label="Opening your projects…" /></main>;

  const projectScoped = Boolean(project) && PROJECT_TABS.includes(tab);
  const channels = overview?.channels || [];
  const activeChannel = channels.find((item) => item.id === activeChannelId);
  const channelPrefix = activeChannel?.type === "direct" ? "@" : "#";
  const members = overview?.workspace?.members || [];
  const teams = overview?.teams || [];
  const compactHead = ["channels", "chat", "docs", "tasks", "boards"].includes(tab);
  const projectPending = Boolean(projectId) && !data && projectErrorId !== projectId;
  const projectFailed = Boolean(projectId) && !data && projectErrorId === projectId;

  const headEyebrow = projectScoped ? `${project.key} · PROJECT SPACE` : localMode ? "LOCAL WORKSPACE" : "ARCDRAW WORKSPACE";
  const headTitle = projectScoped
    ? ({ overview: project.name, boards: "Boards and notes", tasks: "Tasks and milestones", docs: "Project documents", chat: "Project discussion" }[tab])
    : ({ overview: "Projects", tasks: "All workspace tasks", channels: "Workspace conversations", teams: "Teams and ownership", integrations: "Connected tools", chat: "Project discussion" }[tab] || "Your workspace");
  const headText = projectScoped
    ? ({ overview: project.description || "A shared home for planning, design and execution.", boards: "Create or open boards for this project. Everything stays linked.", tasks: "Turn the plan into clear, owned work.", docs: "Keep briefs, specs and project knowledge alongside the work.", chat: "Decisions and context stay attached to this project." }[tab])
    : ({ overview: overview?.workspace?.description || (localMode ? "A private workspace stored in this browser. Create projects, tasks and docs without an account." : "A shared home for planning, design, communication and execution."), tasks: "See and update work across every project in this workspace.", channels: "Keep team conversations connected to the projects they move forward.", teams: "Organize members around functions and shared ownership.", integrations: "Connect the tools your team already uses.", chat: "Open workspace channels or select a project to see its discussion." }[tab] || "");

  /* ---------- Views ---------- */

  const renderHome = () => <div className="ps-page ps-grid-home">
    <div className="ps-stats">
      <StatCard label="Projects" value={overview?.projects?.length || 0} note="Active workspace projects" icon={<FolderKanban size={18}/>} />
      <StatCard label="Tasks" value={overview?.taskCounts?.total || 0} note={`${overview?.taskCounts?.done || 0} completed`} icon={<CheckCircle2 size={18}/>} />
      <StatCard label="People" value={overview?.workspace?.memberCount || 1} note="Workspace members" icon={<Users size={18}/>} />
      <StatCard label="Channels" value={channels.length} note="Team conversations" icon={<MessageCircle size={18}/>} />
    </div>
    <div className="ps-split">
      <Panel eyebrow="PROJECT PORTFOLIO" title="Projects across the workspace" text="Each project brings tasks, designs, discussions and milestones together." actions={<button className="ps-btn is-primary" type="button" onClick={() => setShowProjectForm(true)}><Plus size={15}/> New project</button>}>
        {(overview?.projects || []).length ? <div className="ps-portfolio">{overview.projects.map((item) => <button key={item.id} type="button" onClick={() => openProject(item.id)}><span className="ps-dot" style={{ background: item.color || "#555" }}/><span className="ps-portfolio-copy"><strong>{item.name}</strong><small>{item.key} · {statusLabels[item.status] || item.status}</small></span><em>{item.counts?.completedTasks || 0}/{item.counts?.tasks || 0} tasks</em><ArrowUpRight size={15}/></button>)}</div>
          : <EmptyState icon={<FolderKanban size={22}/>} title="No projects yet" text="Create the first project to give your team's work a shared home." action={<button className="ps-btn is-primary" type="button" onClick={() => setShowProjectForm(true)}><Plus size={15}/> New project</button>} />}
      </Panel>
      <Panel eyebrow="WORKSPACE ACTIVITY" title="Latest updates" actions={<Activity size={17} className="ps-muted"/>}>
        <ActivityList items={overview?.activity || []}/>
      </Panel>
    </div>
    <div className="ps-split">
      <Panel eyebrow="PEOPLE" title="Workspace team" text="Invite existing ArcDraw accounts to collaborate." actions={<Users size={17} className="ps-muted"/>}>
        {!localMode ? <form className="ps-inline-form" onSubmit={handleInvite}><input className="ps-input" type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="teammate@example.com" required/><select className="ps-input" value={inviteRole} onChange={(event) => setInviteRole(event.target.value)}><option value="member">Member</option><option value="admin">Admin</option><option value="guest">Guest</option></select><button className="ps-btn is-primary" type="submit"><Plus size={15}/> Add</button></form>
          : <div className="ps-callout"><span>You're working locally. Sign in only when you're ready to invite people and share this workspace.</span><button type="button" className="ps-btn" onClick={onSignIn}>Sign in to invite teammates</button></div>}
        <MemberList members={members} />
      </Panel>
      <Panel eyebrow="TEAM COMMUNICATION" title="Channels" text="Project and workspace conversation in one place." actions={<button type="button" className="ps-link" onClick={() => goWorkspaceTab("channels")}>Open conversations <ArrowUpRight size={14}/></button>}>
        {channels.length ? <div className="ps-list-buttons">{channels.slice(0, 12).map((channel) => <button key={channel.id} type="button" onClick={() => { setActiveChannelId(channel.id); goWorkspaceTab("channels"); }}><span>{channel.type === "direct" ? <AtSign size={14}/> : <Hash size={14}/>}{channel.name}</span><ArrowUpRight size={14}/></button>)}</div>
          : <EmptyState icon={<MessageCircle size={22}/>} title="No channels yet" text="Create a channel to start a conversation." />}
      </Panel>
    </div>
  </div>;

  const renderProjectHome = () => <div className="ps-page ps-grid-home">
    <div className="ps-stats">
      <StatCard label="Tasks" value={totalTasks} note={`${doneCount} completed`} icon={<CheckCircle2 size={18}/>} />
      <StatCard label="Progress" value={`${progress}%`} note="Based on completed tasks" icon={<Target size={18}/>} />
      <StatCard label="Milestones" value={data?.milestones?.length || 0} note="Project checkpoints" icon={<Flag size={18}/>} />
      <StatCard label="Connected work" value={(data?.resources?.length || 0) + (data?.boards?.length || 0)} note={`${data?.boards?.length || 0} Rooms · ${data?.resources?.length || 0} external`} icon={<Link2 size={18}/>} />
    </div>
    <div className="ps-split">
      <Panel eyebrow="EXECUTION" title="Project progress" actions={<button type="button" className="ps-link" onClick={() => goProjectTab("tasks")}>View tasks <ArrowUpRight size={14}/></button>}>
        <div className="ps-progress-row"><div className="ps-progress"><span style={{ width: `${progress}%` }}/></div><strong>{progress}%</strong></div>
        <div className="ps-task-summary"><span><i className="dot-todo"/> {data?.tasks?.filter((item) => item.status === "todo").length || 0} to do</span><span><i className="dot-progress"/> {data?.tasks?.filter((item) => item.status === "in_progress").length || 0} in progress</span><span><i className="dot-done"/> {doneCount} done</span></div>
        <div className="ps-subhead"><strong>Milestones</strong><button type="button" className="ps-link" onClick={() => goProjectTab("tasks")}>Manage</button></div>
        <MilestoneList items={data?.milestones || []} onStatus={handleMilestoneStatus} emptyText="No milestones yet. Add checkpoints from Tasks." />
      </Panel>
      <Panel eyebrow="LATEST CHANGES" title="Project activity" actions={<Activity size={17} className="ps-muted"/>}>
        <ActivityList items={data?.activity || []}/>
      </Panel>
    </div>
    <div className="ps-split">
      <Panel eyebrow="OWNERSHIP" title="Teams on this project" text="Assign workspace teams to keep ownership visible." actions={<button className="ps-link" type="button" onClick={() => goWorkspaceTab("teams")}>Manage teams <ArrowUpRight size={14}/></button>}>
        {teams.length ? <div className="ps-team-pick">{teams.map((team) => { const on = (project?.teamIds || []).includes(team.id); return <label key={team.id} className={on ? "is-on" : ""}><input type="checkbox" checked={on} onChange={() => void handleToggleProjectTeam(team.id)}/><span className="ps-team-color" style={{ background: team.color }}/><span><strong>{team.name}</strong><small>{team.memberCount} members</small></span></label>; })}</div>
          : <EmptyState icon={<Users size={22}/>} title="No teams yet" text="Create a team first to assign ownership here." />}
      </Panel>
      <Panel eyebrow="PROJECT CANVAS" title="Boards" text={`${data?.boards?.length || 0} linked to this project.`} actions={<div className="ps-actions"><button type="button" className="ps-btn is-primary" onClick={() => void handleCreateProjectRoom("board")} disabled={Boolean(creatingRoom)}><Plus size={15}/> New board</button><button type="button" className="ps-link" onClick={() => goProjectTab("boards")}>Open boards <ArrowUpRight size={14}/></button></div>}>
        {data?.boards?.length ? <div className="ps-list-buttons">{data.boards.slice(0, 8).map((board) => <button key={board.id} type="button" onClick={() => void handleOpenProjectBoard(board)}><span>{board.kind === "notes" ? <FileText size={14}/> : <Layers3 size={14}/>}{board.title}</span><ArrowUpRight size={14}/></button>)}</div>
          : <EmptyState icon={<Layers3 size={22}/>} title="No Rooms linked yet" text="Create a board to bring design context into this project." />}
      </Panel>
    </div>
  </div>;

  const renderBoards = () => <div className="ps-page ps-fill-page">
    <Panel fill eyebrow="PROJECT CANVAS" title="Linked Rooms" text="Create a new canvas here or attach an existing ArcDraw Room." actions={<div className="ps-actions"><button type="button" className="ps-btn is-primary" onClick={() => void handleCreateProjectRoom("board")} disabled={Boolean(creatingRoom)}>{creatingRoom === "board" ? <Spinner size={14} className="is-inline"/> : <Plus size={15}/>}{creatingRoom === "board" ? "Creating…" : "New board"}</button><button type="button" className="ps-btn" onClick={() => void handleCreateProjectRoom("notes")} disabled={Boolean(creatingRoom)}>{creatingRoom === "notes" ? <Spinner size={14} className="is-inline"/> : <FileText size={15}/>}{creatingRoom === "notes" ? "Creating…" : "New notes"}</button></div>}>
      <form className="ps-inline-form ps-link-form" onSubmit={handleLinkBoard}><select className="ps-input" value={boardToLink} onChange={(event) => setBoardToLink(event.target.value)} aria-label="Choose an ArcDraw Room to link"><option value="">{localMode ? "Link an existing local Room…" : "Link an existing cloud Room…"}</option>{availableBoards.filter((item) => !item.linked).map((item) => <option key={item.id} value={item.id}>{item.title} · {item.kind} · {item.role || "Owner"}</option>)}</select><button type="submit" className="ps-btn" disabled={!boardToLink}><Link2 size={15}/> Link Room</button></form>
      {data?.boards?.length ? <div className="ps-room-grid">{data.boards.map((board) => <article className="ps-room-card" key={board.id}>
        <button type="button" className="ps-room-open" onClick={() => void handleOpenProjectBoard(board)} aria-label={`Open ${board.title}`}>
          <span className={`ps-room-thumb ${board.kind === "notes" ? "is-notes" : ""}`}>{board.kind === "notes" ? <FileText size={26}/> : <Layers3 size={26}/>}<span className="ps-room-type">{board.kind === "notes" ? "Notes" : "Board"}</span></span>
          <span className="ps-room-info"><strong>{board.title}</strong><small>{board.kind === "notes" ? "Notes Room" : "Design Room"} · {board.role || "Owner"}</small></span>
        </button>
        <div className="ps-room-foot"><span className="ps-chip">{board.workMode === "commit" ? "Commit mode" : "Live mode"}</span><button type="button" className="ps-btn is-ghost is-small" onClick={() => void handleUnlinkBoard(board.id)}>Unlink</button></div>
      </article>)}</div>
        : <EmptyState icon={<Layers3 size={22}/>} title="No Rooms linked yet" text="Create a board above or attach an existing Room to bring its design context into this project." />}
      <div className="ps-subhead"><strong>External resources</strong></div>
      {data?.resources?.length ? <div className="ps-resource-list">{data.resources.slice(0, 12).map((item) => <a key={item.id} href={item.url || "#"} target="_blank" rel="noreferrer"><span className="ps-icon-tile">{item.provider === "figma" ? <Plug size={16}/> : <Link2 size={16}/>}</span><span><strong>{item.title}</strong><small>{item.provider} · {item.resourceType}</small></span><ExternalLink size={14}/></a>)}</div>
        : <p className="ps-quiet">Figma designs and other linked resources will appear here.</p>}
    </Panel>
  </div>;

  const renderProjectTasks = () => <div className="ps-page ps-fill-page ps-split-wide">
    <Panel fill eyebrow="PROJECT EXECUTION" title="Tasks" actions={<span className="ps-count">{totalTasks} tasks</span>}>
      <form className="ps-task-create" onSubmit={handleCreateTask}>
        <input className="ps-input" value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} placeholder="Add a task…" maxLength={180} required/>
        <select className="ps-input" value={taskPriority} onChange={(event) => setTaskPriority(event.target.value)} aria-label="Task priority"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select>
        <select className="ps-input" value={taskAssignee} onChange={(event) => setTaskAssignee(event.target.value)} aria-label="Assign task"><option value="">Unassigned</option>{members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select>
        <label className="ps-date"><CalendarDays size={15}/><input type="date" value={taskDueDate} onChange={(event) => setTaskDueDate(event.target.value)} aria-label="Task due date"/></label>
        <button className="ps-btn is-primary" type="submit" disabled={busy || !taskTitle.trim()}><Plus size={15}/> Add task</button>
      </form>
      {data?.tasks?.length ? <div className="ps-task-list">{data.tasks.map((task) => <article key={task.id} className="ps-task-row"><span className={`ps-priority priority-${task.priority}`}/><div className="ps-task-copy"><strong>{task.title}</strong><small>{task.key} · {task.assigneeName ? `${task.assigneeName} · ` : "Unassigned · "}{timeLabel(task.dueDate)}</small></div><select className="ps-input is-small" value={task.priority} onChange={(event) => handleTaskPriority(task, event.target.value)} aria-label={`Priority for ${task.title}`}>{Object.entries(priorityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><select className="ps-input is-small" value={task.status} onChange={(event) => handleTaskStatus(task, event.target.value)} aria-label={`Status for ${task.title}`}>{Object.entries(taskStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><button className="ps-icon-btn" type="button" title="Archive task" aria-label={`Archive ${task.title}`} onClick={() => void handleArchiveTask(task)}><X size={15}/></button></article>)}</div>
        : <EmptyState icon={<CheckCircle2 size={22}/>} title="No tasks yet" text="Add the first action above." />}
    </Panel>
    <Panel fill eyebrow="CHECKPOINTS" title="Milestones" actions={<Flag size={17} className="ps-muted"/>}>
      <form className="ps-stack-form" onSubmit={handleAddMilestone}><input className="ps-input" value={milestoneTitle} onChange={(event) => setMilestoneTitle(event.target.value)} placeholder="Add a milestone checkpoint…" maxLength={140}/><div className="ps-inline-form"><label className="ps-date"><CalendarDays size={15}/><input type="date" value={milestoneDueDate} onChange={(event) => setMilestoneDueDate(event.target.value)} aria-label="Milestone due date"/></label><button className="ps-btn" type="submit" disabled={!milestoneTitle.trim()}><Flag size={15}/> Add</button></div></form>
      <MilestoneList items={data?.milestones || []} onStatus={handleMilestoneStatus} emptyText="No milestones yet." />
    </Panel>
  </div>;

  const renderWorkspaceTasks = () => <div className="ps-page ps-fill-page">
    <Panel fill eyebrow="WORKSPACE EXECUTION" title="All tasks" text="One view across every project in this workspace." actions={<span className="ps-count">{workspaceTasks.length} tasks</span>}>
      {workspaceTasks.length ? <div className="ps-task-list">{workspaceTasks.map((task) => <article key={task.id} className="ps-task-row"><span className={`ps-priority priority-${task.priority}`}/><div className="ps-task-copy"><strong>{task.title}</strong><small>{task.projectKey} · {task.projectName} · {task.key}{task.assigneeName ? ` · ${task.assigneeName}` : " · Unassigned"}</small></div><select className="ps-input is-small" value={task.status} onChange={(event) => handleWorkspaceTaskStatus(task.id, event.target.value)} aria-label={`Status for ${task.title}`}>{Object.entries(taskStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><button className="ps-btn is-small" type="button" onClick={() => { setProjectId(task.projectId); setTab("tasks"); }}>Open project</button></article>)}</div>
        : <EmptyState icon={<CheckCircle2 size={22}/>} title="No tasks found" text="Create a project and add your first task." />}
    </Panel>
  </div>;

  const renderDocs = () => <div className="ps-page ps-fill-page ps-docs">
    <Panel fill eyebrow="PROJECT KNOWLEDGE" title="Documents" text="Briefs, specs and decisions." actions={<button className="ps-icon-btn" type="button" onClick={handleNewDocument} aria-label="New document" title="New document"><Plus size={16}/></button>}>
      <div className="ps-doc-list">{(data?.documents || []).map((document) => <button key={document.id} type="button" className={activeDocumentId === document.id ? "is-active" : ""} onClick={() => handleOpenDocument(document)}><FileText size={15}/><span><strong>{document.title}</strong><small>Updated {timeLabel(document.updatedAt)}</small></span></button>)}
        {!data?.documents?.length && <p className="ps-quiet">No documents yet. Start with a project brief or technical spec.</p>}
      </div>
    </Panel>
    <form className="ps-panel ps-fill ps-doc-editor" onSubmit={handleSaveDocument}>
      <div className="ps-panel-head"><div><span className="ps-eyebrow">{activeDocumentId ? "EDIT DOCUMENT" : "NEW DOCUMENT"}</span><h2>{activeDocumentId ? "Project knowledge" : "Create a document"}</h2></div><div className="ps-actions">{activeDocumentId && <button className="ps-btn" type="button" onClick={handleArchiveDocument}>Archive</button>}<button className="ps-btn is-primary" type="submit" disabled={documentBusy || documentTitle.trim().length < 2}>{documentBusy ? "Saving…" : "Save document"}</button></div></div>
      <div className="ps-doc-body">
        <input className="ps-doc-title" value={documentTitle} onChange={(event) => setDocumentTitle(event.target.value)} placeholder="Document title" maxLength={180} required/>
        <textarea className="ps-doc-content" value={documentContent} onChange={(event) => setDocumentContent(event.target.value)} placeholder={"# Project brief\n\nWhat are we building?\n\n## Goals\n- ...\n\n## Decisions\n- ..."} maxLength={50000}/>
      </div>
      <div className="ps-doc-foot"><span>Markdown and plain text · 50,000 character limit</span><span>{documentContent.length.toLocaleString()} / 50,000</span></div>
    </form>
  </div>;

  const renderProjectChat = () => <div className="ps-page ps-fill-page">
    <section className="ps-panel ps-fill ps-chat-panel">
      <div className="ps-panel-head"><div><span className="ps-eyebrow">PROJECT DISCUSSION</span><h2>Keep the conversation with the work.</h2></div><span className="ps-live"><i/> Project chat</span></div>
      <MessageFeed messages={data?.messages || []} userId={user?.id} emptyTitle="Start the project conversation" emptyText="Share a decision, ask a question or post an update." />
      <Composer value={messageDraft} onChange={setMessageDraft} onSubmit={handleSendMessage} placeholder="Message this project…" />
    </section>
  </div>;

  const renderWorkspaceChat = () => <div className="ps-page ps-fill-page"><section className="ps-panel ps-fill"><EmptyState icon={<MessageCircle size={24}/>} title="Choose a project discussion" text="Project discussions stay attached to the project. Workspace channels are available in Channels." action={<button className="ps-btn is-primary" type="button" onClick={() => goWorkspaceTab("channels")}>Open channels</button>} /></section></div>;

  const renderChannels = () => <div className="ps-page ps-fill-page ps-chat-layout">
    <section className="ps-panel ps-fill ps-channel-side">
      <div className="ps-panel-head"><div><span className="ps-eyebrow">WORKSPACE CHAT</span><h2>Channels</h2></div><button className="ps-icon-btn" type="button" onClick={() => setShowChannelForm((value) => !value)} aria-label="Create channel" title="Create channel"><Plus size={16}/></button></div>
      <div className="ps-channel-tools">
        {showChannelForm && <form className="ps-stack-form" onSubmit={handleCreateChannel}><input className="ps-input" autoFocus value={channelName} onChange={(event) => setChannelName(event.target.value)} placeholder="channel-name" maxLength={60}/><select className="ps-input" value={channelType} onChange={(event) => { setChannelType(event.target.value); setChannelMemberIds([]); }}><option value="public">Public</option>{!localMode && <option value="private">Private</option>}</select>{channelType === "private" && <select className="ps-input" multiple value={channelMemberIds} onChange={(event) => setChannelMemberIds(Array.from(event.target.selectedOptions, (option) => option.value))} aria-label="Private channel members">{members.filter((member) => member.id !== user?.id).map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select>}<button className="ps-btn is-primary" type="submit" disabled={!channelName.trim()}>Create channel</button></form>}
        {!localMode ? <form className="ps-inline-form" onSubmit={handleCreateDirectMessage}><select className="ps-input" aria-label="Start direct message" value={directMemberId} onChange={(event) => setDirectMemberId(event.target.value)}><option value="">Start a direct message…</option>{members.filter((member) => member.id !== user?.id).map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select><button className="ps-btn" type="submit" disabled={!directMemberId}>Open</button></form>
          : <div className="ps-callout is-compact"><span>Direct messages unlock with shared workspaces.</span><button type="button" className="ps-link" onClick={onSignIn}>Sign in</button></div>}
      </div>
      <div className="ps-channel-list">{channels.map((channel) => <button key={channel.id} className={channel.id === activeChannelId ? "is-active" : ""} type="button" onClick={() => setActiveChannelId(channel.id)}>{channel.type === "direct" ? <AtSign size={15}/> : <Hash size={15}/>}<span>{channel.name}</span></button>)}
        {!channels.length && <p className="ps-quiet">No channels yet.</p>}
      </div>
    </section>
    <section className="ps-panel ps-fill ps-chat-panel">
      <div className="ps-panel-head is-slim"><div><h2>{channelPrefix}{activeChannel?.name || "general"}</h2><p>{activeChannel?.description || "Workspace-wide conversations"}</p></div><span className="ps-count">{channelMessages.length} messages</span></div>
      <MessageFeed messages={channelMessages} userId={user?.id} onReply={setChannelReplyTo} allMessages={channelMessages} emptyTitle="Start the conversation" emptyText="Share an update with your workspace." />
      <Composer value={channelDraft} onChange={setChannelDraft} onSubmit={handleSendChannelMessage} replyTo={channelReplyTo} onCancelReply={() => setChannelReplyTo(null)} placeholder={`Message ${channelPrefix}${activeChannel?.name || "general"}…`} />
    </section>
  </div>;

  const renderTeams = () => {
    const team = teams.find((item) => item.id === activeTeamId);
    return <div className="ps-page ps-fill-page ps-teams">
      <Panel fill eyebrow="WORKSPACE STRUCTURE" title="Teams" text="Organize members around functions and shared ownership." actions={<Users size={17} className="ps-muted"/>}>
        <form className="ps-stack-form" onSubmit={handleCreateTeam}>
          <input className="ps-input" value={teamName} onChange={(event) => setTeamName(event.target.value)} placeholder="Team name" maxLength={80} required/>
          <input className="ps-input" value={teamDescription} onChange={(event) => setTeamDescription(event.target.value)} placeholder="What does this team own?" maxLength={500}/>
          <div className="ps-team-create-foot"><label className="ps-color">Color <input type="color" value={teamColor} onChange={(event) => setTeamColor(event.target.value)}/></label><button className="ps-btn is-primary" type="submit" disabled={busy || !teamName.trim()}><Plus size={15}/> Create team</button></div>
          {members.length > 1 && <select className="ps-input" multiple value={teamMemberIds} onChange={(event) => setTeamMemberIds(Array.from(event.target.selectedOptions, (option) => option.value))} aria-label="Initial team members">{members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select>}
        </form>
        {teams.length ? <div className="ps-team-cards">{teams.map((item) => <button type="button" className={`ps-team-card ${activeTeamId === item.id ? "is-active" : ""}`} key={item.id} onClick={() => setActiveTeamId(item.id)}><span className="ps-team-color" style={{ background: item.color }}/><span className="ps-team-card-copy"><strong>{item.name}</strong><small>{item.description || "Workspace team"}</small><em>{item.memberCount} members · {item.slug}</em></span><ChevronDown size={15}/></button>)}</div>
          : <EmptyState icon={<Users size={22}/>} title="No teams yet" text="Create the first team to start organizing ownership across projects." />}
      </Panel>
      <Panel fill eyebrow={team ? "TEAM DETAILS" : "TEAM"} title={team ? team.name : "Select a team"} text={team ? (team.description || "Manage this team's membership.") : ""} actions={team ? <button className="ps-icon-btn" type="button" title="Archive team" aria-label="Archive team" onClick={() => void handleArchiveTeam(team)}><Trash2 size={16}/></button> : null}>
        {team ? <>
          <MemberList members={(team.members || []).map((member) => ({ id: member.userId, name: member.name || "Workspace member", email: member.email || member.userId, role: member.role }))} />
          {!localMode ? <><form className="ps-inline-form" onSubmit={handleAddTeamMember}><input className="ps-input" type="email" value={teamInviteEmail} onChange={(event) => setTeamInviteEmail(event.target.value)} placeholder="Existing workspace member email" required/><button className="ps-btn is-primary" type="submit"><UserPlus size={15}/> Add member</button></form><p className="ps-quiet">Members must already belong to this workspace. Invite them from Home first.</p></>
            : <div className="ps-callout"><span>Local teams are saved in this browser. Sign in to add collaborators.</span><button type="button" className="ps-btn" onClick={onSignIn}>Sign in to add members</button></div>}
        </> : <EmptyState icon={<Users size={24}/>} title="Select a team" text="Choose a team to inspect membership and manage its people." />}
      </Panel>
    </div>;
  };

  const renderIntegrations = () => <div className="ps-page ps-integrations">
    <article className="ps-integration-card"><span className="ps-integration-icon"><Plug size={22}/></span><span className="ps-eyebrow">DESIGN HANDOFF</span><h2>Figma</h2><p>Send selected Figma layers into an ArcDraw project as linked design resources. The included plugin captures selected layer metadata and SVG previews.</p><div className="ps-integration-foot"><a className="ps-btn is-primary" href="https://github.com/ayushdevvv/arcdraw/tree/main/integrations/figma" target="_blank" rel="noreferrer">Plugin source <ExternalLink size={14}/></a><small>Requires an ArcDraw developer API key with resources:write.</small></div></article>
    <article className="ps-integration-card"><span className="ps-integration-icon"><GitBranch size={22}/></span><span className="ps-eyebrow">ENGINEERING WORKFLOW</span><h2>GitHub</h2><p>Attach a public repository to the current project or workspace so source context stays alongside design and execution. Private repository OAuth, pull request sync and commit webhooks are not enabled yet.</p><div className="ps-integration-foot"><form className="ps-stack-form" onSubmit={handleLinkGithubRepository}><input className="ps-input" type="url" value={githubRepoUrl} onChange={(event) => setGithubRepoUrl(event.target.value)} placeholder="https://github.com/owner/repository" aria-label="Public GitHub repository URL" required/><button className="ps-btn is-primary" type="submit" disabled={!githubRepoUrl.trim()}>Link repository <Link2 size={14}/></button></form><small>{localMode ? "Saved as a local project resource in this browser." : project ? `Will be attached to ${project.name}.` : "Will be added to this workspace. Select a project to attach it directly."}</small></div></article>
    <article className="ps-integration-card"><span className="ps-integration-icon"><Zap size={22}/></span><span className="ps-eyebrow">AUTOMATION</span><h2>Automation API</h2><p>Build your own workflows with scoped API keys and project operations. Signed outbound webhooks and event subscriptions are on the developer roadmap, not enabled in this release.</p><div className="ps-integration-foot"><button type="button" className="ps-btn is-primary" onClick={onOpenDeveloper}><Code2 size={15}/> Open developer tools</button><small>Also available from the &lt;/&gt; button at the bottom of the sidebar.</small></div></article>
  </div>;

  const renderWelcome = () => <div className="ps-page ps-fill-page"><section className="ps-panel ps-fill"><EmptyState icon={<Boxes size={26}/>} title="Make work move in one place." text="Bring plans, boards, tasks and conversations into a shared workspace. Start by creating your first project." action={<button className="ps-btn is-primary" type="button" onClick={() => setShowProjectForm(true)}><Plus size={15}/> Create a project</button>} /></section></div>;

  const renderProjectSectionPicker = () => <div className="ps-page ps-grid-home"><Panel eyebrow="PROJECT SPACE" title={`Choose a project for ${tab === "docs" ? "documents" : "boards"}`} text="These resources belong to a project. Choose where you'd like to work.">
    {(overview?.projects || []).length ? <div className="ps-portfolio">{overview.projects.map((item) => <button key={item.id} type="button" onClick={() => { setProjectId(item.id); setTab(tab); }}><span className="ps-dot" style={{ background: item.color || "#555" }}/><span className="ps-portfolio-copy"><strong>{item.name}</strong><small>{item.key} · {statusLabels[item.status] || item.status}</small></span><ArrowUpRight size={15}/></button>)}</div> : <EmptyState icon={<FolderKanban size={22}/>} title="No projects yet" text="Create a project first, then add boards and documents to it." action={<button className="ps-btn is-primary" type="button" onClick={() => setShowProjectForm(true)}><Plus size={15}/> New project</button>} />}
  </Panel></div>;

  const renderView = () => {
    if (!projectId && ["boards", "docs"].includes(tab)) return renderProjectSectionPicker();
    if (projectId && PROJECT_TABS.includes(tab)) {
      if (projectPending) return <div className="ps-page ps-center"><Spinner size={40} label="Opening project…" /></div>;
      if (projectFailed) return <div className="ps-page ps-fill-page"><section className="ps-panel ps-fill"><EmptyState icon={<RefreshCw size={22}/>} title="Couldn't load this project" text="Check your connection and try again." action={<button className="ps-btn is-primary" type="button" onClick={() => void loadProject(projectId)}>Try again</button>} /></section></div>;
      if (tab === "overview") return renderProjectHome();
      if (tab === "boards") return renderBoards();
      if (tab === "tasks") return renderProjectTasks();
      if (tab === "docs") return renderDocs();
      if (tab === "chat") return renderProjectChat();
    }
    if (tab === "overview") return renderHome();
    if (tab === "tasks") return renderWorkspaceTasks();
    if (tab === "chat") return renderWorkspaceChat();
    if (tab === "channels") return renderChannels();
    if (tab === "teams") return renderTeams();
    if (tab === "integrations") return renderIntegrations();
    return renderWelcome();
  };

  /* ---------- Shell ---------- */

  return <main className="ps-shell">
    {navOpen && <button className="ps-scrim" type="button" aria-label="Close menu" onClick={() => setNavOpen(false)} />}
    <aside className={`ps-sidebar ${navOpen ? "is-open" : ""}`}>
      <button className="brand-lockup ps-brand" type="button" onClick={onBackWorkspace} title="Back to boards"><ArcMark /><span>arcdraw</span></button>
      <button className="primary-button ps-new" type="button" onClick={() => { setShowProjectForm(true); setNavOpen(false); }}><Plus size={16}/> New project</button>
      <div className="ps-workspace">
        <div className="ps-workspace-card"><span className="ps-workspace-avatar">{initials(overview?.workspace?.name)}</span><div><strong>{overview?.workspace?.name || "My workspace"}</strong><small>{overview?.workspace?.memberCount || 1} members · {overview?.workspace?.role || "member"}</small></div><button type="button" onClick={() => setWorkspaceEditing((value) => !value)} aria-label="Edit workspace" title="Edit workspace"><Settings2 size={15}/></button></div>
        <div className="ps-workspace-switch"><select aria-label="Switch workspace" value={overview?.workspace?.id || ""} onChange={(event) => void handleSwitchWorkspace(event.target.value)}>{(overview?.workspaces || []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><button type="button" onClick={() => setWorkspaceCreateOpen((value) => !value)} title="Create workspace" aria-label="Create workspace"><Plus size={14}/></button></div>
        {workspaceCreateOpen && <form className="ps-workspace-form" onSubmit={handleCreateWorkspace}><input autoFocus value={workspaceCreateName} onChange={(event) => setWorkspaceCreateName(event.target.value)} placeholder="New workspace name" maxLength={80} aria-label="New workspace name"/><button type="submit" aria-label="Create workspace"><Check size={15}/></button></form>}
        {workspaceEditing && <form className="ps-workspace-form" onSubmit={handleSaveWorkspaceName}><input value={workspaceName} onChange={(event) => setWorkspaceName(event.target.value)} maxLength={80} aria-label="Workspace name"/><button type="submit" aria-label="Save workspace name"><Check size={15}/></button></form>}
      </div>
      <nav className="ps-nav" aria-label="Workspace">
        <p className="ps-group-title">Workspace</p>
        {wsNav.map((item) => <button key={item.id} type="button" className={!projectScoped && tab === item.id ? "is-active" : ""} onClick={() => goWorkspaceTab(item.id)}>{item.icon}<span>{item.label}</span>{item.count ? <em>{item.count}</em> : null}</button>)}
      </nav>
      <div className="ps-projects">
        <div className="ps-group-row"><p className="ps-group-title">Projects</p><button className="ps-mini" type="button" onClick={() => { setShowProjectForm(true); setNavOpen(false); }} aria-label="New project" title="New project"><Plus size={14}/></button></div>
        <label className="ps-search"><Search size={14}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a project" aria-label="Find a project"/></label>
        <div className="ps-project-list">{visibleProjects.map((item) => <div key={item.id} className="ps-project-group"><button type="button" className={`ps-project-nav ${item.id === projectId ? "is-active" : ""}`} onClick={() => openProject(item.id)}><span className="ps-dot" style={{ background: item.color || "#555" }}/><span>{item.name}</span><small>{item.key}</small></button>{item.id === projectId && <div className="ps-subnav">{projectNav.map((entry) => <button key={entry.id} type="button" className={projectScoped && tab === entry.id ? "is-active" : ""} onClick={() => goProjectTab(entry.id)}>{entry.icon}<span>{entry.label}</span></button>)}</div>}</div>)}{!visibleProjects.length && <p className="ps-sidebar-empty">{search ? "No matching projects." : "No projects yet."}</p>}</div>
      </div>
      <div className="ps-side-foot">
        <div className="ps-user"><span className="ps-user-avatar">{initials(user?.name || user?.email)}</span><div><strong>{user?.name || "Your account"}</strong><small>{user?.email || "Browser workspace"}</small></div></div>
        <div className="ps-foot-row">
          <button className="ps-dev-button" type="button" onClick={onOpenDeveloper} aria-label="Developer tools" title="Developer tools"><Code2 size={18}/></button>
          <ThemeToggle compact />
          <span className="ps-conn"><i/>{localMode ? "Local mode" : "Connected"}</span>
        </div>
      </div>
    </aside>

    <section className="ps-main">
      <header className={`ps-head ${compactHead ? "is-compact" : ""}`}>
        <button className="ps-menu-btn" type="button" onClick={() => setNavOpen(true)} aria-label="Open menu"><Menu size={18}/></button>
        <div className="ps-head-copy"><span className="ps-eyebrow">{headEyebrow}</span><h1>{headTitle}</h1>{headText ? <p>{headText}</p> : null}</div>
        <div className="ps-head-tools">
          {projectScoped && <><select className="ps-input is-small" value={project.status} aria-label="Project status" onChange={(event) => void handleProjectFieldUpdate({ status: event.target.value })}>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><select className="ps-input is-small" value={project.priority} aria-label="Project priority" onChange={(event) => void handleProjectFieldUpdate({ priority: event.target.value })}>{Object.entries(priorityLabels).map(([value, label]) => <option key={value} value={value}>{label} priority</option>)}</select><button className="ps-btn is-primary" type="button" onClick={() => void handleCreateProjectRoom("board")} disabled={Boolean(creatingRoom)}><Plus size={15}/>{creatingRoom === "board" ? "Creating…" : "New room"}</button><button className="ps-icon-btn" type="button" onClick={handleArchiveProject} title="Archive project" aria-label="Archive project"><Archive size={16}/></button></>}
          <button className="ps-icon-btn" type="button" onClick={() => { void loadOverview(); if (projectId) void loadProject(projectId); }} aria-label="Refresh" title="Refresh"><RefreshCw size={16}/></button>
          <button className="ps-btn" type="button" onClick={onBackWorkspace}><ArrowLeft size={15}/> Boards</button>
          {localMode && <button className="ps-btn is-primary" type="button" onClick={onSignIn}>Sign in</button>}
        </div>
      </header>
      {localMode && tab === "overview" && !projectScoped && <div className="ps-notice"><span><ShieldCheck size={16}/> No account needed. Projects, tasks, notes, teams and discussions are saved in this browser on this device. Sharing and cross-device collaboration require an account.</span><button type="button" onClick={onSignIn}>Sign in <ArrowUpRight size={14}/></button></div>}
      <div className="ps-body">{renderView()}</div>
    </section>

    {showProjectForm && <div className="ps-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowProjectForm(false); }}>
      <form className="ps-modal" onSubmit={handleCreateProject} role="dialog" aria-modal="true" aria-label="New project">
        <div><span className="ps-eyebrow">NEW PROJECT</span><h2>Give the work a home.</h2><p>Projects connect tasks, rooms, conversations and shared resources.</p></div>
        <div className="ps-stack-form">
          <input className="ps-input" autoFocus value={projectName} onChange={(event) => setProjectName(event.target.value)} placeholder="Project name" maxLength={120} required/>
          <input className="ps-input" value={projectDescription} onChange={(event) => setProjectDescription(event.target.value)} placeholder="What are you building?" maxLength={500}/>
          <select className="ps-input" value={projectPriority} onChange={(event) => setProjectPriority(event.target.value)} aria-label="Priority"><option value="low">Low priority</option><option value="medium">Medium priority</option><option value="high">High priority</option><option value="urgent">Urgent</option></select>
          {teams.length > 0 && <select className="ps-input" multiple value={projectTeamIds} onChange={handleProjectTeams} aria-label="Assign project teams">{teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select>}
        </div>
        <div className="ps-modal-actions"><button className="ps-btn" type="button" onClick={() => setShowProjectForm(false)}>Cancel</button><button className="ps-btn is-primary" type="submit" disabled={busy || !projectName.trim()}>{busy ? "Creating…" : "Create project"}</button></div>
      </form>
    </div>}
  </main>;
}
