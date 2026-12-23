/** Writes an applicant's values onto one page of an official form.
 *
 *  ONE drawing routine for the live preview and for the PDF: the preview
 *  is a transparent canvas laid over the page image, the PDF is the page
 *  image with the same routine run on top — so what the applicant sees
 *  is, to the pixel, what the office receives.
 *
 *  Why a canvas and not positioned HTML: text placed with CSS sits where
 *  the font's line box says, and that differs from one font (so from one
 *  phone or PC) to the next. Here every value is anchored by its
 *  BASELINE, and a digit by the measured box of its glyph, so it lands on
 *  the printed line / in the printed box whatever font the device ends
 *  up using. The positions themselves are measured — see lib/forms.ts.
 *
 *  Browser-only (needs a 2D canvas context). */

import type { BoxRow, FormDef, LinePlace, SignaturePlace } from "@/lib/forms";

export type FormDrawData = {
  values: Record<string, string>;
  /** CSS font-family list for the values — the site's own Bengali face first. */
  family: string;
  /** Today's date as it is written beside a signature. */
  today: string;
};

const INK = "#111827";
const SIGN_INK = "#1a2a5e";
/** Handwriting face for a signature typed in Latin letters; a Bengali
 *  name falls through to the page font (slanted). */
const SIGN_FAMILY = `"Great Vibes"`;
const WEIGHT = 500;

// Every size is a fraction of the page, so it holds at any canvas size.
const TEXT = 0.019; //   value font size ÷ page width
const PAD = 0.0045; //   gap between the start of a line and the first letter ÷ page width
const GAP = 0.003; //    the baseline sits this far above the dotted line ÷ page height
const MIN_FIT = 0.62; // a long value shrinks to this share of the size before it is squeezed
const SIGN = 0.025; //   signature font size ÷ page width
const SIGN_DATE = 0.0125; // the date beside it ÷ page width

type Ctx = CanvasRenderingContext2D;

const setFont = (ctx: Ctx, px: number, family: string, italic = false) => {
  ctx.font = `${italic ? "italic " : ""}${WEIGHT} ${px}px ${family}`;
};

/** Sets the largest font ≤ `px` at which `text` fits `maxW` (not below
 *  MIN_FIT × px) and returns the size it chose. */
function fitFont(ctx: Ctx, text: string, px: number, maxW: number, family: string): number {
  setFont(ctx, px, family);
  const w = ctx.measureText(text).width;
  if (w <= maxW || w <= 0) return px;
  const size = Math.max(px * MIN_FIT, (px * maxW) / w);
  setFont(ctx, size, family);
  return size;
}

/** A value on its dotted line: it starts a hair after the line's start,
 *  sits just above the dots, and shrinks rather than run past the end. */
function drawOnLine(ctx: Ctx, text: string, p: LinePlace, W: number, H: number, family: string) {
  const pad = PAD * W;
  const maxW = Math.max(10, (p.width / 100) * W - 2 * pad);
  fitFont(ctx, text, TEXT * W, maxW, family);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  // maxWidth only bites when even the smallest size is still too wide
  ctx.fillText(text, (p.left / 100) * W + pad, (p.top / 100) * H - GAP * H, maxW);
}

const NOT_DIGIT = /[^0-9০-৯]/g;
const NOT_ID_CHAR = /[^0-9০-৯A-Za-z]/g;
const ascii = (s: string) => s.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));

/** A mobile number typed with the country code (+880 17…, 0088017…) as
 *  the 11 digits the form's boxes are printed for (017…). The digits stay
 *  in the script they were typed in. */
function localMobile(digits: string): string {
  const a = ascii(digits);
  if (a.length === 13 && a.startsWith("8801")) return digits.slice(2);
  if (a.length === 15 && a.startsWith("008801")) return digits.slice(4);
  return digits;
}

/** A value in its printed boxes: one character per box (a date: day,
 *  month, year), each centred in its own box. A number longer than the
 *  boxes (a 17-digit NID in 13 boxes) is written across the whole row
 *  instead of being cut short. */
function drawInBoxes(ctx: Ctx, raw: string, b: BoxRow, digitsOnly: boolean, W: number, H: number, family: string) {
  const text =
    b.mode === "date" ? raw.replace(NOT_DIGIT, "")
    : digitsOnly ? localMobile(raw.replace(NOT_DIGIT, ""))
    : raw.replace(NOT_ID_CHAR, "").toUpperCase();
  if (!text || !b.cells.length) return;
  const cells = b.cells.map(([c, w]) => ({ cx: (c / 100) * W, w: (w / 100) * W }));
  let parts: { t: string; cx: number; w: number }[];
  if (b.mode === "date") {
    parts = [text.slice(0, 2), text.slice(2, 4), text.slice(4, 8)].flatMap((t, i) => (t && cells[i] ? [{ t, ...cells[i] }] : []));
  } else if (text.length <= cells.length) {
    parts = [...text].map((t, i) => ({ t, ...cells[i] }));
  } else {
    const first = cells[0], last = cells[cells.length - 1];
    const x0 = first.cx - first.w / 2, x1 = last.cx + last.w / 2;
    parts = [{ t: text, cx: (x0 + x1) / 2, w: x1 - x0 }];
  }
  const px = Math.min(TEXT * W, (b.h / 100) * H * 0.6);
  // One baseline for the whole row, chosen so the row's glyphs are
  // centred between the top and the bottom of the boxes — measured from
  // the glyphs themselves, not from the font's line box.
  setFont(ctx, px, family);
  const m = ctx.measureText(text);
  const asc = m.actualBoundingBoxAscent || px * 0.72;
  const desc = m.actualBoundingBoxDescent || 0;
  const cy = (b.cy / 100) * H;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  for (const p of parts) {
    const k = fitFont(ctx, p.t, px, p.w * 0.84, family) / px;
    // centre the INK in the box, not the glyph's advance: a "1" carries
    // more blank on one side than the other and would sit off-centre
    const g = ctx.measureText(p.t);
    const lean = ((g.actualBoundingBoxRight || 0) - (g.actualBoundingBoxLeft || 0)) / 2;
    ctx.fillText(p.t, p.cx - lean, cy + ((asc - desc) / 2) * k, p.w * 0.94);
  }
}

/** A signature: the name in a handwriting face, then (when asked) the
 *  date in small print, the pair centred on the signature rule and
 *  resting just above it. */
function drawSignature(ctx: Ctx, s: SignaturePlace, name: string, today: string, W: number, H: number, family: string) {
  const w = (s.width / 100) * W;
  const signFamily = `${SIGN_FAMILY}, ${family}`;
  const gap = s.withDate ? 0.008 * W : 0;
  // the date keeps a readable size; the name takes the room that is left
  // and shrinks (then squeezes) rather than run past the rule
  const datePx = SIGN_DATE * W;
  let dw = 0;
  if (s.withDate) { setFont(ctx, datePx, family); dw = ctx.measureText(today).width; }
  const room = Math.max(40, w - gap - dw);
  let namePx = SIGN * W;
  setFont(ctx, namePx, signFamily, true);
  let nw = ctx.measureText(name).width;
  if (nw > room && nw > 0) {
    namePx = Math.max(namePx * 0.5, (namePx * room) / nw);
    setFont(ctx, namePx, signFamily, true);
    nw = Math.min(room, ctx.measureText(name).width);
  }
  const x = (s.left / 100) * W + (w - (nw + gap + dw)) / 2;
  const y = (s.top / 100) * H - GAP * 1.6 * H;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = SIGN_INK;
  ctx.fillText(name, x, y, room);
  if (s.withDate) {
    setFont(ctx, datePx, family);
    ctx.fillStyle = INK;
    ctx.fillText(today, x + nw + gap, y);
  }
  ctx.fillStyle = INK;
}

/** Everything the applicant typed that belongs on `page` (1-based), drawn
 *  on a canvas of W × H — any size with the page's proportions. The
 *  canvas is not cleared: the preview clears first, the PDF paints the
 *  page image first. Signatures appear once the applicant has a name. */
export function drawFormOverlay(ctx: Ctx, form: FormDef, page: number, W: number, H: number, d: FormDrawData): void {
  ctx.save();
  ctx.fillStyle = INK;
  for (const f of form.fields) {
    if (f.pos.page !== page) continue;
    const v = (d.values[f.key] || "").trim();
    if (!v) continue;
    if (f.pos.boxes) drawInBoxes(ctx, v, f.pos.boxes, f.type === "tel", W, H, d.family);
    else drawOnLine(ctx, v, f.pos, W, H, d.family);
  }
  for (const mi of form.mirrors ?? []) {
    if (mi.page !== page) continue;
    const v = (d.values[mi.from] || "").trim();
    if (v) drawOnLine(ctx, v, mi, W, H, d.family);
  }
  const applicant = (d.values["name"] || "").trim();
  if (applicant) {
    for (const s of form.signatures ?? []) {
      if (s.page !== page) continue;
      const name = s.who === "fixed" ? s.value || "" : applicant;
      if (name) drawSignature(ctx, s, name, d.today, W, H, d.family);
    }
  }
  ctx.restore();
}

/** The font the page itself is set in — the site's loaded Bengali face
 *  (next/font gives it a generated name, so it is read, not spelled). */
export const pageFontFamily = (): string =>
  (typeof document !== "undefined" && getComputedStyle(document.body).fontFamily) || "sans-serif";

/** Resolves once the faces the drawing needs are loaded (a canvas draws
 *  with a fallback font, silently, when they are not). Never rejects. */
export async function loadFormFonts(family: string): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  const quiet = (p: Promise<unknown>) => p.catch(() => undefined);
  await Promise.all([
    quiet(document.fonts.load(`${WEIGHT} 34px ${family}`, "আবেদন ১২৩ Abc 123")),
    quiet(document.fonts.load(`italic ${WEIGHT} 40px ${SIGN_FAMILY}`, "Abc")),
  ]);
}
