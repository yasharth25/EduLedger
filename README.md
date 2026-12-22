# EduLedger — Tuition fee tracking starter

Mobile-first React + TypeScript + Vite interface for teacher student records and tuition fee overview. Demo includes student adding/removing locally, search, teacher/guardian preview, sample dashboard analytics.

## Run

```bash
npm install
npm run dev
npm run build
```

## Important status

This is a frontend starter with sample/local state. It is NOT production-ready yet: real OTP auth, persistent Supabase CRUD, guardian-to-child authorization, secure private payment-proof uploads, teacher payment verification, receipts, WhatsApp Business reminders, and real analytics need backend integration/configuration. The guardian pay button is a demo placeholder. Do not input actual student personal data into this version.

## Vercel

Import GitHub repo in Vercel; framework Vite; build `npm run build`; output `dist`. For future Supabase integration, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as Vercel environment variables. Never put service-role or WhatsApp API secrets in Vite variables.

## Supabase

Review `supabase/schema.sql` before running. Secure role policies and server-side payment/reminder workflows require further hardening before use with real records.
