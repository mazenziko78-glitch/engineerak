# Engineerak (انجينيرك)

Interactive engineering-drawing platform for Egyptian prep-year students.
Next.js (static export) + Tailwind + Supabase on Cloudflare Pages. Running cost: zero.

**Status:** all nine phases are written. The final checklist is at the bottom: some items still need a real build and a phone to confirm.

---
## 1. Run it on your computer
1. Install Node.js 20 or newer (https://nodejs.org, the LTS button).
2. Open a terminal in this folder: `npm install`, then `npm run dev`, then open http://localhost:3000.
3. `npm run build` makes the `out/` folder, which is the whole website. It also prints the size of every page.

## 2. Environment variables
Copy `.env.example` to `.env.local` and fill the two Supabase values (Project Settings > API).
`NEXT_PUBLIC_SITE_URL` is optional. **Never** put the `service_role` key anywhere in this project.
After changing `.env.local`, stop the dev server (`Ctrl+C`) and start it again.

## 3. Database (Supabase, free)
In the Supabase dashboard open **SQL Editor > New query**, paste each file, press **Run**, **in this order**:
`supabase/migrations/0001_schema.sql`, `0002_functions.sql`, `0003_security.sql`, `0004_difficulty_rank.sql`, `0005_lesson_links.sql`, `0006_admin_stats.sql`, `0007_waitlist.sql`, then `supabase/seed.sql` (sample data, all marked `[PLACEHOLDER]`).
A warning about "destructive operations" is normal (a function deletes the user's own account). Press Run query.

## 4. Sign-in settings (Supabase dashboard)
1. **Authentication > URL Configuration**: Site URL = your site; Redirect URLs = `https://YOUR-SITE/**` and `http://localhost:3000/**`.
2. **Authentication > Sign In / Providers > Email**: keep "Confirm email" on, minimum password length 8.
3. **Email sending (before real students sign up).** Supabase's own sender allows only a few emails an hour. Use a free SMTP provider (for example Brevo, check its current free limit): create an account, SMTP & API > SMTP, make an SMTP key; then in Supabase **Authentication > Emails > SMTP Settings** turn on Custom SMTP and paste the values (the sender address must be one you verified in Brevo).
4. **Continue with Google (optional).** Google Cloud Console: create a project, OAuth consent screen (External), Credentials > OAuth client ID > Web application. Copy the Callback URL from Supabase **Authentication > Providers > Google** into Google's "Authorized redirect URIs", then paste Google's Client ID and secret into Supabase and enable Google.

## 5. Make yourself the first admin
Sign up on the site, then in **SQL Editor** run (change the email):
`update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');`
Nobody can do this from the website. The database blocks role changes unless they are made here as the project owner.
Then open `/admin/`.

## 6. Running the site from the admin panel (`/admin/`)
- **Subjects and topics**, **Teachers**, **Partners**: create them first.
- **Lessons**: a lesson belongs to a topic and (optionally) a teacher. Paste the YouTube link. A teacher's lessons in one subject form a playlist; use the arrows to reorder.
- **Drawings**: JSON editor with live preview and inline errors; edit step explanations; publish / premium / duplicate.
- **Sheets**: create a sheet, press **Questions**, add questions (every type has its own form; write the "why wrong" for each option).
- **Requests**: student photos, change status, pick the published drawing or write the reject reason.
- **Reports**, **Users**, **Site settings** (maintenance mode, announcement bar, free period, sign-ups).
- Everything you publish shows up on the live site right away, with no rebuild.

## 6b. The "Coming soon" waitlist (`/soon/`)
Share `https://YOUR-SITE/soon/`. Students leave an email (and optionally university and year). Add `?ref=instagram` (or `tiktok`, `facebook`, ...) to the link you post in each place, and the admin panel (**Waitlist**) shows how many came from where, a 14-day chart, the top universities, and a **Download CSV** button. The public number on the page appears once 10 students have joined. Nobody except admins can read the emails (database rule). Bots can't be fully stopped without a paid captcha: the page has a hidden trap field and a speed check, emails are unique, and you can delete junk rows in the admin panel.

## 7. Deploy to Cloudflare Pages (free)
1. Put this folder in a GitHub repository.
2. Cloudflare dashboard > Workers & Pages > Create > Pages > Connect to Git > pick the repository.
3. Framework preset **Next.js (Static HTML Export)**, build command `npm run build`, output directory `out`.
4. Environment variables: `NODE_VERSION` = `20`, plus the Supabase values and (optional) `NEXT_PUBLIC_SITE_URL`.
5. Save and Deploy. Every branch gets its own preview address.
6. Go back to Supabase **URL Configuration** and add your real address.

## 8. If Supabase pauses your project
Free projects pause after about a week with no activity. Open the dashboard, click the project, press **Restore project**, wait a few minutes. Your data is kept. Any visit that reads the database counts as activity.

## 9. Where things live
- `src/app/globals.css`: all colour tokens (the only place raw colours live). `tailwind.config.ts` maps them to Tailwind.
- `src/i18n/en.ts`, `ar.ts`: every UI string. A missing Arabic string fails the build.
- `src/lib/drawing/schema.ts`: the drawing JSON format and its validator. `src/components/drawing/`: renderer and Step Viewer.
- `supabase/migrations/`: tables, Row Level Security, grading function `check_answer`.
- `supabase/add_playlist_template.sql`: add a teacher's playlist by SQL (the admin panel does the same).

## 10. Final checklist (from the brief)
Verified by reading the code and by the checks run while building:
- [x] No secret keys in the project (only the public anon key is used; `service_role` appears only in warnings).
- [x] No raw colour values in components (tokens only).
- [x] Text and background colour pairs meet WCAG AA (computed; the dark-mode link and success colours are lighter variants for that reason).
- [x] English and Arabic have exactly the same strings.
- [x] Everything is client-side or database-side: no server code, no paid service.

Please confirm on a real build and a phone (these cannot be proven without running the site):
- [ ] `npm run build` succeeds; home page first load is under 200 KB of JavaScript (see the build table).
- [ ] Lighthouse mobile: Performance 90 or more, Accessibility 95 or more.
- [ ] Every page at 375 px, in Arabic RTL and English, in light and dark.
- [ ] Sign up > open a drawing > step through > solve a sheet > see a "why it's wrong" explanation > request a drawing, all on a phone.
- [ ] Answers can't be read early: with the Network tab open nothing contains the right answer before you answer, and this returns `[]`: `curl "https://YOUR-PROJECT.supabase.co/rest/v1/question_keys?select=*" -H "apikey: YOUR_ANON_KEY"`.
- [ ] A non-admin account can't read other users' data or edit content (try the same `curl` against `attempts`, `profiles`, `drawing_requests`).
- [ ] Maintenance mode on shows "Still drafting." to a logged-out browser and not to an admin; off restores the site.
- [ ] A drawing added in the admin panel shows on the live site without a rebuild.

## 11. Keyboard walk-through (accessibility)
Tab through the header, skip link, library filters, Step Viewer (arrow keys change step, Home/End jump, F shows the full drawing), a sheet question (arrow keys inside the answer group, Enter or the Check button), and the admin editors. Every control must show the orange focus ring.
