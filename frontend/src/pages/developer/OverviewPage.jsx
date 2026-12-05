import { ArrowRight, Braces, Code2, KeyRound, LockKeyhole, Play, Plug, Zap } from "lucide-react";
import { API_BASE, ENDPOINT_COUNT, SCOPES } from "./data.js";
import { CodeTabs, DevLink, PageHead, Section } from "./ui.jsx";

const HERO_TABS = [
  { label: "JavaScript", lang: "js", code: `import { ArcDraw } from "@arcdraw/sdk";\n\nconst arc = new ArcDraw({\n  apiKey: process.env.ARCDRAW_API_KEY\n});\n\nconst { projects } = await arc.projects.list();\nconsole.log(projects);` },
  { label: "Python", lang: "python", code: `import os\nfrom arcdraw import ArcDraw\n\narc = ArcDraw(api_key=os.environ["ARCDRAW_API_KEY"])\n\nprojects = arc.list_projects()\nprint(projects)` },
  { label: "cURL", lang: "bash", code: `curl ${API_BASE}/projects \\\n  -H "Authorization: Bearer $ARCDRAW_API_KEY"` }
];

const CARDS = [
  { to: "/developer/quickstart", icon: Zap, title: "Quickstart", text: "Mint a temporary key and send your first request in about a minute." },
  { to: "/developer/authentication", icon: LockKeyhole, title: "Authentication", text: "Bearer keys, the scopes they carry and how to keep them safe." },
  { to: "/developer/api", icon: Braces, title: "API reference", text: `All ${ENDPOINT_COUNT} endpoints with scopes, request bodies and responses.` },
  { to: "/developer/sdks", icon: Code2, title: "SDKs", text: "Typed clients for JavaScript, React and Python." },
  { to: "/developer/playground", icon: Play, title: "Playground", text: "Run live requests against isolated sandbox data." },
  { to: "/developer/integrations", icon: Plug, title: "Integrations", text: "Send Figma selections and GitHub repositories into projects." }
];

export default function OverviewPage({ navigate }) {
  return <>
    <PageHead kicker="Developer platform · API v1" title="Build on a workspace that works together." lead="Projects, tasks, teams, documents and conversations as a clean REST API. Read the docs and try every sandbox endpoint without creating an account."
      aside={<CodeTabs tabs={HERO_TABS}/>}>
      <div className="dv-actions"><DevLink to="/developer/quickstart" navigate={navigate} className="dv-btn primary">Get started <ArrowRight size={15}/></DevLink><DevLink to="/developer/api" navigate={navigate} className="dv-btn">API reference</DevLink></div>
      <ul className="dv-badges"><li><i/>No login for sandbox</li><li>REST · JSON</li><li>JS · React · Python</li></ul>
    </PageHead>
    <div className="dv-stats">
      <div><strong>{ENDPOINT_COUNT}</strong><span>Endpoints</span></div>
      <div><strong>{SCOPES.length}</strong><span>Permission scopes</span></div>
      <div><strong>3</strong><span>Official SDKs</span></div>
      <div><strong>120<small>/min</small></strong><span>Rate limit per key</span></div>
    </div>
    <div className="dv-body">
      <Section kicker="Explore" title="Everything you need to integrate.">
        <div className="dv-cards">{CARDS.map(({ to, icon: Icon, title, text }) => <DevLink key={to} to={to} navigate={navigate} className="dv-card"><span className="dv-card-icon"><Icon size={19}/></span><strong>{title}</strong><p>{text}</p><span className="dv-card-go">Open <ArrowRight size={13}/></span></DevLink>)}</div>
      </Section>
      <Section kicker="How it works" title="From zero to a live request in three steps.">
        <ol className="dv-steps-row">
          <li><span>01</span><strong>Get a key</strong><p>Generate a 24 hour sandbox key with no account, or create a scoped production key once signed in.</p></li>
          <li><span>02</span><strong>Call the API</strong><p>Send a Bearer token to <code>/api/v1/developer/v1</code> from cURL, fetch, an SDK or the playground.</p></li>
          <li><span>03</span><strong>Ship it</strong><p>Move to a production key, keep it on your server and grant only the scopes you need.</p></li>
        </ol>
      </Section>
      <section className="dv-cta"><div><span className="dv-kicker">Try before you sign up</span><h2>Get a sandbox API key.</h2><p>Temporary, isolated demo data. No login, no workspace access, no credit card.</p></div><DevLink to="/developer/quickstart" navigate={navigate} className="dv-btn primary"><KeyRound size={15}/> Generate test key</DevLink></section>
    </div>
  </>;
}
