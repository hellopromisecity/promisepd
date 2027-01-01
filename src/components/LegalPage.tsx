import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { SITE } from "@/lib/site";

/** One legal page (privacy policy, account deletion) drawn from a text in
 *  src/lib/legal.ts. The marks it understands are listed there.
 *  A server component: the page is plain text and stays static. */

type Block =
  | { kind: "h2"; text: string }
  | { kind: "p"; lines: string[] }
  | { kind: "ul"; items: string[] };

function parse(text: string): { title: string; lead: string[]; blocks: Block[] } {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let title = "";
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ kind: "p", lines: para });
    if (list.length) blocks.push({ kind: "ul", items: list });
    para = [];
    list = [];
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) { flush(); continue; }
    if (line.startsWith("# ")) { flush(); title = line.slice(2).trim(); continue; }
    if (line.startsWith("## ")) { flush(); blocks.push({ kind: "h2", text: line.slice(3).trim() }); continue; }
    if (line.startsWith("- ")) { if (para.length) flush(); list.push(line.slice(2).trim()); continue; }
    if (list.length) flush();
    para.push(line);
  }
  flush();
  // the paragraph right under the title (what the policy covers, last updated) sits in the header
  const lead = blocks[0]?.kind === "p" ? (blocks.shift() as { kind: "p"; lines: string[] }).lines : [];
  return { title, lead, blocks };
}

/** Bold marks, plus links for our own address, the email and the phone. */
function inline(text: string, isEn: boolean, key: string) {
  const out: React.ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|(promisepd\.com(\/[a-z0-9/-]*)?)|([a-z0-9._-]+@[a-z0-9.-]+\.[a-z]{2,})/gi;
  let last = 0;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = `${key}-${n++}`;
    if (m[1] !== undefined) out.push(<strong key={k} className="font-semibold text-fg">{m[1]}</strong>);
    else if (m[2] !== undefined) {
      const path = m[3] && m[3] !== "/" ? m[3] : isEn ? "/en" : "/";
      out.push(<Link key={k} href={path} className="font-semibold text-brand-blue underline-offset-2 hover:underline">{m[2]}</Link>);
    } else out.push(<a key={k} href={`mailto:${m[4]}`} className="font-semibold text-brand-blue underline-offset-2 hover:underline">{m[4]}</a>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export default function LegalPage({ text, locale }: { text: string; locale: "bn" | "en" }) {
  const isEn = locale === "en";
  const { title, lead, blocks } = parse(text);
  return (
    <>
      <section className="relative isolate overflow-hidden pt-32 pb-8 sm:pt-36 sm:pb-10">
        <div className="absolute inset-0 -z-10 mesh-bg-soft" />
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-white px-4 py-1.5 text-xs shadow-sm">
            <ShieldCheck className="h-3.5 w-3.5 text-brand-blue" />
            <span className="font-semibold uppercase tracking-[0.18em] text-fg-muted">Promise City</span>
          </span>
          <h1 className="mt-5 text-3xl font-bold leading-tight sm:text-4xl">{title}</h1>
          {lead.length > 0 && (
            <p className="mt-3 text-sm leading-relaxed text-fg-muted">
              {lead.map((l, i) => (
                <span key={i} className="block">{inline(l, isEn, `lead${i}`)}</span>
              ))}
            </p>
          )}
        </div>
      </section>

      <section className="pb-16 sm:pb-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl border border-border bg-bg p-5 shadow-sm sm:p-8">
            {blocks.map((b, i) =>
              b.kind === "h2" ? (
                <h2 key={i} className="mt-8 border-t border-border pt-6 text-xl font-bold text-fg first:mt-0 first:border-0 first:pt-0 sm:text-2xl">{b.text}</h2>
              ) : b.kind === "ul" ? (
                <ul key={i} className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-fg-soft marker:text-brand-blue">
                  {b.items.map((it, j) => (
                    <li key={j}>{inline(it, isEn, `u${i}-${j}`)}</li>
                  ))}
                </ul>
              ) : (
                <p key={i} className="mt-3 text-[15px] leading-relaxed text-fg-soft">
                  {b.lines.map((l, j) => (
                    <span key={j} className="block">{inline(l, isEn, `p${i}-${j}`)}</span>
                  ))}
                </p>
              ),
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3 text-sm">
            <a href={`tel:${SITE.phone}`} className="inline-flex items-center gap-2 rounded-2xl bg-brand-blue px-5 py-2.5 font-semibold text-white shadow-[var(--shadow-brand)] transition-colors hover:bg-brand-blue-dark">
              {isEn ? SITE.phoneDisplayEn : SITE.phoneDisplay}
            </a>
            <a href={`https://wa.me/${SITE.whatsapp}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-2xl border border-border bg-white px-5 py-2.5 font-semibold text-fg transition-colors hover:border-brand-blue/40">
              WhatsApp
            </a>
            <a href={`mailto:${SITE.email}`} className="inline-flex items-center gap-2 rounded-2xl border border-border bg-white px-5 py-2.5 font-semibold text-fg transition-colors hover:border-brand-blue/40">
              {SITE.email}
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
