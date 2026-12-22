# EduLedger

EduLedger is a teacher-only tuition workspace for student records, attendance, manual fee tracking, dues, and teacher-controlled WhatsApp reminders. It is built with React, TypeScript, Vite, Supabase, and Recharts.

## What is included

- Dashboard cards, fee collection and attendance charts, class distribution, and follow-up list.
- Student directory with search, class and status filters, profile edits, and archive status.
- Daily attendance by class with Present, Absent, Late, and On Leave statuses, quick actions, remarks, and CSV export.
- Custom class fees, student fee overrides, monthly fee generation, partial payment entries, manual payment methods, and outstanding balance views.
- Dues by student and class; fee reminders open a teacher-reviewed WhatsApp message. EduLedger does not send guardian messages automatically.
- Revenue, attendance, payment method, and enrollment visualizations calculated from stored records.
- A local sample workspace when Supabase environment variables are absent. It is labeled as sample data and stored only in this browser.
- Supabase phone OTP login and teacher allowlisting when the public URL and anon key are configured.

There is no guardian or student login, public registration, online checkout, QR payment feature, or payment proof upload.

## Live app

Open the deployed teacher workspace at [edu-ledger-self.vercel.app](https://edu-ledger-self.vercel.app/). It opens in sample workspace mode until Supabase public environment variables and the teacher allowlist are configured.

The sample profile starts with teacher name **Sandeep Tiwari** and contact number **8299259407**. You can change both from Settings in sample mode.

## Run locally

```sh
npm install
npm run dev
```

Create a production build with:

```sh
npm run build
```

Run the fee calculation checks with:

```sh
npm test
```

## Supabase setup

1. Create a Supabase project and enable phone OTP in Authentication. Configure an SMS provider in Supabase; the browser app never stores that provider's secret.
2. Apply [`supabase/schema.sql`](supabase/schema.sql) in the SQL editor.
3. Provision the teacher's Auth user and matching `edu_teachers` row using a trusted admin process. The application has no sign-up route and cannot add allowlisted teachers.
4. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to `.env.local` for local work. Add the same public values to the hosting environment for a deployed build.
5. Use a fresh, private database for real student records. The schema creates `edu_*` tables and enables row-level security for each teacher.

Only the public anon key belongs in this client application. Never expose a service-role key in the browser or commit one to Git.

### Existing starter schema

The `edu_*` tables are separate from the original starter tables. This keeps the SQL setup additive and avoids deleting historical fee or attendance records. When the script finds legacy starter tables, it removes their old browser policies so guardian-linked data is no longer available through the Data API. The tables remain intact for a reviewed backup or migration; do not drop them until their data has been backed up and migrated.

## Data behavior

- Without Supabase settings, edits are saved in browser `localStorage` and do not sync between devices.
- In sample mode, adding a student appends to the example records; it does not remove the demo students automatically. To use a clean real workspace, configure Supabase first. The Supabase workspace starts empty and new students are saved to the protected database.
- With Supabase settings, the dashboard starts empty and loads from Supabase after an approved teacher signs in.
- Monthly fees snapshot the current class or student fee when generated. Later fee changes do not rewrite an existing fee record.
- Payment history is append-only in the UI. Attendance can be edited for a recorded session, with one student record per session enforced by a unique constraint.
- CSV exports are available for students, fee records, and attendance. Use the browser print dialog for a printable view.
- Reminder messages are prepared in a new WhatsApp tab for the teacher to review and send manually. No guardian notification is sent by EduLedger.

## Deploy to Vercel

Import this repository into Vercel with the Vite preset and `npm run build` as the build command. Add the Supabase public environment variables before deploying to enable the protected login. `vercel.json` routes app paths to the Vite entry point.

No Supabase or Vercel credentials are committed to this repository. A live deployment also requires the teacher Auth account, allowlist row, SMS provider, and database schema to be configured in the project dashboard.

