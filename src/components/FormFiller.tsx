"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  FileText,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Send,
  Upload,
  X,
} from "lucide-react";
import { submitForm } from "@/app/actions/submit-form";
import { FORM_PAGE_W, FORM_PAGE_H, type FormDef, type FormField } from "@/lib/forms";
import { drawFormOverlay, loadFormFonts, pageFontFamily } from "@/lib/form-draw";

const toBnDigits = (s: string) =>
  s.replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[+d]);

function todayBn() {
  const d = new Date();
  const s = `${String(d.getDate()).padStart(2, "0")}/${String(
    d.getMonth() + 1,
  ).padStart(2, "0")}/${d.getFullYear()}`;
  return toBnDigits(s);
}

const loadImg = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });

export default function FormFiller({ form }: { form: FormDef }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState<Record<string, string>>({}); // ছবি box → dataURL
  const [docs, setDocs] = useState<Record<string, string>>({}); // NID/passport → dataURL
  const [status, setStatus] = useState<"idle" | "working" | "done" | "error">(
    "idle",
  );
  const [errorMsg, setErrorMsg] = useState("");
  // The typed values are DRAWN on a canvas over each page image — by the
  // same routine that makes the PDF (lib/form-draw.ts), so the preview is
  // exactly what the office gets. `fontTick` redraws once a font arrives.
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([]);
  const [fontTick, setFontTick] = useState(0);

  useEffect(() => {
    // Cursive signature font.
    const id = "gv-font";
    if (!document.getElementById(id)) {
      const l = document.createElement("link");
      l.id = id;
      l.rel = "stylesheet";
      l.href =
        "https://fonts.googleapis.com/css2?family=Great+Vibes&display=swap";
      document.head.appendChild(l);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const bump = () => { if (alive) setFontTick((n) => n + 1); };
    loadFormFonts(pageFontFamily()).then(bump);
    document.fonts?.addEventListener?.("loadingdone", bump);
    return () => {
      alive = false;
      document.fonts?.removeEventListener?.("loadingdone", bump);
    };
  }, []);

  // Drawn straight away, not on the next animation frame: a frame never
  // comes while the tab is in the background, and the preview would stay
  // blank until the applicant looked at it again.
  useEffect(() => {
    const data = { values, family: pageFontFamily(), today: todayBn() };
    canvasRefs.current.forEach((cv, pi) => {
      const ctx = cv?.getContext("2d");
      if (!cv || !ctx) return;
      ctx.clearRect(0, 0, cv.width, cv.height);
      drawFormOverlay(ctx, form, pi + 1, cv.width, cv.height, data);
    });
  }, [form, values, fontTick]);

  const groups = useMemo(() => {
    const m = new Map<string, FormField[]>();
    for (const f of form.fields) {
      if (!m.has(f.group)) m.set(f.group, []);
      m.get(f.group)!.push(f);
    }
    return [...m.entries()];
  }, [form.fields]);

  const set = (key: string, v: string) =>
    setValues((p) => ({ ...p, [key]: v }));

  const applicantName = values["name"] || "";
  const applicantPhone = values["mobile"] || "";
  const applicantEmail = values["email"] || "";
  async function handleUpload(
    key: string,
    file: File | null | undefined,
    store: (u: (p: Record<string, string>) => Record<string, string>) => void,
    maxW: number,
  ) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg("ফাইল ৫ MB এর কম হতে হবে।");
      setStatus("error");
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImg(url);
      const scale = Math.min(1, maxW / img.naturalWidth);
      const w = Math.round(img.naturalWidth * scale);
      const h = Math.round(img.naturalHeight * scale);
      const cv = document.createElement("canvas");
      cv.width = w;
      cv.height = h;
      cv.getContext("2d")!.drawImage(img, 0, 0, w, h);
      store((p) => ({ ...p, [key]: cv.toDataURL("image/jpeg", 0.85) }));
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // Draw a photo into a box with cover-crop.
  function drawCover(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    x: number,
    y: number,
    w: number,
    h: number,
  ) {
    const ir = img.naturalWidth / img.naturalHeight;
    const br = w / h;
    let sx = 0,
      sy = 0,
      sw = img.naturalWidth,
      sh = img.naturalHeight;
    if (ir > br) {
      sw = sh * br;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = sw / br;
      sy = (img.naturalHeight - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }

  async function handleSubmit() {
    const missing = form.fields.filter(
      (f) => f.required && !(values[f.key] || "").trim(),
    );
    if (missing.length) {
      setStatus("error");
      setErrorMsg(`অনুগ্রহ করে পূরণ করুন: ${missing.map((m) => m.label).join(", ")}`);
      return;
    }
    setStatus("working");
    setErrorMsg("");
    try {
      const { jsPDF } = await import("jspdf");
      const family = pageFontFamily();
      await loadFormFonts(family);
      const drawData = { values, family, today: todayBn() };

      const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait" });
      const pw = pdf.internal.pageSize.getWidth();
      const ph = pdf.internal.pageSize.getHeight();

      // Pre-load uploaded photos as <img>.
      const photoImgs: Record<string, HTMLImageElement> = {};
      for (const k of Object.keys(photos)) photoImgs[k] = await loadImg(photos[k]);

      for (let pi = 0; pi < form.pages.length; pi++) {
        const bg = await loadImg(form.pages[pi]);
        const W = bg.naturalWidth || FORM_PAGE_W;
        const H = bg.naturalHeight || FORM_PAGE_H;
        const cv = document.createElement("canvas");
        cv.width = W;
        cv.height = H;
        const ctx = cv.getContext("2d")!;
        ctx.drawImage(bg, 0, 0, W, H);

        // Photos
        for (const ph2 of form.photos ?? []) {
          if (ph2.page !== pi + 1) continue;
          const im = photoImgs[ph2.key];
          if (!im) continue;
          drawCover(
            ctx,
            im,
            (ph2.left / 100) * W,
            (ph2.top / 100) * H,
            (ph2.width / 100) * W,
            (ph2.height / 100) * H,
          );
        }

        // Everything typed — the very routine the live preview uses
        drawFormOverlay(ctx, form, pi + 1, W, H, drawData);

        const data = cv.toDataURL("image/jpeg", 0.86);
        if (pi > 0) pdf.addPage();
        pdf.addImage(data, "JPEG", 0, 0, pw, ph);
      }

      // Appended ID-document pages (each on its own clean page).
      for (const d of form.documents ?? []) {
        const src = docs[d.key];
        if (!src) continue;
        const im = await loadImg(src);
        const W = 1240,
          H = 1754;
        const cv = document.createElement("canvas");
        cv.width = W;
        cv.height = H;
        const ctx = cv.getContext("2d")!;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#1847a1";
        ctx.font = `bold 42px "Hind Siliguri",sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(d.label, W / 2, 64);
        const m = 90;
        const availW = W - 2 * m;
        const availH = H - 230;
        const ir = im.naturalWidth / im.naturalHeight;
        let dw = availW,
          dh = availW / ir;
        if (dh > availH) {
          dh = availH;
          dw = availH * ir;
        }
        const ix = (W - dw) / 2;
        ctx.drawImage(im, ix, 170, dw, dh);
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 2;
        ctx.strokeRect(ix, 170, dw, dh);
        pdf.addPage();
        pdf.addImage(cv.toDataURL("image/jpeg", 0.85), "JPEG", 0, 0, pw, ph);
      }

      const base64 = pdf.output("datauristring").split(",")[1];

      const res = await submitForm({
        formName: form.nameBn,
        applicantName,
        applicantPhone,
        applicantEmail: applicantEmail || undefined,
        pdfBase64: base64,
        fileName: `${form.slug}-${Date.now()}.pdf`,
      });
      if (res.ok) setStatus("done");
      else {
        setStatus("error");
        setErrorMsg(res.error || "জমা দেওয়া যায়নি।");
      }
    } catch (e) {
      console.error(e);
      setStatus("error");
      setErrorMsg("ফরম তৈরিতে সমস্যা হয়েছে — আবার চেষ্টা করুন।");
    }
  }

  if (status === "done") {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <span className="mx-auto inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 shadow-md">
          <CheckCircle2 className="h-8 w-8" />
        </span>
        <h2 className="mt-6 text-2xl font-bold">আপনার আবেদন জমা হয়েছে!</h2>
        <p className="mt-3 text-fg-muted leading-relaxed">
          সম্পূর্ণ পূরণকৃত <b>{form.nameBn}</b> আমাদের অফিসে পৌঁছে গেছে। আমরা খুব
          শীঘ্রই আপনার সাথে যোগাযোগ করব — ইন শা আল্লাহ।
        </p>
        <button
          onClick={() => {
            setValues({});
            setPhotos({});
            setDocs({});
            setStatus("idle");
          }}
          className="mt-8 inline-flex items-center gap-2 rounded-2xl bg-brand-blue px-6 py-3 text-sm font-bold text-white shadow-[var(--shadow-brand)] hover:bg-brand-blue-dark transition-colors"
        >
          আরেকটি আবেদন করুন
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 grid lg:grid-cols-2 gap-8 lg:gap-12">
      {/* ── Data entry ─────────────────────────────────────── */}
      <div>
        <div className="flex items-center gap-2 mb-1">
          <FileText className="h-6 w-6 text-brand-blue" />
          <h1 className="text-2xl sm:text-3xl font-bold">{form.nameBn}</h1>
        </div>
        <p className="text-sm text-fg-muted mb-6">{form.description}</p>

        {/* Photo uploads */}
        {form.photos && form.photos.length > 0 && (
          <div className="mb-7">
            <h3 className="text-sm font-bold uppercase tracking-wider text-brand-blue mb-3">
              ছবি আপলোড
            </h3>
            <div className="grid sm:grid-cols-2 gap-3">
              {form.photos.map((p) => (
                <div key={p.key} className="rounded-xl border border-border bg-white p-3">
                  <div className="text-xs font-semibold text-fg-soft mb-1">
                    {p.label}
                  </div>
                  {photos[p.key] ? (
                    <div className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photos[p.key]}
                        alt={p.label}
                        className="h-24 w-full object-cover rounded-lg border border-border"
                      />
                      <button
                        onClick={() => setPhotos((pr) => { const n = { ...pr }; delete n[p.key]; return n; })}
                        className="absolute top-1 right-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-fg/80 text-white"
                        aria-label="ছবি সরান"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center gap-1 h-24 rounded-lg border-2 border-dashed border-border-strong cursor-pointer hover:border-brand-blue/50 transition-colors text-fg-muted">
                      <Upload className="h-5 w-5" />
                      <span className="text-[11px] font-medium">ছবি বাছাই করুন</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUpload(p.key, e.target.files?.[0], setPhotos, 700)}
                      />
                    </label>
                  )}
                  <div className="mt-1 text-[10px] text-fg-faint">{p.note}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-7">
          {groups.map(([group, fields]) => (
            <div key={group}>
              <h3 className="text-sm font-bold uppercase tracking-wider text-brand-blue mb-3">
                {group}
              </h3>
              <div className="grid sm:grid-cols-2 gap-3">
                {fields.map((f) => (
                  <label key={f.key} className="block">
                    <span className="text-xs font-medium text-fg-soft">
                      {f.label}
                      {f.required && <span className="text-brand-red"> *</span>}
                    </span>
                    <input
                      type={f.type === "number" ? "text" : f.type}
                      inputMode={
                        f.type === "tel" || f.type === "number" || f.pos.boxes
                          ? "numeric"
                          : undefined
                      }
                      value={values[f.key] || ""}
                      placeholder={f.placeholder}
                      onChange={(e) => set(f.key, e.target.value)}
                      className="mt-1 w-full rounded-xl border border-border bg-white px-3 py-2 text-sm text-fg focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/25"
                    />
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Document uploads (NID / passport) — appended as PDF pages */}
        {form.documents && form.documents.length > 0 && (
          <div className="mt-7">
            <h3 className="text-sm font-bold uppercase tracking-wider text-brand-blue mb-3">
              ডকুমেন্ট আপলোড (NID / পাসপোর্ট)
            </h3>
            <div className="grid sm:grid-cols-2 gap-3">
              {form.documents.map((d) => (
                <div key={d.key} className="rounded-xl border border-border bg-white p-3">
                  <div className="text-xs font-semibold text-fg-soft mb-1">{d.label}</div>
                  {docs[d.key] ? (
                    <div className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={docs[d.key]}
                        alt={d.label}
                        className="h-28 w-full object-contain rounded-lg border border-border bg-bg-soft"
                      />
                      <button
                        onClick={() => setDocs((pr) => { const n = { ...pr }; delete n[d.key]; return n; })}
                        className="absolute top-1 right-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-fg/80 text-white"
                        aria-label="সরান"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center gap-1 h-28 rounded-lg border-2 border-dashed border-border-strong cursor-pointer hover:border-brand-blue/50 transition-colors text-fg-muted">
                      <Upload className="h-5 w-5" />
                      <span className="text-[11px] font-medium">ফাইল বাছাই করুন</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUpload(d.key, e.target.files?.[0], setDocs, 1100)}
                      />
                    </label>
                  )}
                  <div className="mt-1 text-[10px] text-fg-faint">
                    NID/পাসপোর্টের স্পষ্ট ছবি · সর্বোচ্চ ৫ MB · জমার শেষে যুক্ত হবে
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {status === "error" && (
          <div className="mt-5 flex items-start gap-2 rounded-xl bg-brand-red/10 border border-brand-red/30 px-4 py-3 text-sm text-brand-red">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <button
          onClick={handleSubmit}
          disabled={status === "working"}
          className="mt-6 inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-2xl bg-brand-blue px-7 py-3.5 text-base font-bold text-white shadow-[var(--shadow-brand)] hover:bg-brand-blue-dark hover:scale-[1.01] transition-all disabled:opacity-70"
        >
          {status === "working" ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              জমা হচ্ছে...
            </>
          ) : (
            <>
              <Send className="h-4 w-4" />
              ফরম জমা দিন
            </>
          )}
        </button>
        <p className="mt-3 text-xs text-fg-faint">
          জমা দিলে সম্পূর্ণ পূরণকৃত ফরমটি সরাসরি আমাদের অফিসে ই-মেইলে চলে যাবে।
        </p>
      </div>

      {/* ── Live preview ───────────────────────────────────── */}
      <div className="lg:sticky lg:top-24 self-start">
        <div className="text-xs font-bold uppercase tracking-wider text-fg-faint mb-2">
          সরাসরি প্রিভিউ
        </div>
        <div className="rounded-2xl border border-border bg-white shadow-lg overflow-hidden">
          {form.pages.map((src, pi) => (
            <div key={src} className="relative w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`${form.nameBn} — পৃষ্ঠা ${pi + 1}`} className="block w-full" />

              {/* Photos */}
              {(form.photos ?? [])
                .filter((p) => p.page === pi + 1 && photos[p.key])
                .map((p) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={p.key}
                    src={photos[p.key]}
                    alt={p.label}
                    className="absolute object-cover"
                    style={{
                      left: `${p.left}%`,
                      top: `${p.top}%`,
                      width: `${p.width}%`,
                      height: `${p.height}%`,
                    }}
                  />
                ))}

              {/* Everything typed, drawn in place (fields, the pledge, signatures) */}
              <canvas
                ref={(el) => { canvasRefs.current[pi] = el; }}
                width={FORM_PAGE_W}
                height={FORM_PAGE_H}
                aria-hidden
                className="pointer-events-none absolute inset-0 h-full w-full"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
