import { PageHead } from "./ui.jsx";

const ENTRIES = [
  { tag: "v1 · Preview", title: "Developer API and sandbox", text: "Temporary no-login sandbox keys, isolated project and task operations, the browser playground and scoped production keys.", items: ["Versioned REST API under /api/v1/developer/v1", "Scopes for projects, tasks, documents, teams, messages and resources", "120 requests per minute per key"] },
  { tag: "SDK preview", title: "JavaScript, React and Python packages", text: "Initial typed clients and React hooks. Source packages are included; registry publication is pending.", items: ["@arcdraw/sdk with TypeScript definitions", "@arcdraw/react provider and hooks", "arcdraw-workspace-sdk, standard library only"] },
  { tag: "Integrations", title: "Figma selection import and GitHub links", text: "Send selected Figma layers and public repository references into project resources.", items: ["Figma plugin source with bounded SVG previews", "Public GitHub repository linking"] }
];

export default function ChangelogPage() {
  return <>
    <PageHead kicker="Changelog" title="Platform updates." lead="API and SDK changes as the developer platform evolves."/>
    <div className="dv-body">
      <ol className="dv-log">{ENTRIES.map((entry) => <li key={entry.title}><span className="dv-node dot"/><div className="dv-panel"><span className="dv-pill">{entry.tag}</span><h2>{entry.title}</h2><p>{entry.text}</p><ul className="dv-list">{entry.items.map((item) => <li key={item}>{item}</li>)}</ul></div></li>)}</ol>
    </div>
  </>;
}
