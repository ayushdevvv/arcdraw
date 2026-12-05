import { useState } from "react";
import { Activity, ArrowLeft, ArrowRight, Braces, Check, Code2, Copy, KeyRound, Layers3, LockKeyhole, Play, Plug, Zap } from "lucide-react";
import { toast } from "../../components/toast/toastStore.js";
import { FLAT_NAV } from "./data.js";

export const ICONS = { layers: Layers3, zap: Zap, lock: LockKeyhole, braces: Braces, play: Play, code: Code2, plug: Plug, activity: Activity, key: KeyRound };

export async function copyText(value, message = "Copied to clipboard.") {
  try { await navigator.clipboard.writeText(value); toast.success(message); return true; }
  catch { toast.error("Clipboard access is unavailable in this browser."); return false; }
}

const KEYWORDS = new Set(["import", "from", "const", "let", "var", "await", "async", "new", "return", "export", "function", "def", "class", "if", "else", "for", "in", "as", "try", "except", "with", "True", "False", "None", "null", "undefined", "true", "false", "curl"]);
const TOKEN = /((?<![:\w])\/\/[^\n]*|(?<![\w&$"\x27])#[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)|(\b\d+(?:\.\d+)?\b)|(\s-{1,2}[A-Za-z][\w-]*)|(\b[A-Za-z_$][\w$]*\b)/g;

export function highlight(code, lang = "js") {
  const out = [];
  let last = 0;
  let index = 0;
  for (const match of code.matchAll(TOKEN)) {
    if (match.index > last) out.push(code.slice(last, match.index));
    const [text, comment, string, number, flag, word] = match;
    let cls = "";
    if (comment) cls = (lang === "json" ? "" : "tk-c");
    else if (string) cls = lang === "json" && /^\s*:/.test(code.slice(match.index + text.length)) ? "tk-p" : "tk-s";
    else if (number) cls = "tk-n";
    else if (flag) cls = lang === "bash" ? "tk-f" : "";
    else if (word && KEYWORDS.has(word) && lang !== "json") cls = "tk-k";
    out.push(cls ? <span key={index++} className={cls}>{text}</span> : text);
    last = match.index + text.length;
  }
  if (last < code.length) out.push(code.slice(last));
  return out;
}

export function CodeBlock({ code, lang = "js", title, flush = false }) {
  const [done, setDone] = useState(false);
  const copy = async () => { if (await copyText(code)) { setDone(true); window.setTimeout(() => setDone(false), 1600); } };
  return <figure className={`dv-code${flush ? " flush" : ""}`}>
    <figcaption><span className="dv-code-dots"><i/><i/><i/></span><span className="dv-code-title">{title || lang}</span><button type="button" onClick={copy} aria-label="Copy code">{done ? <Check size={13}/> : <Copy size={13}/>}{done ? "Copied" : "Copy"}</button></figcaption>
    <pre><code>{highlight(code, lang)}</code></pre>
  </figure>;
}

export function CodeTabs({ tabs, flush = false }) {
  const [active, setActive] = useState(0);
  const tab = tabs[Math.min(active, tabs.length - 1)];
  const [done, setDone] = useState(false);
  const copy = async () => { if (await copyText(tab.code)) { setDone(true); window.setTimeout(() => setDone(false), 1600); } };
  return <figure className={`dv-code${flush ? " flush" : ""}`}>
    <figcaption><div className="dv-tabs" role="tablist">{tabs.map((item, i) => <button key={item.label} type="button" role="tab" aria-selected={i === active} className={i === active ? "on" : ""} onClick={() => setActive(i)}>{item.label}</button>)}</div><button type="button" onClick={copy} aria-label="Copy code">{done ? <Check size={13}/> : <Copy size={13}/>}{done ? "Copied" : "Copy"}</button></figcaption>
    <pre><code>{highlight(tab.code, tab.lang)}</code></pre>
  </figure>;
}

export function Method({ value }) {
  return <span className={`dv-method ${value.toLowerCase()}`}>{value}</span>;
}

export function PageHead({ kicker, title, lead, children, aside }) {
  return <header className="dv-head">
    <div className="dv-head-inner">
      <div className="dv-head-copy">
        <span className="dv-kicker">{kicker}</span>
        <h1>{title}</h1>
        {lead && <p>{lead}</p>}
        {children}
      </div>
      {aside && <div className="dv-head-aside">{aside}</div>}
    </div>
  </header>;
}

export function Section({ id, kicker, title, lead, children }) {
  return <section className="dv-section" id={id}>
    {(kicker || title) && <div className="dv-section-head">{kicker && <span className="dv-kicker">{kicker}</span>}{title && <h2>{title}</h2>}{lead && <p>{lead}</p>}</div>}
    {children}
  </section>;
}

export function Callout({ icon, title, children, tone = "default" }) {
  return <aside className={`dv-callout ${tone}`}>{icon}<div>{title && <strong>{title}</strong>}<p>{children}</p></div></aside>;
}

export function DevLink({ to, navigate, className = "", children, ...rest }) {
  return <a href={to} className={className} onClick={(event) => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return; event.preventDefault(); navigate(to); window.scrollTo?.({ top: 0 }); }} {...rest}>{children}</a>;
}

export function Pager({ pageId, navigate, authenticated }) {
  const list = FLAT_NAV.filter((item) => !item.authenticated || authenticated);
  const i = list.findIndex((item) => item.id === pageId);
  const prev = i > 0 ? list[i - 1] : null;
  const next = i >= 0 && i < list.length - 1 ? list[i + 1] : null;
  return <nav className="dv-pager" aria-label="Pagination">
    {prev ? <DevLink to={prev.path} navigate={navigate} className="prev"><span><ArrowLeft size={14}/> Previous</span><strong>{prev.label}</strong></DevLink> : <span/>}
    {next ? <DevLink to={next.path} navigate={navigate} className="next"><span>Next <ArrowRight size={14}/></span><strong>{next.label}</strong></DevLink> : <span/>}
  </nav>;
}
