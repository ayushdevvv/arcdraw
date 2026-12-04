# @arcdraw/react

React provider and hooks for the ArcDraw Developer SDK.

```bash
npm install @arcdraw/sdk @arcdraw/react
```

```jsx
import { ArcDrawProvider, useArcDrawProjects, useArcDrawTeams, useArcDrawChannels, useArcDrawActivity } from "@arcdraw/react";

function Projects() {
  const { projects, loading, error, createProject } = useArcDrawProjects();
  const { teams, createTeam } = useArcDrawTeams();
  const { channels } = useArcDrawChannels();
  const { activity } = useArcDrawActivity();
  if (loading) return "Loading…";
  if (error) return "Could not load projects";
  return <>
    <button onClick={() => createTeam({ name: "Platform" })}>Create team</button>
    <small>{teams.length} teams · {channels.length} channels · {activity.length} recent events</small>
    <button onClick={() => createProject({ name: "Website redesign" })}>New project</button>
    {projects.map((project) => <div key={project.id}>{project.name}</div>)}
  </>;
}

export function App({ trustedServerIssuedToken }) {
  return <ArcDrawProvider apiKey={trustedServerIssuedToken}><Projects /></ArcDrawProvider>;
}
```

**Security:** this SDK uses workspace API keys. Never expose a workspace key in a public browser bundle or ship it in an Electron/mobile app. For public client-side applications, call your own backend-for-frontend (BFF), which stores the ArcDraw key server-side and proxies only the allowed operations. A key passed as a React prop is still visible to every user and is not a secure pattern. This package is intended for private internal tools or React applications backed by a trusted server proxy.
