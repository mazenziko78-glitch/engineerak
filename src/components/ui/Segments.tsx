/** Progress as a row of segments: done = ink/paper, current = orange, upcoming = faint. 1-based `current`. */
export function Segments({ total, current, label }: { total: number; current: number; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={1} aria-valuemax={total} aria-valuenow={current} className="flex gap-1">
      {Array.from({ length: total }, (_, i) => {
        const n = i + 1;
        const tone = n < current ? "bg-fg" : n === current ? "bg-orange" : "bg-faint";
        return <span key={n} className={`h-2 flex-1 ${tone}`} />;
      })}
    </div>
  );
}
