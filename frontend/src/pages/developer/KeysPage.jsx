import { useEffect, useState } from "react";
import { ArrowRight, Copy, KeyRound, LockKeyhole, ShieldCheck } from "lucide-react";
import { apiRequest } from "../../services/apiClient.js";
import { toast } from "../../components/toast/toastStore.js";
import { SCOPES } from "./data.js";
import { PageHead, copyText } from "./ui.jsx";

export default function KeysPage({ user }) {
  const [keys, setKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("ArcDraw integration");
  const [scopes, setScopes] = useState(["projects:read", "tasks:read"]);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest("/ecosystem/developer/keys")
      .then((result) => { if (active) setKeys(result.data.keys || []); })
      .catch((cause) => { if (active) setError(cause.message || "Could not load production API keys."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function create(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const result = await apiRequest("/ecosystem/developer/keys", { method: "POST", body: JSON.stringify({ name: name.trim() || "ArcDraw integration", scopes }) });
      setToken(result.data.token);
      setKeys((current) => [result.data.key, ...current]);
      setName("ArcDraw integration");
      toast.success("Production API key created. Copy it now; it will not be shown again.");
    } catch (cause) { setError(cause.message || "Could not create production API key."); }
    finally { setBusy(false); }
  }

  async function revoke(keyId) {
    if (!window.confirm("Revoke this production API key? Integrations using it will stop working.")) return;
    try {
      await apiRequest(`/ecosystem/developer/keys/${encodeURIComponent(keyId)}`, { method: "DELETE" });
      setKeys((current) => current.filter((item) => item.id !== keyId));
      toast.success("Production API key revoked.");
    } catch (cause) { setError(cause.message || "Could not revoke API key."); }
  }

  const toggle = (scope, on) => setScopes((current) => on ? [...current, scope] : current.filter((item) => item !== scope));

  return <>
    <PageHead kicker="Authenticated workspace access" title="Production API keys." lead="Create workspace-scoped keys for server-side integrations. Keys are shown once, limited to the scopes you choose, and revocable at any time."/>
    <div className="dv-body dv-split">
      <div className="dv-main-col">
        <ol className="dv-timeline">
          <li><span className="dv-node">1</span><div className="dv-panel"><h2>Create a production key</h2><p>Keys access the workspace tied to your signed-in account. Workspace guests cannot create keys.</p>
            <form className="dv-stack-form" onSubmit={create}>
              <label className="dv-field">Key name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} minLength={2}/></label>
              <fieldset className="dv-scopes"><legend>Permissions</legend>{SCOPES.map(([scope]) => <label key={scope}><input type="checkbox" checked={scopes.includes(scope)} onChange={(event) => toggle(scope, event.target.checked)}/><code>{scope}</code></label>)}</fieldset>
              <button className="dv-btn primary" type="submit" disabled={busy || name.trim().length < 2 || !scopes.length}>{busy ? "Creating…" : "Create production key"}<ArrowRight size={15}/></button>
            </form>
            {error && <p className="dv-error" role="alert">{error}</p>}
            {token && <div className="dv-reveal"><div><span><ShieldCheck size={14}/> Copy your production key now</span><code>{token}</code><small>This full key will not be displayed again.</small></div><button type="button" className="dv-btn" onClick={() => copyText(token)}><Copy size={14}/> Copy key</button></div>}
          </div></li>
          <li><span className="dv-node">2</span><div className="dv-panel"><h2>Active keys</h2><p>Revoke a key immediately if it is exposed or no longer needed.</p>
            {loading ? <div className="dv-empty small"><span>Loading keys…</span></div> : keys.length ? <ul className="dv-keys">{keys.map((item) => <li key={item.id}><div><strong>{item.name}</strong><code>{item.prefix}…</code><small>{(item.scopes || []).join(" · ")}</small><small>Created {new Date(item.createdAt).toLocaleDateString()}</small></div><button type="button" className="dv-btn" onClick={() => void revoke(item.id)}>Revoke</button></li>)}</ul> : <div className="dv-empty small"><KeyRound size={20}/><strong>No production keys yet</strong><span>Create one above when you're ready to connect a trusted server.</span></div>}
          </div></li>
        </ol>
      </div>
      <aside className="dv-rail">
        <div className="dv-rail-card"><LockKeyhole size={17}/><strong>Keep keys server-side</strong><p>Never expose a production key in browser JavaScript, public repositories or client apps.</p></div>
        <div className="dv-rail-card"><span className="dv-kicker">Signed in as</span><strong>{user?.name || user?.email || "ArcDraw user"}</strong><p>Your workspace role decides which scopes you can grant.</p></div>
      </aside>
    </div>
  </>;
}
