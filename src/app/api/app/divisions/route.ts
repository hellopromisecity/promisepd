import { appOptions, appReply } from "@/lib/app-api";
import { DIVISIONS, DIVISION_IMAGE, DIVISION_LOGO } from "@/lib/site";
import { DIVISION_DETAIL_EN, DIVISION_EN } from "@/lib/site.en";

/** Mobile app: the company's divisions, with the same wording as the site's
 *  division pages, in both languages at once (so the answer can be cached
 *  whatever language the app is in).  Image paths are site-relative.
 *
 *  GET → 200 { ok: true, divisions: [{ slug, accent, logo, image, bn: {...}, en: {...} }] } */
export const revalidate = 3600;

export function OPTIONS() {
  return appOptions();
}

export function GET() {
  const divisions = DIVISIONS.map((d) => {
    const en = DIVISION_EN[d.slug];
    const detail = DIVISION_DETAIL_EN[d.slug];
    const features = (list: { title: string; description: string; points: string[] }[]) =>
      list.map((f) => ({ title: f.title, description: f.description, points: f.points }));
    return {
      slug: d.slug,
      accent: d.accent,
      logo: DIVISION_LOGO[d.slug] ?? null,
      image: DIVISION_IMAGE[d.slug] ?? null,
      bn: {
        name: d.nameBn,
        tagline: d.tagline,
        description: d.description,
        longDescription: d.longDescription,
        features: features(d.features),
        highlights: d.highlights,
      },
      // The same fallbacks the site's own English page uses.
      en: {
        name: en?.name ?? d.nameEn,
        tagline: en?.tagline ?? d.tagline,
        description: en?.description ?? d.description,
        longDescription: detail?.long ?? d.longDescription,
        features: features(detail?.features ?? d.features),
        highlights: en?.highlights ?? d.highlights,
      },
    };
  });
  return appReply({ ok: true, divisions });
}
