# Horaire 2.1 — Cloud-connected examination planner

## Free stack
- Frontend hosting: Vercel Hobby or Netlify Free (static site)
- Backend + database + authentication: Supabase Free (PostgreSQL + Supabase Auth + auto-generated API)
- No Express server is required for this personal planner. Supabase supplies the backend services directly.

## 1. Create your free Supabase project
1. Create/sign in to a Supabase account: https://supabase.com/dashboard
2. Create a project on the Free plan. Choose a strong database password and keep it private.
3. Wait for the project to finish provisioning.
4. Open **SQL Editor → New query**.
5. Copy all of `supabase/schema.sql` into the editor and run it.
6. Open **Project Settings → API** (or the project's Connect/API settings) and copy the Project URL and anon/public key.
7. Open `config.js` and replace the two placeholder values:
   - `url`: your Project URL
   - `anonKey`: your publishable/anon public key
8. Save `config.js`. Do not use a `service_role` or secret key in frontend code.

## 2. Authentication settings
- In Supabase, open **Authentication → URL Configuration**.
- Set the Site URL to your deployed website URL.
- Add your local development URL and deployed URL to the Redirect URLs allow-list if required.
- Email confirmation may be enabled by default. If so, new users must confirm the email before signing in. The built-in email sender has low rate limits; for this single-user personal planner, use it carefully. Do not expose private account credentials.

## 3. Run locally
Use VS Code Live Server or another local static server (recommended), then open the local URL. Direct `file://` use may cause auth redirect/CORS issues.

## 4. Deploy free
### Vercel Hobby
1. Push the project folder to a GitHub repository.
2. Import the repository at https://vercel.com/new.
3. Choose Other if asked for a framework.
4. Leave Build Command empty; set Output Directory to `.`.
5. Deploy. Add the deployed domain to Supabase Auth URL settings.

### Netlify Free
1. Push the project folder to GitHub, or drag the project folder into Netlify's manual deploy area.
2. Set the publish directory to the project root (`.`) if configuring from Git.
3. Deploy. Add the deployed domain to Supabase Auth URL settings.

## 5. How cloud saving works
- Sign in with your email/password.
- Horaire loads your account's JSON workspace from `horaire_workspaces`.
- Changes are cached locally and automatically upserted to Supabase after a short debounce.
- Row Level Security (RLS) restricts each authenticated user to the row whose `user_id` matches their auth UID.
- The JSON export/import remains available as an independent backup.

## Free-plan limitations to understand
Supabase Free currently includes 2 free projects, 500 MB database per project, 50,000 monthly active users, 1 GB file storage, and 5 GB egress. Free projects may be paused after one week of inactivity and the Free plan does not include automatic database backups. Check the current official pricing page before relying on any quota: https://supabase.com/pricing

Vercel Hobby and Netlify Free are suitable for a small personal static site, subject to each provider's fair-use and usage limits. Check their current terms before deployment. This project does not need paid hosting functions.

## Security
- `config.js` contains only the Supabase project URL and anon/publishable key. These are expected to be public in browser apps.
- Never put the Supabase `service_role` key, database password, or other secret in `config.js` or any frontend file.
- RLS is essential; do not disable it on `horaire_workspaces`.
- The previous shared hard-coded password was replaced with per-account Supabase authentication.
- This version stores all app data in one JSONB row per user for speed and simplicity. It is a practical single-user/personal planner design; a larger multi-user product should normalize the data into separate tables and add stronger operational safeguards.
- Export JSON backups regularly. Supabase Free does not include automatic database backups.
