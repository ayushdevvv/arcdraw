import { useState } from "react";
import { ArrowRight, Copy, LockKeyhole, Play, ShieldCheck } from "lucide-react";
import { API_BASE } from "./data.js";
import { CodeTabs, DevLink, PageHead, copyText } from "./ui.jsx";

export default function QuickstartPage({ navigate, sandbox, onSignIn }) {
  const [name, setName] = useState("Browser quickstart");
  const { keyData, busy, generate } = sandbox;
  const token = keyData?.token || "arc_test_YOUR_SANDBOX_KEY";
  const tabs = [
    { label: "cURL", lang: "bash", code: `curl ${API_BASE}/sandbox \\\n  -H "Authorization: Bearer ${token}"` },
    { label: "JavaScript", lang: "js", code: `const response = await fetch("${API_BASE}/sandbox", {\n  headers: { Authorization: "Bearer ${token}" }\n});\nconst { data } = await response.json();\nconsole.log(data);` },
    { label: "Python", lang: "python", code: `import json, urllib.request\n\nrequest = urllib.request.Request(\n    "${API_BASE}/sandbox",\n    headers={"Authorization": "Bearer ${token}"},\n)\nwith urllib.request.urlopen(request) as response:\n    print(json.load(response)["data"])` }
  ];
  return <>
    <PageHead kicker="Quickstart" title="Your first API request." lead="Create a temporary key, copy it, and call a sandbox endpoint. The whole flow takes about a minute and touches no real workspace data."/>
    <div className="dv-body dv-split">
      <div className="dv-main-col">
        <ol className="dv-timeline">
          <li><span className="dv-node">1</span><div className="dv-panel"><h2>Create a sandbox key</h2><p>No account needed. The key only reaches isolated demo data and expires in 24 hours.</p>
            <form className="dv-inline-form" onSubmit={(event) => { event.preventDefault(); void generate(name); }}><label>Key label<input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="Browser quickstart"/></label><button className="dv-btn primary" disabled={busy}>{busy ? "Generating…" : keyData ? "Generate new key" : "Generate sandbox key"}<ArrowRight size={15}/></button></form>
            {keyData?.token && <div className="dv-reveal"><div><span><ShieldCheck size={14}/> Your sandbox key</span><code>{keyData.token}</code><small>Expires {new Date(keyData.key.expiresAt).toLocaleString()}</small></div><button type="button" className="dv-btn" onClick={() => copyText(keyData.token)}><Copy size={14}/> Copy key</button></div>}
          </div></li>
          <li><span className="dv-node">2</span><div className="dv-panel"><h2>Make your first request</h2><p>Call the sandbox overview endpoint with the key as a Bearer token.</p><CodeTabs tabs={tabs} flush/></div></li>
          <li><span className="dv-node">3</span><div className="dv-panel"><h2>Explore in the playground</h2><p>Create projects and tasks and inspect live JSON responses without writing any code.</p><DevLink to="/developer/playground" navigate={navigate} className="dv-btn primary"><Play size={14}/> Open playground</DevLink></div></li>
        </ol>
      </div>
      <aside className="dv-rail">
        <div className="dv-rail-card"><span className="dv-kicker">Sandbox limits</span>
          <dl><div><dt>24 hours</dt><dd>Key lifetime</dd></div><div><dt>1,000</dt><dd>Requests per key</dd></div><div><dt>10</dt><dd>Demo projects</dd></div><div><dt>50</dt><dd>Demo tasks</dd></div></dl></div>
        <div className="dv-rail-card"><LockKeyhole size={17}/><strong>Production access</strong><p>Sign in to create workspace-scoped keys with explicit read and write permissions.</p><button type="button" onClick={onSignIn} className="dv-link">Sign in for production <ArrowRight size={13}/></button></div>
      </aside>
    </div>
  </>;
}
