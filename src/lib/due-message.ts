/** The "what you owe" message a real-estate customer gets on WhatsApp or by
 *  SMS (the owner's ask, 2026-12-15): one default text per kind of due, a
 *  filler that puts a customer's own figures in, and the number helpers.
 *  Pure — the page builds the preview with it and the server builds what is
 *  really sent with the same code, so the two can never differ. */

import type { FileDue } from "@/lib/dues";

export type DueKind = "total" | "till" | "m3" | "m6" | "booking";

export const DUE_KIND_LABEL: Record<DueKind, string> = {
  total: "Total due", till: "Due till this month", m3: "More than 3 months due", m6: "More than 6 months due", booking: "Booking money due",
};

/** Default texts, in the office's own Banglish and kept to one SMS (160
 *  letters) for an ordinary name. {amount} is the figure of that kind of due. */
export const DUE_TEMPLATES: Record<DueKind, string> = {
  total: "Assalamu Alaikum {name}, {project} (File {file}) e apnar mot baki {amount} taka. Doya kore porishodh korun. - Promise City",
  till: "Assalamu Alaikum {name}, {project} (File {file}) e ei mash porjonto baki {amount} taka. Doya kore porishodh korun. - Promise City",
  m3: "Assalamu Alaikum {name}, {project} (File {file}) e {months} masher kisti baki, mot {amount} taka. Doya kore porishodh korun. - Promise City",
  m6: "Assalamu Alaikum {name}, {project} (File {file}) e {months} masher kisti baki, mot {amount} taka. Doya kore porishodh korun. - Promise City",
  booking: "Assalamu Alaikum {name}, {project} (File {file}) e booking money baki {amount} taka. Doya kore porishodh korun. - Promise City",
};

/** What can be dropped into a message. */
export const DUE_PLACEHOLDERS = ["{name}", "{file}", "{project}", "{amount}", "{months}", "{total_due}"] as const;

type DueFile = { name: string; file_no: string | null; project_name: string; total_remaining: number };

/** The figure a kind of due stands for on one file. */
export const dueKindAmount = (kind: DueKind, c: { total_remaining: number }, d: FileDue): number =>
  kind === "total" ? Math.max(0, c.total_remaining) : kind === "booking" ? d.bookingDue : d.dueNow;

/** Put one customer's figures into a message. Amounts are whole taka, grouped
 *  the Bangladeshi way (1,50,000). Unknown {words} are left as they are. */
export function fillDueTemplate(tpl: string, kind: DueKind, c: DueFile, d: FileDue): string {
  const tk = (v: number) => Math.round(Number(v) || 0).toLocaleString("en-IN");
  return tpl
    .replace(/\{name\}/gi, () => c.name || "")
    .replace(/\{file\}/gi, () => c.file_no ?? "")
    .replace(/\{project\}/gi, () => c.project_name || "")
    .replace(/\{amount\}/gi, () => tk(dueKindAmount(kind, c, d)))
    .replace(/\{months\}/gi, () => String(d.monthsDue))
    .replace(/\{total_due\}/gi, () => tk(Math.max(0, c.total_remaining)));
}

/** How many SMS a text is billed as: 160 letters each in English, 70 once it
 *  holds any Bangla / Unicode letter — the same count the SMS log keeps. */
export function smsSegments(text: string): number {
  const unicode = [...text].some((ch) => ch.charCodeAt(0) > 127);
  return Math.max(1, Math.ceil(text.length / (unicode ? 70 : 160)));
}

/** A mobile field read three ways, strictest first: split at anything that is
 *  not a digit (a field can hold two numbers); then with the dashes, dots and
 *  brackets people write INSIDE a number taken out ("01740-876152"); then with
 *  inner spaces taken out too ("017 12 899314"). */
const numberChunks = (mobile: string | null | undefined): string[] => {
  const raw = String(mobile || "");
  return [raw, raw.replace(/[-.()]/g, ""), raw.replace(/[-.()\s]/g, "")].flatMap((t) => t.split(/[^\d+]+/).filter(Boolean));
};

/** True when the SMS gateway can reach the file's number (Bangladeshi mobiles only). */
export function hasBdMobile(mobile: string | null | undefined): boolean {
  return numberChunks(mobile).some((chunk) => {
    let d = chunk.replace(/\D/g, "");
    if (d.length === 11 && d.startsWith("0")) d = "88" + d;
    else if (d.length === 10 && d.startsWith("1")) d = "880" + d;
    return /^8801[1-9]\d{8}$/.test(d);
  });
}

/** The file's number the way WhatsApp wants it: country code first, digits
 *  only. A local 01XXXXXXXXX becomes 8801XXXXXXXXX; a number written with its
 *  country code (+60…, 0060…, 966…) is kept. "" when it cannot be told. */
export function waNumber(mobile: string | null | undefined): string {
  for (const raw of numberChunks(mobile)) {
    let d = raw.replace(/\D/g, "");
    if (!d) continue;
    if (raw.startsWith("+")) { if (d.length >= 8) return d; continue; }
    if (d.startsWith("00")) d = d.slice(2);
    if (d.length === 11 && d.startsWith("01")) return "88" + d;
    if (d.length === 10 && d.startsWith("1")) return "880" + d;
    if (d.length >= 11 && !d.startsWith("0")) return d;
  }
  return "";
}

/** A WhatsApp chat with that number, the message already typed in ("" = no usable number). */
export function waLink(mobile: string | null | undefined, text: string): string {
  const n = waNumber(mobile);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : "";
}
