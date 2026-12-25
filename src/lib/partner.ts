/** Partner program data — commission rules, point system, awards.
 *  All numbers come from the 2027 marketing policy issued by Promise
 *  Group's management ("২০২৭ সালের মার্কেটিং নীতিমালা, কমিশন, পদোন্নতি ও
 *  পুরস্কার কাঠামো"), effective 1 January 2027 – 31 December 2027.
 *
 *  Pure data, no runtime imports, so the same module is consumable from
 *  Server Components and the interactive calculator (client). */

export type PartnerCommission = {
  id: string;
  nameBn: string;
  nameEn: string;
  /** Bangla unit phrase shown next to the commission — e.g. "প্রতি শেয়ার". */
  unit: string;
  /** Commission in BDT per single unit, paid on the sale. */
  commission: number;
  /** Further commission per unit, paid later (deed / flat handover). */
  extra?: { amount: number; when: string };
  /** Points awarded per single unit (0 for Hajj/Umrah passengers). */
  points: number;
  description: string;
  accent: "red" | "blue" | "ash";
};

/** Every commission line item — drives the rules grid + calculator counters. */
export const PARTNER_COMMISSIONS: PartnerCommission[] = [
  {
    id: "fuzala-complex",
    nameBn: "ফুজালা কমপ্লেক্স শেয়ার",
    nameEn: "Fuzala Complex Share",
    unit: "প্রতি শেয়ার",
    commission: 20000,
    extra: { amount: 5000, when: "দলিলের সময়" },
    points: 1,
    description: "ফুজালা কমপ্লেক্সের প্রতিটি শেয়ার বিক্রয়ে।",
    accent: "blue",
  },
  {
    id: "fuzala-tower",
    nameBn: "ফুজালা টাওয়ার শেয়ার",
    nameEn: "Fuzala Tower Share",
    unit: "প্রতি শেয়ার",
    commission: 20000,
    extra: { amount: 5000, when: "দলিলের সময়" },
    points: 1,
    description: "কোম্পানির হাতে থাকা অবশিষ্ট শেয়ার বিক্রয়ে।",
    accent: "red",
  },
  {
    id: "land",
    nameBn: "জমি",
    nameEn: "Land",
    unit: "প্রতি শতাংশ",
    commission: 10000,
    extra: { amount: 5000, when: "দলিলের সময়" },
    points: 1,
    description: "প্রতি শতাংশ জমি বিক্রয়ে।",
    accent: "ash",
  },
  {
    id: "ahbab-flat",
    nameBn: "আহবাব রিয়েল এস্টেট ফ্ল্যাট শেয়ার",
    nameEn: "Ahbab Real Estate Flat Share",
    unit: "প্রতি ফ্ল্যাট শেয়ার",
    commission: 50000,
    extra: { amount: 10000, when: "ফ্ল্যাট হস্তান্তরের সময়" },
    points: 5,
    description: "প্রতিটি ফ্ল্যাট শেয়ার বিক্রয়ে।",
    accent: "red",
  },
  {
    id: "officer-recruit",
    nameBn: "অ্যাক্টিভ মার্কেটিং অফিসার নিয়োগ",
    nameEn: "Active Marketing Officer Recruitment",
    unit: "প্রতি অফিসার",
    commission: 20000,
    points: 2,
    description: "প্রত্যেক নতুন অ্যাক্টিভ মার্কেটিং অফিসার নিয়োগের বিপরীতে।",
    accent: "blue",
  },
  {
    id: "umrah",
    nameBn: "উমরাহ যাত্রী",
    nameEn: "Umrah Passenger",
    unit: "প্রতি যাত্রী",
    commission: 5000,
    points: 0,
    description: "প্রতি উমরাহ যাত্রী সংগ্রহে।",
    accent: "ash",
  },
  {
    id: "hajj",
    nameBn: "হজ্জ যাত্রী",
    nameEn: "Hajj Passenger",
    unit: "প্রতি যাত্রী",
    commission: 10000,
    points: 0,
    description: "প্রতি হজ্জ যাত্রী সংগ্রহে।",
    accent: "red",
  },
];

/** Standalone marketing rules — promotion thresholds, attendance perks, etc.
 *  These don't fit into the per-sale commission table above.
 *  Index-aligned with PARTNER_EN.rules. */
export const PARTNER_RULES: {
  tag: string;
  title: string;
  body: string;
}[] = [
  {
    tag: "অফিস উপস্থিতি",
    title: "ডিরেক্টরদের জন্য সপ্তাহে ১ দিন অফিস",
    body: "শুধু মার্কেটিং ডিরেক্টরদের সপ্তাহে কমপক্ষে একদিন সকাল ১০টা থেকে বিকেল ৫টা পর্যন্ত অফিসে উপস্থিত থাকতে হবে। যাতায়াত খরচ, মোবাইল রিচার্জ ও দুপুরের খাবারের ব্যবস্থা কোম্পানির পক্ষ থেকে।",
  },
  {
    tag: "পদোন্নতি",
    title: "৫ জন অফিসার = ১ লক্ষ টাকা + ডিরেক্টর পদ",
    body: "কোনো মার্কেটিং অফিসার নিজ উদ্যোগে ৫ জন অ্যাক্টিভ মার্কেটিং অফিসার নিয়োগ করলে প্রতি জনে ২০,০০০ করে মোট ১,০০,০০০ টাকা কমিশন পাবেন এবং মার্কেটিং ডিরেক্টর পদে পদায়ন হবেন।",
  },
  {
    tag: "অ্যাক্টিভ যোগ্যতা",
    title: "ন্যূনতম ৫ পয়েন্টে অ্যাক্টিভ অফিসার",
    body: "বিক্রয় কার্যক্রমের মাধ্যমে ন্যূনতম ৫ পয়েন্ট অর্জন করলে অ্যাক্টিভ মার্কেটিং অফিসার হিসেবে গণ্য হবেন।",
  },
  {
    tag: "জমার শর্ত",
    title: "গ্রাহকের জমা = কমিশনের কমপক্ষে ১০ গুণ",
    body: "সংশ্লিষ্ট প্রজেক্টে গ্রাহকের জমা টাকা কমিশনের কমপক্ষে ১০ গুণ হতে হবে। অর্থাৎ কমিশন গ্রাহকের জমা টাকার সর্বোচ্চ ১০ শতাংশের মধ্যে থাকবে।",
  },
  {
    tag: "কমিশন প্রদান",
    title: "যাচাই শেষ হলে কমিশন",
    body: "গ্রাহকের টাকা জমা, বিক্রয় নিশ্চিতকরণ ও হিসাব বিভাগের যাচাই শেষ হলে কমিশন দেওয়া হবে। দলিল ও ফ্ল্যাট হস্তান্তরের অতিরিক্ত কমিশন ওই কাজ সম্পন্ন হওয়ার পর।",
  },
  {
    tag: "সঠিক তথ্য",
    title: "ভুয়া তথ্যে কমিশন ও পয়েন্ট বাতিল",
    body: "ভুয়া বিক্রয়, ভুল বা অসত্য তথ্য দিলে সংশ্লিষ্ট কমিশন ও পয়েন্ট বাতিল হবে। কোনো বিরোধ দেখা দিলে কোম্পানির রেকর্ড ও পরিচালনা কর্তৃপক্ষের সিদ্ধান্ত অনুযায়ী নিষ্পত্তি হবে।",
  },
];

/** "পয়েন্ট কীভাবে অর্জন করবেন" — the 2027 point rules, in the policy's own
 *  order.  Index-aligned with PARTNER_EN.points. */
export const POINT_RULES: { item: string; points: string; note?: string }[] = [
  { item: "ফুজালা টাওয়ার (প্রতি শেয়ার বিক্রয়)", points: "১ পয়েন্ট" },
  { item: "ফুজালা কমপ্লেক্স (প্রতি শেয়ার বিক্রয়)", points: "১ পয়েন্ট" },
  { item: "জমি (প্রতি শতাংশ বিক্রয়)", points: "১ পয়েন্ট" },
  { item: "আহবাব রিয়েল এস্টেট (প্রতি ফ্ল্যাট শেয়ার বিক্রয়)", points: "৫ পয়েন্ট" },
  { item: "অ্যাক্টিভ মার্কেটিং অফিসার নিয়োগ (প্রতি জন)", points: "২ পয়েন্ট" },
  {
    item: "ফেসবুক পোস্টে লাইক, কমেন্ট ও শেয়ার (প্রতি পোস্ট)",
    points: "০.২ পয়েন্ট",
    note: "কোম্পানির পেইজে মাসে ৫টি, বছরে মোট ৬০টি পোস্ট হবে। পোস্ট প্রকাশের ৭২ ঘণ্টার মধ্যে একই পোস্টে লাইক, কমেন্ট ও শেয়ার তিনটিই করতে হবে। একটি বাকি থাকলে ওই পোস্টে পয়েন্ট নেই।",
  },
  {
    item: "সর্বোচ্চ ভিজিটর সংগ্রহকারী সেরা ৩ জন",
    points: "০.২ পয়েন্ট",
    note: "২০২৭ সালে সবচেয়ে বেশি প্রকৃত ও যোগ্য ভিজিটর প্রজেক্টে আনা তিনজন। প্রত্যেকে সঙ্গে পাবেন নগদ ১০,০০০ টাকা।",
  },
  {
    item: "মিটিংয়ে যথাসময়ে উপস্থিতি",
    points: "অতিরিক্ত পয়েন্ট",
    note: "কর্তৃপক্ষের সিদ্ধান্ত অনুযায়ী।",
  },
];

export type PartnerAward = {
  threshold: number;
  titleBn: string;
  titleEn: string;
  description: string;
  accent: "red" | "blue";
};

/** One policy year: its dates and its two prizes (lowest threshold first).
 *  The prizes are alternatives — whoever reaches the higher one gets that
 *  one only. */
export type PartnerSeason = {
  startBn: string;
  endBn: string;
  startEn: string;
  endEn: string;
  awards: PartnerAward[];
};

const SEASON_2026: PartnerSeason = {
  startBn: "১ জানুয়ারি ২০২৬",
  endBn: "৩১ ডিসেম্বর ২০২৬",
  startEn: "1 January 2026",
  endEn: "31 December 2026",
  awards: [
    {
      threshold: 20,
      titleBn: "ফ্রি বিদেশ ট্যুর",
      titleEn: "Free Foreign Tour",
      description: "২০ পয়েন্ট অর্জনে কোম্পানির খরচে আন্তর্জাতিক ট্যুর।",
      accent: "blue",
    },
    {
      threshold: 25,
      titleBn: "ফ্রি উমরাহ",
      titleEn: "Free Umrah",
      description: "২৫ পয়েন্ট অর্জনে আল্লাহর ঘরে ফ্রি যাত্রা।",
      accent: "red",
    },
  ],
};

const SEASON_2027: PartnerSeason = {
  startBn: "১ জানুয়ারি ২০২৭",
  endBn: "৩১ ডিসেম্বর ২০২৭",
  startEn: "1 January 2027",
  endEn: "31 December 2027",
  awards: [
    {
      threshold: 30,
      titleBn: "ফ্রি বিদেশ ভ্রমণ",
      titleEn: "Free Foreign Tour",
      description: "৩০ পয়েন্ট অর্জনে কোম্পানির পক্ষ থেকে বিনা খরচে বিদেশ ভ্রমণ।",
      accent: "blue",
    },
    {
      threshold: 35,
      titleBn: "ফ্রি উমরাহ",
      titleEn: "Free Umrah",
      description: "৩৫ পয়েন্ট অর্জনে কোম্পানির পক্ষ থেকে বিনা খরচে উমরাহ পালন।",
      accent: "red",
    },
  ],
};

/** The year the leaderboard is counting right now.  The partner page already
 *  announces 2027, but the 2026 race runs to the end of 31 December 2026
 *  (Dhaka time), so the board keeps the 2026 dates and prizes until then. */
export function seasonAt(now: Date): PartnerSeason {
  return now.getTime() < Date.parse("2027-01-01T00:00:00+06:00") ? SEASON_2026 : SEASON_2027;
}

/** Two annual rewards — used by the points section + calculator bars. */
export const PARTNER_AWARDS = SEASON_2027.awards;

/** The annual point-accumulation window. */
export const PARTNER_PERIOD = {
  startBn: SEASON_2027.startBn,
  endBn: SEASON_2027.endBn,
};

/** Long-term Hajj award: lifetime points, not one year's. */
export const PARTNER_HAJJ_AWARD = {
  threshold: 200,
  title: "হজ পালনের সুযোগ",
  period: "প্রতিষ্ঠালগ্ন থেকে ৩১ ডিসেম্বর ২০২৯",
  body: "কোম্পানির প্রতিষ্ঠালগ্ন থেকে ৩১ ডিসেম্বর ২০২৯ পর্যন্ত মোট ২০০ পয়েন্ট অর্জন করলে কোম্পানির নিজস্ব ব্যবস্থাপনায় বিনা খরচে হজ। আগের বছরগুলোর বৈধ পয়েন্টও ধরা হবে। একাধিক জন ২০০ পয়েন্ট অর্জন করলে প্রত্যেকেই আলাদাভাবে এই সুযোগ পাবেন।",
};

/** Partner role hierarchy — single source of truth for the
 *  leaderboard's role-filter dropdown.
 *
 *  `count` is how many partners currently hold each role; the
 *  dropdown shows it as a badge and "সকল ভূমিকা" shows the sum.
 *  These are seed figures the marketing office maintains — when the
 *  partner table lands in Supabase, replace each `count` with a live
 *  `select count(*) … where role = …` so the badges stay accurate
 *  automatically.
 *
 *  Distribution mirrors the program rules: exactly one Head of
 *  Marketing (lifetime top seller), a handful of Directors (each
 *  recruited 5+ officers), more Active Officers (5+ points), and the
 *  widest tier of entry-level Officers (1–4 points). */
export type PartnerRoleKey = "head" | "director" | "active" | "officer";

export const PARTNER_ROLES: {
  key: PartnerRoleKey;
  bn: string;
  sub: string;
  count: number;
}[] = [
  {
    key: "head",
    bn: "Head of Marketing",
    sub: "Lifetime top seller · একজন",
    count: 1,
  },
  {
    key: "director",
    bn: "Marketing Director",
    sub: "৫+ active officer রিক্রুট",
    count: 6,
  },
  {
    key: "active",
    bn: "Active Marketing Officer",
    sub: "নূন্যতম ৫ পয়েন্ট",
    count: 28,
  },
  {
    key: "officer",
    bn: "Marketing Officer",
    sub: "১–৪ পয়েন্ট",
    count: 64,
  },
];

/** Total active partners = sum of every role's count.  Computed so
 *  the "সকল ভূমিকা" badge always equals the parts — never drifts. */
export const PARTNER_TOTAL_COUNT = PARTNER_ROLES.reduce(
  (sum, r) => sum + r.count,
  0,
);

/** Marketing policy — the rulebook every Promise marketer / reseller
 *  agrees to.  Drives the /marketing-policy page.  Each item has a
 *  short scannable title + the full rule body, both in Bangla.
 *
 *  The final rule (owner may amend at any time) is intentionally last
 *  and also surfaced as a standalone callout on the page. */
export const MARKETING_POLICY: { title: string; body: string }[] = [
  {
    title: "সমস্ত কনটেন্ট মার্কেটারদের জন্য উন্মুক্ত",
    body: "আমাদের ওয়েবসাইট, অ্যাপ, ফেসবুক পেজ ও ইউটিউব চ্যানেলের সব ছবি, পিডিএফ, ফ্লোর প্ল্যান এবং ভিডিও — সমস্ত কনটেন্ট সকল মার্কেটারের জন্য উন্মুক্ত। প্রমোশনের জন্য তাঁরা নিজেদের মতো করে এসব reuse, edit, cut বা remove করে ব্যবহার করতে পারবেন।",
  },
  {
    title: "ভিজিটের দিনের মূল্যই চূড়ান্ত",
    body: "মার্কেটারদের ভিডিও বা ছবির প্রমোশন দেখে যেকোনো কাস্টমার যেদিন অফিস বা প্রকল্প ভিজিটে আসবেন, সেদিনের নতুন মূল্য অনুযায়ী দাম নির্ধারিত হবে। কেউ বছর খানেক আগের পুরনো ভিডিও/ছবি বা অন্য কনটেন্ট দেখে এসে পুরনো মূল্যে ফ্ল্যাট বা জমি নিতে চাইলে তা গ্রহণযোগ্য নয়।",
  },
  {
    title: "প্রমিস সিটি নিজের কোম্পানি বলা যাবে না",
    body: "ফ্ল্যাট, জমি বা অন্য যেকোনো পণ্য বিক্রির সময় প্রমিস সিটিকে নিজের কোম্পানি বলে প্রচার করা যাবে না। কারণ প্রমিস একটি একক মালিকানাধীন প্রতিষ্ঠান, এবং এর একমাত্র মালিক Founder & CEO — মো. কামরুল হাসান।",
  },
  {
    title: "রিসেলার / সহযোগী হিসেবে প্রমোশন করা যাবে",
    body: "তবে কেউ চাইলে নিজের কোম্পানির নামে প্রমোট করে কাস্টমারদের বলতে পারেন — “আমরা প্রমিস সিটির মার্কেটার বা রিসেলার এবং প্রমিসের সহযোগী হিসেবে কাজ করি, প্রমিসকে এগিয়ে নিয়ে যাওয়ার জন্য।”",
  },
  {
    title: "দলিলের আগে বেশি দামে বিক্রি নয়",
    body: "কোনো মার্কেটার আমাদের কাছ থেকে জমি বা ফ্ল্যাট নিয়ে দলিল সম্পন্ন হওয়ার আগ পর্যন্ত তা বেশি দামে বিক্রি করতে পারবেন না। কারণ পরে যদি কাস্টমাররা জানতে পারেন একেকজন একেক দামে নিয়েছেন, তাতে প্রমিস সিটির সুনাম ক্ষুণ্ন হয় ও মনোমালিন্য সৃষ্টি হয়।",
  },
  {
    title: "দলিলের পর — নিজ মূল্যে বিক্রির স্বাধীনতা",
    body: "তবে ফ্ল্যাট বা জমি নিজের নামে দলিল হওয়ার পর সেটি সংশ্লিষ্ট মালিকের সম্পদ বলে গণ্য হবে — তখন কম-বেশি যেকোনো মূল্যে মালিক তাঁর সম্পদ অন্যের কাছে বিক্রি করতে পারবেন।",
  },
  {
    title: "প্রথম সেলসে রেফারেন্স আবশ্যক",
    body: "প্রত্যেক প্রমিস কাস্টমারের প্রথম সেলস অবশ্যই কারো রেফারেন্সে হতে হবে। প্রথম সেলসে কোনো রেফার না থাকলে সেটি প্রমিস সিটির আন্ডারে কাউন্ট হবে। তবে দ্বিতীয় সেলস থেকে মার্কেটাররা নির্ধারিত সেলে নিজের নাম রেফারেন্স হিসেবে ব্যবহার করতে পারবেন।",
  },
  {
    title: "বড় সেলে নিজের রেফার রাখার উপায়",
    body: "কারো প্রথম সেল যদি বড় অঙ্কের হয় এবং অন্য কাউকে রেফার দিতে আপত্তি থাকে, তবে তিনি প্রমিসের যেকোনো ছোট পণ্য কিনে সেটিকে অন্যের রেফার হিসেবে দেখিয়ে — বড় সেলে (যেমন ফ্ল্যাট বা বড় জমি) নিজের নাম রেফারেন্স হিসেবে ব্যবহার করতে পারবেন।",
  },
  {
    title: "First visit = সেই অফিসারের ক্লায়েন্ট",
    body: "কোনো মার্কেটার যদি কোনো কাস্টমারকে প্রথম ভিজিট করান, তবে সেই কাস্টমারকে অন্য কোনো মার্কেটার ভিজিট করিয়ে রেফার হিসেবে কমিশন আর্নের সুযোগ পাবেন না — প্রথম যে অফিসার ভিজিট করিয়েছেন, কাস্টমার তাঁরই ক্লায়েন্ট হিসেবে গণ্য হবেন। তাই ভিজিটে নেওয়ার আগে জিজ্ঞেস করে নিশ্চিত হয়ে নিন, ওই কাস্টমার আগে কারো আন্ডারে প্রমিস সিটি ভিজিট করেছেন কিনা।",
  },
  {
    title: "অফিসার হওয়ার শর্ত — নিজেই প্রমিসের গ্রাহক হোন",
    body: "মার্কেটিং অফিসার হতে হলে আপনাকে অবশ্যই প্রমিসের যেকোনো একটি পণ্য নিজে কিনতে হবে। কারণ অন্যান্য কোম্পানির মতো প্রমিসের উদ্দেশ্য শুধু বড় অঙ্কের সেলস তৈরি করা নয় — আমাদের লক্ষ্য গ্রাহকের আস্থা ও বিশ্বাস অর্জন। তাই অন্যকে বিক্রির আগে নিজেই প্রমিসের একটি পণ্য কিনে আস্থা অর্জন করুন। তখনই কেবল আপনার রেফার করা কাস্টমাররাও বিশ্বাস করবেন — কারণ আপনি নিজেই যেহেতু প্রমিসের সাথে যুক্ত ও এর একজন গ্রাহক, তার মানে পণ্যটি সত্যিই ভালো; ভালো না হলে আপনি নিশ্চয়ই অন্যকে তা কিনতে পরামর্শ দিতেন না।",
  },
  {
    title: "নিয়ম পরিবর্তনের অধিকার মালিকের",
    body: "মালিক অর্থাৎ মো. কামরুল হাসান যেকোনো সময় উপরোক্ত নিয়মে সংযোজন, বিয়োজন বা নতুন নিয়ম যুক্ত করতে পারেন।",
  },
];

/** Headline hook for the hero.  35 customers taking one Fuzala share each =
 *  35 points (free Umrah) + 35 × 20,000 = 7,00,000 commission; the extra
 *  5,000 per share at the deed is not counted in.  The basis is printed in
 *  the card's footnote. */
export const PARTNER_HEADLINE = {
  referralsTarget: 35,
  cashMinBn: "৭,০০,০০০",
  umrahValueBn: "১,৫০,০০০",
  totalValueBn: "৮,৫০,০০০",
};

/** Bengali (bn-BD) digit + lakh/crore grouping formatter — used everywhere
 *  numbers display in the partner UI. Created once, reused. */
export const bnNumber = (n: number) =>
  new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 0 }).format(n);
