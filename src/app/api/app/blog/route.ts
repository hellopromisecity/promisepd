import { appOptions, appReply } from "@/lib/app-api";
import { BLOG_COVER, CATEGORY_META } from "@/lib/blog";
import { BLOG_EN, formatDateEn } from "@/lib/blog.en";
import { getAllPublicPosts, getViewCounts, withViewCounts } from "@/lib/blog-db";

/** Mobile app: the blog list — every published post (built-in + written in
 *  the dashboard), newest first, without the article bodies.  The app opens
 *  an article on the site itself (/blog/<slug>), so it always reads exactly
 *  what the site shows.  Both languages are sent at once so the answer can be
 *  cached; cover paths may be site-relative or full URLs.
 *
 *  GET → 200 { ok: true, posts: [{ slug, cover, iso, readingMinutes, views, featured,
 *                                  bn: { title, excerpt, date, category }, en: {...} }] } */
export const revalidate = 60;

export function OPTIONS() {
  return appOptions();
}

export async function GET() {
  const [all, counts] = await Promise.all([getAllPublicPosts(), getViewCounts()]);
  const posts = withViewCounts(all, counts).map((p) => {
    const en = BLOG_EN[p.slug];
    const category = CATEGORY_META[p.category];
    return {
      slug: p.slug,
      cover: p.cover ?? BLOG_COVER[p.slug] ?? null,
      iso: p.iso,
      readingMinutes: p.readingMinutes,
      views: p.views,
      featured: p.featured,
      bn: { title: p.title, excerpt: p.excerpt, date: p.date, category: category?.bn ?? p.category },
      // The same fallbacks the site's own English blog uses: an untranslated post shows in Bangla.
      en: {
        title: en?.title ?? p.titleEn ?? p.title,
        excerpt: en?.excerpt ?? p.excerptEn ?? p.excerpt,
        date: formatDateEn(p.iso),
        category: category?.en ?? p.category,
      },
    };
  });
  return appReply({ ok: true, posts });
}
