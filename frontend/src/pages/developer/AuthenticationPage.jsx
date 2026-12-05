import { TriangleAlert } from "lucide-react";
import { API_BASE, ERRORS, SCOPES } from "./data.js";
import { Callout, CodeBlock, DevLink, PageHead, Section } from "./ui.jsx";

export default function AuthenticationPage({ navigate }) {
  return <>
    <PageHead kicker="Authentication" title="Keys, scopes and safe defaults." lead="Every request carries a Bearer API key. Sandbox keys unlock demo data; production keys unlock your workspace, limited to the scopes you grant."/>
    <div className="dv-body">
      <Section kicker="Send a key" title="Authorization header">
        <CodeBlock lang="bash" title="Request" code={`curl ${API_BASE}/me \\\n  -H "Authorization: Bearer arc_live_YOUR_PRODUCTION_KEY"`}/>
      </Section>
      <Section kicker="Key types" title="Sandbox and production">
        <div className="dv-compare">
          <article><span className="dv-pill">arc_test_</span><h3>Sandbox key</h3><ul><li>Created with no account from the Quickstart</li><li>Only reaches <code>/sandbox</code> endpoints</li><li>Expires after 24 hours, 1,000 requests</li><li>Cannot read or write real workspace data</li></ul><DevLink to="/developer/quickstart" navigate={navigate} className="dv-link">Create a sandbox key</DevLink></article>
          <article><span className="dv-pill live">Production</span><h3>Workspace key</h3><ul><li>Created while signed in, scoped to your workspace</li><li>Carries only the permissions you tick</li><li>Shown once, revocable at any time</li><li>Guest members are limited to read scopes</li></ul><DevLink to="/developer/keys" navigate={navigate} className="dv-link">Manage production keys</DevLink></article>
        </div>
      </Section>
      <Section kicker="Permissions" title="Scopes" lead="Grant the smallest set that makes your integration work. A call without the required scope returns API_SCOPE_REQUIRED.">
        <div className="dv-table"><div className="dv-tr head"><span>Scope</span><span>Allows</span></div>{SCOPES.map(([scope, text]) => <div className="dv-tr" key={scope}><code>{scope}</code><span>{text}</span></div>)}</div>
      </Section>
      <Section kicker="Failure modes" title="Errors and rate limits" lead="Failures return a non-2xx status and a consistent envelope. Each key may send 120 requests per minute.">
        <CodeBlock lang="json" title="Error response" code={`{\n  "success": false,\n  "error": {\n    "code": "API_SCOPE_REQUIRED",\n    "message": "API key needs the tasks:write scope."\n  }\n}`}/>
        <div className="dv-table spaced"><div className="dv-tr head three"><span>Status</span><span>Code</span><span>Meaning</span></div>{ERRORS.map(([status, code, text]) => <div className="dv-tr three" key={code}><b>{status}</b><code>{code}</code><span>{text}</span></div>)}</div>
      </Section>
      <Callout icon={<TriangleAlert size={17}/>} title="Keep production keys on a server" tone="warn">Never ship a live key in browser JavaScript, desktop or mobile binaries, browser extensions or public repositories. Proxy through your own backend.</Callout>
    </div>
  </>;
}
