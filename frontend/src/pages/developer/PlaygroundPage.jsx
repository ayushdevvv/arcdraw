import { useMemo, useState } from "react";
import { ArrowRight, Copy, Play, Terminal } from "lucide-react";
import { API_BASE } from "./data.js";
import { CodeBlock, DevLink, Method, PageHead, copyText, highlight } from "./ui.jsx";
import { toast } from "../../components/toast/toastStore.js";

export default function PlaygroundPage({ navigate, sandbox }) {
  const { keyData, request } = sandbox;
  const [selected, setSelected] = useState("overview");
  const [projectName, setProjectName] = useState("Product launch");
  const [taskTitle, setTaskTitle] = useState("Prepare launch assets");
  const [projectId, setProjectId] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(null);

  const calls = useMemo(() => [
    { id: "overview", method: "GET", path: "/sandbox", build: () => ({ path: "" }) },
    { id: "list-projects", method: "GET", path: "/sandbox/projects", build: () => ({ path: "/projects" }), after: (data) => { if (data?.projects?.[0]) setProjectId(data.projects[0].id); } },
    { id: "create-project", method: "POST", path: "/sandbox/projects", build: () => ({ path: "/projects", body: { name: projectName, description: "Created from the ArcDraw playground.", status: "active" } }), after: (data) => { if (data?.project) setProjectId(data.project.id); } },
    { id: "list-tasks", method: "GET", path: "/sandbox/tasks", build: () => ({ path: "/tasks" }) },
    { id: "create-task", method: "POST", path: "/sandbox/tasks", needsProject: true, build: () => ({ path: "/tasks", body: { projectId, title: taskTitle, status: "todo", priority: "medium" } }) }
  ], [projectName, taskTitle, projectId]);

  const call = calls.find((item) => item.id === selected);
  const preview = call.build();
  const previewCurl = `curl${call.method === "POST" ? " -X POST" : ""} ${API_BASE}${call.path} \\\n  -H "Authorization: Bearer ${keyData?.key?.prefix ? keyData.key.prefix + "…" : "arc_test_YOUR_KEY"}"${preview.body ? ` \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(preview.body)}'` : ""}`;
  const disabled = !keyData || busy || (call.needsProject && !projectId);

  async function run() {
    setBusy(true); setError(""); const started = performance.now();
    try {
      const response = await request(preview.path, preview.body ? { method: "POST", body: JSON.stringify(preview.body) } : {});
      setResult(response.data); call.after?.(response.data);
      if (call.method === "POST") toast.success("Sandbox record created.");
    } catch (cause) { setResult(null); setError(cause.message || "Sandbox request failed."); }
    finally { setElapsed(Math.round(performance.now() - started)); setBusy(false); }
  }

  const json = result ? JSON.stringify(result, null, 2) : "";
  const status = busy ? "Sending…" : error ? "Error" : result ? "Success" : "Ready";
  return <>
    <PageHead kicker="API playground" title="Make real requests. Safely." lead="The playground sends live requests with your temporary sandbox key. It only ever touches isolated demo data, never your ArcDraw workspace."/>
    <div className="dv-body">
      {!keyData && <div className="dv-notice"><div><strong>No sandbox key yet</strong><p>Generate one in the Quickstart to enable the requests below.</p></div><DevLink to="/developer/quickstart" navigate={navigate} className="dv-btn primary">Generate key <ArrowRight size={14}/></DevLink></div>}
      <div className="dv-play">
        <div className="dv-play-side">
          <div className="dv-play-auth"><span className="dv-kicker">Authentication</span><strong>{keyData?.key?.prefix ? `${keyData.key.prefix}…` : "No sandbox key"}</strong><small>{keyData ? `Expires ${new Date(keyData.key.expiresAt).toLocaleString()}` : "Required to send requests"}</small></div>
          <div className="dv-play-list" role="listbox" aria-label="Requests">{calls.map((item) => <button key={item.id} type="button" role="option" aria-selected={selected === item.id} className={selected === item.id ? "on" : ""} onClick={() => setSelected(item.id)}><Method value={item.method}/><code>{item.path}</code></button>)}</div>
        </div>
        <div className="dv-play-main">
          <div className="dv-play-request">
            <div className="dv-play-title"><Method value={call.method}/><code>{call.path}</code><button type="button" className="dv-btn primary" disabled={disabled} onClick={run}><Play size={14}/>{busy ? "Sending…" : "Send request"}</button></div>
            {selected === "create-project" && <label className="dv-field">Project name<input value={projectName} onChange={(event) => setProjectName(event.target.value)}/></label>}
            {selected === "create-task" && <><label className="dv-field">Task title<input value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)}/></label><label className="dv-field">Project id<input value={projectId} readOnly placeholder="Create or list a project first"/></label></>}
            <CodeBlock lang="bash" title="Request preview" code={previewCurl} flush/>
          </div>
          <div className="dv-play-response">
            <div className="dv-response-bar"><span className={`dv-state ${error ? "err" : result ? "ok" : ""}`}><i/>{status}</span>{elapsed !== null && !busy && <small>{elapsed} ms</small>}{json && <button type="button" onClick={() => copyText(json)} className="dv-link"><Copy size={13}/> Copy</button>}</div>
            {error ? <pre className="dv-response-pre error">{error}</pre> : result ? <pre className="dv-response-pre"><code>{highlight(json, "json")}</code></pre> : <div className="dv-response-empty"><Terminal size={24}/><strong>No request sent yet</strong><span>Pick a request, then choose Send request to see the live JSON response.</span></div>}
          </div>
        </div>
      </div>
    </div>
  </>;
}
