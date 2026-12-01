/** Small inline line icons (square caps to match the drafting look). Decorative: always aria-hidden. */
const paths = {
  home: "M3 11 12 3l9 8M5 10v11h14V10",
  drawings: "M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM12 12l8-4.5M12 12v9M12 12 4 7.5",
  sheets: "M6 3h9l3 3v15H6zM9 11h6M9 15h6",
  lessons: "M3 5h18v14H3zM10 9l5 3-5 3z",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6",
  sun: "M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2",
  moon: "M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z",
} as const;
export type IconName = keyof typeof paths;

export function Icon({ name, className = "h-6 w-6" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" focusable="false">
      <path d={paths[name]} />
    </svg>
  );
}
