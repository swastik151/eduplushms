# EduPulse — Cream Edition

A responsive school attendance dashboard with a warm cream / ivory theme, designed for phones and computers.

## Files
- `index.html` — app layout
- `style.css` — responsive light theme
- `app.js` — Supabase authentication and app features
- `config.js` — existing Supabase project URL and browser publishable key
- `supabase-setup.sql` — database schema and starter row-level security policies

## Setup
1. Upload all files to the **root** of a new GitHub repository (same level, not inside another folder).
2. Open your existing Supabase project.
3. Go to **SQL Editor → New query**.
4. Open `supabase-setup.sql`, copy all its contents, paste into SQL Editor, and click **Run**.
5. In Supabase, go to **Authentication → URL Configuration**. Add your published GitHub Pages URL to **Site URL** and **Redirect URLs**. Example: `https://YOUR-USERNAME.github.io/YOUR-REPOSITORY/`.
6. In Supabase **Authentication → Providers → Email**, decide whether to require email confirmation. If confirmation is enabled, users must confirm their email before signing in.
7. Enable GitHub Pages: repository **Settings → Pages → Deploy from a branch → main → /(root)**.

## Important notes
- The supplied `config.js` contains a Supabase publishable key, which is designed for browser use. Never put a `service_role` or secret key in frontend code.
- This is a starter school workspace. Its initial policies allow any authenticated account in this Supabase project to read and modify shared school records. Do not use it for real student data until you have added school-specific membership and role-based permissions, and reviewed privacy requirements.
- The first account registration lets a user choose Student, Teacher, or Parent for the starter UI. This is not a secure role-management system; users must not be allowed to grant themselves privileged school-admin permissions in a production deployment.
- Parent linking, CSV exports, and advanced admin controls are not included in this starter rebuild.
