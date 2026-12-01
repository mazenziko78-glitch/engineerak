/** Cube drawn in dashed construction lines: used for empty states, 404 and "coming soon". */
export function DashedCube({ className = "h-28 w-28" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={`text-muted ${className}`} aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray="6 5" strokeLinejoin="round">
        <polygon points="50,10 84.6,30 84.6,70 50,90 15.4,70 15.4,30" />
        <path d="M50 50 L50 90 M50 50 L84.6 30 M50 50 L15.4 30" />
      </g>
      <polygon points="50,10 84.6,30 50,50 15.4,30" fill="none" className="stroke-orange" strokeWidth="5" strokeLinejoin="round" />
    </svg>
  );
}
