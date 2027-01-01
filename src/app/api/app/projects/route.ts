import { appOptions, appReply } from "@/lib/app-api";
import { PROJECTS } from "@/lib/site";
import { FLOOR_EN } from "@/lib/site.en";
import { applyBn, applyEn, loadProjectPageTextStrict, shownText, type ShownText } from "@/lib/project-content";

/** Mobile app: the project catalogue, with the text a manager saved in
 *  Dashboard → Website applied, in both languages at once. Every field says
 *  what /projects/<slug> and /en/projects/<slug> show for it (one resolver,
 *  shownText, serves the pages and this answer), so a price in the app cannot
 *  differ from the website's.
 *
 *  Public: it is the website's own public text. These are catalogue prices;
 *  a member's own price comes from GET /api/app/portal.
 *
 *  GET → 200 { ok: true, projects: [{ slug, accent, cover, gallery, videoIds?,
 *              floorPlanUrl?, rulesImage?, buildings?, shareMap?: { total, sold },
 *              unitMap?: { floors: [{ labelBn, labelEn, units: [{ id, status, size?, sizeEn? }] }], parking? },
 *              bn: Text, en: Text }] }            in the order of the website
 *        Text = { name, status, location, price, size?, description, longDescription,
 *                 details[], highlights[], payment?: { rows: [{ label, value }], note },
 *                 plots?: { pricePerShotangsho, pricePerKatha, conversion, note?, layoutPlanUrl?,
 *                           categories: [{ katha, shotangsho, price }] }, shareNote? }
 *      → 500 { ok: false, code: "failed" }        the saved text could not be read: keep the
 *                                                 last good answer, never the app's own copy
 *
 *  A dashboard save refreshes this answer at once (revalidatePath in
 *  actions/website.ts); failing that it is at most a minute old. */
export const revalidate = 60;

/** Bengali → Western digits, as the English page prints unit sizes. */
const enDigits = (s: string) => s.replace(/[০-৯]/g, (d) => "0123456789"["০১২৩৪৫৬৭৮৯".indexOf(d)]);

/** Drop keys whose value is undefined so the JSON carries no empty fields. */
const text = (t: ShownText) => ({
  name: t.name, status: t.status, location: t.location, price: t.price, size: t.size,
  description: t.description, longDescription: t.longDescription,
  details: t.details, highlights: t.highlights,
  payment: t.payment ? { rows: t.payment.rows.map((r) => ({ label: r.label, value: r.value })), note: t.payment.note } : undefined,
  plots: t.plots
    ? {
        pricePerShotangsho: t.plots.pricePerShotangsho, pricePerKatha: t.plots.pricePerKatha, conversion: t.plots.conversion,
        note: t.plots.note, layoutPlanUrl: t.plots.layoutPlanUrl,
        categories: t.plots.categories.map((c) => ({ katha: c.katha, shotangsho: c.shotangsho, price: c.price })),
      }
    : undefined,
  shareNote: t.shareNote,
});

export function OPTIONS() {
  return appOptions();
}

export async function GET() {
  try {
    const saved = await loadProjectPageTextStrict();
    const projects = PROJECTS.map((base) => {
      const t = saved.get(base.slug);
      const project = applyBn(base, t?.bn);
      const en = applyEn(base.slug, t?.en);
      return {
        slug: project.slug,
        accent: project.accent,
        cover: project.cover,
        gallery: project.gallery,
        videoIds: project.videoIds,
        floorPlanUrl: project.floorPlanUrl,
        rulesImage: project.rulesImage,
        buildings: project.buildings,
        shareMap: project.shareMap ? { total: project.shareMap.total, sold: project.shareMap.sold } : undefined,
        unitMap: project.unitMap
          ? {
              floors: project.unitMap.floors.map((f) => ({
                labelBn: f.label,
                labelEn: FLOOR_EN[f.label] ?? f.label,
                units: f.units.map((u) => ({ id: u.id, status: u.status, size: u.size, sizeEn: u.size ? enDigits(u.size) : undefined })),
              })),
              parking: project.unitMap.parking,
            }
          : undefined,
        bn: text(shownText(project, "bn")),
        en: text(shownText(project, "en", en)),
      };
    });
    return appReply({ ok: true, projects });
  } catch (e) {
    console.error("[app/projects]", e instanceof Error ? e.message : e);
    return appReply({ ok: false, code: "failed" }, 500);
  }
}
