# My Dashboard

The existing portfolio serves the dashboard at `/dashboard`. Its Vercel functions store data in the `dashboard_private` PostgreSQL schema. This is a single-owner app. The API checks an expiring server-side session for each request. The browser receives a Secure, HttpOnly cookie. The owner can change the four-digit passcode with the key icon.

## Local development

Run `npm ci` and `npm run dev`, then open `/dashboard/`. The first local API request initializes a separate PGlite database under the ignored `.dashboard-local` directory. The local passcode is in `.dashboard-local/first-passcode.txt`. Run `npm run check:dashboard` and `npm run test:dashboard` to check types and exercise the app in Edge. The acceptance test uses a disposable database and controlled retailer responses.

## Production settings

Set `DASHBOARD_DATABASE_URL` to the Supabase transaction-pooler URL for the dashboard-specific login. The login needs schema usage and table read/write privileges in `dashboard_private`. Use the definitions in `schema.sql` when initializing a new database. The four-digit passcode verifier in the singleton access row is generated with `passcodeHash` in `server/dashboard/access.js`. Keep credentials in the hosting project's sensitive environment variables.

Vercel Cron calls `/api/dashboard-cron` daily at 06:15 UTC. Set a random `CRON_SECRET` on the production project. The job compares in-stock, single-offer structured prices of the same identity, variant and currency. Paste the Maltese storefront URL for the variant you want. Manual prices are display values. Automatic tracking begins with the first verified merchant price.

## Optional connections

* **ChatGPT.** In Wishlist, open Connections and generate a key. In your custom GPT's Actions editor, import `https://www.elliedjoan.com/dashboard/wishlist-action.json`. Set authentication to API Key and Bearer, paste the generated key, save, and ask the GPT to add a product link. Check that the product appears in Wishlist. Generating a replacement key revokes the previous key. The key permits wishlist additions only.
* **Email.** Verify a sender domain in Resend. Add the sending API key as `RESEND_API_KEY` and the verified From address as `DASHBOARD_MAIL_FROM` to the production Vercel project. Redeploy, open Wishlist → Connections, enter the recipient, opt in, and save. Check the first actual alert in the recipient inbox. Wishlist shows the provider's acceptance timestamp when available.

Google Calendar sync is optional and is outside this version. All calendar and checklist features work independently.
