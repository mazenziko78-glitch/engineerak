/**
 * Shrinks a photo in the browser before upload (free-tier guardrail):
 * long side at most 1600 px, WebP (JPEG where WebP isn't supported), aiming for under 400 KB.
 */
export interface Compressed { blob: Blob; ext: "webp" | "jpg" }
const MAX_SIDE = 1600;
const MAX_BYTES = 400 * 1024;
const QUALITIES = [0.82, 0.7, 0.58, 0.46];

const toBlob = (c: HTMLCanvasElement, type: string, q: number) => new Promise<Blob | null>((res) => c.toBlob(res, type, q));

async function load(file: File): Promise<{ src: CanvasImageSource; w: number; h: number; close: () => void }> {
  if ("createImageBitmap" in window) {
    try {
      const b = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { src: b, w: b.width, h: b.height, close: () => b.close() };
    } catch { /* fall back to an <img> element below */ }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  await new Promise<void>((ok, bad) => { img.onload = () => ok(); img.onerror = () => bad(new Error("decode")); img.src = url; });
  return { src: img, w: img.naturalWidth, h: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
}

export async function compressImage(file: File, opts: { maxSide?: number; maxBytes?: number } = {}): Promise<Compressed> {
  const maxSide = opts.maxSide ?? MAX_SIDE, maxBytes = opts.maxBytes ?? MAX_BYTES;
  if (!file.type.startsWith("image/")) throw new Error("not an image");
  const img = await load(file);
  try {
    let scale = Math.min(1, maxSide / Math.max(img.w, img.h));
    let best: Compressed | null = null;
    for (let round = 0; round < 4; round++) {
      const w = Math.max(1, Math.round(img.w * scale)), h = Math.max(1, Math.round(img.h * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas");
      ctx.fillStyle = "#fff"; // JPEG has no transparency
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img.src, 0, 0, w, h);
      for (const q of QUALITIES) {
        let blob = await toBlob(canvas, "image/webp", q);
        let ext: "webp" | "jpg" = "webp";
        if (!blob || blob.type !== "image/webp") { blob = await toBlob(canvas, "image/jpeg", q); ext = "jpg"; }
        if (!blob) throw new Error("encode");
        best = { blob, ext };
        if (blob.size <= maxBytes) return best;
      }
      scale *= 0.8; // still too big: try a smaller picture
    }
    return best!;
  } finally { img.close(); }
}
