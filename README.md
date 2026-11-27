# Dukaan Dost

A mobile-first, voice-first helper for owners and family members running kirana stores in India.

## Run locally

Serve this folder from localhost, then open `http://localhost:8000`:

```sh
python3 -m http.server 8000
```

Voice recognition and spoken replies use the browser's Web Speech support. Browser speech support and quality vary by language, device, and accent; typed entry remains available.

## Language choices

The voice selector includes all 22 languages in the Constitution of India's Eighth Schedule, plus English. It sets the browser speech recognition and text-to-speech locale. Browser support and speech quality vary by language. The current interface text is English; full translation of every screen is a next step.

## Google sign-in and cloud database

The app is configured to use the Dukaan Dost Supabase project in Mumbai. Signed-in records will use Supabase Postgres; **Explore the demo shop** saves locally in this browser.

1. The project URL and browser-safe publishable key are already in `config.js`. Never put a service-role key in browser code.
2. In Supabase, open **Authentication → Providers → Google** and enable Google. Create a Web OAuth client in Google Cloud; enter its client ID and secret in Supabase. Set the Google consent screen to **External** and publish it when you want any Google account to sign in. Google's testing mode can limit access to test users.
3. In Supabase **URL Configuration**, add your site origin and local development origin (for example, `http://localhost:8000`) to the allowed redirect URLs.
4. Run `supabase-schema.sql` in the Supabase SQL Editor. It creates the entries table and row-level security policies so signed-in users can only read and change their own records.
5. Reload the app and choose **Continue with Google** after completing the Google provider and database setup.

Supabase's Google setup requires a Google OAuth web client ID and secret configured in the provider settings; the secret belongs in Supabase, never in this repository. See [Supabase Google sign-in setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google).

## Included

- Improved sign-in landing page with Google OAuth and a demo entry point
- Voice language selector for the 22 scheduled Indian languages plus English
- Sales, stock, udhaar, and summary actions
- Read-back and explicit confirmation before saving
- Local demo records or private per-user cloud records through Supabase
- Responsive layout for mobile and desktop

Dashboard figures and low-stock examples are sample content. This prototype is not connected to payment rails or an inventory service.
