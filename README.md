# AppGalaxy — HTML, CSS & JavaScript edition

A no-build static website using vanilla HTML/CSS/JavaScript and Supabase JS v2.

## Files
- `index.html` — page layout and dialogs
- `styles.css` — responsive premium UI and dark/light themes
- `app.js` — Supabase authentication, app listing, search, APK download, wishlist and owner dashboard actions
- `config.js` — Supabase project URL and browser anon/publishable key
- `supabase/schema.sql` — database tables, RLS policies and storage buckets

## 1. Configure Supabase
1. Create a Supabase project.
2. Open SQL Editor and run all contents of `supabase/schema.sql`.
3. Open Project Settings → API (or API Keys) and copy Project URL and the publishable/anon key.
4. Put those two values in `config.js`.
5. Create your owner account using the website's Sign up form.
6. In Supabase → Authentication → Users, copy your account UUID.
7. Run this SQL in SQL Editor, replacing the UUID:
   ```sql
   insert into public.user_roles(user_id, role)
   values ('YOUR-AUTH-USER-UUID', 'admin')
   on conflict (user_id) do update set role = 'admin';
   ```
8. Log out and log back in. The profile button opens Admin dashboard for this owner account.

## 2. Deploy using GitHub Pages
1. Upload the contents of this folder to the root of a GitHub repository (not the ZIP file).
2. In repository Settings → Pages, choose **Deploy from a branch**.
3. Select `main` and `/ (root)`, then Save.
4. Wait for the GitHub Pages URL to appear.

You can also deploy the static folder using Netlify or Cloudflare Pages. No Node.js build command is required.

## Important security and production notes
- Only use the Supabase publishable/anon key in `config.js`. NEVER put the `service_role` or secret key in browser JavaScript or GitHub.
- Access is enforced by Supabase RLS and the `user_roles` table. Do not grant admin by changing browser code.
- APKs are stored in a private bucket and delivered using short-lived signed URLs.
- This starter uses a 100 MB APK bucket limit in the SQL. Adjust it only after reviewing hosting limits and abuse risk.
- APK upload checks are limited to file selection and storage MIME/size rules. Before public launch, add malware scanning, APK signature/package validation, rate limiting, abuse reporting moderation, and privacy/terms pages.
- Reviews, user download history, and wishlist tables are included in the schema. The current UI implements wishlist add/remove and download history recording; review submission, report UI, screenshots gallery, profile editing, and detailed analytics are not yet implemented.
- Static HTML/JS cannot keep server secrets. Any privileged operation must be protected by database RLS or a trusted server/edge function.
