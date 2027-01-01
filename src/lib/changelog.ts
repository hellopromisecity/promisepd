/** Product changelog — shown in the dashboard (Settings → Changelog) so
 *  the team can see, at a glance, what shipped in every release.
 *
 *  Versioning: 1.0.1 → 1.0.10, then the next bump rolls the minor —
 *  1.0.10 → 1.1.0 → 1.1.1 … (patch runs 1–10, then minor +1).  A big
 *  milestone rolls the whole number (1.7.x → 2.0.0).  Newest release goes
 *  at the TOP of the list; CURRENT_VERSION reads from it. */

export type ChangeKind = "new" | "improved" | "fixed" | "changed";

export type ChangelogEntry = {
  version: string;
  date: string; // YYYY-MM-DD
  title: string;
  changes: { kind: ChangeKind; text: string }[];
};

export const CHANGELOG_FOOTER = {
  company: "Promise Proper Development",
  // Credit link — text reads "Mustaqeem", links to the studio site.
  poweredByLabel: "Mustaqeem",
  poweredByUrl: "https://growthency.com/",
};

/** Newest first. */
export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "3.1.8",
    date: "2027-01-01",
    title: "Weekly day off is Tuesday",
    changes: [
      { kind: "changed", text: "The office's weekly day off is now Tuesday (it was Monday). The website says so everywhere: the contact page, the footer on every page, the office hours notice in the blog, in Bangla and English, and the opening hours that Google reads. Open days are Wednesday to Monday, 9:00 AM to 6:00 PM. The mobile app's blog follows by itself." },
    ],
  },
  {
    version: "3.1.7",
    date: "2027-01-01",
    title: "Privacy policy and account deletion pages",
    changes: [
      { kind: "new", text: "Website: a Privacy Policy page and an Account Deletion page, in Bangla and English (promisepd.com/privacy and promisepd.com/account-deletion). Google Play requires both for the Promise City app, and the app opens them. Both are linked at the bottom of every page." },
      { kind: "new", text: "What the pages promise: when a customer asks, the office deletes their sign-in account within 30 days of checking the request is theirs. The customer's file and every money record stay. The request comes by email, WhatsApp, phone or at the office." },
    ],
  },
  {
    version: "3.1.6",
    date: "2027-01-01",
    title: "Mobile app: projects show the website's own text and prices",
    changes: [
      { kind: "new", text: "Mobile app: the project catalogue (name, status, location, price, description, payment terms, plots and availability) now comes from the website, with the text saved in Dashboard → Website applied, in both languages. A price changed in the dashboard shows in the app within a minute, without an app update. Checked before release: all 192 text fields of the 5 projects match the live project pages." },
      { kind: "improved", text: "Project pages: what each field says in each language is now decided in one place, shared with the app. The pages show exactly what they showed before." },
    ],
  },
  {
    version: "3.1.5",
    date: "2027-01-01",
    title: "Customer page: one price in the window of a member's own project",
    changes: [
      { kind: "changed", text: "Customer page: the window of a project the member holds no longer lists the project's standard share price. It shows the member's own total price, paid and due from their file. The standard price could differ from the member's own (several shares, or a price agreed at another time), and two prices side by side looked like a mistake. Projects the member does not hold still show the standard share price." },
    ],
  },
  {
    version: "3.1.4",
    date: "2027-01-01",
    title: "Customer page: deposits show the current balance, real estate shows price, paid and due",
    changes: [
      { kind: "changed", text: "Customer page, a deposit project: the card and the project window now show the current balance, with this cycle's profit in small letters under it. The paid-in amount is no longer shown. Money goes into a deposit and comes back out, so that figure said nothing about what the member has with the company today." },
      { kind: "changed", text: "Customer page, a real-estate project: the card and the project window now show the dashboard's own three figures for the member's file: total price, paid and due. They are the figures of the project page (T. Selling Price, T. Paid, T. Due)." },
      { kind: "fixed", text: "On 12 files where money had been returned to the member, the customer page showed everything ever paid in (for example 11,33,000 where the dashboard shows 8,00,000). It now shows what the member has in the file today." },
      { kind: "fixed", text: "The progress bar of a real-estate project is counted on the money still in the file. On 3 files with returned money it stood at 100% while a due remained. The mobile app receives the same figure." },
      { kind: "changed", text: "Customer page: the Total Investment line under the balance is removed. It added up everything ever paid in, also money a member had taken back. Total Balance and Total Profit stay." },
      { kind: "changed", text: "A real-estate file that has no price in the dashboard shows what is paid, and no price, due or bar, until the office sets the price on the file (8 files today). Before, the card showed the project's standard price as the goal." },
    ],
  },
  {
    version: "3.1.3",
    date: "2027-01-01",
    title: "Mobile app: paid is what the member has in the file today",
    changes: [
      { kind: "fixed", text: "Mobile app: on a real-estate project, paid now means what the member has in the file today. It is the same figure as T. Paid on the project page: money paid in minus anything returned. Before, on 12 files where money had been returned, the app received everything ever paid in (for example 11,33,000 where the dashboard shows 8,00,000)." },
      { kind: "changed", text: "Mobile app: a deposit scheme no longer carries a price, a paid or a due figure. A deposit is savings: it has no price and owes nothing, and what counts is its current balance. The three totals at the top cover real-estate projects only." },
    ],
  },
  {
    version: "3.1.2",
    date: "2026-12-31",
    title: "Price, paid and due for the mobile app, from the dashboard",
    changes: [
      { kind: "new", text: "Mobile app: each real-estate project of a member now comes with the dashboard's own three figures for their file: selling price, paid and due. They are the figures the project page shows for that file. The app also receives the three totals for the home screen. Deposit schemes are savings and carry no price or due. Checked on every account before release: all 692 running projects matched the dashboard." },
      { kind: "new", text: "Mobile app: every transaction now carries its project, so the app can open one project with its own transactions." },
      { kind: "fixed", text: "Customer page and My Projects: the target of a project is now the selling price of the member's file in the dashboard. On 10 files the page showed a different, older target (for example 67,00,000 where the dashboard says 52,10,000). The progress bar follows the new target." },
    ],
  },
  {
    version: "3.1.1",
    date: "2026-12-31",
    title: "The mobile app shows the website's own figures",
    changes: [
      { kind: "new", text: "Mobile app: a member's balance, profit, running projects, dates and transactions now come ready made from the website. The app works out no money figure of its own, so the app, the customer page and the dashboard show the same amounts. Checked on every login before release: all 736 matched to the last taka." },
      { kind: "new", text: "Mobile app: a member can change their own name and email from the app. It is the same check and the same save as on the website's account page. Nothing else on the account can be changed from the app." },
      { kind: "new", text: "Mobile app: the deposit calculator takes its rates from the dashboard's profit settings. A change of rate shows in the app without an app update." },
      { kind: "fixed", text: "Security: the check that recognises the owner's account is tighter. It now trusts only details the server itself has saved, and only on a staff account. The signup and profile forms no longer accept the owner's email from anyone else. No account had used this." },
      { kind: "fixed", text: "Customer page and My Projects: if the database cannot be read for a moment, the page now says to try again. Before, it could show a balance built from part of the data." },
      { kind: "changed", text: "Projects with \"Hide total from app\" ticked: the total and the collected amount are no longer sent to the customer page or the app. They were not drawn on the screen before either, only carried in the page data." },
    ],
  },
  {
    version: "3.1.0",
    date: "2026-12-31",
    title: "The mobile app reads divisions, the blog and the marketing board",
    changes: [
      { kind: "new", text: "Mobile app: the Divisions and Blog screens read from the website. A change made here shows in the app without an app update." },
      { kind: "new", text: "Mobile app, marketing officers: a card with their own points and position, and a board of every officer's position and points for a period (last 30 days, this year, last year, lifetime or a custom range), with search by name, mobile or officer code. About other officers the app receives a name, a position and points only. Income, sales, mobile and officer code stay on the server." },
      { kind: "new", text: "Mobile app, marketing officers: their own history with totals (referrals, total selling, income, points). These are the same entries and totals as the History window on the Marketing page." },
      { kind: "changed", text: "The app recognises an officer by the mobile number of the login: it must match exactly one officer's mobile number. Each officer should open their account with their own number." },
      { kind: "improved", text: "Marketing page: the History window now reads through a piece of code shared with the app. What it shows is unchanged." },
    ],
  },
  {
    version: "3.0.10",
    date: "2026-12-31",
    title: "The mobile app can open accounts",
    changes: [
      { kind: "new", text: "Mobile app: a new member can now open an account from the app's own signup form. The app sends the details to the website, and the website creates the account with the same code its own signup page uses. An account opened in the app and one opened on the website are the same kind of account, and the same mobile number and password sign in on both." },
      { kind: "improved", text: "Website signup: nothing changes for visitors. The account-creation step moved into one shared place so the website form and the app cannot drift apart." },
      { kind: "new", text: "The app's signup address accepts at most 20 attempts in 10 minutes from one internet address, as a guard against scripted sign-ups." },
    ],
  },
  {
    version: "3.0.9",
    date: "2026-12-31",
    title: "Attendance lists each person once",
    changes: [
      { kind: "fixed", text: "Attendance: Md. Rashedul Islam and Rafi Sarkar were listed twice, once from the office list and once from their login. Their logins have no mobile number, so the two could not be matched. Attendance now also matches by employee code, the way the Staff page already does. Each of them is one row now, with every day already recorded. No hajira was lost or moved." },
      { kind: "fixed", text: "A staff member's own check-in now lands on that same row. Before, a login without a mobile number would have saved it on a separate row." },
    ],
  },
  {
    version: "3.0.8",
    date: "2026-12-31",
    title: "Lifetime in the date filter",
    changes: [
      { kind: "new", text: "Date filter: a Lifetime choice on the Dashboard, on All Customers and on every project page's flow chart. It covers everything on record up to today. Every older choice is still there and works exactly as before." },
      { kind: "new", text: "Under Lifetime the flow chart starts at the first dated entry. When the history is longer than three years it shows one point per year, so the chart stays readable." },
      { kind: "new", text: "Attendance, Range: a Lifetime choice, from the first day on record. A range is now read in full however many rows it holds." },
      { kind: "improved", text: "Transactionify, Finance, Report, Marketing and Analyticsify already had this choice (named All time or Lifetime). Nothing changes there." },
    ],
  },
  {
    version: "3.0.7",
    date: "2026-12-31",
    title: "Deposit profit is counted once, and the profit reader takes every entry",
    changes: [
      { kind: "fixed", text: "Deposit schemes: a profit entry written in the khata is no longer counted a second time. A balance used to add the whole profit the system works out for the cycle on top of the khata's own figures, so a file whose profit was already written down showed that profit twice. This hit the 37 files that received a profit entry on 31 December 2026: Final balance stood ৳9,55,155 too high, and in the customer app those members saw a closed deposit listed as a running project with the profit as its balance. A balance now adds only the part of the profit that is not yet written in the khata. Corrected on All Customers, the project page, the customer app and the profit SMS. The Profit column still shows each member's profit for the cycle. No entry was changed or removed." },
      { kind: "fixed", text: "Deposit profit: the reader now takes every entry of a block of 200 files. Before, one read stopped at 1,000 entries. No scheme had reached that yet (the largest block holds 526), so no figure changes today because of it." },
    ],
  },
  {
    version: "3.0.6",
    date: "2026-12-31",
    title: "Two pages now count every transaction, not only the first 1,000",
    changes: [
      { kind: "fixed", text: "Transaction Types: the Used column now counts every transaction. Before, it counted only the first 1,000 of about 3,000, so every number was too low. Installment showed 136 and the real count is 983." },
      { kind: "fixed", text: "The project page under Investments (members, Paid and Raised): the amounts now add up every transaction of the project. Fuzala Tower has more than 1,000 entries, so 61 of its members showed a Paid amount that was too low and Raised was short by ৳76,33,050. The other nine projects were already right. No saved transaction changes, only what these two pages show." },
    ],
  },
  {
    version: "3.0.5",
    date: "2026-12-31",
    title: "Transaction types listed A to Z",
    changes: [
      { kind: "changed", text: "The Type list in every transaction form is now in A to Z order: the project book's Add transaction, the customer account's transactions, and Transactionify's Edit. Manage types and the Transaction Types page follow the same order. Before, types appeared in the order they were created. Nothing about a saved transaction changes, and a form still opens on the same type as before." },
    ],
  },
  {
    version: "3.0.4",
    date: "2026-12-31",
    title: "Pages open in about half the time, one filter fewer on All Customers",
    changes: [
      { kind: "improved", text: "Speed: the login service now keeps its database connections open. Before, it opened new ones for every check of who is signed in, twice per page. A check took about 0.3 seconds and now takes about 0.02. Dashboard pages arrive in about half the time, and signing in is faster." },
      { kind: "changed", text: "All Customers: the \"App-only holding\" filter is removed. An account with money in the app for a project that has no file in the project book is now listed under \"PWA ≠ book\", so it can still be found." },
    ],
  },
  {
    version: "3.0.3",
    date: "2026-12-31",
    title: "Faster dashboard: a private road to the database, every list read once per page",
    changes: [
      { kind: "improved", text: "Speed: the site and its database sit on the same server, and the site now reaches the database over the server's private network. Before, every read went out to the public address and came back in. If the private road is ever closed, the site goes back to the public address by itself." },
      { kind: "improved", text: "Speed: Dashboard, Projectify and All Customers read each big list once per page. Before, the customer file list was fetched two or three times for one page, and the account and transaction lists twice. Same figures, less waiting." },
    ],
  },
  {
    version: "3.0.2",
    date: "2026-12-31",
    title: "Safer accounts and server, running projects only in the app, Final balance on Projectify",
    changes: [
      { kind: "fixed", text: "Security: a member can no longer change their own profile row directly in the database. Every profile change (name, mobile, role) now goes only through the server, which checks who is asking." },
      { kind: "fixed", text: "Security: image uploads are accepted from signed-in staff only." },
      { kind: "improved", text: "Server: the login service takes no direct sign-ups, remote access to the server needs a key instead of a password, and a firewall is switched on." },
      { kind: "changed", text: "Customer app → My Projects lists only the projects a customer still has money in. A project they have left (balance 0) no longer appears there; its entries stay under Transactions." },
      { kind: "changed", text: "Projectify: every project card now leads with its Final balance. The all-time Collected figure sits smaller underneath, the same way the Dashboard shows it." },
    ],
  },
  {
    version: "3.0.1",
    date: "2026-12-31",
    title: "Customer app: each holding shows the customer's own joining date and last date to pay",
    changes: [
      { kind: "fixed", text: "Customer app → My Projects: a holding now shows the Joining date and the Last date to pay of the customer's own file, the same two the dashboard shows. Before, it showed the period of the whole project, so a customer who joined in 2023 could read 2027 there. Editing a date in the file changes it in the app at once." },
      { kind: "changed", text: "Customer app → All Projects: the two dates of a project are now labelled Project start and Project end, so nobody reads them as their own." },
      { kind: "improved", text: "A last date with a mistyped year (for example 0028) is not shown to the customer." },
    ],
  },
  {
    version: "3.0.0",
    date: "2026-12-31",
    title: "Ready for our own server: everyone stays signed in when the site moves",
    changes: [
      { kind: "improved", text: "The website, dashboard and customer app can now run on the company's own server instead of Vercel and Supabase's cloud. Members and staff stay signed in across the move: the sign-in cookie keeps its name, and a session issued before the move is renewed quietly on the first visit." },
      { kind: "improved", text: "Pictures uploaded from the dashboard (blog covers, profile photos) are also served from the new storage address." },
    ],
  },
  {
    version: "2.9.10",
    date: "2026-12-28",
    title: "Website: the name is spelled ফুযালা everywhere",
    changes: [
      { kind: "fixed", text: "Website, Bangla: Fuzala Tower and Fuzala Complex are written ফুযালা on every page, in the project cards, menus, gallery, forms, partner page and blog articles. Before, many places still said ফুজালা." },
      { kind: "improved", text: "Blog search finds the articles whichever way the name is typed." },
    ],
  },
  {
    version: "2.9.9",
    date: "2026-12-27",
    title: "Whole photos in the homepage hero, taller project cards, a Decimal filter on Promise City, website text without dashes",
    changes: [
      { kind: "new", text: "Projectify → Promise City: a Decimal filter beside Paying with 6, 9, 15 and Mixed (every other size). It works together with Paying, Due and the search, and Export and Due Push SMS follow the list it leaves." },
      { kind: "improved", text: "Homepage hero: every background photo is shown whole, from roof to road, instead of being cut to fill the screen. A soft blur of the same photo fills the space beside it." },
      { kind: "improved", text: "Homepage project cards: a much taller picture that keeps the whole building in view. Fuzala Tower and Fuzala Complex use the photo of each that fits a tall frame." },
      { kind: "improved", text: "Website text, Bangla and English: the long dashes inside sentences and titles are gone. Commas, colons and full stops do their work now, on every page, in the forms, the blog articles written with the site, and the emails." },
    ],
  },
  {
    version: "2.9.8",
    date: "2026-12-25",
    title: "Fuzala Complex commission: ৳20,000 per share from 1 January 2027",
    changes: [
      { kind: "changed", text: "Marketing: a Fuzala Complex sale with a joining / sale date of 1 January 2027 or later gives the officer ৳20,000 per share. Every earlier sale stays at ৳15,000, even when its file or entry is edited later. If the date is left empty, the day the file was entered decides." },
      { kind: "improved", text: "Point values shows the new rate and its starting date under Fuzala Complex, and the Award points and Edit entry boxes preview the commission for the date you pick." },
    ],
  },
  {
    version: "2.9.7",
    date: "2026-12-25",
    title: "2027 policy post: the visitor award is in the points table",
    changes: [
      { kind: "improved", text: "The points table in the 2027 policy post now has a row for the top three visitor-bringers (2 points each), in Bangla and English. The award's own section below stays." },
    ],
  },
  {
    version: "2.9.6",
    date: "2026-12-25",
    title: "Website: the visitor award is 2 points",
    changes: [
      { kind: "fixed", text: "The award for the three who bring the most visitors in 2027 is 2 points each (with ৳10,000 cash), not 0.2 — corrected on the partner page and in the 2027 policy post, Bangla and English. A Facebook post still earns 0.2." },
    ],
  },
  {
    version: "2.9.5",
    date: "2026-12-25",
    title: "Website: the 2027 marketing policy",
    changes: [
      { kind: "new", text: "The blog's pinned post is now the 2027 marketing policy, in Bangla and English: commission with the extra paid at the deed or flat handover, the point rules, the 30 / 35 point prizes, the visitor award, the 200-point Hajj award, promotion and payment conditions. It replaces the 2026 post, and old links to that post open the new one." },
      { kind: "changed", text: "Partner page: the 2026 rules are gone and the 2027 ones are in — commission cards, point list, prizes (foreign tour at 30 points, Umrah at 35, one or the other), the Hajj award, the calculator and the offer card at the top (35 customers, ৳7,00,000 commission + Umrah)." },
      { kind: "changed", text: "The public leaderboard keeps the 2026 dates and prizes until 31 December 2026, then switches to 2027 by itself." },
    ],
  },
  {
    version: "2.9.4",
    date: "2026-12-24",
    title: "The office attendance machine connects straight to the dashboard",
    changes: [
      { kind: "new", text: "Attendance → Machine: the office attendance machine (ZKTeco SpeedFace) can now send every punch to the dashboard by itself, over the internet — no ZKTeco software and no USB file. On the machine, set Cloud Server to this site's address (the page shows the five settings); here, accept the machine by its serial number. A machine that is not accepted is refused." },
      { kind: "new", text: "Who is who: the machine knows people by a User ID number, so the page has one box per employee for that number. A punch is written to Attendance for a matched ID; punches of an ID that is not matched yet wait, and are written the moment it is matched. The page lists the IDs that punched without a match, with the name typed on the machine." },
      { kind: "new", text: "A day's first punch is the check-in and its last one the check-out; the day is marked present, or late when a “Late after” time is set. Leave and holiday marks are never changed by the machine, and the same punch arriving twice changes nothing. The page shows whether the machine is connected and the latest punches, refreshing by itself." },
      { kind: "improved", text: "Import (ZKTeco) stays for a file taken from the machine by USB. No fingerprint or face data is ever stored on the site — only who punched and when." },
    ],
  },
  {
    version: "2.9.3",
    date: "2026-12-23",
    title: "Website forms: every value now sits on its printed line and in its box",
    changes: [
      { kind: "fixed", text: "The six online application forms (promisepd.com/forms — flat allocation, investment, Promise City, Fuzala Tower, Fuzala Complex, marketing director) write what the applicant types exactly where the paper form expects it: on its own dotted line, just above the dots, starting right after the printed label; one digit in each NID / mobile box; day, month and year each in their own date box. Every line, box and photo frame was measured on the form itself, so nothing drifts up, down, left or right any more." },
      { kind: "fixed", text: "The preview and the PDF sent to the office are now drawn by one and the same routine, in the site's own Bengali font, so the office receives exactly what the applicant saw — on any phone or computer. Before, the text used whatever font the device had, which is why it landed differently from one device to the next." },
      { kind: "fixed", text: "Investment form: the nominee's Relationship and Profession were written on each other's lines; each is on its own line now." },
      { kind: "improved", text: "A long name or address shrinks to stay on its own line instead of being cut off or running into the next field; a 17-digit NID is written in full across its row instead of being cut at 13; a mobile number typed with +880 goes into the 11 boxes as 01…; a passport number with letters is accepted; the uploaded photos fill the printed photo frames exactly." },
      { kind: "improved", text: "Page 2 is filled in as well: the applicant's name on the pledge line (“আমি …”) and their signature with the date above “আবেদনকারীর স্বাক্ষর ও তারিখ”; on the marketing director form the department and the designation too. On page 1 the signature and its date sit together on the signature line." },
    ],
  },
  {
    version: "2.9.2",
    date: "2026-12-18",
    title: "Marketing shows Total selling instead of AFR",
    changes: [
      { kind: "changed", text: "Marketing: the AFR column is now “T. Selling” — what each officer's referred customers actually bought: the selling price of their real-estate files plus what their deposit customers paid in. It is read from the customer files that name the officer, so deposit referrals count too. Hover a figure to see how it adds up; the date filter counts the files opened in that period; sorting and the CSV / PDF export follow." },
      { kind: "changed", text: "An officer's History shows the same Total selling in place of the old fund figure, and each referral shows its file's real selling price. Points, income, TUPAC and TFRAF are unchanged." },
      { kind: "improved", text: "All Customers: the project filter lists how many customers each project has, the same way the status filter does." },
      { kind: "changed", text: "Transactionify no longer has an “Add transaction” button — every kind of transaction is entered from Projectify → All Customers. Editing and deleting a row are still there." },
    ],
  },
  {
    version: "2.9.1",
    date: "2026-12-18",
    title: "All Customers: separate real-estate and deposit sales cards",
    changes: [
      { kind: "changed", text: "All Customers opens on “All customers” again instead of “Paying”, so a customer added a moment ago — who has not paid yet — is found by searching straight away. Paying is still one click away in the filter." },
      { kind: "changed", text: "The Unique people card is gone: its figures (unique people and customers across projects) now sit on the Paying customers card, under the paying customers' files." },
      { kind: "new", text: "New sales is two cards now — Real estate sales and Deposit sales — each counting the customers who opened a file of that kind in the chosen date range, with the number of files. Click one to list just those customers; click again, or Clear, to go back. Pick a project in the toolbar and both cards count that project only." },
      { kind: "new", text: "While a sales card is on, the money card shows what those new files are worth instead of the final balance: for real estate the total sale, total collected and total due; for deposits the total collected (a deposit has no selling price or due). The blue line above the list gives the same figures to the taka." },
    ],
  },
  {
    version: "2.9.0",
    date: "2026-12-16",
    title: "Paying now includes everyone whose account holds money",
    changes: [
      { kind: "changed", text: "All Customers: the Paying filter lists a customer who has ever paid in, or whose account holds money now. Until now it looked only at deposits, so an account with just a profit entry stayed hidden under Non-paying even though T. Paid showed an amount, and searching for that customer found nothing." },
      { kind: "changed", text: "The Paying customers figures on the Dashboard, Projectify and All Customers follow the same rule, so they always match the filter. No amount, balance or payment has changed." },
    ],
  },
  {
    version: "2.8.10",
    date: "2026-12-15",
    title: "Message customers their due: WhatsApp, SMS and Due Push SMS",
    changes: [
      { kind: "new", text: "On the five real-estate project pages each customer row has a WhatsApp button and an SMS button beside the eye. Both carry what the customer owes, following the Due filter that is chosen (total due when none is)." },
      { kind: "new", text: "WhatsApp opens the chat with the message already typed, to send or change there. SMS opens a box with the default message, which can be rewritten before sending; it goes through the SMS gateway and uses the SMS balance." },
      { kind: "new", text: "Due Push SMS, where Add customer used to be, texts everyone in the current list at once, each with their own name, file and amount. It shows how many SMS it will use and asks before sending. Every send is written to the Audit log." },
      { kind: "improved", text: "Fuzala Tower, Fuzala Complex and both Ahbab Palace pages show No. of Share under the joining date. Promise City keeps its Decimal column." },
      { kind: "improved", text: "The Add customer button is gone from all nine project pages; customers are added from All Customers." },
      { kind: "fixed", text: "A mobile number written with dashes or spaces inside it (01740-876152) was read as no number, so that customer got no SMS at all. Such numbers are read correctly now, for every SMS the system sends." },
    ],
  },
  {
    version: "2.8.9",
    date: "2026-12-15",
    title: "Due filter on the real-estate project pages",
    changes: [
      { kind: "new", text: "The five real-estate project pages have a Due filter beside the Paying filter: Total due, Due till this month, More than 3 months due, More than 6 months due and Booking money due. Each choice shows how many customers and how much money." },
      { kind: "new", text: "Due till this month is counted against the plan written on each file: booking money, then one monthly installment for every month since joining up to this month, never more than the selling price. Months due is how many of those installments the payments so far do not cover. Booking money due is the booking money on the file minus what the customer has paid." },
      { kind: "new", text: "With a Due choice on, the table adds the amount due and the months due for each customer, biggest first, and the Export carries them too. Files with no monthly installment or booking money written on them cannot be checked; the page says how many." },
      { kind: "improved", text: "The date filter on the Dashboard, All Customers and the project flow cards now offers This month and Last month in place of Last 7 days." },
    ],
  },
  {
    version: "2.8.8",
    date: "2026-12-14",
    title: "Dashboard: Paying customers and New sales cards",
    changes: [
      { kind: "improved", text: "The Dashboard's top row no longer spends two cards on 865 customers and 744 unique people. One card now shows the paying customers and how many project files they hold." },
      { kind: "new", text: "The next card shows New sales for the date range picked at the top of the Dashboard: how many customers got a new file, and how many of them in real estate and in deposit. It is counted the same way as on All Customers." },
      { kind: "new", text: "Click the New sales card to open All Customers on exactly those customers, in the same date range. The Paying customers card opens All Customers too." },
    ],
  },
  {
    version: "2.8.7",
    date: "2026-12-14",
    title: "Project pages: a Paying / Withdrawn filter and view-only rows",
    changes: [
      { kind: "new", text: "The five real-estate project pages have a customer filter: Paying, Withdrawn (paid, then took it all back, balance 0) and All customers, each with its count. Pages open on Paying. A file that never had a payment is listed as No payment yet, so the groups always add up." },
      { kind: "improved", text: "Clicking a New customers month still lists everyone who joined that month, and a link that opens a page already searching for a file starts on All customers, so nothing it points to is hidden." },
      { kind: "improved", text: "On every project page a customer row now has only the view (eye) button. Editing, transactions, linking and deleting are done from All Customers." },
    ],
  },
  {
    version: "2.8.6",
    date: "2026-12-14",
    title: "Customer tables read: T. Selling Price, T. Paid, T. Due",
    changes: [
      { kind: "improved", text: "All Customers now lists T. Selling Price, T. Paid, T. Due and then Profit. T. Paid is the customer's current balance (the old Balance column, renamed); the separate Paid column is gone." },
      { kind: "improved", text: "The five real-estate project pages follow the same order after Joined: T. Selling Price, T. Paid, T. Due. T. Paid there is what the customer holds in the file now (paid minus anything refunded), so price minus paid always equals the due." },
      { kind: "improved", text: "In a customer's projects popup, a deposit scheme shows only its profit under the name. Downloads from both tables use the new columns too." },
    ],
  },
  {
    version: "2.8.5",
    date: "2026-12-14",
    title: "Newest transaction first, and a cleaner projects popup",
    changes: [
      { kind: "improved", text: "A file's transaction history now lists the newest payment first and the oldest last, in the Transactions popup and in the payment ledger of the details view." },
      { kind: "improved", text: "In a customer's projects popup, a real-estate file shows only T.S.P, T.Share and M.I under its name. The Paid figure beside them is gone; the balance stays on the right." },
    ],
  },
  {
    version: "2.8.4",
    date: "2026-12-14",
    title: "All Customers: top ten holders, each tower clickable",
    changes: [
      { kind: "improved", text: "The Top holders chart on All Customers now shows the ten biggest balances (it was eight), with slimmer towers." },
      { kind: "new", text: "Click a tower and the table below shows just that account, highlighted, with a bar naming the holder and the balance. Click the tower again, press Clear, or use the search or any filter to go back to the full list." },
    ],
  },
  {
    version: "2.8.3",
    date: "2026-12-14",
    title: "Archivify towers you can click, and 3 / 6 month date filters",
    changes: [
      { kind: "new", text: "On Archivify, each \u201ctime left\u201d tower is now a button: click one and the lists below show only the items in that window (the tab badges count that window too). Click it again, or the chip beside the search, to see everything." },
      { kind: "new", text: "The date filter on the Dashboard, All Customers and the project flow cards has two more choices: Last 3 months and Last 6 months. They are counted in calendar months ending today, like Last 12 months." },
    ],
  },
  {
    version: "2.8.2",
    date: "2026-12-14",
    title: "All Customers: a New sales card you can click, and one menu per row",
    changes: [
      { kind: "new", text: "The date-range card on All Customers now counts New sales: the customers who got a new file inside the chosen range, split into real estate and deposit. Click the card and the table below lists exactly those customers; click it again (or Clear) to go back." },
      { kind: "improved", text: "A sale is dated by the file's joining date. Where the office left that blank, the date of the file's first payment is used instead, so a sale entered without a date is still counted in the right period." },
      { kind: "improved", text: "Each row's six actions (View holdings, Transactions, Edit, Deactivate, Withdrawn, Delete) are back behind one three-dot menu. The risky three still ask you to type the word first, and Delete still goes to the 30-day Archive." },
      { kind: "improved", text: "On the Projectify home page, the All Customers card now leads with the paying customers and how many files across projects they hold." },
    ],
  },
  {
    version: "2.8.1",
    date: "2026-12-14",
    title: "All Customers: a cleaner toolbar and two new summary cards",
    changes: [
      { kind: "improved", text: "The customer filter now opens to Paying by default. The button shows just the name; each count sits beside its option when the list is open." },
      { kind: "improved", text: "The Download button is now a single icon, leaving room in the toolbar. Deactivate, Mark withdrawn and Delete moved out of the three-dot menu into their own icon buttons on each row — each still asks you to type the word before it runs, and Delete still goes to the 30-day Archive." },
      { kind: "new", text: "A \u201cPaying customers\u201d card shows how many people are paying and how many customer files (across projects) those payers hold." },
      { kind: "new", text: "A date-range filter (the same one as the Dashboard) sits at the top, driving a new \u201cPaid \u00b7 range\u201d card: how many customers paid in that window, split into deposit and the five real-estate projects. Balances and holdings stay live totals." },
    ],
  },
  {
    version: "2.8.0",
    date: "2026-12-11",
    title: "All Customers: selling price, share and installment in the projects popup",
    changes: [
      { kind: "improved", text: "All Customers → click a customer's projects: each real-estate project (Fuzala Tower, Fuzala Complex, Promise City, Ahbab Palace 01 and 02) now lists T.S.P (total selling price), T.Share (total share; T.Decimal for Promise City) and M.I (monthly installment) under its name, as filled in on the customer's details. A value the office has not filled in yet stays blank after the “=”." },
      { kind: "changed", text: "In the same popup the file number now sits beside the project name, and the “Paid” line is gone for real-estate projects because the amount is already on the right. It still appears when the customer has withdrawn money, since the figure on the right is then the balance. Deposit schemes keep their Paid and profit line." },
      { kind: "changed", text: "The third box at the top of the popup shows Total remain (what is still to be paid on the real-estate files that have a selling price) in place of Total paid." },
    ],
  },
  {
    version: "2.7.10",
    date: "2026-12-11",
    title: "PWA and dashboard show the same money",
    changes: [
      { kind: "fixed", text: "A customer's PWA showed ৳32,65,000 while the dashboard showed ৳35,36,000. Cause: the dashboard reads the book, the PWA adds up the app entries, and two old Promise City payments in the book (৳2,48,000 and ৳23,000, from the July book import) had no copy in the app — the file had been moved to the customer's own account in August, before that step copied payments across. All 744 accounts were checked; five were short this way. The eight missing app copies were created and linked to their book payments, and those five PWAs now match the dashboard exactly." },
      { kind: "new", text: "All Customers has a new filter, “PWA ≠ book”, and a red line under the Balance of any account whose PWA adds up differently from the book, saying by how much. Sixteen accounts are listed today, all showing MORE in the PWA than in the book — mostly because the app holds the same money twice (an old lump entry from the migration, or the entries of an archived duplicate file). Those need a decision per customer and are not changed automatically." },
      { kind: "fixed", text: "The cause of those doubles is closed: when an old book payment that never had an app copy is edited, or a file is moved to another account, the app no longer adds a copy if it already carries that money. Copies that are made are now linked to their book payment at once." },
    ],
  },
  {
    version: "2.7.9",
    date: "2026-12-05",
    title: "All Customers: select rows, select all, delete unused accounts together",
    changes: [
      { kind: "new", text: "All Customers has a tick box on every row and one in the header. The header box selects everything the current filter shows — every page, in one click — and a bar above the table says how many are selected (“12 selected”), with Select all and Clear." },
      { kind: "new", text: "Delete selected moves the chosen accounts to Archivify together, restorable for 30 days. To keep this safe it only ever takes accounts that never had a transaction and hold no project file — the Deletable ones. If the selection includes anyone with transactions or a file they are left untouched and counted, and the confirmation says so before anything happens; those are still deleted one at a time from the ⋮ menu. The server checks each account again, and the audit log names every account that was archived." },
    ],
  },
  {
    version: "2.7.8",
    date: "2026-12-04",
    title: "All Customers: a Deletable filter for accounts never used",
    changes: [
      { kind: "new", text: "All Customers has a new filter, “Deletable · never transacted”: accounts that have not had a single transaction since the day they were opened and hold no project file — the people who signed up and never did anything. It makes clearing them out easy; delete from the ⋮ menu as before, and a deleted account waits in Archivify for 30 days." },
      { kind: "improved", text: "The check looks at everything: app entries, payments on every book file including archived files, and the recycle bin. So someone who paid in and later withdrew it all is never listed — they have a history and stay. Customers who never paid but were given a project file by the office are left out too, and the page says how many there are." },
    ],
  },
  {
    version: "2.7.7",
    date: "2026-12-04",
    title: "Marketing: decimals counted right · Road / Plot / Block on every project",
    changes: [
      { kind: "fixed", text: "Marketing: when a Promise City customer with a fractional decimal was linked to an officer in Projectify, the officer was credited ten times too much — 2.5 decimal counted as 25 points, 0.5 as 5, 7.2 as 72 — and the fund and income with it. The decimal point was being dropped when the quantity was read. Whole numbers were never affected, and entries awarded by hand were right. Fixed: the quantity is now read as written." },
      { kind: "fixed", text: "The 26 entries already affected were corrected (all Promise City, 6 officers: Abu Naeem, Md. Zubayer, Jonaid Imran, Md. Neyamat Ullah, Md. Manjurul Haque, Hossain Ahmed) and those officers' totals re-added. Every other book-linked entry was checked against the book and matches." },
      { kind: "new", text: "Add customer / Edit customer: Road no., Plot no. and Block no. now appear for Fuzala Tower, Fuzala Complex, Ahbab Palace-01 and Ahbab Palace-02 as well, not only Promise City. They are optional and show on the Unit line of the customer's details." },
    ],
  },
  {
    version: "2.7.6",
    date: "2026-11-19",
    title: "Booking money and Yearly installment per customer",
    changes: [
      { kind: "new", text: "Add customer / Edit customer has two more optional fields, Booking money and Yearly installment, in a row under Last date to pay and Monthly installment. They record the plan agreed with that customer; not every project uses them, so leave them empty where they don't apply. Entering a figure records no payment — money received is still entered as a transaction. Both show in the customer's details and edits appear in the audit log." },
      { kind: "improved", text: "The form's boxes stay in line even when a label wraps onto two lines." },
    ],
  },
  {
    version: "2.7.5",
    date: "2026-11-18",
    title: "Promise City: customer details show Decimal",
    changes: [
      { kind: "fixed", text: "Promise City: the customer details popup (the eye button) labelled the land size “Shares”. It now reads “Decimal” (শতাংশ), the same figure as the Decimal column in the table, and the decimals no longer repeat inside the Unit line. Road number joins Block and Plot there when it is on file. Other projects still show Shares." },
    ],
  },
  {
    version: "2.7.4",
    date: "2026-11-18",
    title: "Monthly installment per customer · pages load faster",
    changes: [
      { kind: "new", text: "Add customer / Edit customer has a Monthly installment field next to Last date to pay — every customer's installment is different, so the office enters it per file. It is optional; leave it empty and nothing changes. It shows in the customer's details and edits are written to the audit log." },
      { kind: "improved", text: "Speed: the project pages, the Dashboard home, All Customers and Marketing used to read the database in several steps, each waiting for the one before. Steps that don't depend on each other now run together — a project page makes three round-trips instead of seven. Only the order of reading changed; what is read, and every figure on screen, is the same." },
    ],
  },
  {
    version: "2.7.3",
    date: "2026-11-17",
    title: "Marketing: every referral counted once · names open the project",
    changes: [
      { kind: "fixed", text: "Many officers and directors showed the same referral twice, with the points doubled. Cause: the old office ledger was entered in June (by hand and by import), and when the same customers were later linked to their officer in Projectify a second entry was added for the same file instead of reusing the first. 109 referrals across 42 officers were counted twice — 132 points, with the fund and income doubled too. Now the Projectify entry is the one that counts; the older entry for the same officer and file is left out of the points, the fund, the income, the period filters, the history and the public leaderboard." },
      { kind: "improved", text: "An officer's history shows each referral once. A line under the list says how many older duplicate entries are left out, with a Show link to see them (marked “ডুপ্লিকেট — গণনায় নেই”) and delete them if wanted. Nothing was deleted automatically." },
      { kind: "fixed", text: "Linking a customer to an officer in Projectify now reuses the ledger entry that already exists for that file, so a sale can no longer be added twice." },
      { kind: "changed", text: "In an officer's history the customer's name now opens that customer inside their own project page (Promise City, Fuzala Tower…), with the table already filtered to them — not the All Customers list." },
    ],
  },
  {
    version: "2.7.2",
    date: "2026-11-07",
    title: "Types from the toolbar · referral points follow the balance · reports are final",
    changes: [
      { kind: "changed", text: "Transaction types are now added or removed from the All Customers toolbar — a Types button next to Add customer — instead of inside one customer's popup. A type is shared by every customer and every transaction form, so a change there shows up everywhere at once. CSV and PDF moved behind one Download button to make room." },
      { kind: "improved", text: "Marketing: each officer's mobile number sits on the same line as their ID, under the name." },
      { kind: "new", text: "Marketing: in an officer's referral history (the eye button) the customer's name is a link that opens All Customers already filtered to that customer and that project." },
      { kind: "changed", text: "Marketing: a referral whose customer now has a zero balance in that project — withdrawn, or the file archived — earns the officer or director no points. The podium, the table, the period filters, the history and the public leaderboard all apply it; the row shows “ব্যালেন্স ৳0 — পয়েন্ট নেই” with the original points struck through. Nothing is rewritten: the moment the customer pays in again, the points come back." },
      { kind: "changed", text: "Work reports are final once submitted: staff can no longer select and delete their reports, managers can't delete their own, and only the MD's login can delete anyone's." },
      { kind: "changed", text: "A work report can only be filed for today (Bangladesh date). The date box is locked to today and the server refuses any other day, so yesterday's report can't be back-filled the next morning." },
    ],
  },
  {
    version: "2.7.1",
    date: "2026-11-03",
    title: "Staff: remove a roster employee · leaderboard opens on Lifetime",
    changes: [
      { kind: "new", text: "On the Staff page an employee who is on the roster but has no login can now be removed — a trash button sits next to Create login. Removed people disappear from Staff and Attendance; a “Removed from roster” line at the bottom of Staff lets an admin restore them. Someone who already has a login is deleted through their account's trash icon, as before." },
      { kind: "changed", text: "The Report leaderboard opens on Lifetime; the other periods stay a click away." },
    ],
  },
  {
    version: "2.7.0",
    date: "2026-11-03",
    title: "Report: the team leaderboard",
    changes: [
      { kind: "new", text: "The Report page now opens with a leaderboard. The three best reporters stand on a podium — best in the middle, second left, third right, with their profile photo, points, days reported, on-time %, and current streak — and everyone else is listed below in order. Points per reported day: filed the same day 3, the next day 2, later 1, so both showing up every day and filing promptly count. Each card also shows how many of the period's days were reported." },
      { kind: "new", text: "Period filter on the leaderboard: lifetime (default), this month, last month, this year, last year." },
      { kind: "changed", text: "The MD's login no longer shows the “Submit today's report” box — the MD reads the reports, he doesn't file them. Everyone else, admins included, still does." },
      { kind: "improved", text: "The per-person report tabs show profile photos, and their date filter gains “Last month”. Staff who can only see their own reports get a personal stats strip (days, on-time %, streak, points) in place of the leaderboard." },
    ],
  },
  {
    version: "2.6.9",
    date: "2026-11-03",
    title: "Manage types in the popup · Cash or Bank, then the channel",
    changes: [
      { kind: "new", text: "In a customer's Transactions popup (All Customers and App Users) the Type field has a Manage link: add a new type (name and + / −) or remove one without leaving the form. A new type is selected at once and appears wherever types are offered. Removing is refused for system types and for a type already used by a transaction — set those inactive on the Types page instead. Admins only." },
      { kind: "changed", text: "Payment method is now two steps on every transaction form: Cash or Bank first, then the channel — Cash → Cash / Bkash / Nagad / Rocket; Bank → MD SIR DBBL, PPD DBBL, Sonali Bank, Bank Asia, Islami Bank, Al Arafah Bank. Only the channel name is stored and shown (Transactionify, history, CSV). Older rows that just say “Bank” stay valid and open with “which bank?” ready to be completed." },
    ],
  },
  {
    version: "2.6.8",
    date: "2026-10-28",
    title: "Transactionify: exact entry time under the date",
    changes: [
      { kind: "new", text: "Every row in Transactionify now shows the exact moment it was entered, right under the date, in Dhaka time with AM/PM — the same clock the Audit log uses (e.g. 11:48 AM). When the entry was made on a different day than the transaction's date (a back-dated entry, or a row that came in with the July book import) the line reads “added 28 Oct 2026, 11:48 AM”, so the two dates are never confused." },
      { kind: "improved", text: "The CSV export gains an “Added at” column with the same Dhaka timestamp." },
    ],
  },
  {
    version: "2.6.7",
    date: "2026-10-28",
    title: "Transactionify: edited old payments now name the editor",
    changes: [
      { kind: "fixed", text: "Some withdrawals (and a few deposits) in Transactionify showed no “by <name>” line. They were app rows created the moment a manager edited an old book payment from the July migration that had no app copy yet — the edit created the copy but never stamped who did it. Editing such a payment now records the editor on both the book payment and its app copy." },
      { kind: "improved", text: "Editing any transaction that never recorded who added it (migration-era, or entered before 2.5.10) fills in the editor's name on both sides; a name that is already there is never overwritten." },
      { kind: "changed", text: "Migration 0036 (one-time SQL) names the author on the rows already affected, read back from the audit log." },
    ],
  },
  {
    version: "2.6.6",
    date: "2026-10-28",
    title: "Avg / month shows Out too",
    changes: [
      { kind: "improved", text: "The flow charts' Avg / month chip now reads In · Out · Net, so the monthly pace of withdrawals is visible alongside money in and money kept." },
    ],
  },
  {
    version: "2.6.5",
    date: "2026-10-28",
    title: "Flow charts: Avg / month",
    changes: [
      { kind: "new", text: "Every money-flow chart — the Dashboard's Capital flow, Transactionify's flow and each project page's Monthly flow — gets a fourth figure next to In / Out / Net: “Avg / month: In ৳… · Net ৳…”, the average money in and money kept per month of whatever range is selected (last 12 months, this year, last year, 7 / 30 days, custom). Daily and weekly views average over the days shown as 30.44-day months; hover the chip to see how many months it covers." },
      { kind: "improved", text: "The chart's CSV export ends with an AVG / MONTH row under TOTAL." },
    ],
  },
  {
    version: "2.6.4",
    date: "2026-10-22",
    title: "Dashboard sales row: sale → collected → due",
    changes: [
      { kind: "changed", text: "The Dashboard's second row now reads Total sale → Total collected → Total due, then SMS balance. All three sales cards cover the five real-estate projects only (Fuzala Tower, Fuzala Complex, Promise City, Ahbab Palace 01 / 02): sale = contract value of priced files, collected = every taka paid in on those projects (files without a price included, as on the project pages), due = what is still to collect on priced files. Deposit schemes are savings, not sales — their collection is shown apart on the collected card, and they have no dues. The all-projects collected figure stays under Final balance." },
      { kind: "changed", text: "The Remaining SMS card folds into the SMS balance card's sub-line (“3,014 SMS left at ৳0.58”)." },
    ],
  },
  {
    version: "2.6.3",
    date: "2026-10-22",
    title: "Dashboard: Total sale and Total due",
    changes: [
      { kind: "new", text: "Two new cards on the Dashboard's second row — Total sale (the contract value of every priced real-estate file across all projects, with how many files are priced and fully paid) and Total due (what is still to collect, with the share left). Same rule as the project pages' Payable / Dues, summed over Fuzala Tower, Fuzala Complex, Promise City and Ahbab Palace 01 / 02; deposit schemes are not sales." },
      { kind: "changed", text: "They replace the “Sent · 30 days” and “Cost · 30 days” cards, which stay on the SMS page. Total collected remains under Final balance." },
    ],
  },
  {
    version: "2.6.2",
    date: "2026-10-18",
    title: "Website — edit the project pages from the dashboard",
    changes: [
      { kind: "new", text: "Sidebar → Website: one entry per public project page (Promise City, Fuzala Tower, Fuzala Complex, Ahbab Palace 01 / 02). Managers edit the page's text there — name, status, location, price, size, short and long description, details paragraphs, highlights, payment rows and note, plot prices and categories, share note, floor-plan link and video ids — on a Bangla tab and an English tab, starting from what the site shows now." },
      { kind: "new", text: "Save & publish updates promisepd.com at once (the project page, the homepage cards and the page's search/social preview), no developer needed — e.g. Ahbab Palace 02's “৳ ৪,০০০ / বর্গফুট” can become ৳ ৪,৫০০ in a minute. Only fields that differ from the built-in text are stored, so untouched text keeps following code updates; “Back to built-in” drops a language's edits." },
      { kind: "new", text: "Every save is in the Audit log field by field (“price: ৳ ৪,০০০ / বর্গফুট → ৳ ৪,৫০০ / বর্গফুট”), with who saved it and when, also shown on the Website page." },
      { kind: "changed", text: "Photos, the floor-by-floor unit map and the navbar's dropdown labels still live in the code; availability (sold / open shares, buildings) stays under Projectify. No database migration needed — the text sits in the existing project_overrides row." },
    ],
  },
  {
    version: "2.6.1",
    date: "2026-10-17",
    title: "SMS are going out again",
    changes: [
      { kind: "fixed", text: "No customer had received a transaction SMS for weeks although the KhudeBarta balance was fine: the app called the gateway by a bare IP address (118.67.213.114) that KhudeBarta retired — the server refused every connection — and the sending code swallowed the error and still logged the text as sent, so the SMS page showed normal usage. The gateway is now called by its hostname (portal.khudebarta.com, with today's IP only as a fallback); an old server setting still pointing at the dead IP is ignored." },
      { kind: "fixed", text: "The app now reads the gateway's answer: Status 0 with a Message_ID means accepted; anything else (wrong key, unknown client, bad number) is a failure with its reason. A network hiccup is retried once, then the next address is tried." },
      { kind: "new", text: "The manager sees the outcome immediately: after adding a transaction the toast says “SMS sent to 01767…”, “SMS FAILED: cannot reach portal.khudebarta.com (…)” or “no SMS (no valid Bangladeshi mobile)”. A failed send is also written to the Audit log (entity sms gateway)." },
      { kind: "changed", text: "Which number gets the text: the customer's app account's CURRENT number first (change it under Edit → profile and the texts follow), else the number written on the book file. Both the project-book Add transaction and the Profit push follow this rule; app-side transactions always used the account number." },
      { kind: "new", text: "SMS page: a red banner when sends failed in the last 7 days (count, last reason, number), a sent / failed badge on every recent text with the message or the error, failed sends excluded from the balance estimate, times in Bangladesh 12-hour form. Needs migration 0035 (status / error / message_id / message on sms_log); the app works before it too." },
    ],
  },
  {
    version: "2.6.0",
    date: "2026-10-09",
    title: "The Audit log tells the whole story",
    changes: [
      { kind: "fixed", text: "Audit log times are now Bangladesh time in 12-hour form (“9 Oct 2026, 5:17 PM”), the same clock as the Report page — they were shown six hours early in 24-hour UTC. “Logins today” counts from Bangladesh midnight." },
      { kind: "new", text: "Every edit now records exactly WHAT changed, field by field, old → new: app users (name, File ID, email, active, verified), book customers (name, file no, mobile, district, price, joining date, last date to pay, shares / decimal / road / plot / block, reference officer), transactions (amount, date, type, project, receipt, note, payment method), marketing officers, follow-ups (with the assignee's name), point items, staff (salary, allowance, deduction, status, investor ID), roles (old → new), app projects, memberships, transaction types, finance entries (with account names) and accounts, articles (short fields, plus how much the body grew), vault entries (password only ever reads “changed”), organisation settings and public project cards. A save that changed nothing says so." },
      { kind: "new", text: "Actions that were never logged now are: adding a customer (project, file, mobile, price, joining date, reference, app account), adding an existing app user to a project, archiving and restoring a customer (with the files hidden / brought back), restoring or permanently deleting a holding, and restoring or permanently deleting an archived transaction." },
      { kind: "improved", text: "Every transaction line in the log names the customer and the project (“Added deposit ৳10,000 for Md Al Amin (U100123) · Promise City · dated 2026-10-06 · Bank”) instead of a bare UID; deletes record the amount, date and that the entry sits in the Archive." },
      { kind: "improved", text: "The Entity filter now lists everything the system logs (customers, book payments, transactions, archive, marketing, finance, blog, vault, settings…), the Action filter adds Restore / Link / SMS, and a new “last 100 / 300 / 1000” picker looks further back. Field changes are shown one per line." },
    ],
  },
  {
    version: "2.5.10",
    date: "2026-10-06",
    title: "Payment method, who recorded it, and the time on every report",
    changes: [
      { kind: "new", text: "Report: every submitted report now shows the clock time next to its date (“5 Oct 2026 · 1:10 PM”), the way the Audit log does — and “submitted 6 Oct, 9:02 AM” when a report was filed for an earlier day." },
      { kind: "new", text: "Every transaction form — Transactionify's Add / Edit, the App Users and All Customers transactions editor, and the project book's Add transaction — gets a Payment method picker: Cash, Bank, Bkash, Nagad, Rocket. The value is saved on both sides of a mirrored pair (app ledger + project book)." },
      { kind: "new", text: "Transactionify: under the date, who recorded the entry (“by Tarek Ahmed”, as in the Audit log); under the amount, how it was paid (Bank, Bkash…). Both are searchable and in the CSV export. Existing app-side entries get their recorder back-filled from the Audit log; book-side entries recorded before this release stay blank." },
      { kind: "new", text: "The transaction editors' history lists show the method and the recorder on each line too." },
      { kind: "new", text: "Project-book payments (add / edit / delete) are now written to the Audit log with the customer, project, amount and method — they were the one money action the log did not record." },
      { kind: "changed", text: "Needs migration 0034 (two columns on investor_transactions and hub_customer_payments, plus the audit-log backfill). The app keeps working before it is run; the picker simply saves nothing until then." },
    ],
  },
  {
    version: "2.5.9",
    date: "2026-10-06",
    title: "App-only holdings get the full controls · same name ≠ same person",
    changes: [
      { kind: "new", text: "Customer popup: an “app” holding (money sitting in the app with no book file) now carries the same buttons as every other holding — Transactions (add / edit / delete each app entry of that project), Edit (creates the book file first, then opens it), Move to another app account, and Delete (to Archive → Transactions, restorable 30 days) — alongside Create book file. Until now its only button was Create book file, so a manager could not touch it." },
      { kind: "new", text: "The popup now says WHY such a holding exists when it is the leftover of an archived book file — “Leftover of archived file 31210312 (Sharmin Akhter)” — and Create book file refuses to open a second file for it (restore the archived file, or move / delete the app money instead)." },
      { kind: "fixed", text: "Archiving, moving (Link) or splitting a book file now takes ALL of its app mirrors along: the hard-linked ones by id, and the older migration-era ones paired by amount + day (then hard-linked for good). Only the hard-linked ones moved before, which is how ৳62,440 of Sharmin Akhter's Special Deposit stayed on Abu Yusuf's account as untouchable “app” money when her file was archived on 27 Sep — and the same for 14 other accounts since 10 Sep. Moving a file also no longer leaves a copy behind on the old account while minting a fresh one on the new." },
      { kind: "new", text: "All Customers filter: “App-only (N)” lists every account that still has such a holding." },
      { kind: "fixed", text: "Two people with the same name are never folded into one row again: book customers without an app account group by name AND mobile — a different mobile or file number is a different person." },
      { kind: "changed", text: "“Give it its own account” is now offered for every file whose own number has no account yet and differs from the account's — including when it is the account's only file (people joined by the migration's same-name rule). Accounts without a login number of their own still ask you to set the number instead." },
      { kind: "fixed", text: "Changing an account's mobile (pencil → profile) used to stamp the new number onto EVERY book file linked to that login — including a relative's file that carried its own, different number — erasing the one fact that told the two people apart. Now only the files that carried the old number (or none) follow; a file with its own number keeps it, so the popup can still offer to split it out." },
      { kind: "changed", text: "The book→app migration script no longer matches people by name unless run with --match-by-name: a book person whose mobile differs from (or is missing on) every app account gets their own account." },
    ],
  },
  {
    version: "2.5.8",
    date: "2026-09-25",
    title: "Project charts get the Dashboard's filter, CSV and clickable towers",
    changes: [
      { kind: "new", text: "Every project page's flow chart now has the Dashboard's date-range filter (Last 12 months / 7 days / 30 days / This year / Last year / Custom) and a CSV export of the buckets; the bucket size follows the range (daily / weekly / monthly)." },
      { kind: "new", text: "New customers towers are clickable on all 9 project pages: click a month and the customer table below shows only the people who joined that month (a chip above the table clears it; click the tower again to toggle off)." },
      { kind: "changed", text: "Dark mode polish (dashboard only): brand-blue amounts, labels and icon tiles now read white on the navy cards; light mode is unchanged." },
      { kind: "changed", text: "Transactionify's flow chart is now the same chart as the Dashboard — In / Out / Net on hover, totals in the header, CSV export — driven by the existing date filter." },
    ],
  },
  {
    version: "2.5.7",
    date: "2026-09-25",
    title: "Every project gets its own dashboard",
    changes: [
      { kind: "new", text: "Projectify → each of the 9 project pages now opens with a Monthly flow chart — money in (deposits, profit) vs out (withdrawals) for the last 12 months, hover any month for In / Out / Net — the same chart the main Dashboard uses, filtered to that one project." },
      { kind: "new", text: "Deposit schemes (General A / B, Special, Monthly) get the insight panels real-estate projects already had: a Deposits ring (still held vs deposited + profit), Top depositors, Member status (active / closed / no deposit) and New members per month — next to the compact Project details box." },
      { kind: "fixed", text: "Dashboard Capital flow tooltip now shows Net (in − out) for the hovered month, matching Transactionify." },
    ],
  },
  {
    version: "2.5.6",
    date: "2026-09-25",
    title: "Dark mode, project tabs, social dock",
    changes: [
      { kind: "new", text: "Light / dark switch — a single round button on the public navbar (and inside the mobile menu) and on the dashboard topbar: it shows a moon while the site is light (tap for dark) and a sun while dark (tap for light). The choice is remembered per device and applied before the page paints, so there is no white flash. Every brand-token colour flips; hard-coded whites and soft badges are remapped so cards, pills and charts stay readable." },
      { kind: "new", text: "Homepage Projects: status tabs — All / Running / Upcoming / Completed — with counts and an animated active pill; Ahbab Palace · 01 is now marked Completed, the other four projects Running." },
      { kind: "new", text: "Floating social dock: a round button at the bottom-left of every public page. Tap it and a bar slides up with the Facebook page, YouTube channel and WhatsApp channel, then share-this-page (Facebook / WhatsApp / Telegram / X) and copy-link; tap again (or anywhere) to hide it. Works on phones too; hidden inside the installed app." },
      { kind: "changed", text: "The floating WhatsApp button at the bottom-left is gone — WhatsApp now lives inside the social dock, so the corner holds one button instead of two." },
      { kind: "changed", text: "Language switch is now a compact dropdown (বাং by default → বাংলা / English) instead of the two-pill toggle, freeing navbar space for the theme switch." },
    ],
  },
  {
    version: "2.5.5",
    date: "2026-09-25",
    title: "Two people, one login — split them",
    changes: [
      { kind: "fixed", text: "Two different customers with the same name (Muhammad · files 57110482 and 81710498, different mobiles) had been folded into one app account by the July migration, so All Customers showed one person holding both deposits (৳4,60,000)." },
      { kind: "new", text: "Customer popup: when a file sits on a shared account but carries its own mobile number that has no app account yet, an amber line offers “give it its own account”. One click creates the account for that number (login = mobile + the default password), moves that file's transactions across — the mirror-linked ones by id and older imported ones by project, amount and day — sets up the project membership and re-totals both accounts. The other person's account keeps everything else. Audit-logged." },
      { kind: "changed", text: "The Edit-customer auto-split (changing a folded row's number) now uses the same engine, so it also carries unlinked imported transactions across instead of leaving them on the old account." },
    ],
  },
  {
    version: "2.5.4",
    date: "2026-09-07",
    title: "Promise City page gets its land dashboard",
    changes: [
      { kind: "new", text: "Promise City: four land cards under the totals — Land sold in decimals with the bigha and katha conversion (company convention: 1 katha = 1.5 decimal, 1 bigha = 30 decimal) and the number of plots; average price per decimal (with per-katha and per-bigha); Payable (contract prices, how many files are priced and fully paid); Dues (what is still to collect and the share left)." },
      { kind: "new", text: "Every real-estate project page (Fuzala Tower, Fuzala Complex, Promise City, Ahbab Palace): an animated Collection ring (paid vs payable, dues, fully-paid count), Biggest plots by decimal (Promise City) or Top payers, Plot sizes spread (≤1 / 1–3 / 3–10 / 10+ decimal) or Largest dues, and a New-customers-per-month bar chart for the last 12 months." },
      { kind: "changed", text: "The Project details box no longer spans the full width on real-estate pages — it sits compact beside the insight panels (icon buttons, clamped description, two-column fields). Deposit pages keep the wide box." },
    ],
  },
  {
    version: "2.5.3",
    date: "2026-09-06",
    title: "Finance — the office book gets its own section",
    changes: [
      { kind: "new", text: "Sidebar → Finance: a new group with four pages — Overview, Bank & Cash, Income, Expense. Managers and admins see it; the July /dashboard/income and /dashboard/expenses pages now redirect here." },
      { kind: "new", text: "Overview: pick a period (this month, last month, last 30 days, this year, last 12 months, all time) and read income, expense, net surplus/deficit and the total bank & cash position; a 12-month income-vs-expense bar chart; income by head and expense by head with their totals; where the money sits (cash / bank / mobile); the latest ten entries." },
      { kind: "new", text: "Bank & Cash: every place the office keeps money — cash drawer, bank accounts, bKash / Nagad / Rocket — as cards with a live balance (opening balance + income deposited − expense paid), the total position, a split donut, and the movements of whichever account you click. Admins add, edit and remove accounts (removal only while an account has no entries)." },
      { kind: "new", text: "Income ledger: heads from the MD's list — Capital, Cash sale, Booking money, Installment, Service charge, Miscellaneous, Others — plus “+ New head” (admins) to add a custom head that stays in the picker. Each entry records amount, date, the account it went into, who it came from, method (cash / bank transfer / cheque / bKash / Nagad / Rocket / card), a reference and a note. Others always asks what exactly." },
      { kind: "new", text: "Expense ledger: the 15 heads from the MD's sheet — Registration, Office rent, Salary, Furniture, Stationery, Accommodation, Transportation, Electricity/net/garbage bills, Staff lunch, Land purchase & registration, Promotion, Marketing Director honorarium, Miscellaneous, Car gas/oil, Sales commission — plus Others and custom heads, with the same entry form (who was paid, from which account)." },
      { kind: "new", text: "Both ledgers: stat cards (period total, this month, top head, all time), by-head and by-account bars, search across head / party / reference / note, head, account and period filters, sortable columns (date, head, party, account, amount, recorded by), 10–100 rows per page, a running total of what is shown, CSV export, and edit / delete with a confirmation. Every write is audit-logged." },
      { kind: "changed", text: "Migration 0033 adds the finance_heads table (seeded with the default heads) and head / detail / reference columns on the ledger. Labels are English throughout." },
    ],
  },
  {
    version: "2.5.2",
    date: "2026-09-04",
    title: "Move picker searches the book name",
    changes: [
      { kind: "improved", text: "Moving a holding from the customer popup now opens the account picker pre-filled with the name written on the book row (the relative's own name), not the account holder's — so the right account is usually the first hit." },
      { kind: "fixed", text: "After a move the customer popup closes instead of lingering with the old holdings list; reopen the person to see the fresh breakdown." },
      { kind: "fixed", text: "A customer added back after being deleted (same mobile — Md. Amjad Hossain) was silently tied to the archived login, so All Customers showed a bare “Book” row with no edit or transaction actions. Adding or linking a customer whose number belongs to an archived account now revives that account instead, and Amjad's account is back." },
      { kind: "fixed", text: "The archive's permanent delete now erases only the book rows that are archived with the person — a live row still pointing at that account is unlinked and kept, never wiped along with the login." },
      { kind: "new", text: "Book-only rows in All Customers (no live app account) now get an Edit (opens the popup with per-file edit/transactions) and a Link-to-app-account action instead of view-only." },
      { kind: "new", text: "Marketing → officer history → Edit entry: the Points box is now typed in, not just shown — set it to 0 or −1 when a referred customer withdraws and the officer's total drops (13 → 12) while the record stays as history. Manual values are marked “manual”, one click resets to the item value, negatives show in red, and the audit log records the change." },
      { kind: "new", text: "Customer popup: an “app” holding (money entered in the app before the app→book sync existed, so it had no book file and no edit / transactions / delete) now has a “Create book file” button — every app transaction of that project becomes a book payment, paired 1:1 by mirror id, and the holding behaves like the rest." },
      { kind: "changed", text: "Deposit project tables (Special / General A / General B / Monthly) now read the way the MD's ledger does: T. Paid → Profit → T. Withdrawn → T. Remain. The CSV export follows the same order. Real-estate tables are unchanged." },
      { kind: "changed", text: "All Customers table reordered to Status → Joined → Projects → Paid → Profit → Balance (balance last, as the running total). CSV gains a Status column and the PDF follows the same money order." },
      { kind: "new", text: "Withdrawn customers: the three-dot menu in All Customers gets “Withdrawn user” (and “Unmark withdrawn”). A marked row is painted half-transparent red with a Withdrawn badge, and the customer filter gains “Withdrawn (N)” — counting only the marks an admin set by hand, never anything computed. Login, balances and book files are untouched. Needs migration 0032." },
      { kind: "new", text: "Add customer / Edit customer for Promise City now asks for land details: Decimal (শতাংশ) in place of Shares / units, plus Road, Plot and Block numbers. Decimals feed the marketing commission the way shares do (জমি — প্রতি শতাংশ). Other projects keep the old form; older imported rows show their decimals from the book." },
      { kind: "changed", text: "Real-estate project tables (Fuzala Tower, Fuzala Complex, Promise City, Ahbab Palace) now read Joined → Paid → Remaining → Payable, where Payable is the contract price (5 lakh price, 3 lakh paid → 2 lakh remaining, 5 lakh payable). Export follows." },
      { kind: "fixed", text: "Remaining on real-estate rows could go stale when an installment was entered from the app side (Md Feroz Kabir: ৳4L price, ৳4L paid, still showed ৳3L remaining). Remaining is now always computed live as price − paid + refunds, and the app-side mirror keeps the stored figure in step too." },
      { kind: "new", text: "Promise City page: a sortable Decimal (শতাংশ) column after Payable — each plot holder's land size, read from the book import (and from the new Decimal field on the form). Export includes it." },
      { kind: "changed", text: "Withdrawn rows in All Customers are now a soft 20% red instead of 50%." },
    ],
  },
  {
    version: "2.5.1",
    date: "2026-09-04",
    title: "Every holding under its rightful owner",
    changes: [
      { kind: "fixed", text: "All Customers could show one person's deposit under a relative's row — the migration's family-share rule had folded a few book files under the wrong app account (Nadia Binte Amin's General Deposit A sat under her husband's login, so her own row showed only General Deposit B + Fuzala Tower while the project page listed her fine). Such files can now be moved to the right account in one click." },
      { kind: "new", text: "Move a holding: the Link button on every book row (project page + the customer popup) now also works for already-linked rows — pick the correct app account and the file, together with its mirrored transactions, moves across; both accounts' balances are re-totalled and the audit log records the move." },
      { kind: "new", text: "The customer popup now shows each file's number, the name written on the book row when it differs from the account holder's, and an amber warning when a file's mobile number actually belongs to another app account — with a one-click “move it there” offer, so the remaining folded families can be sorted out case by case." },
    ],
  },
  {
    version: "2.5.0",
    date: "2026-08-19",
    title: "Leaderboard steps out of the menu",
    changes: [
      { kind: "changed", text: "The public লিডারবোর্ড link is removed from the site menu (and it was never in the footer) — the page itself stays fully live at /leaderboard for anyone who has the direct address." },
    ],
  },
  {
    version: "2.4.10",
    date: "2026-08-19",
    title: "Balance leads the customer popup",
    changes: [
      { kind: "changed", text: "The customer popup's stat cards now open with BALANCE (what the company actually holds after withdrawals) in the highlighted first spot, then Profit, then Total paid — the same balance-first reading order as everywhere else on the platform." },
    ],
  },
  {
    version: "2.4.9",
    date: "2026-08-19",
    title: "Edit any holding right from the customer popup",
    changes: [
      { kind: "new", text: "The View-holdings popup now has an Edit (pencil) button on every book holding — it opens the full edit form for THAT project's file (price, joining date, Last date to pay, shares, reference…), so the installment deadline can be set on every EXISTING file without hunting it down on its project page. The real book row is loaded first, so nothing gets overwritten blank." },
    ],
  },
  {
    version: "2.4.8",
    date: "2026-08-19",
    title: "Last date to pay — the installment deadline on every file",
    changes: [
      { kind: "new", text: "Every customer form — Add customer, Edit customer and \"Add to a project\" — now carries a Last date to pay field beside the joining date, with the same calendar picker. It's the installment deadline for that file, shown in the customer's details popup, and it's the foundation for what's coming: per-day, per-week and per-month dues computed from remaining ÷ time left." },
    ],
  },
  {
    version: "2.4.7",
    date: "2026-08-19",
    title: "Profitify counts from 2026 — and Analyticsify",
    changes: [
      { kind: "changed", text: "Profitify now counts from 2026 onward — the year this dashboard became the system of record. The old system's 2025 dividend entries no longer appear in the towers, totals or filters, so the lifetime figure is exactly what THIS platform has paid out." },
      { kind: "changed", text: "The Analytics section is now Analyticsify — the -ify family is complete." },
    ],
  },
  {
    version: "2.4.6",
    date: "2026-08-16",
    title: "Profitify — every taka of profit, year by year",
    changes: [
      { kind: "new", text: "A new Profitify section in the sidebar tells the company's whole profit-payout story: lifetime total across the 4 deposit schemes, a per-year tower chart, a lifetime mix donut, and a cycle card for each scheme — Special (every July), General A (every 2 years — paid 2026, next 2028), General B (2-yearly, next 2027) and Monthly (every 5 years) — each showing whether it paid THIS year, how much, its lifetime total and its next payout year." },
      { kind: "new", text: "Full filtering underneath: pick a scheme, pick a year, search a member — see the year-by-year breakdown and every individual payment (booked entries plus the profit engine's computed member shares for the 16 July 2026 payouts of Special + General A, merged without double counting), with sorting and 10/25/50 pagination." },
      { kind: "changed", text: "The Archive section is now called Archivify — same recycle bin, matching name." },
    ],
  },
  {
    version: "2.4.5",
    date: "2026-08-16",
    title: "No email on the account? Add one right inside the reset",
    changes: [
      { kind: "new", text: "If the email typed at password reset isn't on any account, the form now asks for the member's LOGIN MOBILE NUMBER: the 6-digit code goes to the new email, and the moment it confirms, that email is attached to the account and the new password is set — one flow, no office visit. Works whether an email was set before or not." },
      { kind: "improved", text: "Safety built in, with zero SMS: typing the FULL account mobile number is the ownership check, an account that already carries a different email is never overwritten (the form says \"আপনার ইমেইল মিলছে না\"), and the email only attaches AFTER the code proves inbox ownership." },
    ],
  },
  {
    version: "2.4.4",
    date: "2026-08-16",
    title: "Password reset by email — the phone step is gone",
    changes: [
      { kind: "changed", text: "Forgot password now runs on EMAIL only: type your email, a 6-digit code lands in your inbox, enter it and set the new password. The old mobile-number reset is retired. The email is matched against both the account profile and the contact email the office sets from Edit user." },
      { kind: "new", text: "The promisepd.com sending domain was registered with our email service — the moment its DNS records go live, reset codes deliver to ANY inbox from noreply@promisepd.com, switching on automatically with no redeploy. Accounts without an email see clear guidance to add one (app settings or the office)." },
      { kind: "improved", text: "Reset runs on our own code system (10-minute expiry, 5 wrong-try lock, 60-second resend guard per account) — many customers can reset at the same time without tripping any provider rate limit." },
    ],
  },
  {
    version: "2.4.3",
    date: "2026-08-16",
    title: "Foreign numbers can log in — from anywhere",
    changes: [
      { kind: "fixed", text: "Members with an international number (Singapore, Saudi, Kuwait, Qatar…) couldn't log in at all — the account was being created with the 00 dialing prefix baked into its login identity while the login form (correctly) dropped it, so the two sides never matched, and even a manager's password reset from Edit user couldn't help. All three places now agree: the 00 is stripped everywhere. Bangladeshi numbers are untouched — that path is byte-for-byte the same." },
      { kind: "fixed", text: "The 6 affected foreign accounts were repaired in a sweep (passwords untouched). Their owners can now sign in typing their number ANY way — 006566628310, +6566628310, the bare number, even with spaces or dashes — from abroad or from Bangladesh. Verified end-to-end with a live sign-in test." },
    ],
  },
  {
    version: "2.4.2",
    date: "2026-08-16",
    title: "Archive pages you can actually flip through",
    changes: [
      { kind: "improved", text: "The Archive's lists got a per-page picker (10 / 25 / 50) and full numbered pagination — 1 2 3 … with prev/next, exactly like All Customers — plus a \"Showing X–Y of Z\" line, on every tab. Changing the sort or page size jumps back to page 1." },
    ],
  },
  {
    version: "2.4.1",
    date: "2026-08-16",
    title: "One archive, one place",
    changes: [
      { kind: "changed", text: "The Archive button inside All Customers is gone — the sidebar's Archive section is now the one home for everything deleted (users, holdings and transactions), so there's a single place to look." },
      { kind: "improved", text: "Md Helal Uddin's and Md Rafi Sarkar's team cards got their mobile numbers and email addresses." },
    ],
  },
  {
    version: "2.4.0",
    date: "2026-08-16",
    title: "The Archive — one recycle bin for everything",
    changes: [
      { kind: "new", text: "A new Archive section in the sidebar: every deleted thing on the platform now waits in one 30-day recycle bin with three tabs — Users (deleted customers), Projects (a single holding deleted from someone's file) and Transactions (deleted payments). Restore anything in one click; after 30 days it's gone for good, automatically." },
      { kind: "new", text: "The Archive opens with a live overview — stat cards for what's parked inside (and its money value), a donut of the mix, and a countdown chart showing how much of the bin empties in each coming window, red when something is about to expire." },
      { kind: "changed", text: "Deleting is now always reversible first: a project-holding delete (from the customer popup or a project page) and a transaction delete both go to the Archive instead of vanishing instantly — with a type-delete-to-confirm warning before anything moves. A holding's app-side money is parked with it, so All Customers, the project pages and the member's app stay exactly in sync through delete and restore." },
      { kind: "improved", text: "Search, sorting (newest deleted / expiring soonest / biggest amount) and pagination on every archive tab." },
    ],
  },
  {
    version: "2.3.10",
    date: "2026-08-16",
    title: "Delete a holding right from the customer popup",
    changes: [
      { kind: "new", text: "The All-Customers popup (view holdings) now has a delete button on every book holding — remove a duplicate or junk project row for one customer without leaving the page. Same behaviour as the project page's delete: the holding's payment ledger goes with it and any referral commission is reversed, after a clear confirmation. The customer's account and their other projects stay untouched." },
    ],
  },
  {
    version: "2.3.9",
    date: "2026-08-16",
    title: "Tarek Ahmed's card, refreshed",
    changes: [
      { kind: "changed", text: "Tarek Ahmed's team-page card got his real photo (WebP pipeline: 1.5MB JPEG → 130KB), the designation Asst. Manager, his contact details (mobile, email and Facebook profile) and an updated profile in Bengali and English — all-round support in the manager's daily operations, client communication and work coordination." },
    ],
  },
  {
    version: "2.3.8",
    date: "2026-08-14",
    title: "Every book payment reaches the app — and refunds count",
    changes: [
      { kind: "fixed", text: "A customer whose app account predated the big book-to-app migration kept their old app history only — the migration deliberately skipped mirroring into accounts that already had transactions, so 17 of one member's 18 book payments never reached her app (the app said ৳46,000 while the book said ৳1,55,000). Her full ledger is now mirrored — the Transactions popup and her app show every payment." },
      { kind: "new", text: "Refunds/withdrawals now work on real-estate files: a ledger-backed withdrawal reduces the member's balance and re-opens their dues (Remaining = price − net paid). Recorded her ৳5,000 deed-fee withdrawal — her balance reads ৳1,50,000 everywhere: project page, All Customers and the app." },
      { kind: "fixed", text: "A data sweep found 417 real-estate files carrying a phantom \"withdrawn = 90% of paid\" value from an old import, with no ledger backing — all zeroed to match their actual payment ledgers (displays never used them, but now that withdrawals count, they had to be clean). One genuinely refunded file's Remaining was corrected in the same pass." },
    ],
  },
  {
    version: "2.3.7",
    date: "2026-08-14",
    title: "The whole team, on the team page",
    changes: [
      { kind: "new", text: "The public Team page now introduces the full office family — Md Helal Uddin (Senior Officer, overall operations oversight), Md Rafi Sarkar (Executive Engineer — every building's architect design and construction supervision runs under him), Tarek Ahmed (Online Marketing cum Asst. Officer), Abu Bakar (Office Assistant) and Md Hanif Howlader (Driver) — each with their photo and a short profile in Bengali and English, in proper seniority order." },
      { kind: "changed", text: "Md. Rashedul Islam's title updated to Manager cum Accountant." },
      { kind: "improved", text: "All five new headshots went through the WebP pipeline (max 1920px, ~78 quality, metadata stripped) — ~245KB JPEGs became ~75KB WebPs, and the unoptimized originals were removed." },
    ],
  },
  {
    version: "2.3.6",
    date: "2026-08-11",
    title: "Final balance leads — the money that's actually in the company",
    changes: [
      { kind: "changed", text: "The headline card on All Customers, Projectify and every project page now shows the FINAL BALANCE — what the company actually holds right now (deposits net of withdrawals, dividends and accrued profit included) — instead of the lifetime Total collected, which still shows underneath. The dashboard's first card follows along, as always." },
      { kind: "changed", text: "In every customer table the Balance / Remain column moved to the FRONT — the first money you read on a row is what it's worth today, then Paid, then the rest. Project pages now open sorted by it too, and CSV/PDF exports follow the same order." },
    ],
  },
  {
    version: "2.3.5",
    date: "2026-08-11",
    title: "One profit figure everywhere — this cycle's dividend",
    changes: [
      { kind: "fixed", text: "The same member's profit read ৳3,31,067 on the deposit scheme page but ৳6,34,348 in All Customers (and the app), because two pages answered two different questions — the scheme page announced this cycle's dividend while All Customers stacked earlier credited dividends on top. Now every page — scheme page, All Customers and the member's app — shows one figure: THIS cycle's accrued dividend. Earlier credited dividends are already part of the member's money, so they stay inside the balance; no balance changed anywhere." },
    ],
  },
  {
    version: "2.3.4",
    date: "2026-08-11",
    title: "Profit alignment, take one",
    changes: [
      { kind: "changed", text: "First pass at unifying the profit figure aligned the deposit scheme page to the larger All-Customers total — superseded within the hour by 2.3.5, which aligns everything to the correct figure: the current cycle's dividend." },
    ],
  },
  {
    version: "2.3.3",
    date: "2026-08-11",
    title: "Transaction history you can sort",
    changes: [
      { kind: "new", text: "The Transaction history in a customer's transactions box now sorts with one click: a Date toggle (latest → oldest by default, click again for oldest first) and an Amount toggle (biggest → smallest first, click again to flip) — handy for spotting the largest payments or reading a ledger from the beginning." },
    ],
  },
  {
    version: "2.3.2",
    date: "2026-08-07",
    title: "The password you set is the password that works — always",
    changes: [
      { kind: "fixed", text: "Setting a password from Edit customer could fail with “No login yet” for members whose accounts came from the books without a number — even when their file HAD a mobile. Now the panel builds the login on the spot (their number + your password), overriding anything old — the customer signs in immediately and can change it later in settings." },
      { kind: "improved", text: "Every account that had a usable number but no login got one in a sweep (default password), so managers can reset passwords for anyone. Accounts with no number anywhere get their login the moment a number or password is set — no dead ends left." },
    ],
  },
  {
    version: "2.3.1",
    date: "2026-08-07",
    title: "Remaining that's actually right — for every price, every customer",
    changes: [
      { kind: "fixed", text: "The Remaining column was a frozen leftover from the old sheets — it never moved when a payment came in or a price was edited (a member sold 2 shares at ৳5,70,000 with ৳5,10,000 paid showed ৳-2,20,000 instead of ৳60,000). It is now computed live — contract price − paid — and recomputed on every payment, edit and price change. 684 customers' stale figures were corrected in one sweep." },
      { kind: "improved", text: "Because we sell at different prices to different customers, the whole chain now follows each person's OWN price: the project page Remaining, their app goal and % paid all track the Total price on their file — change it once, everything updates." },
    ],
  },
  {
    version: "2.3.0",
    date: "2026-08-06",
    title: "The book is complete — every customer on every project page",
    changes: [
      { kind: "fixed", text: "Some customers with crores in the platform were invisible on their project's page (e.g. a member with ৳38,00,000 in Ahbab Palace-02 who wasn't among its listed customers) — their money lived only on the app side. All 96 such holdings (৳3.5 Cr of deposits) now have proper book rows with their full payment history, receipts and mirror links — every project page lists every one of its customers, no exceptions." },
      { kind: "changed", text: "Transactionify's User column now leads with the FILE ID (what the office actually knows people by) with the mobile number underneath — UIDs only appear for accounts without a file. Search matches file numbers and mobiles too, and the CSV export carries File ID + Mobile columns." },
    ],
  },
  {
    version: "2.2.11",
    date: "2026-08-06",
    title: "Your price, your progress — and SMS only when you want it",
    changes: [
      { kind: "new", text: "Every member's app now measures progress against the price THEY bought at — the contract price from their file (e.g. a Fuzala Complex bought at ৳2,65,000 shows % paid of ৳2,65,000, not today's ৳5,00,000). 162 members' goals were set from their files, and editing a customer's Total price updates their app goal instantly." },
      { kind: "new", text: "Every Add-transaction form now has an SMS switch (on by default): flip it off and the customer isn't texted for that entry — perfect for re-entering a corrected amount without the customer getting two or three confusing messages." },
      { kind: "fixed", text: "One member's file had its three payments (৳77,000) missing from the import — restored from the office sheet with receipts, mirrored to her app, and her contract price (৳2,65,000) set as her goal." },
    ],
  },
  {
    version: "2.2.10",
    date: "2026-08-06",
    title: "The app shows every project — with the real final balance",
    changes: [
      { kind: "fixed", text: "One member's Ahbab Palace-02 money showed twice in the app: the book holds ONE Ahbab project but the app has two options (1800sft & 1200sft) with fold-identical names, and yesterday's ledger rebuild mirrored onto the wrong one. Repaired — and project matching is now member-aware, so a mirror always lands on the option that member actually belongs to." },
      { kind: "fixed", text: "46 project cards were invisible in members' apps (money present, membership row missing — e.g. a Fuzala Complex holding that never showed). Every project a member has money in now has its card." },
      { kind: "new", text: "Deposit cards in the app now show three figures: বিনিয়োগ · মুনাফা · ব্যালেন্স — the final balance is invested + profit − withdrawn, so a member who withdrew sees exactly what remains (e.g. ৳35,000 deposited, ৳650 profit, ৳5,650 withdrawn → balance ৳30,000)." },
    ],
  },
  {
    version: "2.2.9",
    date: "2026-08-05",
    title: "Marketing: the commission traffic light",
    changes: [
      { kind: "changed", text: "In an officer's history (👁), the “মোট জমা” percentage now measures what matters: progress toward the commission payout. A commission becomes withdrawable once the client has deposited 10× its amount (Fuzala Complex ৳15,000 commission → ৳1,50,000 deposited; Fuzala Tower ৳20,000 → ৳2,00,000) — the % climbs to 100 as the deposits come in." },
      { kind: "new", text: "The chip is a traffic light: RED while the commission is not yet withdrawable, and it turns GREEN automatically the moment the client's deposit crosses the line — one glance tells you which officers can be paid. A complete package for the marketing team." },
    ],
  },
  {
    version: "2.2.8",
    date: "2026-08-05",
    title: "Different number, different person — accounts split automatically",
    changes: [
      { kind: "fixed", text: "Customers who once shared one mobile number shared one app account from the migration — so adding or deleting one person's transaction echoed into the other's app. The affected customers now have their own separate accounts (own number + the default password), and each other's money can never touch again." },
      { kind: "new", text: "This can't happen again: the moment a manager gives a book customer their OWN number, the platform automatically sets up their own app account, moves their transactions across, and links their project card — no shared ledgers between different people." },
    ],
  },
  {
    version: "2.2.7",
    date: "2026-08-05",
    title: "Archive: delete forever, when you mean it",
    changes: [
      { kind: "new", text: "Each archived customer now has a red Delete button beside Restore — an INSTANT permanent delete for when you don't want to wait out the 30 days. It wipes the account, their book rows, every payment and transaction, and their app login." },
      { kind: "changed", text: "Because there is no coming back from it, the confirmation spells it out — no archive, no restore — and still makes you type “delete” before the button arms. Only already-archived customers can be deleted this way; the audit log records who did it." },
    ],
  },
  {
    version: "2.2.6",
    date: "2026-07-30",
    title: "Transactionify: savings and withdrawals, one dropdown apart",
    changes: [
      { kind: "new", text: "A money-flow filter next to Add transaction — All Transactions / All Savings / All Withdrawal. It drives the whole page: the cards, the graph, the table AND the CSV/PDF exports, so MD sir can pull exactly the report he needs (files are named savings-… / withdrawals-… accordingly)." },
      { kind: "fixed", text: "A future-dated scheduled entry (like a fixed-date maturity withdrawal) no longer pins itself to the top of the list — it stays hidden until its day comes, or until you filter a date range that reaches into the future." },
    ],
  },
  {
    version: "2.2.5",
    date: "2026-07-30",
    title: "Every customer is an app user now — and the piggy bank is gone",
    changes: [
      { kind: "changed", text: "The piggy-bank icon is retired everywhere — the app's profit line, the dashboard's Avg/payer cards and the savings page on the website now carry a coins icon instead." },
      { kind: "new", text: "The last 11 book customers without an app account got their own accounts (default password, book payments and project cards mirrored in) — every one of our customers is an app user now, whether they log in or not. The “No app account” filter left All Customers because the category no longer exists." },
    ],
  },
  {
    version: "2.2.4",
    date: "2026-07-30",
    title: "The investor app tells the truth about profit",
    changes: [
      { kind: "fixed", text: "Some accounts carried phantom “মুনাফা” from the old system — a stale imported balance could show lakhs of profit on real-estate shares that never earn any. The app's totals now sum live from the member's own ledger, so মোট ব্যালেন্স / বিনিয়োগ / মুনাফা are always the real figures." },
      { kind: "new", text: "Deposit-scheme members now see their project-wise profit exactly as Projectify calculates it — the recorded dividend plus the live accrued Mudaraba profit, the same taka the office dashboard shows." },
      { kind: "changed", text: "Profit is a deposit-scheme concept: real-estate project cards no longer show a profit line at all." },
    ],
  },
  {
    version: "2.2.3",
    date: "2026-07-29",
    title: "The bell rings — plus a sidebar and backdrop with brand feel",
    changes: [
      { kind: "new", text: "The 🔔 notification bell finally does something: click it for the latest five transactions — who, what type, how much, when — with a “See all transactions” link straight into Transactionify." },
      { kind: "improved", text: "Sidebar items now glide on hover — a smooth slide with a light blue highlight — and the whole dashboard sits on a subtle brand backdrop: a soft blue wash from one corner, a soft red from the other, mostly white in between." },
    ],
  },
  {
    version: "2.2.2",
    date: "2026-07-29",
    title: "Find anyone by any file number",
    changes: [
      { kind: "fixed", text: "All Customers search now matches EVERY file number a person has — the office file on each project book, not just the app account's own File ID. (A customer whose account was opened on a foreign number and whose deposit file carries a different number now comes up either way.)" },
      { kind: "improved", text: "When an app account has no File ID of its own, the row now shows the office file number from their book — so the File column is never blank for a book customer." },
      { kind: "changed", text: "The Dashboard's four headline cards are now the exact same four as Projectify's All Customers — collected, customers, unique people, projects — same values, same subtitles." },
    ],
  },
  {
    version: "2.2.1",
    date: "2026-07-29",
    title: "A cleaner dashboard — SMS at a glance, honest dates, a fuller graph",
    changes: [
      { kind: "new", text: "Four SMS cards on the Dashboard — balance (est.), remaining SMS, sent and cost over 30 days — the same numbers as the SMS page, one click away." },
      { kind: "fixed", text: "Two old transactions carried day/month-swapped dates from the previous system (01 Aug ↔ 08 Jan, 07 Oct ↔ 10 Jul) — repaired against the book, so nothing future-dated tops the lists anymore. Recent transactions also skips scheduled future entries (like a fixed-date maturity withdrawal), and every date now renders in Bangladesh time on first paint — the brief blank-then-flash on load is gone." },
      { kind: "improved", text: "Both flow graphs show the last 12 months ending today, start and end on real activity (no hollow months), and the Dashboard's capital flow now stretches edge-to-edge instead of floating in the middle." },
      { kind: "changed", text: "A leaner sidebar: Finance, Income and Expenses are out; Marketing is now two direct items — Marketing and Client follow-up — no more digging into submenus." },
    ],
  },
  {
    version: "2.2.0",
    date: "2026-07-29",
    title: "Transactionify — every transaction, one beautiful graph",
    changes: [
      { kind: "new", text: "A new “Transactionify” section in the sidebar: every deposit, profit and withdrawal on the platform in one explorer — search, date presets, sortable columns, CSV/PDF export and inline add/edit, exactly like before, but front and centre." },
      { kind: "new", text: "The flow chart grew up: the old bar towers are now a smooth area graph — green In and red Out curves with gradient fills, faint ৳ gridlines, and a crosshair that follows your mouse showing In / Out / Net for any day, week or month." },
      { kind: "changed", text: "The legacy Investments menu has left the sidebar (ahead of its 1 August retirement) — Projectify and Transactionify are the two homes now. Old record pages still open from project links when needed." },
      { kind: "improved", text: "The Dashboard's headline cards now read straight from Projectify's All Customers — total balance, total collected, customer and membership counts, and Top customers all match the Projectify page to the taka." },
    ],
  },
  {
    version: "2.1.2",
    date: "2026-07-26",
    title: "App entries land in the book too — and deposits show their true remaining",
    changes: [
      { kind: "new", text: "A transaction added from the app side now writes the book ledger as well — both worlds stay identical no matter where the entry starts." },
      { kind: "fixed", text: "Deposit balances now include the live accrued dividend, so a matured, fully-withdrawn deposit shows exactly ৳0 remaining — not a phantom minus figure." },
      { kind: "fixed", text: "The row action menu no longer gets clipped on the last rows of a long customer list." },
    ],
  },
  {
    version: "2.1.1",
    date: "2026-07-23",
    title: "A form fill can never be lost again",
    changes: [
      { kind: "fixed", text: "Every website form submission is saved to the database FIRST (visible in Messages), then emailed to all three office inboxes with the PDF attached — a mail hiccup can no longer swallow a lead." },
      { kind: "new", text: "Safer customer operations: deactivate/delete now asks you to type the word to confirm, deleted customers rest in a 30-day restorable Archive, and a customer's mobile number can be edited (their login moves with it)." },
    ],
  },
  {
    version: "2.1.0",
    date: "2026-07-21",
    title: "One customer world — everything runs from Projectify",
    changes: [
      { kind: "new", text: "Every customer is now an app user. All 573 book customers were migrated to app accounts in one pass — existing users untouched (their own passwords keep working), everyone else got a login (mobile + the default password) with their full payment history and project cards in their PWA. Self-signups appear in All Customers automatically." },
      { kind: "new", text: "One flow for everything: a single Add customer button also creates the app login (email + password fields built in); the Edit pencil is a full editor — profile & login (File ID, email, verified/active, set a new app password) plus “Add to project” to place anyone in any project with reference commission. Rows show File IDs, and search now puts direct name/number matches first." },
      { kind: "new", text: "Projectify project pages now carry the app project's full details (description, goal, per-user share, dates, status) with Edit / Add Project / guarded Delete — one edit updates the website, the admin and the investor PWA together. The Analytics daily chart shows each day's visitors on hover." },
      { kind: "improved", text: "Transactions from anywhere sync everywhere: the book entry, the customer's app transactions, their PWA balance AND project card, plus the SMS — and now edits and deletes update the mirrored app transaction too (each payment remembers its mirror; migration 0029)." },
      { kind: "fixed", text: "An edited payment could duplicate its app-side copy (a same-day timezone slip made the sync miss the original and add a new one). Matching is timezone-proof now, the hard link prevents any repeat, and the one affected account was repaired to the taka." },
      { kind: "changed", text: "Projectify is now the single home for customers, transactions, logins and projects. The old Investments menu stays only to look up old records during the transition and leaves the sidebar on 1 August. Staff/admin logins land straight on the dashboard, and the dividend engine's “365 days = 1 year” is locked in everywhere." },
    ],
  },
  {
    version: "2.0.1",
    date: "2026-07-18",
    title: "Deposit books reconciled — taka to taka",
    changes: [
      { kind: "improved", text: "The General Deposit A and Special Deposit dashboards were audited line-by-line against the office sheets — every date, dividend and withdrawal ties out to the taka, with the 365-day year locked in everywhere." },
    ],
  },
  {
    version: "2.0.0",
    date: "2026-07-15",
    title: "Promise City 2.0 — the whole company, in one place",
    changes: [
      { kind: "new", text: "A new “SMS” section: your KhudeBarta balance, how many SMS you can still send, and today / 7-day / 30-day usage + cost — as clean cards, a 14-day bar chart and a balance dial — so you never have to log in to KhudeBarta to check. Every message the app sends (transaction alerts, Profit Push, reset codes) is counted and subtracted automatically; after a top-up you just type the new balance." },
      { kind: "new", text: "🎉 A milestone. In under two months — 19 May → 15 July 2026 — Promise City grew from a launch website into a full operating platform: the public site + installable app, the investor portal, a 9-project customer hub (780 customers and over ৳20 crore of ledger), automatic Shariah Mudaraba dividend, a marketing leaderboard with 60 partners, staff · attendance · finance, and now bulk SMS — all connected, all live. Thank you for the trust. Here's to v2.0." },
    ],
  },
  {
    version: "1.7.10",
    date: "2026-07-15",
    title: "Profit Push — text every member their dividend, in one click",
    changes: [
      { kind: "new", text: "Each deposit scheme (Special · General A & B · Monthly) now has a “Profit Push” button. Write the message once with placeholders — {name}, {profit}, {paid}, {remain} — and it texts every member their OWN figures in one go (“Assalamu Alaikum {name}, this year's profit is {profit} taka”). A live preview, an SMS-length + total-cost estimate, and a confirm showing the recipient count keep you in control before anything sends — made for the yearly dividend announcement." },
    ],
  },
  {
    version: "1.7.9",
    date: "2026-07-15",
    title: "SMS now reaches every customer — not just app users",
    changes: [
      { kind: "fixed", text: "Transaction SMS to project-book customers were silently never sent. Their numbers are saved in local “01…” form, which the gateway quietly rejected — so credit/debit texts never went out (app users worked because theirs are stored as “+880…”). Now every format — 01…, +880…, even a field holding two numbers — is normalised, so book customers get their SMS too." },
    ],
  },
  {
    version: "1.7.8",
    date: "2026-07-15",
    title: "All Customers — the app and the books, unified",
    changes: [
      { kind: "new", text: "“All Customers” now brings your project-book customers AND your live app / investment accounts into one place — an app investor who isn't already in the books is added, matched by name so nobody is counted twice." },
      { kind: "changed", text: "It's now a unique-person directory, just like App Users: each person is ONE clean row, however many projects they're in — click to see their full per-project breakdown in a popup. New “Unique people” count and a “Top holders by current balance” chart (real-estate paid + deposit remaining, every project combined)." },
      { kind: "fixed", text: "The project filter now lists exactly your 9 projects — the app's variant names (e.g. “Investment (General Deposit) Group-A”, “Ahbab Palace-02 (1200sft)”) are mapped onto the real project, so no more duplicates in the dropdown." },
    ],
  },
  {
    version: "1.7.7",
    date: "2026-07-15",
    title: "Deposit schemes: a clear money-flow table",
    changes: [
      { kind: "improved", text: "Deposit customer lists now read left-to-right the way the money flows — Total Paid · Total Withdrawn · Profit · Remaining — instead of a bare “Joined” date, so a member's whole position is visible at a glance (all four columns sortable, and in the CSV)." },
      { kind: "improved", text: "“Remaining” is now the true final balance — deposits + dividend − withdrawals + this year's accrued profit — exactly what's theirs right now. No double-counting: the engine treats credited dividends as principal and adds the fresh earning on top (e.g. Md. Faiz Ullah: ৳24,00,000 paid, ৳12,19,000 withdrawn, ৳1,54,519 profit → ৳13,83,489 remaining)." },
    ],
  },
  {
    version: "1.7.6",
    date: "2026-07-15",
    title: "Investor totals always live from the ledger",
    changes: [
      { kind: "fixed", text: "The dashboard's investor “invested” and “balance” figures now sum straight from each member's transactions instead of a cached total that could fall behind — so the numbers always match the ledger." },
    ],
  },
  {
    version: "1.7.5",
    date: "2026-07-15",
    title: "Deposit history: clearer figures + editable transactions",
    changes: [
      { kind: "new", text: "A deposit member's detail popup (👁) now shows a “Remaining balance” tile — how much of their money is still in the company after every withdrawal." },
      { kind: "new", text: "Every recorded transaction can now be EDITED, not just deleted — fix a wrong amount, date, type or receipt in place, and the member's totals re-roll automatically." },
    ],
  },
  {
    version: "1.7.4",
    date: "2026-07-15",
    title: "Report inbox, staff roles & My Projects",
    changes: [
      { kind: "new", text: "“Insights” becomes “Report” — a Gmail-style inbox for the team's daily work updates. Managers and admins get one tab per staff member (Rashed · Tarek · Abu Bakr · Rafi …), each showing that person's date-wise reports; filter by this month / last 30 days / this year / last year, and tick one or many to delete. Each staff member sees only their own." },
      { kind: "changed", text: "Cleaner roles: a plain staff member now sees only Report (+ My Projects) and nothing else; a manager sees everything except the Vault; and only an admin can change anyone's role. The Audit log is now its own item, above Changelog." },
      { kind: "new", text: "New “My Projects”: any staff or manager who ALSO holds a share (bought a plot or joined a scheme) can see their own investment and transactions right here, like the investor app. Linked by mobile or a new “Investor ID” field on the staff form." },
    ],
  },
  {
    version: "1.7.3",
    date: "2026-07-14",
    title: "Deposit dividend now compounds — earns like principal",
    changes: [
      { kind: "fixed", text: "A credited/reinvested dividend now counts as part of a member's running balance, so money left in keeps earning next cycle — exactly like the passbook (before, dividends were skipped, understating the balance). Anyone who withdraws still stops earning from their withdrawal date. Example: Muddassir's profit corrects from ৳1,55,692 to ৳1,95,118, matching his sheet's ৳10,00,000 remaining. Special Deposit total profit rose ৳1,13,331 across 62 members; General Deposit A is unaffected (no dividends there)." },
    ],
  },
  {
    version: "1.7.2",
    date: "2026-07-14",
    title: "Deposit dividend now exact — plus deposit-hub polish",
    changes: [
      { kind: "fixed", text: "Deposit dividend (লভ্যাংশ) is now day-counted on a 365-day year instead of 360. So one full year pays exactly the stated rate (e.g. ৳15,000/lakh) and a clean 2-year hold is exactly double — no more ~1.4% overpay (a ৳2,00,000 two-year balance now shows ৳60,000, not ৳60,833). Every member's Profit recalculates automatically; applies to General Deposit A and Special Deposit." },
      { kind: "new", text: "A customer's detail popup (👁) now shows a “Remaining” figure — how much they currently have in the company (total deposits − withdrawals), whether or not a final withdrawal was taken." },
      { kind: "new", text: "Add-transaction always offers a Dividend (লভ্যাংশ) type now, so a member's dividend can be recorded directly from the transactions box." },
      { kind: "improved", text: "“Shares / units” on the Add-customer form is now clearly optional — deposit schemes don't need it, while real-estate projects still use it." },
    ],
  },
  {
    version: "1.7.1",
    date: "2026-07-14",
    title: "Payment Method page — send us money, the easy way",
    changes: [
      { kind: "new", text: "A new “Payment Method” page (linked from the footer, under Contact) lays out all six company bank accounts — Dutch-Bangla, Al-Arafah Islami, Sonali, Islami and Bank Asia — as clean, colour-coded cards. Each account and routing number has a one-tap Copy button, so customers can pay in seconds without mistyping. Bengali + English, with a reminder to send the receipt after paying." },
    ],
  },
  {
    version: "1.7.0",
    date: "2026-07-14",
    title: "Book a project visit — right from the site",
    changes: [
      { kind: "new", text: "A bold “Book a Visit” button now sits in the header, just left of Login (and always visible on mobile, where most visitors are). It opens a new, fully-branded /booking page on promisepd.com — a striking hero plus the live scheduler embedded right in — so anyone can pick a time between 11 AM – 12 PM and confirm their project visit without leaving the site. Bengali + English." },
    ],
  },
  {
    version: "1.6.10",
    date: "2026-07-13",
    title: "Deposit schemes: automatic dividend (লভ্যাংশ) calculation",
    changes: [
      { kind: "new", text: "General Deposit A and Special Deposit now calculate every member's yearly Shariah Mudaraba dividend automatically — day-weighted on the running balance (deposits add, withdrawals subtract), paid 16 July. Each member earns for exactly how much money was in the company and for how many days, so someone who paid in and later withdrew still earns for the days it was held." },
      { kind: "new", text: "Each scheme shows its editable rate, plus a sortable Profit column listing every member's dividend (in the CSV export too). Sub-lakh balances use the per-thousand rate and lakh+ balances the per-lakh rate — same rate, exact for every amount." },
      { kind: "new", text: "The rate is one editable number per scheme (Special ৳13,000/lakh/year, General A ৳15,000/lakh/year) plus the cycle dates — change it once a year and every member's profit recalculates instantly." },
    ],
  },
  {
    version: "1.6.9",
    date: "2026-07-13",
    title: "Projectify — a full customer hub for every project",
    changes: [
      { kind: "new", text: "A brand-new “Projectify” section: all 9 projects as cards showing total collected, customers and progress — grouped Real Estate + Deposit Schemes. Imported the complete master-book ledger: 779 customers, ৳20.11 crore collected, with every customer's full profile and dated payment history." },
      { kind: "new", text: "Inside each project you can now add / edit / delete customers and manage each one's transactions — just like App Users. Every row has 👁 history, ✏️ edit, 🗑 delete and 💳 transactions; the list is searchable, sortable and CSV-exportable." },
      { kind: "new", text: "New Reference field: pick the marketing officer who brought a customer (autocomplete by name / mobile / ID). On selecting the officer for a real-estate sale, their points + commission are added and kept in sync automatically in the Marketing section." },
      { kind: "new", text: "An “All Customers” card gathers every project's customers into one App-Users-style screen (filter by project, add anywhere → shows everywhere). Transaction types now match App Users, and adding a deposit / withdrawal texts the customer — same SMS gateway." },
    ],
  },
  {
    version: "1.6.8",
    date: "2026-07-10",
    title: "Projectify build: the office books come in",
    changes: [
      { kind: "new", text: "Behind the scenes, all nine project books — customers, payments, receipt numbers, joining dates — were imported from the office Excel files into the new customer-hub tables, ready for the Projectify launch." },
    ],
  },
  {
    version: "1.6.7",
    date: "2026-07-07",
    title: "Officer history: per-project client deposit + % paid",
    changes: [
      { kind: "fixed", text: "In an officer's history (👁), “মোট জমা” now shows the client's deposit into THAT specific project — the exact figure the investor sees in their own app — instead of their company-wide total across every project. So a self-referral like Ahbab shows only the Ahbab deposit, not other projects referred by other partners." },
      { kind: "new", text: "Beside each deposit it now shows the percentage of that client's share paid so far (e.g. ৳50,000 of a ৳5L share = 10%)." },
      { kind: "improved", text: "Facebook activity entries now read “Like / Comment / Share” instead of a bare dash." },
    ],
  },
  {
    version: "1.6.6",
    date: "2026-07-05",
    title: "Projectify blueprint signed off",
    changes: [
      { kind: "new", text: "The customer-hub design is locked: the nine project books become one dashboard section — per-project customer lists, payment ledgers with receipts, deposit dividends, and a combined all-customers view. Import plan for the office Excel books agreed." },
    ],
  },
  {
    version: "1.6.5",
    date: "2026-07-02",
    title: "Deposit schemes: the Mudaraba model mapped",
    changes: [
      { kind: "new", text: "Groundwork for automatic dividends: each scheme's rate table drafted, the day-weighted running-balance (Mudaraba) model designed, and the 15-July cycle alignment agreed with management." },
    ],
  },
  {
    version: "1.6.4",
    date: "2026-06-29",
    title: "Imported points verified to the taka",
    changes: [
      { kind: "improved", text: "Post-import audit of the officer ledgers: spot-checks against the master sheet per officer, duplicate-guard re-runs, and leaderboard totals cross-checked — the imported history stands to the taka." },
    ],
  },
  {
    version: "1.6.3",
    date: "2026-06-26",
    title: "All marketing officers' historical points imported",
    changes: [
      { kind: "new", text: "Imported the full point ledger for 40 more officers straight from the master sheet — each sale entered with its real date, client, project and commission (FB & attendance as points only, no income). 60 officers now appear on the leaderboard." },
      { kind: "improved", text: "Total commission paid to partners jumped accordingly, and every imported officer's history (👁) shows the dated, itemised breakdown." },
    ],
  },
  {
    version: "1.6.2",
    date: "2026-06-25",
    title: "Leaderboard: live “commission paid to partners” counter",
    changes: [
      { kind: "new", text: "The public leaderboard now shows a live, animated counter of the total commission paid to all partners so far (summed straight from the backend) with a motivating line — “আমাদের পার্টনাররা ইতিমধ্যে লক্ষ টাকা আয় করছেন — আপনার পরিশোধও পথেই।” It grows automatically as more is paid out." },
    ],
  },
  {
    version: "1.6.1",
    date: "2026-06-25",
    title: "Leaderboards default to “This year”",
    changes: [
      { kind: "changed", text: "Both the internal Marketing Overview and the public leaderboard now open on “This year” by default (instead of lifetime) — matching each other. Anyone can still switch to Lifetime / Last year / 30 days with the period filter." },
    ],
  },
  {
    version: "1.6.0",
    date: "2026-06-25",
    title: "Public leaderboard now mirrors the internal board · champions podium · calmer #1 card",
    changes: [
      { kind: "fixed", text: "The public leaderboard now ranks by lifetime points by default — exactly matching the internal Marketing Overview, so the names and order are always the same on both. (Visitors can still narrow it to a single year.)" },
      { kind: "new", text: "Added a top-3 champions podium to the public leaderboard with a heartfelt line — “বাইতুল্লাহ’র পথে এই মেহনতে আমরা যুক্ত হয়েছি — আপনি যুক্ত হয়েছেন তো?” — and a “পার্টনার হোন” button that goes straight to the partner page." },
      { kind: "improved", text: "Removed the rotating light on the #1 podium card in the dashboard — it now sits calm and clean." },
    ],
  },
  {
    version: "1.5.10",
    date: "2026-06-25",
    title: "Award points: fractional quantity + the box stays open for bulk entry",
    changes: [
      { kind: "new", text: "Quantity now accepts fractions like 0.5 — e.g. জমি sold প্রতি শতাংশ where 12 buyers share 6 শতাংশ (0.5 each). Points, fund and income scale to the fraction." },
      { kind: "improved", text: "After “Add points” the dialog now stays open and just clears the quantity + client fields (officer, item and date stay), so one officer's 10–20 sales can be entered back-to-back. Close it with ✕ when done." },
    ],
  },
  {
    version: "1.5.9",
    date: "2026-06-25",
    title: "Marketing: rename point items from the Point values panel",
    changes: [
      { kind: "improved", text: "In “Point values per sale”, each item now has an ✏️ edit button next to delete — tap it to rename the item (e.g. fix a typo or reword it), then “Save all”. Renaming doesn't touch past history entries." },
    ],
  },
  {
    version: "1.5.8",
    date: "2026-06-25",
    title: "Marketing: editable history with reasons & client deposits · glowing podium",
    changes: [
      { kind: "new", text: "Each history entry now shows what the point was for (e.g. “FB activity ×5”), so it's always clear why points were awarded — no more guessing." },
      { kind: "new", text: "History entries can be edited or deleted individually; the officer's points, fund and income totals recalculate automatically afterwards." },
      { kind: "improved", text: "Instead of a raw client ID, each entry shows that client's total deposit in the company so far (resolved from their investor account when available)." },
      { kind: "improved", text: "The top-3 podium cards lift on hover like the dashboard cards, and the #1 champion card has a soft brand-blue light gently circling it." },
    ],
  },
  {
    version: "1.5.7",
    date: "2026-06-25",
    title: "Marketing leaderboard: top-3 podium · officer history · cleaner rows",
    changes: [
      { kind: "new", text: "A top-3 champions podium now sits above the marketing leaderboard — 1st in the centre, 2nd and 3rd flanking — each showing the officer's name, points and income. It follows the date filter, so the podium changes with the period." },
      { kind: "new", text: "Each officer row has a new 👁 view button: open it to see that officer's full referral history with dates — who they brought in, when, the fund raised (investment), income and points for each — plus lifetime totals." },
      { kind: "improved", text: "The Type column is cleaner — it now shows just the role and district (e.g. “Active Marketing Officer · Dhaka”), dropping the extra MD/AMO/MO code badge." },
    ],
  },
  {
    version: "1.5.6",
    date: "2026-06-25",
    title: "Password reset · all signups visible · PWA chrome · share buttons",
    changes: [
      { kind: "new", text: "Forgot your password? There's now a proper reset page — get a 6-digit code on your phone (SMS) and set a new password. (Email-based reset turns on automatically once a sending domain is verified.)" },
      { kind: "fixed", text: "Every new signup now appears in the dashboard App Users list automatically — a zero-balance app account is created at signup, so members can no longer go missing (and the earlier signups were backfilled)." },
      { kind: "improved", text: "The installed mobile app (PWA) now shows the site header and footer on every page — just like the website — except the clean login and signup screens." },
      { kind: "new", text: "A floating social-share bar (Facebook, WhatsApp, Telegram, X + copy-link) shares whatever page you're on, and a mobile “Install” button lets visitors add the app even if the auto-prompt doesn't appear." },
      { kind: "fixed", text: "Members without a real email no longer see an internal “…@users.promisepd.app” address on their account — it now correctly shows none." },
    ],
  },
  {
    version: "1.5.5",
    date: "2026-06-22",
    title: "Marketing master-sheet: the import engine",
    changes: [
      { kind: "new", text: "Built the importer for the officers' historical point ledgers: per-officer Excel mapping (F.C, F.T, A.P, P.C, Facebook, attendance), the Dues column treated as a marker (never summed), totals rows skipped, and a dry-run mode so the real import can be replayed safely." },
    ],
  },
  {
    version: "1.5.4",
    date: "2026-06-19",
    title: "Fuzala Complex — project documentary video",
    changes: [
      { kind: "new", text: "The Fuzala Complex project page now features its documentary video — embedded in a clean, framed player right in the middle of the project description, so visitors can watch the full story of the project as they read about it." },
    ],
  },
  {
    version: "1.5.3",
    date: "2026-06-18",
    title: "Unified app icon (final.webp) everywhere · lighter /public",
    changes: [
      { kind: "improved", text: "The new rounded-square Promise City mark (final.webp) is now the single brand icon used everywhere — the PWA install/home-screen icon, the Android & iOS splash screens, and the browser / Google favicon — all regenerated from one source for a consistent look." },
      { kind: "changed", text: "Converted the icon source to WebP and removed unused PNG/JPEG files from the site’s public assets (old logo sources, leftover brand images), keeping the project lean. Live, referenced images are untouched." },
    ],
  },
  {
    version: "1.5.2",
    date: "2026-06-18",
    title: "Brand tagline · Google logo · investor site chrome · clearer logout",
    changes: [
      { kind: "changed", text: "English tagline corrected everywhere from “Where dreams come true” to “Where dreams are real” (matches স্বপ্ন যেখানে বাস্তব)." },
      { kind: "fixed", text: "Search engines (Google) will now show the blue Promise City logo as the site favicon instead of a generic icon — added a proper multi-size favicon. (Google refreshes its cached icon over a few days/weeks.)" },
      { kind: "improved", text: "Investors visiting their account on the website now keep the site header (navigation) and footer, so they can move around the site. Inside the installed mobile app (PWA) the header/footer stay hidden for a clean, native app feel." },
      { kind: "improved", text: "The investor logout button is now red with a “Logout” label under it, so it’s obvious what it does. Settings got a matching label too." },
    ],
  },
  {
    version: "1.5.1",
    date: "2026-06-18",
    title: "Polished PWA splash + icon · sticky investor header · team update",
    changes: [
      { kind: "fixed", text: "The installed-app splash screen no longer shows the logo trapped inside a dark rounded box. The app icon was using a transparent logo where a full-bleed one is required, so the system filled the gaps with a dark frame. The whole icon set was regenerated from the brand logo (now also served as a lighter WebP), so the home-screen icon and splash look clean and crisp." },
      { kind: "new", text: "Added branded launch screens for iPhone — opening the installed app now shows the Promise City logo on a clean screen instead of a blank white flash, on every common iPhone size." },
      { kind: "improved", text: "In the investor app, the welcome line and your identity card (name · UID · FID, with settings & logout) now stay pinned to the top while balance, projects and transactions scroll underneath — so who you are and the key actions are always one tap away." },
      { kind: "changed", text: "Team page: Mustaqeem Billah's photo was updated and his title changed from “Development Support” to “Engineer Support”." },
    ],
  },
  {
    version: "1.5.0",
    date: "2026-06-17",
    title: "Staff: no duplicate rows · owner-only role changes · manager full view",
    changes: [
      { kind: "fixed", text: "A staff member who also has a login (e.g. an investor made admin) no longer shows up twice — the office-roster row and the account now merge into one row with their role and controls, matched by employee code even when the login has no mobile." },
      { kind: "improved", text: "Role upgrade / downgrade is now restricted to the owner (founder) only. Other admins can still manage staff records, but cannot change anyone's role — so the hierarchy can't be reshuffled by a second admin." },
      { kind: "improved", text: "Managers now see the full dashboard, just like admins (all sections visible). Role changes stay owner-only." },
    ],
  },
  {
    version: "1.4.10",
    date: "2026-06-16",
    title: "Staff can log in by email (handy when they're also an investor)",
    changes: [
      { kind: "new", text: "When adding a dashboard staff member you can now leave Mobile blank and use Email + password as their login. This fixes the “account with this mobile already exists” error for someone who is already an investor — they get a separate admin login by email, while their investor account (mobile + password) stays completely separate and untouched." },
    ],
  },
  {
    version: "1.4.9",
    date: "2026-06-16",
    title: "Faster page speed — lighter, calmer hero (esp. mobile)",
    changes: [
      { kind: "improved", text: "On phones, the hero's always-running decorative animations (blurred blobs, gradient shimmer, button shine) and the headline typewriter now hold still — freeing the mobile main thread for a noticeably snappier load. The desktop experience is unchanged." },
      { kind: "improved", text: "The big architectural backdrop (the largest, slowest image) now serves at a lighter quality that's invisible under its colour wash — roughly half the bytes, so the hero paints faster (better LCP)." },
      { kind: "improved", text: "Removed an unused network preconnect and an extra high-priority image preload, so the main image starts loading sooner." },
    ],
  },
  {
    version: "1.4.8",
    date: "2026-06-16",
    title: "Fix: can't add transactions · marketing TUPAC + TFRAF columns",
    changes: [
      { kind: "fixed", text: "Adding a transaction for any investor failed with “Something went wrong”. Once the transactions table passed 1,000 rows, the next-id generator (which only saw the first 1,000) kept reusing an existing id and the insert was rejected. It now scans every row and retries on a clash, so transactions save reliably again." },
      { kind: "improved", text: "Marketing leaderboard: the Type column now stacks the role badge, position and district together — freeing room for two new columns. TUPAC shows each officer’s distinct clients as a % of all paying customers (e.g. 4 / 309 = 1.3%); TFRAF shows their AFR as a % of the company’s total fund." },
    ],
  },
  {
    version: "1.4.7",
    date: "2026-06-16",
    title: "Signup phone hint — drop the leading 0, accept it either way",
    changes: [
      { kind: "improved", text: "Since the country code (+880) already sits in the selector, the number placeholder now shows “1XXXXXXXXX” instead of “01XXXXXXXXX”." },
      { kind: "fixed", text: "If someone types a leading 0 out of habit (e.g. 01712…), it’s still accepted — the system strips it automatically and never shows an error. Works for every country, not just Bangladesh." },
    ],
  },
  {
    version: "1.4.6",
    date: "2026-06-16",
    title: "Signup — international phone field with country selector",
    changes: [
      { kind: "new", text: "The signup mobile field now has a country-code selector. Bangladesh (+880) is the default since most members are local; tap the flag to pick any of 59 countries (Gulf states, neighbours, Western hubs) with a quick search box. The number is still required — there’s no OTP / verification step." },
      { kind: "improved", text: "Login now also accepts a full international number, so members who signed up with a non-Bangladeshi number (and no email/username) can still log in by typing their number." },
    ],
  },
  {
    version: "1.4.5",
    date: "2026-06-16",
    title: "Cleaner investor app — compact header, settings, preset filters",
    changes: [
      { kind: "improved", text: "The investor account header is now a single compact row — avatar, name, and UID/FID on their own lines, with the settings + logout icons tucked neatly beside the name. No more oversized box." },
      { kind: "changed", text: "The বাং/EN language switcher moved into the in-app Settings sheet (top row), keeping the header clean." },
      { kind: "improved", text: "Transactions filter: the From/To date pickers are replaced with a smart preset dropdown — All time / Last 7, 30, 90 days / This year / Last year." },
      { kind: "fixed", text: "The website footer now stays on the browser login page but disappears inside the installed PWA, so the app feels native (no marketing footer)." },
    ],
  },
  {
    version: "1.4.4",
    date: "2026-06-16",
    title: "Account header polish — language switcher + clearer IDs",
    changes: [
      { kind: "improved", text: "The investor account header now carries the বাং/EN language switcher alongside the settings + logout controls, neatly in the top-right. UID and FID each sit on their own line so the full IDs are always visible (no more truncation)." },
    ],
  },
  {
    version: "1.4.3",
    date: "2026-06-16",
    title: "Investor app: native PWA feel · project popups · in-app settings",
    changes: [
      { kind: "improved", text: "The member /account portal is now a clean standalone app — no public navbar, footer, WhatsApp button or scroll-to-top. The top shows the investor’s avatar + name instead of a “login” button, so it feels like a real installed app, not a marketing page." },
      { kind: "new", text: "Tap any project (My Projects or All Projects) to open a detail popup — full description, status, address, share price and period, plus your invested / profit / progress." },
      { kind: "new", text: "An in-app Settings sheet (the gear icon) lets the investor update their name, email and login number, and change their password — all self-service." },
    ],
  },
  {
    version: "1.4.2",
    date: "2026-06-15",
    title: "Last 7 days everywhere · dashboard date filter · tighter flow chart",
    changes: [
      { kind: "improved", text: "The All Transactions flow chart now has wider bars that fill the width (no big gaps) and is shorter — the table is reachable without long scrolling." },
      { kind: "new", text: "“Last 7 days” added to the All Transactions date filter (for the Tue–Sun weekly accounting), plus CSV + PDF export of the exact filtered view." },
      { kind: "new", text: "The Dashboard has a date-range filter next to “New project” (Last 7 days / 30 days / this year / last year / 12 months / custom): pick a range, Apply, and the Capital-flow card shows that period’s in / out / net / transaction count — with a one-click CSV export." },
    ],
  },
  {
    version: "1.4.1",
    date: "2026-06-15",
    title: "Colourful cards · richer flow chart · transaction SMS",
    changes: [
      { kind: "improved", text: "Stat cards across the whole admin are now soft colourful gradient cards that gently lift on hover (with the icon popping), and the All Transactions summary cards get the same treatment." },
      { kind: "improved", text: "The All Transactions flow chart is redesigned — taller gradient bars on a baseline, a grow-in animation, and a hover tooltip showing each period’s exact in/out." },
      { kind: "new", text: "Adding a transaction now texts the investor (Bangladeshi numbers) through the SMS gateway — e.g. “BDT 50,000.00 has been credited to your account. Ref: TX100951” for a credit, or “debited from your account” for a withdrawal." },
    ],
  },
  {
    version: "1.4.0",
    date: "2026-06-15",
    title: "Dashboard — live, real-data redesign",
    changes: [
      { kind: "improved", text: "The main Dashboard is rebuilt entirely on real investment data: animated KPIs (total balance, total invested, investors + how many are paying, projects + amount raised) and a clean secondary strip (profit, withdrawn, transactions, members, leads, blog)." },
      { kind: "new", text: "An interactive “Capital flow” chart — real money in vs out across the last 12 months, with a hover tooltip showing each month’s figures — replaces the old sample chart." },
      { kind: "new", text: "Live Project-funding bars (raised vs goal), a Top-investors chart, and a Recent-transactions feed, all from real data, alongside recent enquiries." },
    ],
  },
  {
    version: "1.3.10",
    date: "2026-06-15",
    title: "Paying / non-paying filter · attendance is staff-only",
    changes: [
      { kind: "new", text: "App Users: filter by Paying vs Non-paying — paying = anyone who has put in (or moved) any money; non-paying = zero-activity signups. A live count chip shows how many users match the current filter, and every filter option shows its own count." },
      { kind: "fixed", text: "Attendance now lists only staff / employees — investor app users (role “member”) are no longer pulled into the daily roster, so the totals reflect real staff." },
    ],
  },
  {
    version: "1.3.9",
    date: "2026-06-15",
    title: "Projects — full redesign with investor management",
    changes: [
      { kind: "improved", text: "The Projects page is rebuilt: summary cards (projects, total goal, total raised, memberships), search, a status filter and sorting, and a grid of project cards each showing live progress, goal, money raised and investor count." },
      { kind: "new", text: "Open any project to its own page — edit or delete it, and fully manage investors: add an investor (with share price / discount / dates), edit a membership, or remove one (their transactions stay intact). Each member’s real paid-in amount for the project is shown." },
      { kind: "new", text: "The Add/Edit Project form now includes Details and the “hide total / hide share price from app” toggles." },
      { kind: "changed", text: "The App Users “Assets under management” card is now labelled “Total balance”." },
    ],
  },
  {
    version: "1.3.8",
    date: "2026-06-15",
    title: "App Users — a complete, powerful redesign",
    changes: [
      { kind: "improved", text: "The App Users admin page is rebuilt end to end: animated summary cards (total users, verified vs unverified, total invested, assets under management), verified/active percentage rings, and a “top investors by balance” chart." },
      { kind: "improved", text: "Full-text search (name, UID, phone, FID, email), a status filter (all / verified / unverified / active / inactive), sortable columns, page sizes of 10/25/50/100, and a scrollable in-card table with sticky header." },
      { kind: "new", text: "Export the current view to CSV (full Unicode) or a clean branded PDF report." },
      { kind: "new", text: "Per-user actions in one place: view a full profile + financial summary, manage transactions (add / edit / delete with the balance recomputed live), edit details, one-click activate/deactivate, and add a brand-new app user — which also creates their login." },
    ],
  },
  {
    version: "1.3.7",
    date: "2026-06-15",
    title: "Accurate per-project investment totals",
    changes: [
      { kind: "fixed", text: "On the investor portal, each project’s “Invested” figure is now summed directly from that member’s own transactions for the project, so every payment type (land share, installment, booking money, etc.) is counted. Previously it read a stale cached total that could leave some payments out — e.g. a member’s land-share payments were missing from one project’s total." },
    ],
  },
  {
    version: "1.3.6",
    date: "2026-06-15",
    title: "Flow chart follows your filter · clearer cursors",
    changes: [
      { kind: "improved", text: "The All Transactions flow chart now matches the selected date range — daily bars for short ranges, weekly for medium, monthly for long — instead of always monthly, with bars evenly spaced across the whole range." },
      { kind: "fixed", text: "Buttons, toggles and other clickable controls now show the hand cursor on hover (with smooth transitions), not the plain arrow." },
    ],
  },
  {
    version: "1.3.5",
    date: "2026-06-15",
    title: "A sidebar you arrange · Investments up top",
    changes: [
      { kind: "new", text: "Drag any sidebar item up or down (grab the handle that appears on hover) to arrange the menu your way — the order is remembered on your device." },
      { kind: "changed", text: "Investments now sits right under Dashboard for quick access." },
    ],
  },
  {
    version: "1.3.4",
    date: "2026-06-15",
    title: "The investor platform — fully ported in",
    changes: [
      { kind: "new", text: "The entire investor platform from the old app now lives inside Promise City, under a new “Investments” menu — App Users, Projects, All Transactions, Transaction Types and Unsubscribe Requests." },
      { kind: "new", text: "Every investor, balance, investment and transaction was imported exactly — and investors sign in with their ORIGINAL password (no reset needed)." },
      { kind: "new", text: "Investor portal on the account page: each investor sees their balance, projects (with progress) and full transaction history, opens any transaction for details, and downloads a PDF receipt or a full statement." },
      { kind: "new", text: "Admins can add / edit / delete transactions (balances recalculate automatically), edit investors, manage projects & types, and approve / reject unsubscribe requests." },
    ],
  },
  {
    version: "1.3.3",
    date: "2026-06-15",
    title: "Attendance shows the real day",
    changes: [
      { kind: "fixed", text: "A day with no attendance now clearly says “No attendance taken” — instead of wrongly showing everyone present. Each date shows its own real data." },
      { kind: "new", text: "A “Take today’s attendance” button to start the day; once saved it reads “Today’s attendance taken”, with an Edit option." },
    ],
  },
  {
    version: "1.3.2",
    date: "2026-06-15",
    title: "Bullet-fast dashboard, tuned for Bangladesh",
    changes: [
      { kind: "improved", text: "Every dashboard section loads markedly faster — data queries run in parallel and the session is verified locally (one less round-trip per click)." },
      { kind: "improved", text: "Servers moved to the Singapore region — pages now load 2–3× faster for visitors in Bangladesh." },
      { kind: "fixed", text: "The dashboard “Blog posts” count is now live (it counts published posts too)." },
    ],
  },
  {
    version: "1.3.1",
    date: "2026-06-14",
    title: "Attendance, beautified · edit your own profile",
    changes: [
      { kind: "improved", text: "Attendance gets an animated “% present” gauge and Present/Late/Absent/Leave count cards." },
      { kind: "improved", text: "The chosen status is now a clear, filled button — and a Reset button undoes a day’s marks." },
      { kind: "new", text: "Admins can edit their own profile (name, salary…) right from the Staff list." },
    ],
  },
  {
    version: "1.3.0",
    date: "2026-06-14",
    title: "One-tap attendance + date ranges",
    changes: [
      { kind: "new", text: "Mark the whole team Present / Absent / Late / Leave in ONE tap, tweak anyone individually, then Save the day in one go — no more per-row dropdowns." },
      { kind: "new", text: "Date control with Today / Yesterday / pick-a-day, plus Last 7 days, Last 30 days, This / Last month, This / Last year and a custom range." },
      { kind: "new", text: "Range view shows a per-employee summary (present / late / absent / leave / days marked)." },
    ],
  },
  {
    version: "1.2.10",
    date: "2026-06-14",
    title: "Every employee on attendance + fingerprint import",
    changes: [
      { kind: "new", text: "The attendance roster now lists EVERY employee — with or without a login — so anyone’s hajira can be marked." },
      { kind: "new", text: "ZKTeco fingerprint import (K40 / K50 / K60 / K90): upload the device’s CSV/TXT export and attendance is added by employee code." },
    ],
  },
  {
    version: "1.2.9",
    date: "2026-06-14",
    title: "Company roster",
    changes: [
      { kind: "new", text: "The whole office team (name, designation, district, ID, mobile) now appears in Staff — give anyone a login in one click." },
    ],
  },
  {
    version: "1.2.8",
    date: "2026-06-14",
    title: "Staff management & pay",
    changes: [
      { kind: "new", text: "Add, edit and remove staff from the dashboard — set role, employee code, status and salary (basic + allowance − deduction)." },
      { kind: "new", text: "Attendance: pick any past date to review or mark, not just today." },
    ],
  },
  {
    version: "1.2.7",
    date: "2026-06-14",
    title: "Multi-tagging, full-height sidebar & Secure Vault",
    changes: [
      { kind: "new", text: "Secure Vault — keep every company login (site, URL, email, password) in one private place, with one-tap copy and show/hide." },
      { kind: "new", text: "A post can now be filed under multiple categories AND multiple projects at once (tap the chips to toggle)." },
      { kind: "improved", text: "The dashboard sidebar now runs the full height of every page — no more empty cut-off below the menu." },
    ],
  },
  {
    version: "1.2.6",
    date: "2026-06-14",
    title: "Sign in your way, richer articles",
    changes: [
      { kind: "new", text: "Sign in with your mobile (any format), username, OR email — plus your password. Whichever you use, it just works." },
      { kind: "fixed", text: "Facebook video & Reel links now embed and play inline (Reels keep their vertical shape)." },
      { kind: "new", text: "In the article editor, drag an image’s corner to resize it and add a caption beneath it." },
      { kind: "fixed", text: "The owner can no longer be locked out of the dashboard, whichever of their accounts they sign in with." },
    ],
  },
  {
    version: "1.2.5",
    date: "2026-06-14",
    title: "Dashboard footer & finishing touches",
    changes: [
      { kind: "fixed", text: "Blog author photo now sits ON TOP of the card banner (was clipped behind it) and is larger." },
      { kind: "new", text: "A universal footer on every dashboard section — “Design & Developed by Mustaqeem”." },
      { kind: "improved", text: "Sidebar no longer ends with empty space — it carries a “What’s new · version” link at the bottom." },
      { kind: "improved", text: "The changelog box is taller, so more releases show without scrolling." },
    ],
  },
  {
    version: "1.2.4",
    date: "2026-06-14",
    title: "Land plots, in-app changelog & polish",
    changes: [
      { kind: "new", text: "This changelog — every release and what it shipped, in one place." },
      { kind: "changed", text: "Promise City land plot: third category is now 10 katha = 15 decimals (৳90 Lakh)." },
      { kind: "improved", text: "Profile photo now appears in the dashboard topbar and the public Dashboard nav pill." },
      { kind: "improved", text: "Dashboard blog list shows real total views (base + tracked), not 0." },
      { kind: "improved", text: "Blog sidebar: bigger, cleaner author card; Popular & Recent now show 10 posts each." },
    ],
  },
  {
    version: "1.2.3",
    date: "2026-06-14",
    title: "One-click dashboard, no redirect bounce",
    changes: [
      { kind: "improved", text: "The “Dashboard” button now opens the dashboard directly — no more /account → /dashboard hop." },
      { kind: "new", text: "Header shows your avatar + “Dashboard” once signed in (guests still see “Login”)." },
    ],
  },
  {
    version: "1.2.2",
    date: "2026-06-14",
    title: "Dashboard moved to /dashboard",
    changes: [
      { kind: "changed", text: "The admin panel now lives at /dashboard (was /admin); old links 301-redirect automatically." },
      { kind: "changed", text: "Every “MD & CEO” label now reads “Founder & CEO”." },
      { kind: "improved", text: "Story page: the founder is named once, with a more evocative closing line." },
    ],
  },
  {
    version: "1.2.1",
    date: "2026-06-14",
    title: "Marketing roster & leaderboard",
    changes: [
      { kind: "new", text: "Imported the full marketing-officer + director roster (name, mobile, ID, district)." },
      { kind: "new", text: "Award-points officer picker is now searchable by name, mobile or ID number." },
      { kind: "improved", text: "Leaderboard scrolls inside its own box with a pinned header." },
    ],
  },
  {
    version: "1.2.0",
    date: "2026-06-14",
    title: "Blog reading experience",
    changes: [
      { kind: "new", text: "Article sidebar: a premium author card, Popular posts and Recent posts." },
      { kind: "new", text: "Per-post view counting (counts real visits, once per session)." },
      { kind: "improved", text: "Sharp, high-res founder photo across the blog." },
    ],
  },
  {
    version: "1.1.10",
    date: "2026-06-14",
    title: "Rich media in articles",
    changes: [
      { kind: "new", text: "Pasted YouTube / Facebook video links render as inline players (Facebook keeps its true aspect)." },
      { kind: "improved", text: "Sharing a post on WhatsApp / Facebook now shows the post’s own cover image." },
    ],
  },
  {
    version: "1.1.9",
    date: "2026-06-14",
    title: "Admin posts go public",
    changes: [
      { kind: "new", text: "Posts published from the dashboard now appear on the public blog (Bangla + English)." },
      { kind: "fixed", text: "Bangla post URLs no longer 500 in production (slugs are romanised to ASCII)." },
      { kind: "fixed", text: "Removed a hydration warning from the footer’s “report an issue” link." },
    ],
  },
  {
    version: "1.1.8",
    date: "2026-06-14",
    title: "Blog publishing fixes",
    changes: [
      { kind: "fixed", text: "Publishing a post with a Bangla title no longer fails with “Something went wrong”." },
      { kind: "new", text: "Project + category taxonomy for posts (admin can add / delete both)." },
      { kind: "improved", text: "The article editor’s toolbar stays pinned while you write long posts." },
    ],
  },
  {
    version: "1.1.7",
    date: "2026-06-13",
    title: "No more browser pop-ups",
    changes: [
      { kind: "improved", text: "Every confirm / alert / prompt is replaced with on-brand dialogs and toasts." },
    ],
  },
  {
    version: "1.1.6",
    date: "2026-06-13",
    title: "Analytics & follow-ups",
    changes: [
      { kind: "new", text: "Google Analytics tracking + a dashboard Analytics section." },
      { kind: "new", text: "Client follow-up data grid: search, status, custom date range, unique-lead counts." },
      { kind: "new", text: "Award points now capture the sale date and client name / ID." },
    ],
  },
  {
    version: "1.1.5",
    date: "2026-06-13",
    title: "Income & leaderboard depth",
    changes: [
      { kind: "new", text: "Income tracking that feeds the public leaderboard." },
      { kind: "improved", text: "Leaderboard: decimal points, AFR, filters, sort, CSV/PDF export, officer editing." },
      { kind: "fixed", text: "De-duplicated the point-item catalogue (idempotent migration)." },
    ],
  },
  {
    version: "1.1.4",
    date: "2026-06-13",
    title: "Marketing officers & live leaderboard",
    changes: [
      { kind: "new", text: "Marketing officers + points feed a live public leaderboard." },
      { kind: "changed", text: "Marketing split into Overview (leaderboard) and Client follow-up (leads)." },
    ],
  },
  {
    version: "1.1.3",
    date: "2026-06-13",
    title: "Faster, snappier dashboard",
    changes: [
      { kind: "improved", text: "Top progress bar + skeletons give instant navigation feedback." },
      { kind: "improved", text: "Auth-gated pages cache the session lookup and scope the middleware tightly." },
    ],
  },
  {
    version: "1.1.2",
    date: "2026-06-13",
    title: "Blog CMS",
    changes: [
      { kind: "new", text: "Full article editor with SEO, scheduling, cover upload and manageable categories." },
    ],
  },
  {
    version: "1.1.1",
    date: "2026-06-13",
    title: "Admin dashboard — all sections",
    changes: [
      { kind: "new", text: "Projects, Blog, Staff, Attendance, Finance, Marketing, Insights and Settings." },
      { kind: "new", text: "Role system (member / staff / manager / admin) with a super-admin override." },
    ],
  },
  {
    version: "1.1.0",
    date: "2026-06-13",
    title: "Member accounts",
    changes: [
      { kind: "new", text: "Real sign-up / sign-in with mobile or username + password (no OTP / SMS cost)." },
    ],
  },
  {
    version: "1.0.10",
    date: "2026-06-13",
    title: "Fifth division refresh",
    changes: [
      { kind: "changed", text: "Renamed the fifth division to “Ahbab Interior and Architects” + added its logo." },
    ],
  },
  {
    version: "1.0.9",
    date: "2026-06-12",
    title: "Installable app (PWA)",
    changes: [
      { kind: "new", text: "Install Promise City as an app; it opens to the login page." },
      { kind: "improved", text: "Centred the install-prompt screenshot for a cleaner look." },
    ],
  },
  {
    version: "1.0.8",
    date: "2026-06-09",
    title: "Member accounts: the backend takes shape",
    changes: [
      { kind: "new", text: "The installed app now opens straight to the login page, and the member-account backend was drafted — profiles, roles, and mobile-number-as-username login design — ahead of the accounts launch." },
    ],
  },
  {
    version: "1.0.7",
    date: "2026-06-06",
    title: "English site: every corner covered",
    changes: [
      { kind: "improved", text: "The English mirror now covers project and division detail pages, the full blog, auth pages and a bilingual sitemap — with a sweep that removed every Bengali leak from /en." },
      { kind: "fixed", text: "Ahbab Palace 02 corrected per the owner's notes: G+8 with parking on the ground floor, floor-plan button, and the unit diagram put right." },
    ],
  },
  {
    version: "1.0.6",
    date: "2026-06-03",
    title: "Official forms",
    changes: [
      { kind: "new", text: "Six fillable forms (Promise City, Fuzala Tower / Complex, investment, marketing director) — fill in, generate a PDF, email it." },
    ],
  },
  {
    version: "1.0.5",
    date: "2026-05-31",
    title: "Flat-allocation form — the first official form goes digital",
    changes: [
      { kind: "new", text: "The flat-allocation form fills in online: photo and NID uploads, automatic signature placement, per-box digit fields, and a Bengali-safe PDF drawn pixel-perfect on the office template." },
    ],
  },
  {
    version: "1.0.4",
    date: "2026-05-28",
    title: "Bilingual website",
    changes: [
      { kind: "new", text: "Full English mirror at /en with a language switcher and SEO hreflang tags." },
    ],
  },
  {
    version: "1.0.3",
    date: "2026-05-26",
    title: "Project pages tell the whole story",
    changes: [
      { kind: "new", text: "Fuzala Tower share map (350 shares with sold-out badges), unit-availability diagrams for both Ahbab Palace buildings, per-square-foot pricing, and the founder's “পেছনের গল্প” story page." },
      { kind: "improved", text: "Site-wide rebrand to PromisePD with fixed WhatsApp/Facebook link previews." },
    ],
  },
  {
    version: "1.0.2",
    date: "2026-05-24",
    title: "Engagement & outreach",
    changes: [
      { kind: "new", text: "Newsletter sign-up with a branded welcome email." },
      { kind: "new", text: "Branded email notification on every contact-form submission." },
    ],
  },
  {
    version: "1.0.1",
    date: "2026-05-21",
    title: "Premium polish",
    changes: [
      { kind: "improved", text: "Subtle architectural hero backdrops across the homepage and division pages." },
      { kind: "improved", text: "Refined Partner rewards and Team cards with richer hover motion." },
    ],
  },
  {
    version: "1.0.0",
    date: "2026-05-20",
    title: "Launch 🎉",
    changes: [
      { kind: "new", text: "Promise City goes live — homepage, five divisions, projects, gallery, team, the story, partner programme, leaderboard and contact." },
    ],
  },
  {
    version: "0.9.0",
    date: "2026-05-18",
    title: "Countdown to launch",
    changes: [
      { kind: "new", text: "The site takes shape ahead of launch: the Promise Journal blog (12 articles + search), the partner income calculator with the 2026 marketing rules, login/signup, contact, team and leaderboard pages." },
      { kind: "improved", text: "Blue-first colour overhaul, the WebP image pipeline, and a service-worker rewrite that fixed the app freezing on its splash screen." },
    ],
  },
];

export const CURRENT_VERSION = CHANGELOG[0]?.version ?? "1.0.0";
