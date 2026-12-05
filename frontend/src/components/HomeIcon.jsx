// ArcDraw home icon: a clean house silhouette whose doorway is the brand arc.
export default function HomeIcon({ size = 18, strokeWidth = 1.7, className = "" }) {
  return (
    <svg className={"home-icon " + className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M3.5 10.6 12 3.5l8.5 7.1" />
      <path d="M5.5 9.2V19a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V9.2" />
      <path d="M9.2 20.5v-4.1a2.8 2.8 0 0 1 5.6 0v4.1" />
    </svg>
  );
}
