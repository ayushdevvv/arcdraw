import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowLeft, ArrowRight, BookOpen, Braces, Check, ChevronRight, Clipboard, Code2, Copy, ExternalLink, KeyRound, Layers3, LockKeyhole, Play, ShieldCheck, Terminal, Zap } from "lucide-react";
import { apiRequest } from "../services/apiClient.js";
import ArcMark from "../components/ArcMark.jsx";
import ThemeToggle from "../components/ThemeToggle.jsx";
import { toast } from "../components/toast/toastStore.js";
import "./developer-portal.css";

const sections = [
  { id: "overview", label: "Overview", icon: <Layers3 size={17}/> },
  { id: "quickstart", label: "Quickstart", icon: <Zap size={17}/> },
  { id: "api", label: "API reference", icon: <Braces size={17}/> },
  { id: "sdks", label: "SDKs", icon: <Code2 size={17}/> },
  { id: "playground", label: "API playground", icon: <Play size={17}/> },
  { id: "changelog", label: "Changelog", icon: <Activity size={17}/> },
  { id: "keys", label: "Production keys", icon: <KeyRound size={17}/>, authenticated: true }
];

const endpointGroups = [
  { title: "Sandbox", note: "Isolated demo data. Works with a temporary key.", items: [
    ["GET", "/sandbox", "Read sandbox key metadata and available demo operations.", "sandbox:read"],
    ["GET", "/sandbox/projects", "List projects created in the isolated sandbox.", "sandbox:read"],
    ["POST", "/sandbox/projects", "Create an isolated sandbox project.", "sandbox:write"],
    ["GET", "/sandbox/tasks", "List sandbox tasks.", "sandbox:read"],
    ["POST", "/sandbox/tasks", "Create a task inside a sandbox project.", "sandbox:write"]
  ] },
  { title: "Workspace", note: "Real workspace data. Needs a signed in account and a live key.", items: [
    ["GET", "/projects", "List projects in an authenticated workspace.", "projects:read"],
    ["POST", "/projects", "Create a workspace project.", "projects:write"],
    ["GET", "/tasks", "List workspace tasks.", "tasks:read"],
    ["POST", "/projects/:projectId/tasks", "Create a project task.", "tasks:write"],
    ["GET", "/teams", "List workspace teams.", "teams:read"],
    ["GET", "/channels", "List accessible channels.", "messages:read"]
  ] },
  { title: "Integrations", note: "Bring outside tools into a project.", items: [
    ["POST", "/figma/import", "Import selected Figma layers as project resources.", "resources:write"]
  ] }
];

const sdkList = [
  { id: "js", label: "JavaScript", name: "@arcdraw/sdk", install: "npm install @arcdraw/sdk", blurb: "Typed REST client for projects, tasks, teams, documents and resources.", code: `import { ArcDraw } from "@arcdraw/sdk";\n\nconst arc = new ArcDraw({\n  apiKey: process.env.ARCDRAW_API_KEY\n});\n\nconst projects = await arc.projects.list();` },
  { id: "react", label: "React", name: "@arcdraw/react", install: "npm install @arcdraw/react", blurb: "React hooks and provider patterns for embedding ArcDraw powered experiences.", code: `import { ArcDrawProvider } from "@arcdraw/react";\n\n<ArcDrawProvider client={client}>\n  <ProjectPanel />\n</ArcDrawProvider>` },
  { id: "py", label: "Python", name: "arcdraw-workspace-sdk", install: "pip install arcdraw-workspace-sdk", blurb: "Python client for automation, backend integrations and developer scripts.", code: `from arcdraw import ArcDraw\n\nclient = ArcDraw(api_key="...")\nprojects = client.projects.list()` }
];

const changes = [
  { tag: "v1 Preview", title: "Developer API sandbox", text: "Temporary keys with no login, isolated project and task operations, a browser playground and a clear split from production keys.", state: "Current preview" },
  { tag: "SDK preview", title: "JavaScript, React and Python packages", text: "Initial client interfaces and source packages. Public registry publication is pending.", state: "Current preview" },
  { tag: "Integrations", title: "Figma selection import", text: "Initial plugin source for sending selected Figma layer metadata and vector previews into ArcDraw resources.", state: "Integration preview" }
];

const copyText = async (value) => {
  try { await navigator.clipboard.writeText(value); toast.success("Copied to clipboard."); }
  catch { toast.error("Clipboard access is unavailable in this browser."); }
};

export default function DeveloperPortal({ onBack, onSignIn, user, isAuthenticated = false }) {
  const [section, setSection] = useState("overview");
  const [apiFilter, setApiFilter] = useState("ALL");
  const [sdkTab, setSdkTab] = useState("js");
  const [keyName, setKeyName] = useState("Browser quickstart");
  const [keyData, setKeyData] = useState(null);
  const [keyBusy, setKeyBusy] = useState(false);
  const [projectName, setProjectName] = useState("Product launch");
  const [taskTitle, setTaskTitle] = useState("Prepare launch assets");
  const [playgroundResult, setPlaygroundResult] = useState(null);
  const [playgroundBusy, setPlaygroundBusy] = useState(false);
  const [playgroundError, setPlaygroundError] = useState("");
  const [sampleProjectId, setSampleProjectId] = useState("");
  const [productionKeys, setProductionKeys] = useState([]);
  const [productionKeyName, setProductionKeyName] = useState("ArcDraw integration");
  const [productionKeyScopes, setProductionKeyScopes] = useState(["projects:read", "tasks:read"]);
  const [productionKeyToken, setProductionKeyToken] = useState("");
  const [productionKeyBusy, setProductionKeyBusy] = useState(false);
  const [productionKeyError, setProductionKeyError] = useState("");

  const visibleSections = sections.filter((item) => !item.authenticated || isAuthenticated);
  useEffect(() => {
    if (!isAuthenticated) {
      setProductionKeys([]);
      if (section === "keys") setSection("overview");
      return;
    }
    let active = true;
    apiRequest("/ecosystem/developer/keys")
      .then((result) => { if (active) setProductionKeys(result.data.keys || []); })
      .catch((error) => { if (active) setProductionKeyError(error.message || "Could not load production API keys."); });
    return () => { active = false; };
  }, [isAuthenticated]);

  const curlExample = useMemo(() => keyData?.token
    ? `curl https://arcdraw.vercel.app/api/v1/developer/v1/sandbox \\\n  -H "Authorization: Bearer ${keyData.token}"`
    : `curl https://arcdraw.vercel.app/api/v1/developer/v1/sandbox \\\n  -H "Authorization: Bearer arc_test_YOUR_SANDBOX_KEY"`, [keyData]);

  async function generateKey(event) {
    event?.preventDefault();
    if (keyBusy) return;
    setKeyBusy(true);
    try {
      const result = await apiRequest("/developer/public/sandbox-keys", { method: "POST", body: JSON.stringify({ name: keyName.trim() || "Browser quickstart" }) });
      setKeyData(result.data);
      setSection("quickstart");
      toast.success("Sandbox key created. Copy it now; it expires in 24 hours.");
    } catch (error) {
      toast.error(error.message || "Couldn't create a sandbox key.");
    } finally { setKeyBusy(false); }
  }

  async function sandboxRequest(path, options = {}) {
    if (!keyData?.token) throw new Error("Create a sandbox key first.");
    return apiRequest(`/developer/v1/sandbox${path}`, {
      ...options,
      headers: { ...(options.headers || {}), Authorization: `Bearer ${keyData.token}` }
    });
  }

  async function runSandboxOverview() {
    setPlaygroundBusy(true); setPlaygroundError("");
    try {
      const response = await sandboxRequest("");
      setPlaygroundResult(response.data);
    } catch (error) { setPlaygroundError(error.message || "Sandbox request failed."); }
    finally { setPlaygroundBusy(false); }
  }

  async function listSandboxProjects() {
    setPlaygroundBusy(true); setPlaygroundError("");
    try {
      const response = await sandboxRequest("/projects");
      setPlaygroundResult(response.data);
      const firstProject = response.data?.projects?.[0];
      if (firstProject) setSampleProjectId(firstProject.id);
    } catch (error) { setPlaygroundError(error.message || "Could not list sandbox projects."); }
    finally { setPlaygroundBusy(false); }
  }

  async function listSandboxTasks() {
    setPlaygroundBusy(true); setPlaygroundError("");
    try {
      const response = await sandboxRequest("/tasks");
      setPlaygroundResult(response.data);
    } catch (error) { setPlaygroundError(error.message || "Could not list sandbox tasks."); }
    finally { setPlaygroundBusy(false); }
  }

  async function createProductionKey(event) {
    event?.preventDefault();
    if (!isAuthenticated || productionKeyBusy) return;
    setProductionKeyBusy(true);
    setProductionKeyError("");
    try {
      const result = await apiRequest("/ecosystem/developer/keys", {
        method: "POST",
        body: JSON.stringify({ name: productionKeyName.trim() || "ArcDraw integration", scopes: productionKeyScopes })
      });
      setProductionKeyToken(result.data.token);
      setProductionKeys((current) => [result.data.key, ...current]);
      setProductionKeyName("ArcDraw integration");
      toast.success("Production API key created. Copy it now; it will not be shown again.");
    } catch (error) {
      setProductionKeyError(error.message || "Could not create production API key.");
    } finally { setProductionKeyBusy(false); }
  }

  async function revokeProductionKey(keyId) {
    if (!window.confirm("Revoke this production API key? Integrations using it will stop working.")) return;
    try {
      await apiRequest(`/ecosystem/developer/keys/${encodeURIComponent(keyId)}`, { method: "DELETE" });
      setProductionKeys((current) => current.filter((item) => item.id !== keyId));
      toast.success("Production API key revoked.");
    } catch (error) { setProductionKeyError(error.message || "Could not revoke API key."); }
  }

  async function createSandboxProject(event) {
    event.preventDefault(); setPlaygroundBusy(true); setPlaygroundError("");
    try {
      const response = await sandboxRequest("/projects", { method: "POST", body: JSON.stringify({ name: projectName, description: "Created from the ArcDraw browser API playground.", status: "active" }) });
      setSampleProjectId(response.data.project.id);
      setPlaygroundResult(response.data);
      toast.success("Sandbox project created.");
    } catch (error) { setPlaygroundError(error.message || "Could not create sandbox project."); }
    finally { setPlaygroundBusy(false); }
  }

  async function createSandboxTask(event) {
    event.preventDefault(); setPlaygroundBusy(true); setPlaygroundError("");
    try {
      const response = await sandboxRequest("/tasks", { method: "POST", body: JSON.stringify({ projectId: sampleProjectId, title: taskTitle, status: "todo", priority: "medium" }) });
      setPlaygroundResult(response.data);
      toast.success("Sandbox task created.");
    } catch (error) { setPlaygroundError(error.message || "Could not create sandbox task."); }
    finally { setPlaygroundBusy(false); }
  }

  return <main className="dev-portal">
    <aside className="dev-sidebar">
      <a className="brand-lockup dev-brand-lock" href="/" onClick={(event) => { event.preventDefault(); onBack?.(); }}><ArcMark/><span>arcdraw</span><em>Developers</em></a>
      <nav className="dev-nav" aria-label="Developer documentation">
        <p className="dev-nav-label">Documentation</p>
        {visibleSections.map((item) => <button key={item.id} className={section === item.id ? "active" : ""} type="button" onClick={() => setSection(item.id)}>{item.icon}<span>{item.label}</span></button>)}
      </nav>
      <div className="dev-sidebar-foot"><div className="dev-safe-note"><ShieldCheck size={16}/><span>Sandbox keys are isolated from real workspaces.</span></div><button type="button" className="dev-sidebar-workspace" onClick={onBack}><ArrowLeft size={16}/> Back to ArcDraw</button></div>
    </aside>
    <section className="dev-main">
      <header className="dev-topbar"><div className="dev-breadcrumb"><span>ArcDraw</span><ChevronRight size={14}/><strong>Developer Center</strong>{section !== "overview" && <><ChevronRight size={14}/><strong>{sections.find((item) => item.id === section)?.label}</strong></>}</div><div className="dev-top-actions"><span className="dev-public-pill"><i/> Public docs</span><ThemeToggle compact/>{isAuthenticated ? <button type="button" className="dev-signin" onClick={() => setSection("keys")}>Manage production keys</button> : <button type="button" className="dev-signin" onClick={onSignIn}>Sign in for production keys</button>}</div></header>
      <div className="dev-content" key={section}>
        {section === "overview" && <>
          <section className="dev-hero"><div className="dev-hero-copy"><span className="dev-badge"><i/>API v1 · Sandbox live</span><h1>Build on a workspace that works together.</h1><p>Use projects, tasks, teams, documents and collaboration primitives in your own applications. Read the docs and try the API without creating an account.</p><div className="dev-hero-actions"><button className="dev-primary" onClick={() => setSection("quickstart")}>Get started <ArrowRight size={16}/></button><button className="dev-secondary" onClick={() => setSection("api")}>Explore API reference</button></div><div className="dev-hero-meta"><span><i/> No login for sandbox</span><span>REST API · JSON</span><span>SDKs for JS, React and Python</span></div></div></section>
          <section className="dev-stat-strip"><article><strong>REST</strong><span>Versioned API</span></article><article><strong>JS / TS</strong><span>JavaScript SDK</span></article><article><strong>React</strong><span>Hooks and components</span></article><article><strong>Python</strong><span>Python client</span></article></section>
          <section className="dev-section"><div className="dev-section-head"><div><span className="dev-kicker">START BUILDING</span><h2>Everything you need to integrate.</h2><p>Start with a sandbox key, then move to production when you're ready.</p></div><button className="dev-text-link" onClick={() => setSection("api")}>View all API endpoints <ArrowRight size={15}/></button></div><div className="dev-card-grid"><button className="dev-feature-card" onClick={() => setSection("quickstart")}><span className="dev-feature-icon"><KeyRound/></span><strong>Quickstart</strong><p>Generate a temporary key and make your first request in minutes.</p><span>Start building <ArrowRight size={14}/></span></button><button className="dev-feature-card" onClick={() => setSection("api")}><span className="dev-feature-icon"><Braces/></span><strong>API reference</strong><p>Explore endpoints, request fields, scopes and response shapes.</p><span>Browse reference <ArrowRight size={14}/></span></button><button className="dev-feature-card" onClick={() => setSection("sdks")}><span className="dev-feature-icon"><Code2/></span><strong>SDKs and tools</strong><p>Use typed clients and React bindings from your own application.</p><span>Explore SDKs <ArrowRight size={14}/></span></button></div></section>
          <section className="dev-sandbox-cta"><div><span className="dev-kicker">TRY BEFORE YOU SIGN UP</span><h2>Get a sandbox API key.</h2><p>Temporary, isolated demo data. No login, no workspace access, no credit card.</p></div><button className="dev-primary" onClick={() => { setSection("quickstart"); }}><KeyRound size={16}/> Generate test key</button></section>
        </>}

        {section === "quickstart" && <section className="dev-doc-page"><div className="dev-page-heading"><span className="dev-kicker">QUICKSTART</span><h1>Your first API request.</h1><p>Explore the ArcDraw API directly from your browser. Create a temporary key, copy it, and try the sandbox endpoints.</p></div><div className="dev-quick-layout"><div className="dev-doc-stack"><article className="dev-doc-card"><div className="dev-step-head"><span>01</span><div><h2>Create a sandbox key</h2><p>No account needed. This key only accesses isolated demo data.</p></div></div><form className="dev-key-create" onSubmit={generateKey}><label>Key label<input value={keyName} onChange={(event) => setKeyName(event.target.value)} maxLength={80} placeholder="Browser quickstart"/></label><button className="dev-primary" disabled={keyBusy}>{keyBusy ? "Generating…" : "Generate sandbox key"}<ArrowRight size={15}/></button></form>{keyData?.token && <div className="dev-key-reveal"><div><span><ShieldCheck size={15}/> Your sandbox key</span><code>{keyData.token}</code><small>Shown once · Expires {new Date(keyData.key.expiresAt).toLocaleString()}</small></div><button className="dev-secondary" onClick={() => copyText(keyData.token)}><Copy size={14}/> Copy key</button></div>}</article><article className="dev-doc-card"><div className="dev-step-head"><span>02</span><div><h2>Make your first request</h2><p>Call the sandbox overview endpoint using your temporary key.</p></div></div><div className="dev-code-block"><div><span>cURL</span><button onClick={() => copyText(curlExample)}><Copy size={13}/> Copy</button></div><pre><code>{curlExample}</code></pre></div><div className="dev-code-block"><div><span>JavaScript · fetch</span><button onClick={() => copyText(`const response = await fetch("https://arcdraw.vercel.app/api/v1/developer/v1/sandbox", { headers: { Authorization: "Bearer ${keyData?.token || "arc_test_YOUR_SANDBOX_KEY"}" } });\nconst result = await response.json();\nconsole.log(result.data);`)}><Copy size={13}/> Copy</button></div><pre><code>{`const response = await fetch("https://arcdraw.vercel.app/api/v1/developer/v1/sandbox", {\n  headers: { Authorization: "Bearer ${keyData?.token || "arc_test_YOUR_SANDBOX_KEY"}" }\n});\nconst result = await response.json();\nconsole.log(result.data);`}</code></pre></div></article><article className="dev-doc-card"><div className="dev-step-head"><span>03</span><div><h2>Use the browser playground</h2><p>Test the key immediately without installing an SDK.</p></div></div><button className="dev-primary" onClick={() => setSection("playground")}><Play size={15}/> Open API playground</button></article></div><aside className="dev-doc-aside"><div><span className="dev-kicker">SANDBOX LIMITS</span><strong>24 hours</strong><p>Temporary key lifetime</p><strong>1,000</strong><p>Requests per key</p><strong>10 projects</strong><p>Isolated project records</p><strong>50 tasks</strong><p>Isolated task records</p></div><div><LockKeyhole size={17}/><strong>Production access</strong><p>Sign in to create workspace-scoped keys with explicit read/write permissions.</p><button onClick={onSignIn} className="dev-text-link">Sign in for production <ArrowRight size={14}/></button></div></aside></div></section>}

        {section === "api" && <section className="dev-doc-page"><div className="dev-page-heading"><span className="dev-kicker">API REFERENCE · V1</span><h1>Predictable APIs for connected work.</h1><p>JSON over HTTPS with bearer token authentication.</p></div>
          <div className="dev-api-layout"><div className="dev-api-main">
            <div className="dev-seg" role="tablist" aria-label="Filter by method">{["ALL", "GET", "POST"].map((item) => <button key={item} type="button" className={apiFilter === item ? "active" : ""} onClick={() => setApiFilter(item)}>{item}</button>)}</div>
            {endpointGroups.map((group) => { const rows = group.items.filter((row) => apiFilter === "ALL" || row[0] === apiFilter); return rows.length ? <div className="dev-endpoint-group" key={group.title}><div className="dev-endpoint-group-head"><h2>{group.title}</h2><p>{group.note}</p></div><div className="dev-endpoint-list">{rows.map(([method, path, description, scope]) => <article key={method + path}><span className={`dev-method ${method.toLowerCase()}`}>{method}</span><code>{path}</code><p>{description}</p><small>{scope}</small><button type="button" className="dev-row-copy" aria-label={`Copy ${method} ${path}`} onClick={() => copyText(`${method} /api/v1/developer/v1${path}`)}><Copy size={13}/></button></article>)}</div></div> : null; })}
          </div>
          <aside className="dev-doc-aside"><div><span className="dev-kicker">BASE URL</span><code className="dev-base">/api/v1/developer/v1</code><button type="button" className="dev-text-link" onClick={() => copyText("https://arcdraw.vercel.app/api/v1/developer/v1")}>Copy full URL <Copy size={13}/></button></div><div><span className="dev-kicker">AUTHENTICATION</span><code className="dev-base">Authorization: Bearer KEY</code><p>Sandbox keys start with arc_test_ and only reach sandbox endpoints. Live keys start with arc_live_.</p></div><div><ShieldCheck size={17}/><strong>Scoped access</strong><p>Every endpoint lists the scope it needs. Keys only get the scopes you choose.</p></div></aside></div></section>}

        {section === "sdks" && (() => { const active = sdkList.find((item) => item.id === sdkTab) || sdkList[0]; return <section className="dev-doc-page"><div className="dev-page-heading"><span className="dev-kicker">SDKs AND TOOLING</span><h1>Build with your stack.</h1><p>Typed clients and framework bindings for products, scripts and automation.</p></div>
          <div className="dev-sdk-layout"><div className="dev-sdk-list" role="tablist" aria-label="SDKs">{sdkList.map((item) => <button key={item.id} type="button" role="tab" aria-selected={active.id === item.id} className={active.id === item.id ? "active" : ""} onClick={() => setSdkTab(item.id)}><strong>{item.label}</strong><span>{item.name}</span></button>)}</div>
          <div className="dev-sdk-panel" key={active.id}><div className="dev-sdk-top"><div><h2>{active.name}</h2><p>{active.blurb}</p></div><span className="dev-chip">Preview</span></div>
            <div className="dev-term"><div className="dev-term-bar"><span>Install</span><button type="button" onClick={() => copyText(active.install)}><Copy size={13}/> Copy</button></div><pre><code><i>$</i> {active.install}</code></pre></div>
            <div className="dev-term"><div className="dev-term-bar"><span>Usage</span><button type="button" onClick={() => copyText(active.code)}><Copy size={13}/> Copy</button></div><pre><code>{active.code}</code></pre></div>
            <small className="dev-release-status">Package source included. Registry publication pending.</small></div></div>
          <div className="dev-signing-note"><ShieldCheck size={17}/><p>Keep production keys on a trusted server. Never ship a live key inside frontend JavaScript, browser extensions or public repositories.</p></div></section>; })()}

        {section === "playground" && <section className="dev-doc-page"><div className="dev-page-heading"><span className="dev-kicker">API PLAYGROUND</span><h1>Make real requests. Safely.</h1><p>The playground uses a temporary sandbox key and isolated demo data. It cannot access your real ArcDraw workspace.</p></div><div className="dev-playground-layout"><div className="dev-playground-controls"><div className="dev-playground-head"><span className="dev-kicker">AUTHENTICATION</span><strong>{keyData?.key?.prefix || "No sandbox key"}</strong><small>{keyData ? "Sandbox key active" : "Create a key in Quickstart to begin."}</small><button className="dev-text-link" onClick={() => setSection("quickstart")}>{keyData ? "Manage key" : "Generate key"} <ArrowRight size={14}/></button></div><div className="dev-playground-requests"><span className="dev-kicker">REQUESTS</span><button onClick={runSandboxOverview} disabled={!keyData || playgroundBusy}><span className="dev-method get">GET</span>/sandbox <Play size={14}/></button><button onClick={listSandboxProjects} disabled={!keyData || playgroundBusy}><span className="dev-method get">GET</span>/sandbox/projects <Play size={14}/></button><button onClick={listSandboxTasks} disabled={!keyData || playgroundBusy}><span className="dev-method get">GET</span>/sandbox/tasks <Play size={14}/></button><form onSubmit={createSandboxProject}><label>Project name<input value={projectName} onChange={(event) => setProjectName(event.target.value)}/></label><button disabled={!keyData || playgroundBusy}><span className="dev-method post">POST</span>/sandbox/projects <Play size={14}/></button></form><form onSubmit={createSandboxTask}><label>Task title<input value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)}/></label><button disabled={!keyData || !sampleProjectId || playgroundBusy}><span className="dev-method post">POST</span>/sandbox/tasks <Play size={14}/></button><small>Create a project first to enable task creation.</small></form></div></div><div className="dev-playground-response"><div className="dev-response-head"><span>RESPONSE</span><span>{playgroundBusy ? "Sending…" : playgroundError ? "Error" : playgroundResult ? "200 / 201" : "Ready"}</span></div>{playgroundError ? <pre className="error">{playgroundError}</pre> : playgroundResult ? <pre>{JSON.stringify(playgroundResult, null, 2)}</pre> : <div className="dev-response-empty"><Terminal size={26}/><strong>No request sent yet</strong><span>Select a request to inspect its live JSON response.</span></div>}</div></div></section>}

        {section === "keys" && isAuthenticated && <section className="dev-doc-page"><div className="dev-page-heading"><span className="dev-kicker">AUTHENTICATED WORKSPACE ACCESS</span><h1>Production API keys.</h1><p>Create workspace-scoped keys for server-side integrations. Keys are shown only once, can be scoped to specific capabilities, and can be revoked at any time.</p></div><div className="dev-quick-layout"><div className="dev-doc-stack"><article className="dev-doc-card"><div className="dev-step-head"><span>01</span><div><h2>Create a production key</h2><p>Production keys access the workspace associated with your signed-in ArcDraw account. Workspace guests cannot create keys.</p></div></div><form className="dev-production-key-form" onSubmit={createProductionKey}><label>Key name<input value={productionKeyName} onChange={(event) => setProductionKeyName(event.target.value)} maxLength={80} minLength={2}/></label><div className="dev-scope-picker"><span>Permissions</span>{["projects:read","projects:write","tasks:read","tasks:write","messages:read","messages:write","resources:read","resources:write","teams:read","teams:write","documents:read","documents:write"].map((scope) => <label key={scope}><input type="checkbox" checked={productionKeyScopes.includes(scope)} onChange={(event) => setProductionKeyScopes((current) => event.target.checked ? [...current, scope] : current.filter((item) => item !== scope))}/>{scope}</label>)}</div><button className="dev-primary" type="submit" disabled={productionKeyBusy || productionKeyName.trim().length < 2 || !productionKeyScopes.length}>{productionKeyBusy ? "Creating…" : "Create production key"}<ArrowRight size={15}/></button></form>{productionKeyError && <p className="dev-inline-error">{productionKeyError}</p>}{productionKeyToken && <div className="dev-key-reveal"><div><span><ShieldCheck size={15}/> Copy your production key now</span><code>{productionKeyToken}</code><small>This full key will not be displayed again.</small></div><button className="dev-secondary" onClick={() => copyText(productionKeyToken)}><Copy size={14}/> Copy key</button></div>}</article><article className="dev-doc-card"><div className="dev-step-head"><span>02</span><div><h2>Active production keys</h2><p>Revoke a key immediately if it is exposed or no longer needed.</p></div></div>{productionKeys.length ? <div className="dev-production-key-list">{productionKeys.map((item) => <article key={item.id}><div><strong>{item.name}</strong><code>{item.prefix}…</code><small>{(item.scopes || []).join(" · ")}</small><small>Created {new Date(item.createdAt).toLocaleDateString()}</small></div><button className="dev-secondary" type="button" onClick={() => void revokeProductionKey(item.id)}>Revoke</button></article>)}</div> : <div className="dev-response-empty compact"><KeyRound size={22}/><strong>No production keys yet</strong><span>Create one above when you're ready to connect a trusted server.</span></div>}</article></div><aside className="dev-doc-aside"><div><LockKeyhole size={17}/><strong>Keep keys server-side</strong><p>Never expose production API keys in browser JavaScript, public Git repositories or client-side applications.</p></div><div><span className="dev-kicker">AUTHENTICATED AS</span><strong>{user?.name || user?.email || "ArcDraw user"}</strong><p>Workspace permissions determine which keys and scopes you can create.</p></div></aside></div></section>}

        {section === "changelog" && <section className="dev-doc-page"><div className="dev-page-heading"><span className="dev-kicker">CHANGELOG</span><h1>Platform updates.</h1><p>Track API and SDK changes as the developer platform evolves.</p></div><ol className="dev-timeline">{changes.map((item) => <li key={item.title}><i/><div><span className="dev-chip">{item.tag}</span><h2>{item.title}</h2><p>{item.text}</p><small>{item.state}</small></div></li>)}</ol></section>}
        <footer className="dev-footer"><span>ArcDraw Developer Center</span><span>Build responsibly · Keep API keys private</span><a href="https://github.com/ayushdevvv/arcdraw" target="_blank" rel="noreferrer">Source <ExternalLink size={13}/></a></footer>
      </div>
    </section>
  </main>;
}
