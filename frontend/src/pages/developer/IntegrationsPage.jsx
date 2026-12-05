import { Frame, ShieldCheck } from "lucide-react";
import { GitHubIcon } from "../../components/BrandIcons.jsx";
import { API_BASE } from "./data.js";
import { Callout, CodeBlock, PageHead, Section } from "./ui.jsx";

export default function IntegrationsPage() {
  return <>
    <PageHead kicker="Integrations" title="Bring design and code context into projects." lead="Link the tools your team already uses. Integrations attach lightweight, linked resources to ArcDraw projects without cloning your files."/>
    <div className="dv-body">
      <Section kicker="Design" title="ArcDraw for Figma">
        <div className="dv-feature"><span className="dv-card-icon"><Frame size={19}/></span><div><p>The plugin sends explicitly selected layers to a project as a linked design resource. It stores node ids, labels, types, dimensions and bounded SVG previews.</p>
          <ul className="dv-list"><li>Does not clone a whole Figma file</li><li>Does not sync comments</li><li>Does not convert layers to editable canvas shapes</li></ul></div></div>
        <ol className="dv-ordered">
          <li>In Figma, choose Plugins → Development → Import plugin from manifest and select <code>integrations/figma</code>.</li>
          <li>Create a production key with the <code>resources:write</code> scope.</li>
          <li>Select layers, paste the key into the plugin, optionally add a project id, and send.</li>
        </ol>
        <CodeBlock lang="bash" title="What the plugin calls" code={`curl -X POST ${API_BASE}/figma/import \\\n  -H "Authorization: Bearer $ARCDRAW_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{ "fileKey": "FIGMA_FILE_KEY", "fileName": "Product exploration", "selectedNodes": [{ "id": "12:34", "name": "Hero", "type": "FRAME" }] }'`}/>
        <Callout icon={<ShieldCheck size={17}/>} title="Use a dedicated key">The plugin stores the key in Figma's local client storage. Use a least-privilege key and revoke it when no longer needed.</Callout>
      </Section>
      <Section kicker="Code" title="GitHub repositories">
        <div className="dv-feature"><span className="dv-card-icon"><GitHubIcon size={19}/></span><div><p>Attach a public repository to a project so the team keeps code context next to tasks and documents. Linking stores public repository metadata only.</p>
          <ul className="dv-list"><li>Private repositories are not accessible</li><li>Pull request and commit sync are not included yet</li></ul></div></div>
        <CodeBlock lang="js" title="Link a repository" code={`await arc.resources.linkGithubRepository({\n  url: "https://github.com/acme/product",\n  projectId: "PROJECT_ID"\n});`}/>
      </Section>
    </div>
  </>;
}
