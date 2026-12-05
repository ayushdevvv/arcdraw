// Circular loader used while the Projects space opens. Replaces the thin linear bar.
export default function Spinner({ size = 36, label = "", className = "" }) {
  return (
    <span className={`arc-spinner ${className}`} role="status" aria-live="polite" style={{ "--spinner-size": `${size}px` }}>
      <span className="arc-spinner-ring" aria-hidden="true" />
      {label ? <span className="arc-spinner-label">{label}</span> : <span className="visually-hidden">Loading</span>}
    </span>
  );
}

// Full-height centered loader for route level placeholders.
export function PageLoader({ label = "Opening your projects…" }) {
  return (
    <main className="arc-page-loader">
      <Spinner size={40} label={label} />
    </main>
  );
}
