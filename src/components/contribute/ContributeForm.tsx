"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useI18n, type MessageKey } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { compressImage } from "@/lib/image";
import { normalizePhone } from "@/lib/phone";
import { uuid } from "@/lib/sheets";
import { getSupabase } from "@/lib/supabase";
import { universities } from "@/lib/universities";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { DashedCube } from "../ui/DashedCube";
import { Notice, SelectField, TextAreaField, TextField } from "../ui/Field";

interface Picked { id: string; blob: Blob; name: string; type: string; ext: string; size: number; url: string | null }
const MAX_FILES = 5;
const MAX_PDF = 10 * 1024 * 1024;
const fmtSize = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** Upload sheets (PDF) and drawings (images). No account needed. Only admins can see what is sent. */
export function ContributeForm() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [kind, setKind] = useState("sheet");
  const [f, setF] = useState({ title: "", name: "", email: "", phone: "", university: "", subject: "", note: "" });
  const [files, setFiles] = useState<Picked[]>([]);
  const [err, setErr] = useState<MessageKey | null>(null);
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState<{ n: number; total: number } | null>(null);
  const [done, setDone] = useState(false);
  const [trap, setTrap] = useState("");
  const opened = useRef(Date.now());
  const filesRef = useRef(files);
  filesRef.current = files;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  useEffect(() => () => filesRef.current.forEach((p) => p.url && URL.revokeObjectURL(p.url)), []);

  async function addFiles(list: FileList | File[]) {
    const room = MAX_FILES - filesRef.current.length;
    const picked = [...list].slice(0, room);
    if (!picked.length) return;
    setErr(null); setReading(true);
    for (const file of picked) {
      try {
        if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
          if (file.size > MAX_PDF) { setErr("ct.fileBig"); continue; }
          setFiles((p) => [...p, { id: uuid(), blob: file, name: file.name, type: "application/pdf", ext: "pdf", size: file.size, url: null }]);
        } else if (file.type.startsWith("image/")) {
          const c = await compressImage(file, { maxSide: 2400, maxBytes: 900 * 1024 }); // a little bigger than usual: staff redraw from these
          setFiles((p) => [...p, { id: uuid(), blob: c.blob, name: file.name, type: c.blob.type, ext: c.ext, size: c.blob.size, url: URL.createObjectURL(c.blob) }]);
        } else setErr("ct.fileBad");
      } catch { setErr("req.photoError"); }
    }
    setReading(false);
  }
  const remove = (id: string) => setFiles((p) => { const g = p.find((x) => x.id === id); if (g?.url) URL.revokeObjectURL(g.url); return p.filter((x) => x.id !== id); });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (progress) return;
    const phone = f.phone.trim() ? normalizePhone(f.phone) : null;
    if (!f.name.trim()) return setErr("auth.error.required");
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) return setErr("auth.error.email");
    if (f.phone.trim() && !phone) return setErr("auth.error.phone");
    if (!f.title.trim()) return setErr("ct.needWhat");
    if (!files.length) return setErr("ct.needFile");
    setErr(null);
    if (trap) return setDone(true); // a bot filled the hidden field: pretend, store nothing
    const sb = getSupabase();
    if (!sb) return setErr("auth.error.notConfigured");
    const folder = uuid(); // every upload goes in its own random folder
    const saved: { path: string; name: string; type: string; size: number }[] = [];
    for (let i = 0; i < files.length; i++) {
      setProgress({ n: i + 1, total: files.length });
      const p = files[i];
      const path = `${folder}/${uuid()}.${p.ext}`;
      const { error } = await sb.storage.from("contributions").upload(path, p.blob, { contentType: p.type, upsert: false });
      if (error) { setProgress(null); return setErr("auth.error.generic"); }
      saved.push({ path, name: p.name, type: p.type, size: p.size });
    }
    const { error } = await sb.from("contributions").insert({
      kind, title: f.title.trim(), full_name: f.name.trim(), email: f.email.trim().toLowerCase(), phone,
      university: f.university.trim() || null, subject: f.subject.trim() || null, note: f.note.trim() || null, files: saved, user_id: user?.id ?? null,
    });
    setProgress(null);
    if (error) return setErr(error.message.includes("Too many") ? "ct.tooMany" : "auth.error.generic");
    setDone(true);
  }

  const reset = () => { files.forEach((p) => p.url && URL.revokeObjectURL(p.url)); setFiles([]); setF((x) => ({ ...x, title: "", note: "" })); setDone(false); };

  if (done) {
    return (
      <div className="flex flex-col items-center gap-4 border-2 border-fg bg-bg p-8 text-center" role="status">
        <DashedCube /><h2 className="text-h2">{t("ct.doneTitle")}</h2><p className="text-muted">{t("ct.doneText")}</p>
        <Button variant="secondary" onClick={reset}>{t("ct.another")}</Button>
      </div>
    );
  }
  const errIs = (k: MessageKey) => (err === k ? t(k) : null);
  return (
    <form onSubmit={submit} noValidate className="space-y-4 border-2 border-fg bg-bg p-5">
      <SelectField label={t("ct.kind")} value={kind} onChange={(e) => setKind(e.target.value)}>
        <option value="sheet">{t("ct.kind.sheet")}</option>
        <option value="drawing">{t("ct.kind.drawing")}</option>
        <option value="other">{t("ct.kind.other")}</option>
      </SelectField>
      <TextField label={t("ct.what")} value={f.title} onChange={set("title")} maxLength={200} error={errIs("ct.needWhat")} />

      <fieldset className="space-y-3">
        <legend className="font-semibold">{t("ct.files")}</legend>
        {files.length > 0 && (
          <ul className="space-y-2">
            {files.map((p) => (
              <li key={p.id} className="flex items-center gap-3 border-2 border-fg bg-bg p-2">
                {p.url ? <img src={p.url} alt="" className="h-14 w-14 shrink-0 border border-line object-cover" /> : <Chip variant="solid">PDF</Chip>}
                <span className="min-w-0 flex-1 truncate" dir="auto">{p.name}<span className="block text-small text-muted" dir="ltr">{fmtSize(p.size)}</span></span>
                <button type="button" onClick={() => remove(p.id)} aria-label={t("ct.removeFile", { name: p.name })}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center border-2 border-fg font-bold hover:bg-fg hover:text-bg">×</button>
              </li>
            ))}
          </ul>
        )}
        {files.length < MAX_FILES && (
          <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void addFiles(e.dataTransfer.files); }}
            className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 border-2 border-dashed border-muted bg-bg p-4 text-center focus-within:outline focus-within:outline-[3px] focus-within:outline-orange hover:border-orange">
            <input type="file" multiple accept="application/pdf,image/*" className="sr-only" onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = ""; }} />
            <span className="font-semibold">{reading ? t("req.reading") : t("ct.addFiles")}</span>
            <span className="text-small text-muted">{t("ct.filesHint")}</span>
          </label>
        )}
        {(err === "ct.fileBad" || err === "ct.fileBig" || err === "req.photoError" || err === "ct.needFile") && <Notice>{t(err)}</Notice>}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label={t("ct.name")} autoComplete="name" value={f.name} onChange={set("name")} error={errIs("auth.error.required")} />
        <TextField label={t("auth.email")} type="email" dir="ltr" autoComplete="email" value={f.email} onChange={set("email")} error={errIs("auth.error.email")} />
        <TextField label={`${t("auth.phone")} (${t("wl.optional")})`} type="tel" dir="ltr" autoComplete="tel" value={f.phone} onChange={set("phone")} error={errIs("auth.error.phone")} />
        <TextField label={`${t("lib.subject")} (${t("wl.optional")})`} value={f.subject} onChange={set("subject")} />
      </div>
      <TextField label={`${t("auth.university")} (${t("wl.optional")})`} list="ct-unis" autoComplete="off" value={f.university} onChange={set("university")} />
      <datalist id="ct-unis">{universities.map((u) => <option key={u} value={u} />)}</datalist>
      <TextAreaField label={t("req.note")} maxLength={1000} value={f.note} onChange={set("note")} />
      {/* Honeypot: invisible to people, bots fill it */}
      <div aria-hidden="true" className="absolute -start-[9999px] h-0 w-0 overflow-hidden"><label>Website<input tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} /></label></div>
      {err && !["ct.needWhat", "auth.error.required", "auth.error.email", "auth.error.phone", "ct.fileBad", "ct.fileBig", "req.photoError", "ct.needFile"].includes(err) && <Notice>{t(err)}</Notice>}
      <Button type="submit" className="w-full" disabled={reading} aria-busy={!!progress}>{progress ? t("ct.sending", progress) : t("ct.submit")}</Button>
    </form>
  );
}
