import { useMemo, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import { API_BASE, API_GROUPS, ENDPOINT_COUNT, ERRORS } from "./data.js";
import { CodeBlock, CodeTabs, DevLink, Method, PageHead, copyText } from "./ui.jsx";

const filled = (path) => path.replace(/:(\w+)/g, (_, name) => name.replace(/Id$/, "").replace(/([A-Z])/g, "_$1").toUpperCase() + "_ID");

function snippets(endpoint) {
  const url = `${API_BASE}${filled(endpoint.path)}`;
  const body = endpoint.body ? JSON.stringify(endpoint.body, null, 2) : null;
  const curl = [`curl -X ${endpoint.method} ${url}`, `  -H "Authorization: Bearer $ARCDRAW_API_KEY"`, ...(body ? [`  -H "Content-Type: application/json"`, `  -d '${body.replace(/\n\s*/g, " ")}'`] : [])].join(" \\\n");
  const tabs = [{ label: "cURL", lang: "bash", code: curl }];
  if (endpoint.js) {
    tabs.push({ label: "JavaScript", lang: "js", code: `import { ArcDraw } from "@arcdraw/sdk";\n\nconst arc = new ArcDraw({ apiKey: process.env.ARCDRAW_API_KEY });\nconst result = await ${endpoint.js};` });
    tabs.push({ label: "Python", lang: "python", code: `import os\nfrom arcdraw import ArcDraw\n\narc = ArcDraw(api_key=os.environ["ARCDRAW_API_KEY"])\nresult = ${endpoint.py}` });
  }
  return tabs;
}

function Endpoint({ endpoint, open, onToggle }) {
  const tabs = useMemo(() => snippets(endpoint), [endpoint]);
  return <article className={`dv-endpoint${open ? " open" : ""}`}>
    <button type="button" className="dv-endpoint-row" onClick={onToggle} aria-expanded={open}>
      <Method value={endpoint.method}/><code>{endpoint.path}</code><span className="dv-endpoint-sum">{endpoint.summary}</span><span className="dv-scope">{endpoint.scope}</span><ChevronDown size={16} className="dv-chev"/>
    </button>
    {open && <div className="dv-endpoint-body">
      <p>{endpoint.summary}</p>
      <div className="dv-endpoint-meta"><span>Required scope</span><code>{endpoint.scope}</code><button type="button" onClick={() => copyText(`${API_BASE}${endpoint.path}`, "Endpoint URL copied.")} className="dv-link">Copy URL</button></div>
      {endpoint.body && <div className="dv-endpoint-block"><span className="dv-label">Request body</span><CodeBlock lang="json" title="application/json" code={JSON.stringify(endpoint.body, null, 2)}/></div>}
      <div className="dv-endpoint-block"><span className="dv-label">Example request</span><CodeTabs tabs={tabs}/></div>
      <div className="dv-endpoint-block"><span className="dv-label">Response</span><CodeBlock lang="json" title="200 OK" code={endpoint.res}/></div>
    </div>}
  </article>;
}

export default function ApiReferencePage({ navigate }) {
  const [query, setQuery] = useState("");
  const [openKey, setOpenKey] = useState("");
  const q = query.trim().toLowerCase();
  const groups = API_GROUPS.map((group) => ({ ...group, endpoints: group.endpoints.filter((e) => !q || `${e.method} ${e.path} ${e.scope} ${e.summary}`.toLowerCase().includes(q)) })).filter((group) => group.endpoints.length);
  return <>
    <PageHead kicker="API reference · v1" title="Predictable APIs for connected work." lead={`JSON over HTTPS with Bearer authentication. ${ENDPOINT_COUNT} endpoints across ${API_GROUPS.length} resources.`}>
      <div className="dv-base"><span>Base URL</span><code>{API_BASE}</code><button type="button" onClick={() => copyText(API_BASE, "Base URL copied.")} className="dv-link">Copy</button></div>
    </PageHead>
    <div className="dv-body dv-split wide">
      <div className="dv-main-col">
        <div className="dv-conventions">
          <article><strong>Authentication</strong><p>Send <code>Authorization: Bearer KEY</code>. <DevLink to="/developer/authentication" navigate={navigate} className="dv-link inline">Learn about scopes</DevLink></p></article>
          <article><strong>Envelope</strong><p>Success returns <code>{"{ success: true, data }"}</code>. SDKs hand you <code>data</code> directly.</p></article>
          <article><strong>Limits</strong><p>120 requests per minute per key. Exceeding it returns <code>{ERRORS[ERRORS.length - 1][1]}</code>.</p></article>
        </div>
        <label className="dv-search"><Search size={16}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter by path, scope or description" aria-label="Filter endpoints"/>{query && <button type="button" onClick={() => setQuery("")}>Clear</button>}</label>
        {groups.length === 0 && <div className="dv-empty"><strong>No endpoints match “{query}”.</strong><span>Try a resource name such as projects, tasks or channels.</span></div>}
        {groups.map((group) => <section key={group.id} id={`api-${group.id}`} className="dv-group">
          <div className="dv-group-head"><h2>{group.title}</h2><p>{group.blurb}</p></div>
          <div className="dv-endpoints">{group.endpoints.map((endpoint) => { const key = `${endpoint.method} ${endpoint.path}`; return <Endpoint key={key} endpoint={endpoint} open={openKey === key} onToggle={() => setOpenKey(openKey === key ? "" : key)}/>; })}</div>
        </section>)}
      </div>
      <aside className="dv-rail toc"><span className="dv-kicker">On this page</span>{API_GROUPS.map((group) => <a key={group.id} href={`#api-${group.id}`} onClick={(event) => { event.preventDefault(); document.getElementById(`api-${group.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>{group.title}<small>{group.endpoints.length}</small></a>)}</aside>
    </div>
  </>;
}
