# Dukaan Dost

A mobile-first voice helper and shop ledger for Indian kirana stores.

## Run locally

Use Node.js 22 or newer. Copy `.env.example` to `.env`, set `SUPABASE_URL` and the browser-safe `SUPABASE_ANON_KEY`, then run:

```sh
npm run dev
```

Open `http://127.0.0.1:8000`. `npm run build` creates a deployable static site in `dist/`, including a generated `config.js`. The `.env` file and build output are ignored by Git. A Supabase service-role key must never be used in the browser.

## Supabase and Google sign-in

This app uses the existing Dukaan Dost Supabase project. Google sign-in requires one-time OAuth setup. The project currently reports the Google provider as disabled, so sign-in will not work until it is enabled. In Supabase, open **Authentication → Sign-in / Providers → Google**, enter a Google OAuth Web client ID and secret, enable Google, and save. Create the OAuth client in your Google Cloud project. Set its consent screen to **External** and publish it when you want any Google account to sign in; Google testing mode can restrict sign-in to test users. Never paste the client secret into this app or GitHub.

Add these Google OAuth client **Authorized redirect URI** values in Google Cloud:

- `https://bjsrdolbmfuhlyqhaisw.supabase.co/auth/v1/callback` (Supabase's Google callback)

In Supabase **Authentication → URL Configuration**, set the Site URL to your deployed site origin and add the following Redirect URLs:

- `http://localhost:8000/**` for local development
- `http://127.0.0.1:8000/**` for the local preview link printed by `npm run dev`
- `https://YOUR_DEPLOYED_HOST/**` for the deployed site (replace with its real origin)

Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` as local environment variables or deployment build variables. The anon/publishable key is intended for browser use; all table access is protected with Row Level Security.

Run `supabase-schema.sql` in the Supabase SQL Editor. It creates/updates the private `shop_entries` ledger, stores entry details as JSON, and applies per-user RLS policies. Existing records are preserved.

## Gemini AI assistant

The signed-in app can use Gemini to interpret a spoken or typed ledger entry, ask one concise clarification, and produce a short daily summary. This is API inference at request time; it does not train or fine-tune a model. Only the current entry text is sent for parsing. Summaries send numeric totals and an entry count, not the underlying ledger. The app still shows a read-back and requires the user to confirm before saving.

Never put a Gemini key in `.env` used by the static site, `config.js`, browser code, or GitHub. If a key has been pasted into chat or otherwise exposed, revoke it in Google AI Studio and create a replacement. Set the replacement only as a Supabase Edge Function secret:

```sh
supabase secrets set GEMINI_API_KEY=YOUR_ROTATED_KEY --project-ref YOUR_SUPABASE_PROJECT_REF
supabase functions deploy dukaan-assistant --project-ref YOUR_SUPABASE_PROJECT_REF
```

The function uses `gemini-3.8-flash` by default. To select another model supported by your Gemini API account, set the private `GEMINI_MODEL` function secret. The function requires a valid signed-in Supabase session (`verify_jwt = true`). Demo mode stays local and does not call Gemini. If AI is unavailable, signed-in entries fall back to the built-in local extraction and clarification prompts.

## Included

- Google OAuth with the existing Supabase Auth project and a local demo mode
- Optional server-side Gemini assistance for entry parsing and daily summaries; requires the private Supabase function secret and deployment steps above
- Separate, independently saved interface and voice language settings
- Core navigation and action labels for English plus all 22 Eighth Schedule language packs; Urdu, Kashmiri, and Sindhi enable RTL layout
- Voice and typed entry, simple action/detail extraction, clarification prompts, spoken read-back, and an explicit save confirmation
- Sales, stock updates, customer udhaar and payments, supplier payments, expenses, and recorded-sales/expense summaries
- Responsive dark forest-green and ivory mobile and desktop layouts with a lilac accent, inspired by the supplied Scaler × Wispr Flow page

The language packs currently translate the core navigation and action labels; supporting explanatory copy and several status messages remain English. Browser speech recognition and speech synthesis availability and quality vary by browser, device, language, and accent. Typed entry remains available. Speech parsing is heuristic and the app does not connect to payment rails. Example stock rows remain illustrative rather than live inventory.
