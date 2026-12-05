import { useEffect, useState } from "react";
import { ChevronRight, ExternalLink, Menu, ShieldCheck, X } from "lucide-react";
import ArcMark from "../components/ArcMark.jsx";
import HomeIcon from "../components/HomeIcon.jsx";
import ThemeToggle from "../components/ThemeToggle.jsx";
import { ICONS, DevLink, Pager } from "./developer/ui.jsx";
import { NAV, resolvePage } from "./developer/data.js";
import { useSandbox } from "./developer/useSandbox.js";
import OverviewPage from "./developer/OverviewPage.jsx";
import QuickstartPage from "./developer/QuickstartPage.jsx";
import AuthenticationPage from "./developer/AuthenticationPage.jsx";
import ApiReferencePage from "./developer/ApiReferencePage.jsx";
import PlaygroundPage from "./developer/PlaygroundPage.jsx";
import { SdkHub, SdkJavascript, SdkPython, SdkReact } from "./developer/SdkPages.jsx";
import IntegrationsPage from "./developer/IntegrationsPage.jsx";
import ChangelogPage from "./developer/ChangelogPage.jsx";
import KeysPage from "./developer/KeysPage.jsx";
import "./developer/developer.css";

export default function DeveloperPortal({ route = "/developer", navigate, onBack, onSignIn, user, isAuthenticated = false }) {
  const sandbox = useSandbox();
  const [menuOpen, setMenuOpen] = useState(false);
  const page = resolvePage(route);
  const go = (path) => { setMenuOpen(false); navigate(path); };

  useEffect(() => { setMenuOpen(false); window.scrollTo?.({ top: 0 }); }, [page.id]);
  useEffect(() => { document.title = page.id === "overview" ? "Developers · ArcDraw" : `${page.label} · ArcDraw Developers`; return () => { document.title = "Arcdraw"; }; }, [page]);

  let body;
  switch (page.id) {
    case "quickstart": body = <QuickstartPage navigate={go} sandbox={sandbox} onSignIn={onSignIn}/>; break;
    case "authentication": body = <AuthenticationPage navigate={go}/>; break;
    case "api": body = <ApiReferencePage navigate={go}/>; break;
    case "playground": body = <PlaygroundPage navigate={go} sandbox={sandbox}/>; break;
    case "sdks": body = <SdkHub navigate={go}/>; break;
    case "sdk-javascript": body = <SdkJavascript/>; break;
    case "sdk-react": body = <SdkReact/>; break;
    case "sdk-python": body = <SdkPython/>; break;
    case "integrations": body = <IntegrationsPage/>; break;
    case "changelog": body = <ChangelogPage/>; break;
    case "keys": body = isAuthenticated ? <KeysPage user={user}/> : <OverviewPage navigate={go}/>; break;
    default: body = <OverviewPage navigate={go}/>;
  }

  const inSdks = page.id.startsWith("sdk");
  const crumbs = [{ label: "Developers", path: "/developer" }, ...(page.id === "overview" ? [] : inSdks && page.id !== "sdks" ? [{ label: "SDKs", path: "/developer/sdks" }, { label: page.label }] : [{ label: page.label }])];

  return <div className={`dev-portal${menuOpen ? " menu-open" : ""}`}>
    <aside className="dv-side" aria-label="Developer navigation">
      <div className="dv-side-top">
        <a className="dv-brand" href="/" onClick={(event) => { event.preventDefault(); onBack?.(); }}><ArcMark/><span>arcdraw</span><em>Developers</em></a>
        <button type="button" className="dv-menu-close" onClick={() => setMenuOpen(false)} aria-label="Close menu"><X size={18}/></button>
      </div>
      <nav className="dv-nav">
        {NAV.map((group) => {
          const items = group.items.filter((item) => !item.authenticated || isAuthenticated);
          if (!items.length) return null;
          return <div className="dv-nav-group" key={group.group}>
            <span className="dv-nav-label">{group.group}</span>
            {items.map((item) => {
              const Icon = ICONS[item.icon];
              const active = page.id === item.id;
              const expanded = item.children && (active || inSdks);
              return <div key={item.id}>
                <DevLink to={item.path} navigate={go} className={`dv-nav-item${active ? " active" : ""}`} aria-current={active ? "page" : undefined}><Icon size={16}/><span>{item.label}</span></DevLink>
                {expanded && <div className="dv-nav-sub">{item.children.map((child) => <DevLink key={child.id} to={child.path} navigate={go} className={page.id === child.id ? "active" : ""} aria-current={page.id === child.id ? "page" : undefined}>{child.label}</DevLink>)}</div>}
              </div>;
            })}
          </div>;
        })}
      </nav>
      <div className="dv-side-foot">
        <div className="dv-safe"><ShieldCheck size={15}/><span>Sandbox keys are isolated from real workspaces.</span></div>
        <button type="button" className="dv-home" onClick={onBack}><HomeIcon size={16}/> Back to ArcDraw</button>
      </div>
    </aside>
    {menuOpen && <button type="button" className="dv-scrim" aria-label="Close menu" onClick={() => setMenuOpen(false)}/>}
    <div className="dv-main">
      <div className="dv-top">
        <button type="button" className="dv-menu" onClick={() => setMenuOpen(true)} aria-label="Open menu"><Menu size={18}/></button>
        <button type="button" className="dv-top-home" onClick={onBack} aria-label="ArcDraw home" title="ArcDraw home"><HomeIcon size={17}/></button>
        <nav className="dv-crumbs" aria-label="Breadcrumb">{crumbs.map((crumb, i) => <span key={crumb.label}>{i > 0 && <ChevronRight size={13}/>}{crumb.path && i < crumbs.length - 1 ? <DevLink to={crumb.path} navigate={go}>{crumb.label}</DevLink> : <strong>{crumb.label}</strong>}</span>)}</nav>
        <div className="dv-top-actions"><span className="dv-live"><i/>Public docs</span><ThemeToggle compact/>{isAuthenticated ? <DevLink to="/developer/keys" navigate={go} className="dv-btn small">Production keys</DevLink> : <button type="button" className="dv-btn small" onClick={onSignIn}>Sign in for keys</button>}</div>
      </div>
      <main className="dv-page" key={page.id}>
        {body}
        <div className="dv-body dv-foot-wrap"><Pager pageId={page.id} navigate={go} authenticated={isAuthenticated}/></div>
        <footer className="dv-footer"><span>ArcDraw Developers</span><span>Build responsibly · keep API keys private</span><a href="https://github.com/ayushdevvv/arcdraw" target="_blank" rel="noreferrer">Source <ExternalLink size={12}/></a></footer>
      </main>
    </div>
  </div>;
}
