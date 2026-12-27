# School MedSafe — Assessment-only student access

This project keeps the original flat source layout at the repository root. `prepare-pages.cjs` generates the Next.js Pages Router files and copies `api-assessments.ts` into `pages/api/assessments.ts` during `npm run dev` and `npm run build`. Do not upload the generated `pages/` directory.

## Student workflow

1. A student enters a student code only. No student Supabase Auth account, PIN, or self-registration is created.
2. The server checks that exactly one matching row exists in `students` with `active = true`.
3. The server issues a short-lived, signed, HttpOnly cookie restricted to `/api/assessments`.
4. The student can submit an assessment. The API obtains `student_id` from the signed cookie, checks that the student remains active, validates the submitted symptom and details, and writes to `symptom_assessments`.
5. Students do not have profile or history screens and cannot read `health_profiles`, `symptom_assessments`, or `medication_records`.

**Important security limitation:** a student code alone is not strong identity verification. Anyone who knows another student's code may be able to submit an assessment as that student. The signed cookie prevents changing the student ID in a later browser request, but it does not prove who originally entered the code. This design must not be used to expose private health records, authorize medicine, or replace adult review.

## Environment variables

Copy `.env.example` to `.env.local` for local development and set:

- `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — publishable key (used only by the existing browser client; do not use a secret key here).
- `SUPABASE_SERVICE_ROLE_KEY` — server-only Supabase key used by the API. Never add a `NEXT_PUBLIC_` prefix and never commit the value.
- `MEDSAFE_SESSION_SECRET` — random secret of at least 32 characters used to sign the short-lived assessment cookie.

Generate a session secret with `openssl rand -base64 48`. Set the same environment variables in Vercel Project Settings → Environment Variables. Redeploy after changing them.

## Install and run

```bash
npm install
npm run dev
```

For a production build:

```bash
npm run build
```

## Database requirements

The API expects `students.student_code`, `students.active`, and `students.id`, plus the existing `symptom_assessments` columns: `student_id`, `symptoms`, `symptom_details`, `emergency_flag`, and `assessment_status`. A student code must identify exactly one active row. Keep RLS enabled. The API uses a server-only service key and therefore bypasses RLS; every operation must remain narrowly scoped and validated in server code.

## Before real deployment

The current rate limiter is in-memory and is not durable across serverless instances or restarts. Replace it with a shared durable limiter (for example, a database-backed atomic function or managed rate-limit service) before production. Add audit logging, monitoring, retention controls, PDPA review, staff authentication/authorization, and operational testing. The project has not been verified against a live Supabase project in this build environment.
