import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import { PRIVACY_EN } from "@/lib/legal";

const PAGE_TITLE = "Privacy Policy | Promise City";
const PAGE_DESC =
  "Privacy policy of the Promise City app and the promisepd.com website: what information we take, why, who we share it with, how long we keep it and how to ask for deletion.";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESC,
  alternates: {
    canonical: "/en/privacy",
    languages: { "bn-BD": "/privacy", en: "/en/privacy" },
  },
};

/** Public, open without a login: Google Play links to this page and the
 *  Promise City app opens it. The text lives in src/lib/legal.ts. */
export default function PrivacyPageEn() {
  return <LegalPage text={PRIVACY_EN} locale="en" />;
}
