import type { Metadata } from "next";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Segments } from "@/components/ui/Segments";

export const metadata: Metadata = { title: "Brand kit", robots: { index: false } };

// Class names are written out in full so Tailwind can see them.
const swatches = [
  { name: "--orange", use: "Active step, primary buttons, AK", cls: "bg-orange" },
  { name: "--ink", use: "Text and lines on light", cls: "bg-ink" },
  { name: "--night", use: "Dark backgrounds", cls: "bg-night" },
  { name: "--paper", use: "Light background", cls: "bg-paper" },
  { name: "--graphite", use: "Secondary text on light", cls: "bg-graphite" },
  { name: "--mist", use: "Secondary text on dark", cls: "bg-mist" },
  { name: "--blueprint", use: "Links, lesson accents", cls: "bg-blueprint" },
];
const scale = [
  ["display", "text-display", "56"], ["h1", "text-h1", "40"], ["h2", "text-h2", "28"],
  ["h3", "text-h3", "20"], ["body", "text-body", "16"], ["small", "text-small", "14"],
] as const;

/** Internal style guide for checking tokens. English only on purpose; remove or keep unlinked. */
export default function BrandPage() {
  return (
    <div className="mx-auto max-w-page space-y-12 px-4 py-10">
      <h1 className="border-b-2 border-fg pb-3 text-h1">Brand kit</h1>

      <section className="space-y-4">
        <h2 className="text-h3">Logo</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="flex justify-center border-2 border-ink bg-paper p-8"><Logo theme="light" /></div>
          <div className="flex justify-center border-2 border-ink bg-night p-8"><Logo theme="dark" /></div>
          <div className="flex items-center justify-center gap-6 border-2 border-dashed border-muted p-8">
            <Logo variant="mark" size="lg" /><Logo variant="mark" size="sm" />
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-h3">Colours</h2>
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {swatches.map((s) => (
            <li key={s.name} className="border-2 border-fg">
              <div className={`h-16 ${s.cls}`} />
              <div className="p-3 text-small"><b>{s.name}</b><br />{s.use}</div>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-h3">Type scale</h2>
        {scale.map(([n, cls, px]) => (
          <p key={n} className={`${cls} font-semibold`}>{n} {px}px. Two views. One drawing.</p>
        ))}
        <p lang="ar" dir="rtl" className="text-h2">المساقط الثلاثة. الإسقاط العمودي.</p>
      </section>

      <section className="space-y-4">
        <h2 className="text-h3">Line language</h2>
        <div className="space-y-4 border-2 border-fg p-5">
          <div className="flex items-center gap-4"><span className="w-40 text-small">Thick solid</span><hr className="flex-1 border-t-4 border-fg" /></div>
          <div className="flex items-center gap-4"><span className="w-40 text-small">Dashed</span><hr className="flex-1 border-t-2 border-dashed border-fg" /></div>
          <div className="flex items-center gap-4"><span className="w-40 text-small">Thin grey</span><hr className="flex-1 border-t border-line" /></div>
          <div className="flex items-center gap-4"><span className="w-40 text-small">Active step</span><hr className="flex-1 border-t-4 border-orange" /></div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-h3">Chips, segments, buttons</h2>
        <div className="flex flex-wrap gap-3"><Chip>Step 2 of 6</Chip><Chip variant="solid">New step unlocked</Chip></div>
        <Segments total={6} current={2} label="Step 2 of 6" />
        <div className="flex flex-wrap gap-3"><Button>Start free</Button><Button variant="secondary">Request your drawing</Button></div>
        <p>A <a href="#" className="text-link underline underline-offset-4">blueprint link</a> in body text.</p>
      </section>
    </div>
  );
}
