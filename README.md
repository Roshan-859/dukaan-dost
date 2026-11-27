# Dukaan Dost

A mobile-first voice helper and shop ledger for Indian kirana stores.

## Run locally

Use Node.js 22 or newer. Copy `.env.example` to `.env`, set `SUPABASE_URL` and the browser-safe `SUPABASE_ANON_KEY`, then run:

```sh
npm run dev
```

Open `http://localhost:8000`. `npm run build` creates a deployable static site in `dist/`, including a generated `config.js`. The `.env` file and build output are ignored by Git. A Supabase service-role key must never be used in the browser.

## Supabase and Google sign-in

This app uses the existing Dukaan Dost Supabase project. In Supabase, open **Authentication → Providers → Google** and enable Google. Create a Google OAuth Web client and enter its client ID and secret in Supabase. Set the Google consent screen to **External** and publish it when you want any Google account to sign in; Google testing mode can restrict sign-in to test users.

Add these Google OAuth client **Authorized redirect URI** values in Google Cloud:

- `https://bjsrdolbmfuhlyqhaisw.supabase.co/auth/v1/callback` (Supabase's Google callback)

In Supabase **Authentication → URL Configuration**, set the Site URL to your deployed site origin and add the following Redirect URLs:

- `http://localhost:8000/**` for local development
- `https://YOUR_DEPLOYED_HOST/**` for the deployed site (replace with its real origin)

Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` as local environment variables or deployment build variables. The anon/publishable key is intended for browser use; all table access is protected with Row Level Security.

Run `supabase-schema.sql` in the Supabase SQL Editor. It creates/updates the private `shop_entries` ledger, stores entry details as JSON, and applies per-user RLS policies. Existing records are preserved.

## Included

- Google OAuth with the existing Supabase Auth project and a local demo mode
- Separate, independently saved interface and voice language settings
- Core navigation and action labels for English plus all 22 Eighth Schedule language packs; Urdu, Kashmiri, and Sindhi enable RTL layout
- Voice and typed entry, simple action/detail extraction, clarification prompts, spoken read-back, and an explicit save confirmation
- Sales, stock updates, customer udhaar and payments, supplier payments, expenses, and recorded-sales/expense summaries
- Responsive dark forest-green and ivory mobile and desktop layouts with a lilac accent, inspired by the supplied Scaler × Wispr Flow page

The language packs currently translate the core navigation and action labels; supporting explanatory copy and several status messages remain English. Browser speech recognition and speech synthesis availability and quality vary by browser, device, language, and accent. Typed entry remains available. Speech parsing is heuristic and the app does not connect to payment rails. Example stock rows remain illustrative rather than live inventory.
