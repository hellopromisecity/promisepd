import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import { DELETION_EN } from "@/lib/legal";

const PAGE_TITLE = "Request account deletion | Promise City";
const PAGE_DESC =
  "How to ask for your Promise City account and the data linked to it to be deleted, what is deleted and what is kept.";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESC,
  alternates: {
    canonical: "/en/account-deletion",
    languages: { "bn-BD": "/account-deletion", en: "/en/account-deletion" },
  },
};

/** Public, open without a login: Google Play links to this page and the
 *  Promise City app opens it. The text lives in src/lib/legal.ts. */
export default function AccountDeletionPageEn() {
  return <LegalPage text={DELETION_EN} locale="en" />;
}
