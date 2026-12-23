/** Official application forms — each is an exact replica of the
 *  company's real PDF form. The blank PDF pages are rasterised to
 *  WebP (scripts/rasterize-forms.mjs → /public/forms/<slug>-p<n>.webp)
 *  and used as the form background; the applicant's typed values are
 *  drawn on top (src/lib/form-draw.ts — the SAME drawing code for the
 *  live preview and for the PDF, so the two can never differ), and the
 *  result is emailed to the office.
 *
 *  Every position below was MEASURED on the page image (2026-12-23):
 *  the dotted lines, the grid boxes and the photo frames were located
 *  pixel by pixel on the 1785 × 2525 px pages, then written here as
 *  PERCENTAGES of the page (x of its width, y of its height), so they
 *  hold at any preview size. Do not nudge them by eye: if a form's
 *  artwork changes, measure the new image again.
 *
 *  Line field   top   = the top edge of its dotted line; the drawing code
 *                       puts the text baseline a fixed gap above it.
 *               left / width = the part of the line that is free to write
 *                       on (where a printed label covers the start of a
 *                       line, or another label sits on it, that part is
 *                       left out).
 *  Box field    boxes.cells = [centre x, width] of every printed box,
 *               boxes.cy / boxes.h = the row's vertical centre and inner
 *               height. One character goes in each box. */

export type FormFieldType = "text" | "tel" | "email" | "number" | "date";

/** Where a value is written on a line. */
export type LinePlace = {
  page: number; // 1-based page index
  top: number; // % from top — the dotted line (see the note above)
  left: number; // % from left — where writing can start
  width: number; // % wide — the free part of the line
};

/** The printed boxes a value is written into.
 *  - "digits": one character per box (NID / passport, mobile).
 *  - "date": the value is DDMMYYYY → day, month, year, one per box. */
export type BoxRow = {
  mode: "digits" | "date";
  cy: number; // % from top — vertical centre of the boxes
  h: number; // % of page height — inner height of the boxes
  cells: [number, number][]; // per box: [centre x %, width %]
};

export type FormField = {
  key: string;
  label: string;
  type: FormFieldType;
  /** Section grouping for the data-entry UI. */
  group: string;
  required?: boolean;
  placeholder?: string;
  /** Placement on the form image. */
  pos: LinePlace & { boxes?: BoxRow };
};

/** A photo the applicant uploads, painted into a ছবি frame (its inside). */
export type PhotoBox = {
  key: string; // "applicant" | "nominee" | "attestor"
  label: string;
  note: string;
  page: number;
  left: number;
  top: number;
  width: number;
  height: number;
};

/** A value typed once and written a second time elsewhere — the
 *  applicant's name in the pledge on page 2, for example. */
export type Mirror = LinePlace & { from: string };

/** A signature place: the name in a handwriting font, centred on the
 *  signature rule (`top` = the rule; where the form prints only a caption,
 *  a little above the caption), followed by today's date when `withDate`. */
export type SignaturePlace = {
  id: string;
  who: "applicant" | "fixed";
  value?: string; // for who === "fixed"
  page: number;
  left: number;
  top: number;
  width: number;
  withDate?: boolean;
};

export type FormDef = {
  slug: string;
  nameBn: string;
  shortBn: string;
  description: string;
  accent: "red" | "blue" | "ash";
  /** Ordered page background images (WebP). */
  pages: string[];
  /** True once fields are mapped + calibrated. */
  ready: boolean;
  fields: FormField[];
  photos?: PhotoBox[];
  mirrors?: Mirror[];
  signatures?: SignaturePlace[];
  /** Uploaded ID docs appended as extra PDF pages (full-page image). */
  documents?: { key: string; label: string }[];
};

/** Every form page is rasterised at this size. */
export const FORM_PAGE_W = 1785;
export const FORM_PAGE_H = 2525;

export const FORMS: FormDef[] = [
  {
    slug: "flat-allocation",
    nameBn: "ফ্ল্যাট বরাদ্দের আবেদন ফরম",
    shortBn: "ফ্ল্যাট বরাদ্দ",
    description:
      "আহবাব রিয়েল এস্টেটের ফ্ল্যাট বুকিং ও বরাদ্দের জন্য আবেদন ফরম — আবেদনকারী, নমিনি ও অফিসিয়াল তথ্যসহ।",
    accent: "blue",
    pages: ["/forms/flat-allocation-p1.webp", "/forms/flat-allocation-p2.webp"],
    ready: true,
    fields: [
      // ── আবেদনকারীর তথ্য ──
      { key: "file_no", label: "ফাইল নং", type: "text", group: "আবেদনকারীর তথ্য", placeholder: "অফিস পূরণ করবে — খালি রাখুন", pos: { page: 1, top: 18.5, left: 15.52, width: 11.32 } },
      { key: "name", label: "নাম", type: "text", group: "আবেদনকারীর তথ্য", required: true, pos: { page: 1, top: 20.48, left: 11.15, width: 42.86 } },
      { key: "profession", label: "পেশা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 20.48, left: 61.34, width: 13 } },
      { key: "blood", label: "রক্তের গ্রুপ", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 20.4, left: 86.44, width: 7.11 } },
      { key: "father", label: "পিতা/স্বামী", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 23.45, left: 16.64, width: 38.26 } },
      { key: "mother", label: "মাতা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 23.49, left: 61.74, width: 31.82 } },
      { key: "present_addr", label: "বর্তমান ঠিকানা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 26.53, left: 19.83, width: 74.4 } },
      { key: "permanent_addr", label: "স্থায়ী ঠিকানা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 29.47, left: 17.65, width: 76.47 } },
      { key: "dob", label: "জন্ম তারিখ (DDMMYYYY)", type: "text", group: "আবেদনকারীর তথ্য", placeholder: "১৫০৩১৯৯০", pos: { page: 1, top: 33.07, left: 17.09, width: 14.01, boxes: { mode: "date", cy: 33.07, h: 2.3, cells: [[18.91, 3.53], [22.58, 3.59], [27.79, 6.72]] } } },
      { key: "nid", label: "NID/পাসপোর্ট নং", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 33.01, left: 47.11, width: 46.83, boxes: { mode: "digits", cy: 33.01, h: 2.81, cells: [[48.71, 3.19], [52.07, 3.31], [55.63, 3.59], [59.3, 3.53], [62.97, 3.59], [66.61, 3.59], [70.25, 3.59], [73.92, 3.53], [77.56, 3.53], [81.23, 3.59], [84.87, 3.59], [88.52, 3.59], [92.18, 3.53]] } } },
      { key: "mobile", label: "মোবাইল নং", type: "tel", group: "আবেদনকারীর তথ্য", required: true, pos: { page: 1, top: 36.61, left: 16.41, width: 34.85, boxes: { mode: "digits", cy: 36.61, h: 2.5, cells: [[17.84, 2.75], [20.78, 2.91], [23.92, 3.14], [27.17, 3.14], [30.39, 3.08], [33.61, 3.14], [36.81, 3.14], [40.06, 3.14], [43.25, 3.14], [46.5, 3.14], [49.69, 3.14]] } } },
      { key: "email", label: "ই-মেইল", type: "email", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 37.07, left: 60.11, width: 33.84 } },
      // ── নমিনির তথ্য ──
      { key: "n_name", label: "নমিনির নাম", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 44.48, left: 11.37, width: 41.12 } },
      { key: "n_profession", label: "নমিনির পেশা", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 44.44, left: 59.38, width: 16.75 } },
      { key: "n_blood", label: "নমিনির রক্তের গ্রুপ", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 47.56, left: 16.86, width: 9.3 } },
      { key: "n_relation", label: "সম্পর্ক", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 47.56, left: 34.12, width: 15.69 } },
      { key: "n_dob", label: "নমিনির জন্ম তারিখ (DDMMYYYY)", type: "text", group: "নমিনির তথ্য", placeholder: "১০০৫১৯৯২", pos: { page: 1, top: 48.28, left: 62.02, width: 14.01, boxes: { mode: "date", cy: 48.28, h: 2.22, cells: [[63.84, 3.53], [67.51, 3.59], [72.69, 6.67]] } } },
      { key: "n_father", label: "নমিনির পিতা/স্বামী", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 50.77, left: 16.53, width: 31.2 } },
      { key: "n_mother", label: "নমিনির মাতা", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 50.77, left: 54.12, width: 23.25 } },
      { key: "n_present_addr", label: "নমিনির বর্তমান ঠিকানা", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 53.98, left: 21.18, width: 55.41 } },
      { key: "n_permanent_addr", label: "নমিনির স্থায়ী ঠিকানা", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 57.07, left: 19.22, width: 74.79 } },
      { key: "n_nid", label: "নমিনির NID/পাসপোর্ট নং", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 61.05, left: 23.08, width: 50.7, boxes: { mode: "digits", cy: 61.05, h: 2.81, cells: [[24.87, 3.47], [28.52, 3.59], [32.32, 3.92], [36.3, 3.81], [40.25, 3.87], [44.2, 3.81], [48.15, 3.87], [52.1, 3.81], [56.05, 3.87], [59.97, 3.87], [63.95, 3.87], [67.87, 3.87], [71.85, 3.87]] } } },
      { key: "n_mobile", label: "নমিনির মোবাইল নং", type: "tel", group: "নমিনির তথ্য", pos: { page: 1, top: 64.65, left: 19.05, width: 54.62, boxes: { mode: "digits", cy: 64.65, h: 2.42, cells: [[21.29, 4.37], [25.91, 4.65], [30.84, 4.99], [35.91, 4.93], [40.95, 4.93], [45.99, 4.93], [51.04, 4.93], [56.08, 4.93], [61.12, 4.93], [66.16, 4.93], [71.2, 4.93]] } } },
      // ── অফিসিয়াল তথ্য ──
      { key: "ref", label: "রেফারেন্স", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 72.91, left: 15.07, width: 32.94 } },
      { key: "project", label: "প্রজেক্টের নাম", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 72.91, left: 61.51, width: 32.38 } },
      { key: "location", label: "অবস্থান", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 76.28, left: 13.5, width: 26.78 } },
      { key: "flat_size", label: "ফ্ল্যাট সাইজ", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 76.28, left: 51.82, width: 11.82 } },
      { key: "block", label: "ব্লক নং", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 76.28, left: 71.99, width: 6.89 } },
      { key: "road", label: "রোড নং", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 76.28, left: 87.39, width: 6.78 } },
      { key: "plot", label: "প্লট নং", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 79.68, left: 13, width: 14.62 } },
      { key: "flat_no", label: "ফ্ল্যাট নং", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 79.68, left: 36.36, width: 6.89 } },
      { key: "payment_type", label: "পেমেন্টের ধরণ", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 79.68, left: 58.21, width: 14.62 } },
      { key: "onetime", label: "এককালীন", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 79.68, left: 82.07, width: 11.99 } },
      { key: "installment", label: "কিস্তি", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 83.13, left: 11.43, width: 16.86 } },
      { key: "booking_money", label: "বুকিং মানি", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 83.17, left: 39.61, width: 18.49 } },
      { key: "monthly", label: "প্রতি মাসের কিস্তি", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 83.25, left: 74.4, width: 19.61 } },
      { key: "total", label: "মোট মূল্য", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 86.53, left: 15.91, width: 24.03 } },
      { key: "in_words", label: "কথায়", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 86.53, left: 46.83, width: 47.34 } },
    ],
    photos: [
      { key: "applicant", label: "আবেদনকারীর ছবি", note: "৪০০×৪০০ px · পাসপোর্ট সাইজ রঙিন · সর্বোচ্চ ৫ MB", page: 1, left: 80.11, top: 1.03, width: 13.5, height: 12.32 },
      { key: "nominee", label: "নমিনির ছবি", note: "৪০০×৪০০ px · পাসপোর্ট সাইজ রঙিন · সর্বোচ্চ ৫ MB", page: 1, left: 77.48, top: 39.68, width: 16.53, height: 13.39 },
    ],
    signatures: [
      { id: "applicant_sig", who: "applicant", page: 1, left: 77.31, top: 64.63, width: 16.02, withDate: true },
      { id: "applicant_sig2", who: "applicant", page: 2, left: 8.96, top: 89.07, width: 28.12, withDate: true },
      { id: "director_sig2", who: "fixed", value: "MD. Kamrul Hasan", page: 2, left: 63.14, top: 89.07, width: 28.96 },
    ],
    documents: [
      { key: "applicant_nid", label: "আবেদনকারীর NID / পাসপোর্ট" },
      { key: "nominee_nid", label: "নমিনির NID / পাসপোর্ট" },
    ],
  },
  {
    slug: "investment",
    nameBn: "বিনিয়োগ ফরম",
    shortBn: "বিনিয়োগ",
    description:
      "প্রমিস ইন্টারন্যাশনালে সঞ্চয় ও বিনিয়োগের আবেদন ফরম।",
    accent: "blue",
    pages: ["/forms/investment-p1.webp", "/forms/investment-p2.webp"],
    ready: true,
    fields: [
      // ── আবেদনকারীর তথ্য ──
      { key: "file_no", label: "ফাইল নং", type: "text", group: "আবেদনকারীর তথ্য", placeholder: "অফিস পূরণ করবে — খালি রাখুন", pos: { page: 1, top: 19.76, left: 15.52, width: 17.93 } },
      { key: "name", label: "নাম", type: "text", group: "আবেদনকারীর তথ্য", required: true, pos: { page: 1, top: 21.74, left: 11.2, width: 43.19 } },
      { key: "profession", label: "পেশা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 21.74, left: 60.28, width: 14.73 } },
      { key: "blood", label: "রক্তের গ্রুপ", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 21.66, left: 87.34, width: 6.61 } },
      { key: "father", label: "পিতা/স্বামী", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 24.99, left: 16.75, width: 38.54 } },
      { key: "mother", label: "মাতা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 25.03, left: 62.35, width: 31.48 } },
      { key: "present_addr", label: "বর্তমান ঠিকানা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 28.32, left: 19.94, width: 73.89 } },
      { key: "permanent_addr", label: "স্থায়ী ঠিকানা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 31.52, left: 17.82, width: 75.91 } },
      { key: "dob", label: "জন্ম তারিখ (DDMMYYYY)", type: "text", group: "আবেদনকারীর তথ্য", placeholder: "১৫০৩১৯৯০", pos: { page: 1, top: 35.45, left: 17.2, width: 14.23, boxes: { mode: "date", cy: 35.45, h: 2.53, cells: [[19.05, 3.59], [22.75, 3.59], [28.01, 6.72]] } } },
      { key: "nid", label: "NID/পাসপোর্ট নং", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 35.37, left: 47.51, width: 46.5, boxes: { mode: "digits", cy: 35.37, h: 3.09, cells: [[49.16, 3.19], [52.46, 3.31], [55.99, 3.53], [59.64, 3.53], [63.25, 3.47], [66.86, 3.53], [70.5, 3.53], [74.09, 3.53], [77.73, 3.53], [81.37, 3.53], [84.96, 3.53], [88.6, 3.53], [92.24, 3.53]] } } },
      { key: "mobile", label: "মোবাইল নং", type: "tel", group: "আবেদনকারীর তথ্য", required: true, pos: { page: 1, top: 39.29, left: 16.53, width: 35.24, boxes: { mode: "digits", cy: 39.29, h: 2.69, cells: [[17.96, 2.75], [20.92, 2.97], [24.12, 3.19], [27.39, 3.14], [30.64, 3.14], [33.89, 3.14], [37.14, 3.14], [40.39, 3.14], [43.67, 3.19], [46.92, 3.19], [50.17, 3.19]] } } },
      { key: "email", label: "ই-মেইল", type: "email", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 39.76, left: 60.9, width: 32.89 } },
      // ── নমিনির তথ্য ──
      { key: "n_name", label: "নমিনির নাম", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 47.84, left: 11.76, width: 41.29 } },
      { key: "n_profession", label: "নমিনির পেশা", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 51.21, left: 34.68, width: 15.74 } },
      { key: "n_blood", label: "নমিনির রক্তের গ্রুপ", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 51.21, left: 17.25, width: 9.36 } },
      { key: "n_relation", label: "সম্পর্ক", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 47.8, left: 61.96, width: 14.68 } },
      { key: "n_dob", label: "নমিনির জন্ম তারিখ (DDMMYYYY)", type: "text", group: "নমিনির তথ্য", placeholder: "১০০৫২০০০", pos: { page: 1, top: 51.98, left: 62.75, width: 14.06, boxes: { mode: "date", cy: 51.98, h: 2.42, cells: [[64.57, 3.53], [68.24, 3.59], [73.5, 6.72]] } } },
      { key: "n_father", label: "নমিনির পিতা/স্বামী", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 54.69, left: 16.92, width: 31.32 } },
      { key: "n_mother", label: "নমিনির মাতা", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 54.69, left: 54.96, width: 23.08 } },
      { key: "n_present_addr", label: "নমিনির বর্তমান ঠিকানা", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 58.02, left: 21.62, width: 55.63 } },
      { key: "n_permanent_addr", label: "নমিনির স্থায়ী ঠিকানা", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 61.54, left: 19.66, width: 73.89 } },
      { key: "n_nid", label: "নমিনির NID/পাসপোর্ট নং", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 65.88, left: 23.47, width: 51.6, boxes: { mode: "digits", cy: 65.88, h: 3.05, cells: [[25.27, 3.47], [28.94, 3.64], [32.86, 3.98], [36.92, 3.92], [40.95, 3.92], [44.93, 3.92], [48.96, 3.92], [53, 3.92], [57.03, 3.92], [61.01, 3.92], [65.04, 3.92], [69.08, 3.92], [73.11, 3.92]] } } },
      { key: "n_mobile", label: "নমিনির মোবাইল নং", type: "tel", group: "নমিনির তথ্য", pos: { page: 1, top: 69.78, left: 19.33, width: 55.63, boxes: { mode: "digits", cy: 69.78, h: 2.61, cells: [[21.6, 4.43], [26.3, 4.76], [31.34, 5.1], [36.47, 5.04], [41.62, 5.04], [46.78, 5.04], [51.88, 5.04], [57.03, 5.04], [62.18, 5.04], [67.28, 5.04], [72.44, 5.04]] } } },
      // ── অফিসিয়াল তথ্য ──
      { key: "ref", label: "রেফারেন্স", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 80.51, left: 15.24, width: 39.89 } },
      { key: "invest_method", label: "বিনিয়োগ পদ্ধতি", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 84.48, left: 20.34, width: 73.73 } },
      { key: "invest_start", label: "বিনিয়োগ শুরুর তারিখ", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 88.08, left: 25.99, width: 18.99 } },
      { key: "invest_end", label: "মেয়াদ উত্তীর্ণের তারিখ", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 88.12, left: 66.16, width: 28.07 } },
    ],
    photos: [
      { key: "applicant", label: "আবেদনকারীর ছবি", note: "৪০০×৪০০ px · পাসপোর্ট সাইজ রঙিন · সর্বোচ্চ ৫ MB", page: 1, left: 80.45, top: 1.23, width: 13.45, height: 12.32 },
      { key: "nominee", label: "নমিনির ছবি", note: "৪০০×৪০০ px · পাসপোর্ট সাইজ রঙিন · সর্বোচ্চ ৫ MB", page: 1, left: 78.1, top: 43.33, width: 15.8, height: 13.78 },
    ],
    mirrors: [
      { from: "name", page: 2, top: 68.51, left: 13.61, width: 39.16 },
    ],
    signatures: [
      { id: "applicant_sig", who: "applicant", page: 1, left: 77.42, top: 69.78, width: 16.13, withDate: true },
      { id: "applicant_sig2", who: "applicant", page: 2, left: 9.02, top: 88.24, width: 28.63, withDate: true },
    ],
    documents: [
      { key: "applicant_nid", label: "আবেদনকারীর NID / পাসপোর্ট" },
      { key: "nominee_nid", label: "নমিনির NID / পাসপোর্ট" },
    ],
  },
  {
    slug: "promise-city",
    nameBn: "প্রমিস সিটি ফরম",
    shortBn: "প্রমিস সিটি",
    description:
      "প্রমিস সিটি প্রকল্পে জমি/প্লট বুকিংয়ের আবেদন ফরম।",
    accent: "red",
    pages: ["/forms/promise-city-p1.webp", "/forms/promise-city-p2.webp"],
    ready: true,
    fields: [
      // ── আবেদনকারীর তথ্য ──
      { key: "file_no", label: "ফাইল নং", type: "text", group: "আবেদনকারীর তথ্য", placeholder: "অফিস পূরণ করবে — খালি রাখুন", pos: { page: 1, top: 20.08, left: 15.57, width: 13.89 } },
      { key: "name", label: "নাম", type: "text", group: "আবেদনকারীর তথ্য", required: true, pos: { page: 1, top: 21.74, left: 12.61, width: 45.38 } },
      { key: "profession", label: "পেশা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 21.74, left: 64.2, width: 12.61 } },
      { key: "blood", label: "রক্তের গ্রুপ", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 21.66, left: 88.4, width: 8.46 } },
      { key: "father", label: "পিতা/স্বামী", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 24.99, left: 17.98, width: 37.09 } },
      { key: "mother", label: "মাতা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 25.03, left: 61.74, width: 35.07 } },
      { key: "present_addr", label: "বর্তমান ঠিকানা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 28.32, left: 21.06, width: 75.91 } },
      { key: "permanent_addr", label: "স্থায়ী ঠিকানা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 31.52, left: 18.99, width: 77.87 } },
      { key: "dob", label: "জন্ম তারিখ (DDMMYYYY)", type: "text", group: "আবেদনকারীর তথ্য", placeholder: "১৫০৩১৯৯০", pos: { page: 1, top: 35.45, left: 18.38, width: 13.67, boxes: { mode: "date", cy: 35.45, h: 2.53, cells: [[20.17, 3.47], [23.73, 3.42], [28.8, 6.5]] } } },
      { key: "nid", label: "NID/পাসপোর্ট নং", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 35.39, left: 47.51, width: 44.59, boxes: { mode: "digits", cy: 35.39, h: 3.05, cells: [[49.08, 3.03], [52.27, 3.14], [55.66, 3.42], [59.13, 3.42], [62.61, 3.42], [66.08, 3.42], [69.55, 3.42], [73.03, 3.42], [76.53, 3.36], [80, 3.36], [83.47, 3.36], [86.95, 3.36], [90.42, 3.36]] } } },
      { key: "mobile", label: "মোবাইল নং", type: "tel", group: "আবেদনকারীর তথ্য", required: true, pos: { page: 1, top: 39.31, left: 17.7, width: 33.89, boxes: { mode: "digits", cy: 39.31, h: 2.73, cells: [[19.13, 2.63], [21.99, 2.86], [25.04, 3.03], [28.18, 3.03], [31.32, 3.03], [34.45, 3.03], [37.54, 3.03], [40.67, 3.03], [43.81, 3.03], [46.95, 3.03], [50.06, 3.08]] } } },
      { key: "email", label: "ই-মেইল", type: "email", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 39.76, left: 60.39, width: 36.3 } },
      // ── নমিনির তথ্য ──
      { key: "n_name", label: "নমিনির নাম", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 46.77, left: 13, width: 43.64 } },
      { key: "n_relation", label: "সম্পর্ক", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 46.73, left: 64.71, width: 15.74 } },
      { key: "n_father", label: "নমিনির পিতা/স্বামী", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 50.3, left: 18.04, width: 29.8 } },
      { key: "n_mother", label: "নমিনির মাতা", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 50.3, left: 52.94, width: 28.57 } },
      { key: "n_present_addr", label: "নমিনির বর্তমান ঠিকানা", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 53.66, left: 22.58, width: 58.94 } },
      { key: "n_permanent_addr", label: "নমিনির স্থায়ী ঠিকানা", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 57.03, left: 20.67, width: 60.84 } },
      { key: "n_nid", label: "নমিনির NID/পাসপোর্ট নং", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 61.39, left: 24.31, width: 49.86, boxes: { mode: "digits", cy: 61.39, h: 3.09, cells: [[26.08, 3.42], [29.61, 3.53], [33.39, 3.81], [37.31, 3.81], [41.18, 3.81], [45.07, 3.75], [48.94, 3.75], [52.83, 3.81], [56.72, 3.75], [60.59, 3.75], [64.48, 3.81], [68.35, 3.81], [72.24, 3.75]] } } },
      { key: "n_mobile", label: "নমিনির মোবাইল নং", type: "tel", group: "নমিনির তথ্য", pos: { page: 1, top: 65.29, left: 20.34, width: 53.73, boxes: { mode: "digits", cy: 65.29, h: 2.57, cells: [[22.52, 4.26], [27.06, 4.59], [31.93, 4.93], [36.89, 4.87], [41.88, 4.87], [46.81, 4.87], [51.76, 4.82], [56.72, 4.87], [61.68, 4.82], [66.64, 4.87], [71.6, 4.82]] } } },
      // ── অফিসিয়াল তথ্য ──
      { key: "ref", label: "রেফারেন্স", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 71.68, left: 17.87, width: 18.94 } },
      { key: "off_file_no", label: "ফাইল নং", type: "text", group: "অফিসিয়াল তথ্য", placeholder: "অফিস পূরণ করবে", pos: { page: 1, top: 71.68, left: 73.56, width: 23.03 } },
      { key: "project", label: "প্রজেক্টের নাম", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 74.73, left: 20.11, width: 19.66 } },
      { key: "location", label: "অবস্থান", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 74.77, left: 49.19, width: 47.73 } },
      { key: "block", label: "ব্লক নং", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 77.94, left: 14.96, width: 7.62 } },
      { key: "road", label: "রোড নং", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 77.94, left: 30.76, width: 9.97 } },
      { key: "plot", label: "প্লট নং", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 77.94, left: 47.79, width: 9.92 } },
      { key: "plot_size", label: "প্লট সাইজ", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 77.94, left: 68.96, width: 27.73 } },
      { key: "payment_type", label: "পেমেন্টের ধরণ", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 81.27, left: 21.79, width: 30.03 } },
      { key: "installment_amount", label: "কিস্তির পরিমাণ", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 81.39, left: 66.22, width: 30.48 } },
      { key: "monthly", label: "মাসিক কিস্তি", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 84.87, left: 20.22, width: 18.54 } },
      { key: "yearly", label: "বার্ষিক কিস্তি", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 84.99, left: 50.87, width: 16.97 } },
      { key: "booking_money", label: "বুকিং মানি", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 84.99, left: 78.77, width: 18.04 } },
      { key: "total", label: "মোট মূল্য", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 88.59, left: 17.48, width: 23.47 } },
      { key: "in_words", label: "কথায়", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 88.59, left: 48.63, width: 48.29 } },
    ],
    photos: [
      { key: "applicant", label: "আবেদনকারীর ছবি", note: "৪০০×৪০০ px · পাসপোর্ট সাইজ রঙিন · সর্বোচ্চ ৫ MB", page: 1, left: 81.4, top: 1.5, width: 15.18, height: 13.78 },
      { key: "nominee", label: "নমিনির ছবি", note: "৪০০×৪০০ px · পাসপোর্ট সাইজ রঙিন · সর্বোচ্চ ৫ MB", page: 1, left: 81.57, top: 43.33, width: 15.24, height: 13.82 },
    ],
    signatures: [
      { id: "applicant_sig", who: "applicant", page: 1, left: 78.77, top: 64.2, width: 15.57, withDate: true },
      { id: "applicant_sig2", who: "applicant", page: 2, left: 6.22, top: 91.88, width: 29.3, withDate: true },
    ],
    documents: [
      { key: "applicant_nid", label: "আবেদনকারীর NID / পাসপোর্ট" },
      { key: "nominee_nid", label: "নমিনির NID / পাসপোর্ট" },
    ],
  },
  {
    slug: "fuzala-tower",
    nameBn: "ফুজালা টাওয়ার ফরম",
    shortBn: "ফুজালা টাওয়ার",
    description:
      "ফুজালা টাওয়ারে ফ্ল্যাট/শেয়ার বুকিংয়ের আবেদন ফরম।",
    accent: "red",
    pages: ["/forms/fuzala-tower-p1.webp", "/forms/fuzala-tower-p2.webp"],
    ready: true,
    fields: [
      // ── আবেদনকারীর তথ্য ──
      { key: "file_no", label: "ফাইল নং", type: "text", group: "আবেদনকারীর তথ্য", placeholder: "অফিস পূরণ করবে — খালি রাখুন", pos: { page: 1, top: 21.86, left: 15.29, width: 30.03 } },
      { key: "name", label: "নাম", type: "text", group: "আবেদনকারীর তথ্য", required: true, pos: { page: 1, top: 23.72, left: 11.15, width: 42.86 } },
      { key: "profession", label: "পেশা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 23.72, left: 61.34, width: 13 } },
      { key: "blood", label: "রক্তের গ্রুপ", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 23.64, left: 86.44, width: 7.17 } },
      { key: "father", label: "পিতা/স্বামী", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 26.81, left: 16.64, width: 38.26 } },
      { key: "mother", label: "মাতা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 26.85, left: 61.74, width: 31.82 } },
      { key: "present_addr", label: "বর্তমান ঠিকানা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 30.02, left: 19.83, width: 74.4 } },
      { key: "permanent_addr", label: "স্থায়ী ঠিকানা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 33.07, left: 17.65, width: 76.47 } },
      { key: "dob", label: "জন্ম তারিখ (DDMMYYYY)", type: "text", group: "আবেদনকারীর তথ্য", placeholder: "১৫০৩১৯৯০", pos: { page: 1, top: 36.81, left: 17.03, width: 14.12, boxes: { mode: "date", cy: 36.81, h: 2.42, cells: [[18.91, 3.53], [22.58, 3.59], [27.76, 6.67]] } } },
      { key: "nid", label: "NID/পাসপোর্ট নং", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 36.75, left: 47.06, width: 46.89, boxes: { mode: "digits", cy: 36.75, h: 2.93, cells: [[48.71, 3.19], [52.07, 3.31], [55.63, 3.59], [59.3, 3.53], [62.94, 3.53], [66.61, 3.59], [70.25, 3.59], [73.92, 3.53], [77.56, 3.53], [81.23, 3.59], [84.87, 3.59], [88.54, 3.53], [92.18, 3.53]] } } },
      { key: "mobile", label: "মোবাইল নং", type: "tel", group: "আবেদনকারীর তথ্য", required: true, pos: { page: 1, top: 40.48, left: 16.36, width: 34.9, boxes: { mode: "digits", cy: 40.48, h: 2.61, cells: [[17.84, 2.75], [20.78, 2.91], [23.92, 3.14], [27.17, 3.14], [30.39, 3.08], [33.61, 3.14], [36.81, 3.14], [40.06, 3.14], [43.25, 3.14], [46.5, 3.14], [49.69, 3.14]] } } },
      { key: "email", label: "ই-মেইল", type: "email", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 40.95, left: 60.11, width: 33.84 } },
      // ── নমিনির তথ্য ──
      { key: "n_name", label: "নমিনির নাম", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 48.63, left: 11.37, width: 41.12 } },
      { key: "n_profession", label: "নমিনির পেশা", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 48.59, left: 59.38, width: 16.75 } },
      { key: "n_blood", label: "নমিনির রক্তের গ্রুপ", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 51.84, left: 16.81, width: 8.8 } },
      { key: "n_relation", label: "সম্পর্ক", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 51.84, left: 34.12, width: 15.69 } },
      { key: "n_dob", label: "নমিনির জন্ম তারিখ (DDMMYYYY)", type: "text", group: "নমিনির তথ্য", placeholder: "১০০৫২০০০", pos: { page: 1, top: 52.59, left: 62.02, width: 14.06, boxes: { mode: "date", cy: 52.59, h: 2.3, cells: [[63.84, 3.53], [67.51, 3.59], [72.69, 6.67]] } } },
      { key: "n_father", label: "নমিনির পিতা/স্বামী", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 55.17, left: 16.53, width: 31.2 } },
      { key: "n_mother", label: "নমিনির মাতা", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 55.17, left: 54.12, width: 23.25 } },
      { key: "n_present_addr", label: "নমিনির বর্তমান ঠিকানা", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 58.5, left: 21.18, width: 55.41 } },
      { key: "n_permanent_addr", label: "নমিনির স্থায়ী ঠিকানা", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 61.74, left: 19.22, width: 74.79 } },
      { key: "n_nid", label: "নমিনির NID/পাসপোর্ট নং", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 65.86, left: 23.14, width: 50.59, boxes: { mode: "digits", cy: 65.86, h: 2.93, cells: [[24.9, 3.42], [28.52, 3.59], [32.32, 3.92], [36.3, 3.81], [40.25, 3.87], [44.2, 3.81], [48.15, 3.87], [52.1, 3.81], [56.05, 3.87], [59.97, 3.87], [63.95, 3.87], [67.87, 3.87], [71.85, 3.87]] } } },
      { key: "n_mobile", label: "নমিনির মোবাইল নং", type: "tel", group: "নমিনির তথ্য", pos: { page: 1, top: 69.58, left: 19.05, width: 54.62, boxes: { mode: "digits", cy: 69.58, h: 2.46, cells: [[21.29, 4.37], [25.91, 4.65], [30.84, 4.99], [35.91, 4.93], [40.95, 4.93], [45.99, 4.93], [51.04, 4.93], [56.08, 4.93], [61.12, 4.93], [66.16, 4.93], [71.2, 4.93]] } } },
      // ── অফিসিয়াল তথ্য ──
      { key: "ref", label: "রেফারেন্স", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 78.42, left: 15.91, width: 39.55 } },
      { key: "off_file_no", label: "ফাইল নং", type: "text", group: "অফিসিয়াল তথ্য", placeholder: "অফিস পূরণ করবে", pos: { page: 1, top: 78.42, left: 66.22, width: 27.96 } },
      { key: "location", label: "অবস্থান", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 81.86, left: 14.51, width: 27.34 } },
      { key: "share_count", label: "শেয়ার সংখ্যা", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 81.86, left: 54.85, width: 9.64 } },
      { key: "payment_type", label: "পেমেন্টের ধরণ", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 81.86, left: 80.06, width: 14.06 } },
      { key: "installment", label: "কিস্তি", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 85.03, left: 11.93, width: 17.98 } },
      { key: "booking_money", label: "বুকিং মানি", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 85.07, left: 41.12, width: 18.49 } },
      { key: "monthly", label: "প্রতি মাসের কিস্তি", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 85.15, left: 77.09, width: 16.86 } },
      { key: "total", label: "মোট মূল্য", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 88.59, left: 15.91, width: 23.53 } },
      { key: "in_words", label: "কথায়", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 88.59, left: 46.83, width: 47.34 } },
    ],
    photos: [
      { key: "applicant", label: "আবেদনকারীর ছবি", note: "৪০০×৪০০ px · পাসপোর্ট সাইজ রঙিন · সর্বোচ্চ ৫ MB", page: 1, left: 82.18, top: 1.7, width: 13.5, height: 11.92 },
      { key: "nominee", label: "নমিনির ছবি", note: "৪০০×৪০০ px · পাসপোর্ট সাইজ রঙিন · সর্বোচ্চ ৫ MB", page: 1, left: 77.48, top: 43.64, width: 16.53, height: 13.9 },
    ],
    mirrors: [
      { from: "name", page: 2, top: 76, left: 12.04, width: 38.15 },
    ],
    signatures: [
      { id: "applicant_sig", who: "applicant", page: 1, left: 77.31, top: 69.58, width: 16.02, withDate: true },
      { id: "applicant_sig2", who: "applicant", page: 2, left: 7.23, top: 94.18, width: 28.12, withDate: true },
    ],
    documents: [
      { key: "applicant_nid", label: "আবেদনকারীর NID / পাসপোর্ট" },
      { key: "nominee_nid", label: "নমিনির NID / পাসপোর্ট" },
    ],
  },
  {
    slug: "fuzala-complex",
    nameBn: "ফুজালা কমপ্লেক্স ফরম",
    shortBn: "ফুজালা কমপ্লেক্স",
    description:
      "ফুজালা কমপ্লেক্সে ফ্ল্যাট বুকিংয়ের আবেদন ফরম।",
    accent: "blue",
    pages: ["/forms/fuzala-complex-p1.webp", "/forms/fuzala-complex-p2.webp"],
    ready: true,
    fields: [
      // ── আবেদনকারীর তথ্য ──
      { key: "file_no", label: "ফাইল নং", type: "text", group: "আবেদনকারীর তথ্য", placeholder: "অফিস পূরণ করবে — খালি রাখুন", pos: { page: 1, top: 20.83, left: 15.35, width: 10.59 } },
      { key: "name", label: "নাম", type: "text", group: "আবেদনকারীর তথ্য", required: true, pos: { page: 1, top: 22.77, left: 11.26, width: 42.75 } },
      { key: "profession", label: "পেশা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 22.81, left: 61.46, width: 12.94 } },
      { key: "blood", label: "রক্তের গ্রুপ", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 22.69, left: 86.55, width: 7.11 } },
      { key: "father", label: "পিতা/স্বামী", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 25.9, left: 16.75, width: 38.15 } },
      { key: "mother", label: "মাতা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 25.94, left: 61.85, width: 31.71 } },
      { key: "present_addr", label: "বর্তমান ঠিকানা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 29.11, left: 19.94, width: 74.12 } },
      { key: "permanent_addr", label: "স্থায়ী ঠিকানা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 32.16, left: 17.76, width: 76.25 } },
      { key: "dob", label: "জন্ম তারিখ (DDMMYYYY)", type: "text", group: "আবেদনকারীর তথ্য", placeholder: "১৫০৩১৯৯০", pos: { page: 1, top: 36.59, left: 17.2, width: 14.01, boxes: { mode: "date", cy: 36.59, h: 2.38, cells: [[19.02, 3.53], [22.69, 3.59], [27.87, 6.67]] } } },
      { key: "nid", label: "NID/পাসপোর্ট নং", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 36.51, left: 47.17, width: 46.89, boxes: { mode: "digits", cy: 36.51, h: 2.93, cells: [[48.82, 3.19], [52.18, 3.31], [55.74, 3.59], [59.41, 3.53], [63.05, 3.53], [66.72, 3.59], [70.36, 3.59], [74.03, 3.53], [77.68, 3.53], [81.34, 3.59], [84.99, 3.59], [88.63, 3.59], [92.3, 3.53]] } } },
      { key: "mobile", label: "মোবাইল নং", type: "tel", group: "আবেদনকারীর তথ্য", required: true, pos: { page: 1, top: 40.26, left: 16.47, width: 34.96, boxes: { mode: "digits", cy: 40.26, h: 2.57, cells: [[17.96, 2.75], [20.9, 2.91], [24.03, 3.14], [27.28, 3.14], [30.5, 3.08], [33.73, 3.14], [36.92, 3.14], [40.17, 3.14], [43.36, 3.14], [46.61, 3.14], [49.8, 3.14]] } } },
      { key: "email", label: "ই-মেইল", type: "email", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 40.71, left: 60.22, width: 33.78 } },
      // ── নমিনির তথ্য ──
      { key: "n_name", label: "নমিনির নাম", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 47.92, left: 11.48, width: 41.01 } },
      { key: "n_relation", label: "সম্পর্ক", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 47.88, left: 60.84, width: 13.56 } },
      { key: "n_blood", label: "নমিনির রক্তের গ্রুপ", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 51.17, left: 16.97, width: 9.24 } },
      { key: "n_profession", label: "নমিনির পেশা", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 51.17, left: 33.73, width: 16.19 } },
      { key: "n_dob", label: "নমিনির জন্ম তারিখ (DDMMYYYY)", type: "text", group: "নমিনির তথ্য", placeholder: "১০০৫২০০০", pos: { page: 1, top: 51.9, left: 62.13, width: 14.06, boxes: { mode: "date", cy: 51.9, h: 2.34, cells: [[63.95, 3.53], [67.62, 3.59], [72.8, 6.67]] } } },
      { key: "n_father", label: "নমিনির পিতা/স্বামী", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 54.46, left: 16.64, width: 31.09 } },
      { key: "n_mother", label: "নমিনির মাতা", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 54.46, left: 54.23, width: 23.25 } },
      { key: "n_present_addr", label: "নমিনির বর্তমান ঠিকানা", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 57.78, left: 21.29, width: 55.41 } },
      { key: "n_permanent_addr", label: "নমিনির স্থায়ী ঠিকানা", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 61.03, left: 19.33, width: 74.51 } },
      { key: "n_nid", label: "নমিনির NID/পাসপোর্ট নং", type: "text", group: "নমিনির তথ্য", pos: { page: 1, top: 65.64, left: 23.19, width: 50.7, boxes: { mode: "digits", cy: 65.64, h: 2.89, cells: [[24.99, 3.47], [28.63, 3.59], [32.44, 3.92], [36.41, 3.81], [40.36, 3.87], [44.31, 3.81], [48.26, 3.87], [52.21, 3.81], [56.16, 3.87], [60.08, 3.87], [64.06, 3.87], [67.98, 3.87], [71.96, 3.87]] } } },
      { key: "n_mobile", label: "নমিনির মোবাইল নং", type: "tel", group: "নমিনির তথ্য", pos: { page: 1, top: 69.37, left: 19.16, width: 54.62, boxes: { mode: "digits", cy: 69.37, h: 2.5, cells: [[21.4, 4.37], [26.02, 4.65], [30.95, 4.99], [36.02, 4.93], [41.06, 4.93], [46.11, 4.93], [51.15, 4.93], [56.19, 4.93], [61.23, 4.93], [66.27, 4.93], [71.29, 4.99]] } } },
      // ── অফিসিয়াল তথ্য ──
      { key: "ref", label: "রেফারেন্স", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 78.22, left: 16.02, width: 37.2 } },
      { key: "off_file_no", label: "ফাইল নং", type: "text", group: "অফিসিয়াল তথ্য", placeholder: "অফিস পূরণ করবে", pos: { page: 1, top: 78.22, left: 63.47, width: 30.59 } },
      { key: "location", label: "অবস্থান", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 81.66, left: 14.29, width: 25.04 } },
      { key: "share_count", label: "শেয়ার সংখ্যা", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 81.66, left: 52.61, width: 10.7 } },
      { key: "payment_type", label: "পেমেন্টের ধরণ", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 81.66, left: 78.15, width: 15.8 } },
      { key: "installment", label: "কিস্তির পরিমাণ", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 84.83, left: 19.78, width: 17.87 } },
      { key: "booking_money", label: "বুকিং মানি", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 84.87, left: 49.13, width: 18.43 } },
      { key: "monthly", label: "মাসিক কিস্তি", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 84.95, left: 80.22, width: 14.01 } },
      { key: "total", label: "মোট মূল্য", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 88.36, left: 16.02, width: 23.42 } },
      { key: "in_words", label: "কথায়", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 88.36, left: 46.95, width: 47.11 } },
    ],
    photos: [
      { key: "applicant", label: "আবেদনকারীর ছবি", note: "৪০০×৪০০ px · পাসপোর্ট সাইজ রঙিন · সর্বোচ্চ ৫ MB", page: 1, left: 82.58, top: 1.15, width: 13.5, height: 11.88 },
      { key: "nominee", label: "নমিনির ছবি", note: "৪০০×৪০০ px · পাসপোর্ট সাইজ রঙিন · সর্বোচ্চ ৫ MB", page: 1, left: 77.59, top: 43.21, width: 16.53, height: 13.9 },
    ],
    mirrors: [
      { from: "name", page: 2, top: 76.44, left: 11.76, width: 40.5 },
    ],
    signatures: [
      { id: "applicant_sig", who: "applicant", page: 1, left: 77.42, top: 69.35, width: 16.02, withDate: true },
      { id: "applicant_sig2", who: "applicant", page: 2, left: 6.5, top: 94.22, width: 28.57, withDate: true },
    ],
    documents: [
      { key: "applicant_nid", label: "আবেদনকারীর NID / পাসপোর্ট" },
      { key: "nominee_nid", label: "নমিনির NID / পাসপোর্ট" },
    ],
  },
  {
    slug: "marketing-director",
    nameBn: "মার্কেটিং ডিরেক্টর ফরম",
    shortBn: "মার্কেটিং ডিরেক্টর",
    description:
      "প্রমিস গ্রুপের মার্কেটিং ডিরেক্টর হিসেবে যোগদানের আবেদন ফরম।",
    accent: "ash",
    pages: ["/forms/marketing-director-p1.webp", "/forms/marketing-director-p2.webp"],
    ready: true,
    fields: [
      // ── আবেদনকারীর তথ্য ──
      { key: "name", label: "নাম", type: "text", group: "আবেদনকারীর তথ্য", required: true, pos: { page: 1, top: 22.1, left: 10.76, width: 42.13 } },
      { key: "profession", label: "পেশা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 22.1, left: 60.22, width: 12.77 } },
      { key: "blood", label: "রক্তের গ্রুপ", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 22.02, left: 84.99, width: 8.8 } },
      { key: "father", label: "পিতা/স্বামী", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 25.35, left: 11.82, width: 41.29 } },
      { key: "mother", label: "মাতা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 25.39, left: 60.62, width: 33.17 } },
      { key: "present_addr", label: "বর্তমান ঠিকানা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 28.71, left: 19.33, width: 74.51 } },
      { key: "permanent_addr", label: "স্থায়ী ঠিকানা", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 31.88, left: 17.2, width: 76.53 } },
      { key: "dob", label: "জন্ম তারিখ (DDMMYYYY)", type: "text", group: "আবেদনকারীর তথ্য", placeholder: "১৫০৩১৯৯০", pos: { page: 1, top: 35.82, left: 16.64, width: 13.84, boxes: { mode: "date", cy: 35.82, h: 2.5, cells: [[18.43, 3.47], [22.04, 3.53], [27.2, 6.55]] } } },
      { key: "nid", label: "NID/পাসপোর্ট নং", type: "text", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 35.74, left: 46.16, width: 47.68, boxes: { mode: "digits", cy: 35.74, h: 3.05, cells: [[47.84, 3.25], [51.26, 3.36], [54.87, 3.64], [58.6, 3.59], [62.32, 3.64], [66.02, 3.64], [69.75, 3.59], [73.47, 3.64], [77.17, 3.64], [80.9, 3.59], [84.59, 3.59], [88.32, 3.64], [92.02, 3.64]] } } },
      { key: "mobile", label: "মোবাইল নং", type: "tel", group: "আবেদনকারীর তথ্য", required: true, pos: { page: 1, top: 39.66, left: 15.97, width: 34.34, boxes: { mode: "digits", cy: 39.66, h: 2.73, cells: [[17.37, 2.69], [20.28, 2.91], [23.39, 3.08], [26.58, 3.08], [29.72, 3.08], [32.91, 3.08], [36.08, 3.03], [39.24, 3.08], [42.44, 3.08], [45.57, 3.08], [48.77, 3.08]] } } },
      { key: "email", label: "ই-মেইল", type: "email", group: "আবেদনকারীর তথ্য", pos: { page: 1, top: 40.12, left: 59.05, width: 34.79 } },
      // ── সত্যায়নকারীর তথ্য ──
      { key: "v_name", label: "সত্যায়নকারীর নাম", type: "text", group: "সত্যায়নকারীর তথ্য", pos: { page: 1, top: 49.27, left: 11.15, width: 64.37 } },
      { key: "v_profession", label: "সত্যায়নকারীর পেশা", type: "text", group: "সত্যায়নকারীর তথ্য", pos: { page: 1, top: 52.63, left: 10.76, width: 16.08 } },
      { key: "v_blood", label: "সত্যায়নকারীর রক্তের গ্রুপ", type: "text", group: "সত্যায়নকারীর তথ্য", pos: { page: 1, top: 52.63, left: 38.77, width: 9.13 } },
      { key: "v_dob", label: "সত্যায়নকারীর জন্ম তারিখ (DDMMYYYY)", type: "text", group: "সত্যায়নকারীর তথ্য", placeholder: "১০০৫২০০০", pos: { page: 1, top: 53.43, left: 60.22, width: 15.63, boxes: { mode: "date", cy: 53.43, h: 2.46, cells: [[62.27, 3.98], [66.3, 3.98], [72.13, 7.45]] } } },
      { key: "v_father", label: "সত্যায়নকারীর পিতা/স্বামী", type: "text", group: "সত্যায়নকারীর তথ্য", pos: { page: 1, top: 56.12, left: 11.54, width: 35.46 } },
      { key: "v_mother", label: "সত্যায়নকারীর মাতা", type: "text", group: "সত্যায়নকারীর তথ্য", pos: { page: 1, top: 56.12, left: 52.94, width: 22.8 } },
      { key: "v_present_addr", label: "সত্যায়নকারীর বর্তমান ঠিকানা", type: "text", group: "সত্যায়নকারীর তথ্য", pos: { page: 1, top: 59.6, left: 20.9, width: 55.8 } },
      { key: "v_permanent_addr", label: "সত্যায়নকারীর স্থায়ী ঠিকানা", type: "text", group: "সত্যায়নকারীর তথ্য", pos: { page: 1, top: 62.97, left: 18.94, width: 74.9 } },
      { key: "v_mobile", label: "সত্যায়নকারীর মোবাইল নং", type: "tel", group: "সত্যায়নকারীর তথ্য", pos: { page: 1, top: 67.03, left: 17.37, width: 59.72, boxes: { mode: "digits", cy: 67.03, h: 2.81, cells: [[19.78, 4.82], [24.85, 5.1], [30.25, 5.49], [35.77, 5.43], [41.32, 5.43], [46.81, 5.43], [52.35, 5.43], [57.84, 5.43], [63.39, 5.43], [68.88, 5.43], [74.43, 5.43]] } } },
      { key: "v_nid", label: "সত্যায়নকারীর NID/পাসপোর্ট নং", type: "text", group: "সত্যায়নকারীর তথ্য", pos: { page: 1, top: 70.99, left: 22.8, width: 54.34, boxes: { mode: "digits", cy: 70.99, h: 3.05, cells: [[24.71, 3.7], [28.6, 3.87], [32.69, 4.2], [36.97, 4.15], [41.18, 4.15], [45.43, 4.15], [49.64, 4.15], [53.89, 4.15], [58.12, 4.09], [62.35, 4.15], [66.61, 4.15], [70.81, 4.15], [75.07, 4.15]] } } },
      // ── অফিসিয়াল তথ্য ──
      { key: "ref", label: "রেফারেন্স", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 80.04, left: 15.18, width: 40.06 } },
      { key: "appoint_method", label: "নিয়োগ পদ্ধতি", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 83.76, left: 19.05, width: 41.18 } },
      { key: "department", label: "ডিপার্টমেন্ট", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 83.76, left: 71.15, width: 22.86 } },
      { key: "designation", label: "পদবী", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 87.52, left: 12.27, width: 33.11 } },
      { key: "appoint_date", label: "নিয়োগের তারিখ", type: "text", group: "অফিসিয়াল তথ্য", pos: { page: 1, top: 87.56, left: 62.52, width: 31.48 } },
    ],
    photos: [
      { key: "applicant", label: "আবেদনকারীর ছবি", note: "৪০০×৪০০ px · পাসপোর্ট সাইজ রঙিন · সর্বোচ্চ ৫ MB", page: 1, left: 80.73, top: 2.14, width: 13.5, height: 11.88 },
      { key: "attestor", label: "সত্যায়নকারীর ছবি", note: "৪০০×৪০০ px · পাসপোর্ট সাইজ রঙিন · সর্বোচ্চ ৫ MB", page: 1, left: 77.54, top: 43.92, width: 16.3, height: 14.57 },
    ],
    mirrors: [
      { from: "name", page: 2, top: 68.04, left: 11.43, width: 42.97 },
      { from: "department", page: 2, top: 70.77, left: 45.38, width: 15.18 },
      { from: "designation", page: 2, top: 70.65, left: 72.49, width: 17.48 },
    ],
    signatures: [
      { id: "applicant_sig", who: "applicant", page: 1, left: 78.6, top: 71.6, width: 15.24, withDate: true },
      { id: "applicant_sig2", who: "applicant", page: 2, left: 6.27, top: 91.88, width: 29.36, withDate: true },
    ],
    documents: [
      { key: "applicant_nid", label: "আবেদনকারীর NID / পাসপোর্ট" },
      { key: "attestor_nid", label: "সত্যায়নকারীর NID / পাসপোর্ট" },
    ],
  },
];

export function getForm(slug: string): FormDef | undefined {
  return FORMS.find((f) => f.slug === slug);
}
