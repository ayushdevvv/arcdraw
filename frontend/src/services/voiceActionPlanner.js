function cleanName(value) {
  return String(value || "")
    .replace(/[.!?]+$/g, "")
    .replace(/^\s*(?:called|named|titled)\s+/i, "")
    .replace(/\s+(?:please|for me|right now)$/i, "")
    .replace(/^\s*[\"'“”]+|[\"'“”]+\s*$/g, "")
    .trim()
    .slice(0, 100);
}

function makeAction(type, title, description, payload = {}) {
  return { type, title, description, payload };
}

const NAVIGATION_TARGETS = [
  { pattern: /\b(?:api keys?|developer keys?|production keys?)\b/i, route: "/developer/keys", label: "API Keys" },
  { pattern: /\b(?:sdk docs?|sdks?|software development kits?|javascript sdk|react sdk|python sdk)\b/i, route: "/developer/sdks", label: "SDKs" },
  { pattern: /\b(?:api docs?|api reference|api documentation)\b/i, route: "/developer/api", label: "API Reference" },
  { pattern: /\b(?:quick ?start|getting started)\b/i, route: "/developer/quickstart", label: "Developer Quickstart" },
  { pattern: /\bproject\s+integrations?\b/i, route: "/project/integrations", label: "Project integrations" },
  { pattern: /\bdeveloper\s+integrations?\b/i, route: "/developer/integrations", label: "Developer integrations" },
  { pattern: /\b(?:integrations?|plugins?)\b/i, route: "/developer/integrations", label: "Integrations" },
  { pattern: /\b(?:playground|api playground)\b/i, route: "/developer/playground", label: "Developer Playground" },
  { pattern: /\b(?:developer portal|developers|developer docs?)\b/i, route: "/developer", label: "Developer Portal" },
  { pattern: /\b(?:project|workspace)\s+(?:docs?|documents?)\b/i, route: "/project/docs", label: "Project documents" },
  { pattern: /\b(?:(?:project|workspace)\s+(?:boards?|rooms?)|(?:boards?|rooms?)\s+(?:for|in)\s+(?:(?:this|the)\s+)?(?:project|workspace))\b/i, route: "/project/boards", label: "Project boards" },
  { pattern: /\b(?:docs?|documents?)\b/i, route: "/project/docs", label: "Project documents" },
  { pattern: /\b(?:all |workspace )?tasks?(?: manager| list)?\b/i, route: "/project/tasks", label: "Tasks" },
  { pattern: /\b(?:workspace )?channels?\b/i, route: "/project/channels", label: "Channels" },
  { pattern: /\b(?:workspace )?teams?\b/i, route: "/project/teams", label: "Teams" },
  { pattern: /\b(?:workspace )?integrations?\b/i, route: "/project/integrations", label: "Integrations" },
  { pattern: /\b(?:projects?|project management|project workspace)\b/i, route: "/project", label: "Projects" },
  { pattern: /\b(?:boards?|rooms?|notes?|notes rooms?|workspace|workspaces?)\b/i, route: "/workspace", label: "Workspace" },
  { pattern: /\b(?:home|homepage|dashboard(?: home)?)\b/i, route: "/", label: "Home" }
];

const ROOM_SECTIONS = [
  { pattern: /\b(?:discussion|comments?|chat|threads?)\b/i, section: "discussion", label: "Discussion" },
  { pattern: /\b(?:project panel|room tasks?|board tasks?|task panel)\b/i, section: "project", label: "Project panel" },
  { pattern: /\b(?:design agent|agent panel)\b/i, section: "agent", label: "Design Agent" },
  { pattern: /\b(?:voice agent|voice panel|talk to arcdraw)\b/i, section: "voice", label: "Voice Agent" },
  { pattern: /\b(?:design studio|studio|components|design tokens)\b/i, section: "studio", label: "Design Studio" },
  { pattern: /\b(?:presentation|present mode|present board)\b/i, section: "presentation", label: "Presentation mode" },
  { pattern: /\b(?:share|sharing|share dialog|invite people)\b/i, section: "share", label: "Share dialog" },
  { pattern: /\b(?:history|checkpoints?|versions?)\b/i, section: "history", label: "Board history" },
  { pattern: /\b(?:commit|commit mode|changes)\b/i, section: "commit", label: "Commit" },
  { pattern: /\b(?:review|pending reviews?)\b/i, section: "review", label: "Review" },
  { pattern: /\b(?:submit changes|submit for review)\b/i, section: "submit", label: "Submit for review" },
  { pattern: /\b(?:live mode|work mode|switch mode)\b/i, section: "mode", label: "Work mode" }
];

function clarify(label) {
  return { clarification: `What should I name the ${label}?` };
}

function extractNamedEntity(text, nounPattern) {
  const named = text.match(new RegExp(`\\b(?:called|named|titled)\\s+(.+)$`, "i"));
  if (named) return cleanName(named[1]);
  const withoutTrailing = text.match(new RegExp(`\\b${nounPattern}\\s+(.+)$`, "i"));
  if (!withoutTrailing) return "";
  const candidate = cleanName(withoutTrailing[1]);
  if (/^(?:please|for me|now|with|in this workspace)$/i.test(candidate)) return "";
  return candidate;
}

export function planVoiceAppAction(input) {
  const text = String(input || "").trim().replace(/[’]/g, "'");
  if (!text) return null;

  // Workspace mutations are deliberately converted into proposals. The client
  // must show an approval card before calling the corresponding service.
  let match = text.match(/\b(?:archive|remove|delete)\s+(?:the\s+)?project\s+(?:called\s+|named\s+)?(.+)$/i);
  if (match) {
    const name = cleanName(match[1]);
    return name
      ? makeAction("archive-project", `Archive project “${name}”?`, `I'll archive “${name}”. A workspace owner can restore it later.`, { name })
      : { clarification: "Which project should I archive? Tell me its name." };
  }

  match = text.match(/\b(?:archive|remove|delete)\s+(?:the\s+)?team\s+(?:called\s+|named\s+)?(.+)$/i);
  if (match) {
    const name = cleanName(match[1]);
    return name ? makeAction("archive-team", `Archive team “${name}”?`, `I'll archive the team “${name}”.`, { name }) : clarify("team");
  }

  match = text.match(/\b(?:set|change|update|move|mark)\s+(?:the\s+)?project\s+(.+?)\s+(?:status\s+)?(?:to|as)\s+(planned|active|on[ -]hold|completed|cancelled)\b/i);
  if (match) {
    const name = cleanName(match[1]);
    const status = match[2].toLowerCase().replace(/[ -]+/g, "_");
    return name ? makeAction("update-project-status", `Change “${name}” to ${status.replace("_", " ")}?`, `I'll update the status of “${name}” to ${status.replace("_", " ")}.`, { name, status }) : clarify("project");
  }

  match = text.match(/\b(?:set|change|update|move|mark)\s+(?:the\s+)?task\s+(.+?)\s+(?:status\s+)?(?:to|as)\s+(to[ -]do|todo|in[ -]progress|in[ -]review|done|completed|cancelled)(?:\s+in\s+(?:the\s+)?project\s+(.+))?$/i);
  if (match) {
    const title = cleanName(match[1]);
    const projectName = cleanName(match[3] || "");
    const normalizedStatus = match[2].toLowerCase().replace(/[ -]+/g, "_").replace(/^to_do$/, "todo").replace(/^completed$/, "done");
    return title ? makeAction("update-task-status", `Update “${title}” to ${normalizedStatus.replace("_", " ")}?`, `I'll update “${title}” to ${normalizedStatus.replace("_", " ")}${projectName ? ` in “${projectName}”` : ""}.`, { title, projectName, status: normalizedStatus }) : clarify("task");
  }

  match = text.match(/\b(?:complete|finish|mark(?:\s+as)?\s+done|close)\s+(?:the\s+)?task\s+(?:called\s+|named\s+)?(.+?)(?:\s+in\s+(?:the\s+)?project\s+(.+))?$/i);
  if (match) {
    const title = cleanName(match[1]);
    const projectName = cleanName(match[2] || "");
    return title ? makeAction("complete-task", `Mark task “${title}” complete?`, `I'll mark “${title}” as done${projectName ? ` in “${projectName}”` : ""}.`, { title, projectName }) : clarify("task");
  }

  match = text.match(/\b(?:archive|remove|delete)\s+(?:the\s+)?task\s+(?:called\s+|named\s+)?(.+?)(?:\s+in\s+(?:the\s+)?project\s+(.+))?$/i);
  if (match) {
    const title = cleanName(match[1]);
    const projectName = cleanName(match[2] || "");
    return title ? makeAction("archive-task", `Archive task “${title}”?`, `I'll archive the task “${title}”${projectName ? ` in “${projectName}”` : ""}.`, { title, projectName }) : clarify("task");
  }

  match = text.match(/\b(?:create|make|start|set up|add)\s+(?:a\s+|an\s+)?(?:new\s+)?workspace(?:\s+(?:called|named|titled)\s+(.+)|\s+(.+))?$/i);
  if (match) {
    const name = cleanName(match[1] || match[2] || "");
    return name ? makeAction("create-workspace", `Create workspace “${name}”?`, `I'll create a new ArcDraw workspace named “${name}”.`, { name }) : clarify("workspace");
  }

  match = text.match(/\b(?:create|make|start|set up|add)\s+(?:a\s+|an\s+)?(?:new\s+)?project(?:\s+(?:called|named|titled)\s+(.+)|\s+(.+))?$/i);
  if (match && !/\b(?:plan|proposal|management\s+(?:board|dashboard)|roadmap|brief)\b/i.test(match[1] || match[2] || "")) {
    const name = cleanName(match[1] || match[2] || "");
    return name ? makeAction("create-project", `Create project “${name}”?`, `I'll add “${name}” to your ArcDraw Projects workspace.`, { name }) : clarify("project");
  }

  match = text.match(/\b(?:create|make|start|add)\s+(?:a\s+|an\s+)?(?:new\s+)?(?:notes?\s+room|board|room)(?:\s+(?:called|named|titled)\s+(.+)|\s+(.+))?$/i);
  if (match) {
    const name = cleanName(match[1] || match[2] || "");
    const kind = /\bnotes?\s+room\b/i.test(text) ? "notes" : "board";
    return name ? makeAction("create-board", `Create ${kind === "notes" ? "Notes room" : "Board"} “${name}”?`, `I'll create a new ${kind === "notes" ? "Notes room" : "Board"} named “${name}”.`, { name, kind }) : clarify(kind === "notes" ? "Notes room" : "Board");
  }

  match = text.match(/\b(?:create|make|add)\s+(?:a\s+|an\s+)?(?:new\s+)?task\s+(?:called\s+|named\s+|titled\s+)?(.+?)(?:\s+in\s+(?:the\s+)?project\s+(.+))?$/i);
  if (match) {
    const title = cleanName(match[1]);
    const projectName = cleanName(match[2] || "");
    return title ? makeAction("create-task", `Create task “${title}”?`, `I'll add “${title}”${projectName ? ` to “${projectName}”` : " to your project"}.`, { title, projectName }) : clarify("task");
  }

  match = text.match(/\b(?:create|make|add)\s+(?:a\s+|an\s+)?(?:new\s+)?milestone\s+(?:called\s+|named\s+|titled\s+)?(.+?)(?:\s+in\s+(?:the\s+)?project\s+(.+))?$/i);
  if (match) {
    const title = cleanName(match[1]);
    const projectName = cleanName(match[2] || "");
    return title ? makeAction("create-milestone", `Add milestone “${title}”?`, `I'll add “${title}”${projectName ? ` to “${projectName}”` : " to your project"}.`, { title, projectName }) : clarify("milestone");
  }

  match = text.match(/\b(?:create|make|start|add)\s+(?:a\s+|an\s+)?(?:new\s+)?(?:public\s+|private\s+)?channel\s+(?:called\s+|named\s+|titled\s+)?(.+)$/i);
  if (match) {
    const name = cleanName(match[1]);
    const channelType = /\bprivate\s+channel\b/i.test(text) ? "private" : "public";
    return name ? makeAction("create-channel", `Create ${channelType} channel “${name}”?`, `I'll create a ${channelType} channel named “${name}”.`, { name, channelType }) : clarify("channel");
  }

  match = text.match(/\b(?:create|make|start|add)\s+(?:a\s+|an\s+)?(?:new\s+)?team\s+(?:called\s+|named\s+|titled\s+)?(.+)$/i);
  if (match) {
    const name = cleanName(match[1]);
    return name ? makeAction("create-team", `Create team “${name}”?`, `I'll create a new team named “${name}”.`, { name }) : clarify("team");
  }

  match = text.match(/\b(?:create|write|start|add)\s+(?:a\s+|an\s+)?(?:new\s+)?document\s+(?:called\s+|named\s+|titled\s+)?(.+?)(?:\s+in\s+(?:the\s+)?project\s+(.+))?$/i);
  if (match) {
    const title = cleanName(match[1]);
    const projectName = cleanName(match[2] || "");
    return title ? makeAction("create-document", `Create document “${title}”?`, `I'll create “${title}” in ${projectName ? `the “${projectName}” project` : "your selected project"}.`, { title, projectName }) : clarify("document");
  }

  match = text.match(/\b(?:open|show|go to|take me to|switch to|navigate to)\s+(?:(?:my|the)\s+)?board\s+(?:(?:called|named|titled)\s+)?(.+)$/i);
  if (match) {
    const name = cleanName(match[1]);
    return name ? makeAction("open-board", `Open Board “${name}”?`, `I'll find and open the Board “${name}”.`, { name }) : clarify("Board");
  }

  match = text.match(/\b(?:rename|change the name of|name)\s+(?:the\s+)?workspace\s+(?:to|as)\s+(.+)$/i);
  if (match) {
    const name = cleanName(match[1]);
    return name ? makeAction("rename-workspace", `Rename workspace to “${name}”?`, `I'll rename your current workspace to “${name}”.`, { name }) : clarify("workspace name");
  }

  match = text.match(/\b(?:invite|add)\s+([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})\s+(?:to|into)\s+(?:the\s+)?workspace\b/i);
  if (match) {
    const email = match[1].toLowerCase();
    return makeAction("invite-member", `Invite ${email} to this workspace?`, `I'll invite ${email} as a workspace member.`, { email, role: "member" });
  }

  const navigationText = text
    .replace(/^(?:hey[, ]+)?arcdraw[, ]+/i, "")
    .replace(/^(?:please\s+)?(?:(?:can|could|would)\s+you\s+)?(?:please\s+)?/i, "")
    .trim();
  const asksToOpen = /^(?:open|go to|navigate to|show(?: me)?|take me to|switch to|bring up|launch|head to|visit)\b/i.test(navigationText)
    || /^(?:i want to|i'd like to|i need to|let me)\s+(?:open|see|view|visit|go to)\b/i.test(navigationText);
  if (asksToOpen) {
    const roomSection = ROOM_SECTIONS.find((item) => item.pattern.test(navigationText));
    if (roomSection) return makeAction("open-room-section", `Open ${roomSection.label}?`, `I'll open ${roomSection.label} in this Board.`, { section: roomSection.section, label: roomSection.label });
    const destination = NAVIGATION_TARGETS.find((item) => item.pattern.test(navigationText));
    if (destination) return makeAction("navigate", `Open ${destination.label}?`, `I'll take you to ${destination.label}.`, { route: destination.route, label: destination.label });
  }

  return null;
}

export function isVoiceApproval(text) {
  return /^(?:yes|yeah|yep|sure|confirm|accept|accepted|approve|approved|go ahead|do it|please do|that's fine|sounds good)[.!\s]*$/i.test(String(text || "").trim());
}

export function isVoiceCancellation(text) {
  return /^(?:no|nope|cancel|cancel it|reject|rejected|decline|don't|do not|never mind|nevermind|stop)[.!\s]*$/i.test(String(text || "").trim());
}
