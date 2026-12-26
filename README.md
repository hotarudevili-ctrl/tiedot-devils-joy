# Tiedot — Devil's Joy

Fantasy-modern archive for characters, factions, locations and lore, powered by React, Vite and Supabase.

## Requirements
- Node.js 20+
- A Supabase project

## Local development
1. Copy `.env.example` to `.env`.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. Run `npm install`.
4. Run `npm run dev`.

## Vercel
- Framework preset: Vite
- Build command: `npm run build`
- Output directory: `dist`
- Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in Project Settings → Environment Variables.

## Security
- Only use a Supabase publishable key in browser code. Never add a service-role or secret key to this repository or Vercel client environment.
- RLS is enabled on the project's content tables. Owner editing requires the trusted Supabase Auth app metadata claim `role=owner`; do not set this from browser-side user metadata.
- Public repositories expose all committed source and content. Do not commit secrets, private character notes, or credentials.
- The app is a starter and should be tested with a real owner account and a separate viewer account before public launch.
