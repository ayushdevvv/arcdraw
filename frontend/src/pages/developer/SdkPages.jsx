import { ArrowRight, Check, Minus, TriangleAlert } from "lucide-react";
import { Callout, CodeBlock, CodeTabs, DevLink, PageHead, Section, copyText } from "./ui.jsx";

const PENDING = "Package source is included in the repository. Registry publication is pending, so install commands will work once the package is published.";

const SDKS = [
  { id: "javascript", path: "/developer/sdks/javascript", tag: "JavaScript / TypeScript", name: "@arcdraw/sdk", install: "npm install @arcdraw/sdk", text: "A typed REST client for projects, tasks, teams, documents, channels and resources.", note: "Node.js 18+ · fetch · TypeScript types" },
  { id: "react", path: "/developer/sdks/react", tag: "React", name: "@arcdraw/react", install: "npm install @arcdraw/sdk @arcdraw/react", text: "A provider and data hooks for internal tools backed by a trusted server.", note: "Hooks · loading and error state" },
  { id: "python", path: "/developer/sdks/python", tag: "Python", name: "arcdraw-workspace-sdk", install: "pip install arcdraw-workspace-sdk", text: "A zero-dependency client for automation, backend jobs and scripts.", note: "Standard library only · import arcdraw" }
];

const MATRIX = [
  ["Projects, milestones, board links", true, true, true],
  ["Tasks", true, true, true],
  ["Documents", true, true, true],
  ["Teams and members", true, true, true],
  ["Channels and messages", true, true, true],
  ["Activity feed", true, true, true],
  ["GitHub and Figma resources", true, true, true],
  ["TypeScript definitions", true, true, false],
  ["Loading and error state helpers", false, true, false],
  ["Zero runtime dependencies", true, false, true]
];

function Table({ head, rows, mono = 0 }) {
  return <div className="dv-table"><div className={`dv-tr head${head.length === 3 ? " three" : ""}`}>{head.map((h) => <span key={h}>{h}</span>)}</div>{rows.map((row) => <div className={`dv-tr${row.length === 3 ? " three" : ""}`} key={row[0]}>{row.map((cell, i) => i === mono ? <code key={i}>{cell}</code> : <span key={i}>{cell}</span>)}</div>)}</div>;
}

export function SdkHub({ navigate }) {
  return <>
    <PageHead kicker="SDKs and tooling" title="Build with your stack." lead="Official clients for the ArcDraw Developer API. Pick a language, install the package and make your first call in a few lines."/>
    <div className="dv-body">
      <div className="dv-sdk-cards">{SDKS.map((sdk) => <article key={sdk.id} className="dv-sdk-card">
        <span className="dv-pill">{sdk.tag}</span><h2>{sdk.name}</h2><p>{sdk.text}</p><small>{sdk.note}</small>
        <button type="button" className="dv-install" onClick={() => copyText(sdk.install, "Install command copied.")}><code>{sdk.install}</code><span>Copy</span></button>
        <DevLink to={sdk.path} navigate={navigate} className="dv-btn">Read the guide <ArrowRight size={14}/></DevLink>
      </article>)}</div>
      <Callout icon={<TriangleAlert size={17}/>} title="Registry publication pending">{PENDING}</Callout>
      <Section kicker="Compare" title="What each SDK covers">
        <div className="dv-table matrix"><div className="dv-tr head four"><span>Capability</span><span>JavaScript</span><span>React</span><span>Python</span></div>
          {MATRIX.map(([label, ...flags]) => <div className="dv-tr four" key={label}><span>{label}</span>{flags.map((flag, i) => <span key={i} className={`dv-flag ${flag ? "yes" : "no"}`}>{flag ? <Check size={15}/> : <Minus size={15}/>}</span>)}</div>)}
        </div>
      </Section>
    </div>
  </>;
}

const JS_METHODS = [
  ["arc.me()", "GET /me"],
  ["arc.projects.list() · create() · update() · archive()", "Projects"],
  ["arc.projects.tasks() · milestones() · documents() · boards()", "Per-project collections"],
  ["arc.projects.createMilestone() · updateMilestone() · createDocument()", "Per-project writes"],
  ["arc.projects.linkBoard() · unlinkBoard()", "Board links"],
  ["arc.tasks.list() · create() · update() · archive()", "Tasks"],
  ["arc.documents.update() · archive()", "Documents"],
  ["arc.teams.list() · create() · update() · addMember() · removeMember()", "Teams"],
  ["arc.channels.list() · create() · createDirectMessage() · messages() · send()", "Channels"],
  ["arc.activity.list() · arc.boards.list()", "Feed and boards"],
  ["arc.resources.list() · linkGithubRepository() · importFigmaSelection()", "Resources"]
];

export function SdkJavascript() {
  return <>
    <PageHead kicker="SDKs · JavaScript / TypeScript" title="@arcdraw/sdk" lead="A small, typed fetch client. Every method returns the response data directly and throws a typed ArcDrawError on failure.">
      <CodeTabs tabs={[{ label: "npm", lang: "bash", code: "npm install @arcdraw/sdk" }, { label: "pnpm", lang: "bash", code: "pnpm add @arcdraw/sdk" }, { label: "yarn", lang: "bash", code: "yarn add @arcdraw/sdk" }]}/>
    </PageHead>
    <div className="dv-body">
      <Section kicker="Setup" title="Create a client"><CodeBlock lang="js" title="client.js" code={`import { ArcDraw } from "@arcdraw/sdk";\n\nconst arc = new ArcDraw({ apiKey: process.env.ARCDRAW_API_KEY });\n\nconst { user, workspaceId, scopes } = await arc.me();\nconst { projects } = await arc.projects.list();`}/>
        <Table head={["Option", "Default", "Description"]} rows={[["apiKey", "required", "A production API key. Keep it on the server."], ["baseUrl", "arcdraw.vercel.app/api/v1/developer/v1", "Override for a self-hosted ArcDraw API."], ["timeout", "30000", "Request timeout in milliseconds."], ["fetch", "globalThis.fetch", "Custom fetch implementation for tests or proxies."]]} mono={0}/></Section>
      <Section kicker="Recipes" title="Common tasks">
        <CodeBlock lang="js" title="Project and task" code={`const { project } = await arc.projects.create({\n  name: "Product launch",\n  status: "active",\n  priority: "high"\n});\n\nconst { task } = await arc.tasks.create(project.id, { title: "Prepare release notes" });\nawait arc.tasks.update(task.id, { status: "in_progress" });`}/>
        <CodeBlock lang="js" title="Channels and documents" code={`const { channels } = await arc.channels.list();\nawait arc.channels.send(channels[0].id, "Release candidate is ready.");\n\nconst { document } = await arc.projects.createDocument(project.id, {\n  title: "Product brief",\n  content: "# Goal\\nShip the next experience."\n});`}/>
        <CodeBlock lang="js" title="Error handling" code={`import { ArcDrawError } from "@arcdraw/sdk";\n\ntry {\n  await arc.tasks.archive("tsk_missing");\n} catch (error) {\n  if (error instanceof ArcDrawError) {\n    console.error(error.status, error.code, error.message);\n  }\n}`}/>
      </Section>
      <Section kicker="Surface" title="Method reference"><Table head={["Methods", "Covers"]} rows={JS_METHODS} mono={0}/></Section>
      <Callout icon={<TriangleAlert size={17}/>} title="Server-side only" tone="warn">Workspace keys are credentials. Never embed one in public browser bundles, Electron or mobile apps.</Callout>
    </div>
  </>;
}

const HOOKS = [
  ["useArcDrawProjects()", "projects, loading, error, refresh, createProject"],
  ["useArcDrawProjectTasks(projectId)", "tasks, createTask, updateTask"],
  ["useArcDrawProjectDocuments(projectId)", "documents, createDocument, updateDocument"],
  ["useArcDrawProjectMilestones(projectId)", "milestones, createMilestone, updateMilestone"],
  ["useArcDrawProjectBoards(projectId)", "boards, linkBoard, unlinkBoard"],
  ["useArcDrawTeams()", "teams, createTeam"],
  ["useArcDrawChannels()", "channels, createChannel, createDirectMessage"],
  ["useArcDrawChannelMessages(channelId)", "messages, sendMessage"],
  ["useArcDrawActivity({ projectId })", "activity, refresh"],
  ["useArcDrawResources({ projectId })", "resources, linkGithubRepository, importFigmaSelection"],
  ["useArcDraw()", "The underlying ArcDraw client"]
];

export function SdkReact() {
  return <>
    <PageHead kicker="SDKs · React" title="@arcdraw/react" lead="A provider and hooks that manage loading, error and refresh state around the JavaScript SDK.">
      <CodeBlock lang="bash" title="Install" code="npm install @arcdraw/sdk @arcdraw/react"/>
    </PageHead>
    <div className="dv-body">
      <Callout icon={<TriangleAlert size={17}/>} title="A prop is not a secret" tone="warn">A key passed as a React prop is visible to every user. Use this package for private internal tools, or call your own backend that holds the key and proxies only the operations you allow.</Callout>
      <Section kicker="Setup" title="Provider and hooks"><CodeBlock lang="js" title="App.jsx" code={`import { ArcDrawProvider, useArcDrawProjects } from "@arcdraw/react";\n\nfunction Projects() {\n  const { projects, loading, error, createProject } = useArcDrawProjects();\n  if (loading) return "Loading…";\n  if (error) return "Could not load projects";\n  return (\n    <>\n      <button onClick={() => createProject({ name: "Website redesign" })}>New project</button>\n      {projects.map((project) => <div key={project.id}>{project.name}</div>)}\n    </>\n  );\n}\n\nexport function App({ trustedServerIssuedToken }) {\n  return (\n    <ArcDrawProvider apiKey={trustedServerIssuedToken}>\n      <Projects />\n    </ArcDrawProvider>\n  );\n}`}/></Section>
      <Section kicker="Surface" title="Hooks"><Table head={["Hook", "Returns"]} rows={HOOKS} mono={0}/>
        <p className="dv-note">Every hook accepts <code>{"{ enabled }"}</code> to defer fetching, and returns <code>loading</code>, <code>error</code> and <code>refresh()</code>.</p></Section>
    </div>
  </>;
}

const PY_METHODS = [
  ["me()", "Account"],
  ["list_projects() · create_project() · update_project() · archive_project()", "Projects"],
  ["list_milestones() · create_milestone() · update_milestone()", "Milestones"],
  ["list_documents() · create_document() · update_document() · archive_document()", "Documents"],
  ["list_tasks() · create_task() · update_task() · archive_task()", "Tasks"],
  ["list_boards() · list_project_boards() · link_project_board() · unlink_project_board()", "Boards"],
  ["list_teams() · create_team() · update_team() · add_team_member() · remove_team_member()", "Teams"],
  ["list_channels() · create_channel() · create_direct_message()", "Channels"],
  ["list_channel_messages() · send_channel_message()", "Messages"],
  ["list_activity() · list_resources()", "Feed and resources"],
  ["link_github_repository() · import_figma_selection()", "Integrations"]
];

export function SdkPython() {
  return <>
    <PageHead kicker="SDKs · Python" title="arcdraw-workspace-sdk" lead="A zero-dependency client built on the standard library. Install the distribution, import arcdraw.">
      <CodeBlock lang="bash" title="Install" code="pip install arcdraw-workspace-sdk"/>
    </PageHead>
    <div className="dv-body">
      <Section kicker="Setup" title="Create a client"><CodeBlock lang="python" title="main.py" code={`import os\nfrom arcdraw import ArcDraw\n\narc = ArcDraw(api_key=os.environ["ARCDRAW_API_KEY"])\n\naccount = arc.me()\nprojects = arc.list_projects()`}/></Section>
      <Section kicker="Recipes" title="Common tasks">
        <CodeBlock lang="python" title="Project, document and task" code={`project = arc.create_project("Product launch", status="active", priority="high")\n\narc.create_document(project["id"], "Product brief", "# Goal\\nShip the next experience.")\n\ntask = arc.create_task(project["id"], "Prepare release notes")\narc.update_task(task["id"], status="in_progress")`}/>
        <CodeBlock lang="python" title="Error handling" code={`from arcdraw import ArcDraw, ArcDrawError\n\ntry:\n    arc.archive_task("tsk_missing")\nexcept ArcDrawError as error:\n    print(error.status, error.code, error)`}/>
      </Section>
      <Section kicker="Surface" title="Method reference"><Table head={["Methods", "Covers"]} rows={PY_METHODS} mono={0}/>
        <p className="dv-note">Constructor: <code>ArcDraw(api_key, base_url=…, timeout=30.0)</code>.</p></Section>
      <Callout icon={<TriangleAlert size={17}/>} title="Trusted services only" tone="warn">Use this SDK from server-side Python. Keep keys in environment variables or a secret manager, never in public notebooks or shipped binaries.</Callout>
    </div>
  </>;
}
