import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import { DELETION_BN } from "@/lib/legal";

const PAGE_TITLE = "অ্যাকাউন্ট মুছে ফেলার অনুরোধ | Promise City";
const PAGE_DESC =
  "প্রমিস সিটি অ্যাকাউন্ট ও তার সাথে যুক্ত তথ্য মুছে ফেলার অনুরোধ কীভাবে করবেন, কী মুছে যায় এবং কী রাখা হয়।";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESC,
  alternates: {
    canonical: "/account-deletion",
    languages: { "bn-BD": "/account-deletion", en: "/en/account-deletion" },
  },
};

/** Public, open without a login: Google Play links to this page and the
 *  Promise City app opens it. The text lives in src/lib/legal.ts. */
export default function AccountDeletionPage() {
  return <LegalPage text={DELETION_BN} locale="bn" />;
}
