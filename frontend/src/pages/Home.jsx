import { useEffect, useRef, useState } from "react";
import {
  Menu, X, Eraser, Hand, MousePointer2, NotebookText, Presentation,
  Share2, Shapes, SquareKanban, Square, Circle, Type, Users, WandSparkles,
  Layers, GitCommitHorizontal, Eye, Check, WifiOff, Video, Mic, RefreshCw,
  FolderKanban, MessagesSquare, KeyRound, Package, Puzzle, ShieldCheck, Download,
  Globe, Code, Laptop, ArrowRight, Copy, BookOpen, Flag, Gauge, Lock, DownloadCloud
} from "lucide-react";
import ArcMark from "../components/ArcMark.jsx";
import ThemeToggle from "../components/ThemeToggle.jsx";
import RollText from "../components/RollText.jsx";
import { GitHubIcon, XIcon } from "../components/BrandIcons.jsx";
import { toast } from "../components/toast/toastStore.js";

/* ---------- Hero product mock ---------- */
function BoardMock() {
  const tools = [MousePointer2, Hand, Square, Circle, Type, Eraser];
  return (
    <div className="hp-mock">
      <div className="hp-mock-canvas">
        <svg viewBox="0 0 760 440" role="img" aria-label="A sample board">
          <defs>
            <pattern id="hp-dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle className="hp-dot" cx="1.5" cy="1.5" r="1.1" /></pattern>
          </defs>
          <rect width="760" height="440" fill="url(#hp-dots)" />
          <rect className="hp-node hp-node-solid" x="84" y="128" width="176" height="92" rx="22" />
          <rect className="hp-node" x="470" y="96" width="176" height="92" rx="22" />
          <rect className="hp-node" x="296" y="268" width="176" height="84" rx="22" />
          <path className="hp-link" d="M260 174 C 360 174, 380 142, 470 142" />
          <path className="hp-link" d="M558 188 C 558 260, 524 310, 472 310" />
          <path className="hp-link hp-link-dash" d="M172 220 C 172 300, 220 310, 296 310" />
          <g textAnchor="middle" className="hp-node-text hp-node-text-solid"><text x="172" y="180">Idea</text></g>
          <g textAnchor="middle" className="hp-node-text"><text x="558" y="148">Plan</text><text x="384" y="315">Ship</text></g>
        </svg>
        <div className="hp-m-title"><span className="hp-m-menu"><i /><i /><i /></span><b>Product map<small>Board</small></b></div>
        <div className="hp-m-share"><Share2 size={15} /> Share</div>
        <div className="hp-m-dock"><span className="on"><SquareKanban size={18} strokeWidth={1.7} /></span><span><WandSparkles size={18} strokeWidth={1.7} /></span><span><Layers size={18} strokeWidth={1.7} /></span><span><Presentation size={18} strokeWidth={1.7} /></span></div>
        <div className="hp-m-tools">
          {tools.map(function (Icon, index) {
            return <span key={index} className={index === 0 ? "on" : ""}><Icon size={18} strokeWidth={1.7} /></span>;
          })}
        </div>
        <div className="hp-cursor hp-cursor-a"><svg viewBox="0 0 18 22" aria-hidden="true"><path d="M2 1 16 13 9.4 14.2 6 20Z" /></svg><span>Aman</span></div>
        <div className="hp-cursor hp-cursor-b"><svg viewBox="0 0 18 22" aria-hidden="true"><path d="M2 1 16 13 9.4 14.2 6 20Z" /></svg><span>You</span></div>
      </div>
    </div>
  );
}


/* ---------- Content ---------- */
const SURFACES = [
  {
    key: "web", icon: Globe, label: "Web app", title: "Create together in the browser.",
    points: ["Boards, notes and a Design Agent", "Live editing or commit and review", "Projects, tasks and team channels"],
    cta: "Open the web app", target: "hp-web"
  },
  {
    key: "dev", icon: Code, label: "Developer platform", title: "Build on top of your workspace.",
    points: ["Scoped API keys and a versioned REST API", "SDKs for JavaScript, React and Python", "A Figma plugin that imports selections"],
    cta: "Explore the platform", target: "hp-dev"
  },
  {
    key: "desktop", icon: Laptop, label: "Windows app", title: "Keep working when the network drops.",
    points: ["Offline rooms saved on your computer", "Changes sync when you reconnect", "Secure sign in and automatic updates"],
    cta: "See the desktop app", target: "hp-desktop"
  }
];

const WEB_FEATURES = [
  { icon: WandSparkles, title: "Design Agent", text: "Describe a layout and get native, editable objects on the canvas." },
  { icon: GitCommitHorizontal, title: "Commit and review", text: "Editors work on private drafts. Owners review and merge." },
  { icon: FolderKanban, title: "Projects and tasks", text: "Plan with milestones, assignees and linked boards." },
  { icon: MessagesSquare, title: "Team channels", text: "Talk in workspace channels and direct messages beside the work." }
];

const DESKTOP_FEATURES = [
  { icon: WifiOff, title: "Offline workspace", text: "Open saved rooms and keep working without a connection." },
  { icon: RefreshCw, title: "Automatic sync", text: "Local changes are sent the moment the room reconnects." },
  { icon: Lock, title: "Secure sign in", text: "Your session is stored with the operating system encryption." },
  { icon: DownloadCloud, title: "Automatic updates", text: "New versions install in the background." }
];

const DEV_PACKAGES = [
  { icon: Package, name: "@arcdraw/sdk", text: "JavaScript and TypeScript client" },
  { icon: Code, name: "@arcdraw/react", text: "Provider and hooks for React" },
  { icon: Package, name: "arcdraw-workspace-sdk", text: "Python client, standard library only" },
  { icon: Puzzle, name: "Figma plugin", text: "Import selected layers as resources" }
];

const DEV_FACTS = [
  { icon: KeyRound, title: "Scoped keys", text: "One key per integration with only the scopes it needs." },
  { icon: ShieldCheck, title: "Hashed at rest", text: "Tokens are shown once and stored as hashes." },
  { icon: Gauge, title: "Rate limited", text: "120 requests a minute per client." },
  { icon: Flag, title: "Versioned API", text: "Stable paths under /developer/v1." }
];

const CODE_TABS = [
  {
    key: "js", label: "JavaScript", file: "launch.mjs",
    lines: [
      'import { ArcDraw } from "@arcdraw/sdk";',
      '',
      'const arc = new ArcDraw({ apiKey: process.env.ARCDRAW_API_KEY });',
      '',
      'const { project } = await arc.projects.create({',
      '  name: "Product launch",',
      '  priority: "high"',
      '});',
      '',
      'const { task } = await arc.tasks.create(project.id, {',
      '  title: "Prepare release notes"',
      '});',
      'await arc.tasks.update(task.id, { status: "in_progress" });'
    ]
  },
  {
    key: "react", label: "React", file: "Projects.jsx",
    lines: [
      'import { ArcDrawProvider, useArcDrawProjects } from "@arcdraw/react";',
      '',
      'function Projects() {',
      '  const { projects, createProject } = useArcDrawProjects();',
      '  return (',
      '    <button onClick={() => createProject({ name: "Website" })}>',
      '      New project ({projects.length})',
      '    </button>',
      '  );',
      '}',
      '',
      '<ArcDrawProvider apiKey={tokenFromYourServer}>',
      '  <Projects />',
      '</ArcDrawProvider>'
    ]
  },
  {
    key: "py", label: "Python", file: "launch.py",
    lines: [
      'import os',
      'from arcdraw import ArcDraw',
      '',
      'arc = ArcDraw(api_key=os.environ["ARCDRAW_API_KEY"])',
      '',
      'project = arc.create_project("Product launch", priority="high")',
      'task = arc.create_task(project["id"], "Prepare release notes")',
      'arc.update_task(task["id"], status="in_progress")'
    ]
  },
  {
    key: "rest", label: "REST", file: "terminal",
    lines: [
      'curl https://arcdraw.vercel.app/api/v1/developer/v1/projects \\',
      '  -H "Authorization: Bearer $ARCDRAW_API_KEY" \\',
      '  -H "Content-Type: application/json" \\',
      '  -d \'{ "name": "Product launch", "priority": "high" }\''
    ]
  }
];

const SCOPES = ["projects:read", "projects:write", "tasks:read", "tasks:write", "documents:write", "messages:write", "resources:write", "teams:read"];

const DESKTOP_DOWNLOAD_URL = import.meta.env.VITE_DESKTOP_DOWNLOAD_URL
  || "https://github.com/ayushdevvv/arcdraw/releases/latest/download/ArcDraw-Setup.exe";
const REPO_URL = "https://github.com/ayushdevvv/arcdraw";

function WindowsIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="2" y="2" width="9.4" height="9.4" />
      <rect x="12.6" y="2" width="9.4" height="9.4" />
      <rect x="2" y="12.6" width="9.4" height="9.4" />
      <rect x="12.6" y="12.6" width="9.4" height="9.4" />
    </svg>
  );
}

function scrollToId(id) {
  const node = document.getElementById(id);
  if (node) node.scrollIntoView({ behavior: "smooth", block: "start" });
}

function highlightLine(line) {
  // Light token colouring: strings, keywords and comments. Plain spans, no library.
  const parts = [];
  const pattern = /("[^"]*"|'[^']*')|\b(import|from|const|await|new|function|return|export|os)\b/g;
  let last = 0;
  let match;
  while ((match = pattern.exec(line)) !== null) {
    if (match.index > last) parts.push(line.slice(last, match.index));
    parts.push(<span key={match.index} className={match[1] ? "tk-str" : "tk-kw"}>{match[0]}</span>);
    last = match.index + match[0].length;
  }
  if (last < line.length) parts.push(line.slice(last));
  return parts;
}

function CodePanel() {
  const [tab, setTab] = useState("js");
  const active = CODE_TABS.find(function (item) { return item.key === tab; }) || CODE_TABS[0];

  function copyCode() {
    const text = active.lines.join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast.success("Code copied."); }, function () { toast.error("Could not copy the code."); });
    }
  }

  return (
    <div className="ld-code">
      <div className="ld-code-bar">
        <div className="ld-code-tabs" role="tablist" aria-label="Languages">
          {CODE_TABS.map(function (item) {
            return (
              <button key={item.key} type="button" role="tab" aria-selected={item.key === tab} className={item.key === tab ? "is-on" : ""} onClick={function () { setTab(item.key); }}>{item.label}</button>
            );
          })}
        </div>
        <button className="ld-code-copy" type="button" onClick={copyCode} aria-label="Copy code"><Copy size={14} /> Copy</button>
      </div>
      <div className="ld-code-file">{active.file}</div>
      <pre className="ld-code-body"><code>{active.lines.map(function (line, index) {
        return <span className="ld-line" key={index}><i>{index + 1}</i>{highlightLine(line)}{"\n"}</span>;
      })}</code></pre>
    </div>
  );
}

function DesktopMock() {
  return (
    <div className="hp-win" aria-hidden="true">
      <div className="hp-win-bar"><i /><i /><i /><span>Product map</span><em><WifiOff size={12} /> Offline</em></div>
      <div className="hp-win-body">
        <div className="hp-win-side"><b /><s /><s /><s /><s className="on" /><s /></div>
        <div className="hp-win-canvas">
          <svg viewBox="0 0 420 220">
            <rect className="hp-win-node solid" x="30" y="40" width="120" height="60" />
            <rect className="hp-win-node" x="250" y="30" width="130" height="60" />
            <rect className="hp-win-node" x="140" y="136" width="130" height="58" />
            <path className="hp-win-link" d="M150 70 C 200 70, 210 60, 250 60" />
            <path className="hp-win-link" d="M315 90 C 315 130, 290 160, 270 165" />
            <path className="hp-win-link dash" d="M90 100 C 90 150, 110 165, 140 165" />
          </svg>
          <div className="hp-win-call"><Mic size={13} /><Video size={13} /><span>2 in call</span></div>
        </div>
      </div>
      <div className="hp-win-status"><span><RefreshCw size={12} /> 3 changes waiting to sync</span><span>Saved on this computer</span></div>
    </div>
  );
}


export default function Home({ onContinue, onSignIn, onDeveloper, onProjects, hasGuestSession, user }) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [slider, setSlider] = useState({ left: 0, width: 0, show: false });
  const linksRef = useRef(null);

  // Nav morphs into a floating bar after a small scroll. Two thresholds stop it flickering at the edge.
  useEffect(function () {
    let frame = 0;
    let lastY = window.scrollY;
    let lastToggleY = window.scrollY;
    function update() {
      frame = 0;
      const y = window.scrollY;
      setScrolled(function (current) { return current ? y > 8 : y > 28; });
      setCollapsed(function (current) {
        if (y < 120) return false;
        const goingDown = y > lastY;
        lastY = y;
        if (goingDown && y - lastToggleY > 24) { lastToggleY = y; return true; }
        if (!goingDown && lastToggleY - y > 24) { lastToggleY = y; return false; }
        return current;
      });
    }
    function onScroll() { if (!frame) frame = window.requestAnimationFrame(update); }
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return function () {
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  function moveSlider(event) {
    const target = event.currentTarget;
    setSlider({ left: target.offsetLeft, width: target.offsetWidth, show: true });
  }
  function hideSlider() { setSlider(function (current) { return { ...current, show: false }; }); }
  function toggleMenu() { setMenuOpen(function (open) { return !open; }); }
  function menuGo(action) { return function () { setMenuOpen(false); action(); }; }

  function openBoards() { onContinue("boards"); }
  function openNotes() { onContinue("notes"); }
  function openWorkspace() { onContinue(); }
  function handleSignIn() { if (user) openWorkspace(); else onSignIn(); }
  function goPlatform() { scrollToId("hp-platform"); }
  function goWeb() { scrollToId("hp-web"); }
  function goDev() { scrollToId("hp-dev"); }
  function goDesktop() { scrollToId("hp-desktop"); }
  function goTarget(id) { return function () { scrollToId(id); }; }
  function openProjects() { if (onProjects) onProjects(); else onContinue(); }
  function openPortal() { if (onDeveloper) onDeveloper(); else goDev(); }

  return (
    <main className="hp">
      <header className={"hp-nav" + (scrolled ? " is-scrolled" : "") + (collapsed ? " is-collapsed" : "")}>
        <div className="hp-nav-inner">
          <a className="brand-lockup" href="#/" aria-label="Arcdraw home"><ArcMark /><span>arcdraw</span></a>
          <nav className="hp-nav-links" aria-label="Sections" ref={linksRef} onMouseLeave={hideSlider}>
            <span className={"hp-nav-slider" + (slider.show ? " is-on" : "")} style={{ transform: "translateX(" + slider.left + "px)", width: slider.width + "px" }} aria-hidden="true" />
            <button className="roll-host" type="button" onClick={goPlatform} onMouseEnter={moveSlider} onFocus={moveSlider}><RollText text="Platform" /></button>
            <button className="roll-host" type="button" onClick={goWeb} onMouseEnter={moveSlider} onFocus={moveSlider}><RollText text="Web" /></button>
            <button className="roll-host" type="button" onClick={openPortal} onMouseEnter={moveSlider} onFocus={moveSlider}><RollText text="Developers" /></button>
            <button className="roll-host" type="button" onClick={goDesktop} onMouseEnter={moveSlider} onFocus={moveSlider}><RollText text="Desktop" /></button>
          </nav>
          <div className="hp-nav-right">
            <ThemeToggle compact />
            <button className="text-button hp-signin roll-host" type="button" onClick={handleSignIn}><RollText text={user ? "Hi " + (user.name?.split(" ")[0] || "there") : "Sign in"} /></button>
            <button className="primary-button hp-nav-cta roll-host" type="button" onClick={openWorkspace}><RollText text={hasGuestSession || user ? "Open workspace" : "Get started free"} /></button>
            <button className="hp-burger" type="button" onClick={toggleMenu} aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen}>{menuOpen ? <X size={19} /> : <Menu size={19} />}</button>
          </div>
        </div>
        <div className={"hp-menu" + (menuOpen ? " is-open" : "")}>
          <button className="hp-menu-cta" type="button" onClick={menuGo(openWorkspace)}>{hasGuestSession || user ? "Open workspace" : "Get started free"}</button>
          <button type="button" onClick={menuGo(goPlatform)}>Platform</button>
          <button type="button" onClick={menuGo(goWeb)}>Web</button>
          <button type="button" onClick={menuGo(openPortal)}>Developers</button>
          <button type="button" onClick={menuGo(goDesktop)}>Desktop</button>
          <button type="button" onClick={menuGo(handleSignIn)}>{user ? "Open workspace" : "Sign in"}</button>
        </div>
      </header>

      <section className="hp-hero">
        <span className="ld-pill hp-rise" style={{ "--d": "0ms" }}><b>New</b> The ArcDraw ecosystem is here <ArrowRight size={14} /></span>
        <h1 className="hp-rise" style={{ "--d": "80ms" }}>One workspace for design, teams and code.</h1>
        <p className="hp-lead hp-rise" style={{ "--d": "160ms" }}>Create on a shared canvas, plan the work, and extend it with an API and a Windows app. Everything stays connected to one project.</p>
        <div className="hp-actions hp-rise" style={{ "--d": "240ms" }}>
          <button className="primary-button hp-big" type="button" onClick={openBoards}><Shapes size={19} strokeWidth={1.8} /> Start a board</button>
          <button className="secondary-button hp-big" type="button" onClick={goDev}><Code size={19} strokeWidth={1.8} /> For developers</button>
        </div>
        <ul className="hp-trust hp-rise" style={{ "--d": "320ms" }}>
          <li><Check size={15} /> Free to start</li>
          <li><Check size={15} /> No account needed to start</li>
          <li><Check size={15} /> Web, API and Windows</li>
        </ul>
        <div className="hp-rise hp-mock-wrap" style={{ "--d": "400ms" }}><BoardMock /></div>
      </section>

      <section className="hp-section" id="hp-platform" aria-label="Platform">
        <div className="hp-section-head">
          <span className="hp-eyebrow">Platform</span>
          <h2>Three ways into the same workspace.</h2>
          <p>Use it in the browser, build on it with code, or take it offline on Windows.</p>
        </div>
        <div className="ld-surfaces">
          {SURFACES.map(function (item) {
            const Icon = item.icon;
            return (
              <article className="ld-surface" key={item.key}>
                <span className="ld-surface-icon"><Icon size={20} strokeWidth={1.7} /></span>
                <small>{item.label}</small>
                <h3>{item.title}</h3>
                <ul>{item.points.map(function (point) { return <li key={point}><Check size={15} /> {point}</li>; })}</ul>
                <button className="ld-link" type="button" onClick={goTarget(item.target)}>{item.cta} <ArrowRight size={15} /></button>
              </article>
            );
          })}
        </div>
      </section>

      <section className="hp-section" id="hp-web" aria-label="Web app">
        <div className="hp-section-head">
          <span className="hp-eyebrow">Web app</span>
          <h2>Everything a team needs to ship together.</h2>
          <p>Open a room in one click. Invite people with a link and work live.</p>
        </div>
        <div className="ld-grid4">
          {WEB_FEATURES.map(function (item) {
            const Icon = item.icon;
            return (
              <article className="ld-card" key={item.title}>
                <span className="ld-card-icon"><Icon size={20} strokeWidth={1.7} /></span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </article>
            );
          })}
        </div>
        <div className="ld-actions-center">
          <button className="primary-button" type="button" onClick={openBoards}><Shapes size={17} /> Start a board</button>
          <button className="secondary-button" type="button" onClick={openProjects}><FolderKanban size={17} /> Open projects</button>
        </div>
      </section>

      <section className="hp-section hp-section-alt" id="hp-dev" aria-label="Developers">
        <div className="ld-split">
          <div className="ld-copy">
            <span className="hp-eyebrow">Developers</span>
            <h2>Build on your workspace.</h2>
            <p>Create projects, tasks, documents and messages from your own code. Scoped keys keep every integration limited to what it needs.</p>
            <div className="ld-actions">
              <button className="primary-button" type="button" onClick={openPortal}><KeyRound size={17} /> Get a sandbox key</button>
              <button className="secondary-button" type="button" onClick={openPortal}><BookOpen size={17} /> Read the docs</button>
            </div>
            <div className="ld-scopes" aria-label="Example scopes">
              {SCOPES.map(function (scope) { return <code key={scope}>{scope}</code>; })}
            </div>
          </div>
          <CodePanel />
        </div>
        <div className="ld-packages">
          {DEV_PACKAGES.map(function (item) {
            const Icon = item.icon;
            return (
              <div className="ld-package" key={item.name}>
                <span><Icon size={18} strokeWidth={1.7} /></span>
                <div><b>{item.name}</b><small>{item.text}</small></div>
              </div>
            );
          })}
        </div>
        <div className="ld-facts">
          {DEV_FACTS.map(function (item) {
            const Icon = item.icon;
            return (
              <div className="ld-fact" key={item.title}>
                <Icon size={18} strokeWidth={1.7} />
                <div><b>{item.title}</b><small>{item.text}</small></div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="hp-section" id="hp-desktop" aria-label="Desktop app">
        <div className="hp-desk">
          <div className="hp-desk-copy">
            <span className="hp-eyebrow">Windows app</span>
            <h2>ArcDraw, beyond the browser.</h2>
            <p>The full workspace as a native Windows app. Download rooms, keep editing offline and sync when you are back online.</p>
            <a className="primary-button hp-big hp-desktop-download" href={DESKTOP_DOWNLOAD_URL}>
              <WindowsIcon size={18} /> Download for Windows
            </a>
            <small className="ld-note">Windows 10 and 11, 64 bit</small>
          </div>
          <DesktopMock />
        </div>
        <div className="ld-grid4">
          {DESKTOP_FEATURES.map(function (item) {
            const Icon = item.icon;
            return (
              <article className="ld-card" key={item.title}>
                <span className="ld-card-icon"><Icon size={20} strokeWidth={1.7} /></span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="ld-final" aria-label="Get started">
        <h2>Start with a board. Grow into a platform.</h2>
        <p>Free to start. No account needed.</p>
        <div className="hp-actions">
          <button className="primary-button hp-big" type="button" onClick={openBoards}><Shapes size={19} strokeWidth={1.8} /> Start a board</button>
          <a className="secondary-button hp-big" href={DESKTOP_DOWNLOAD_URL}><Download size={19} strokeWidth={1.8} /> Download for Windows</a>
        </div>
      </section>

      <footer className="hp-footer">
        <div className="hp-footer-inner">
          <div className="hp-footer-brand">
            <a className="brand-lockup" href="#/" aria-label="Arcdraw home"><ArcMark /><span>arcdraw</span></a>
            <p>Design, teams and code in one connected workspace.</p>
          </div>
          <div className="hp-footer-col"><strong>Platform</strong><button type="button" onClick={goWeb}>Web app</button><button type="button" onClick={openProjects}>Projects</button><button type="button" onClick={openPortal}>Developers</button><button type="button" onClick={goDesktop}>Windows app</button></div>
          <div className="hp-footer-col"><strong>Developers</strong><button type="button" onClick={openPortal}>Documentation</button><a href={REPO_URL} target="_blank" rel="noopener noreferrer">GitHub</a><button type="button" onClick={openPortal}>API keys</button></div>
          <div className="hp-footer-col"><strong>Account</strong><button type="button" onClick={handleSignIn}>{user ? "Open workspace" : "Sign in"}</button><button type="button" onClick={openWorkspace}>Workspace</button></div>
        </div>
        <div className="hp-footer-bar">
          <span>© 2026 arcdraw</span>
          <span className="hp-footer-social">
            <a href="https://x.com/ayushxdevz" target="_blank" rel="noopener noreferrer" aria-label="Arcdraw on X"><XIcon size={17} /></a>
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer" aria-label="Arcdraw on GitHub"><GitHubIcon size={18} /></a>
          </span>
        </div>
      </footer>
    </main>
  );
}
