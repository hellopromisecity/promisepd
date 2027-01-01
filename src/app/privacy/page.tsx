import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import { PRIVACY_BN } from "@/lib/legal";

const PAGE_TITLE = "প্রাইভেসি পলিসি | Promise City";
const PAGE_DESC =
  "প্রমিস সিটি অ্যাপ ও promisepd.com ওয়েবসাইটের প্রাইভেসি পলিসি: আমরা কোন তথ্য নিই, কেন নিই, কার সাথে ভাগ করি, কতদিন রাখি এবং কীভাবে মুছে ফেলতে বলবেন।";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESC,
  alternates: {
    canonical: "/privacy",
    languages: { "bn-BD": "/privacy", en: "/en/privacy" },
  },
};

/** Public, open without a login: Google Play links to this page and the
 *  Promise City app opens it. The text lives in src/lib/legal.ts. */
export default function PrivacyPage() {
  return <LegalPage text={PRIVACY_BN} locale="bn" />;
}
