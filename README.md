# School MedSafe — student assessment to Google Sheets

This project keeps the flat source layout at the repository root. `prepare-pages.cjs` generates the Next.js Pages Router files and copies `api-assessments.ts` into `pages/api/assessments.ts` during `npm run dev` and `npm run build`. Do not upload the generated `pages/` directory.

## Student workflow

1. A student enters a student code only.
2. The server validates the code format only. It does **not** query the Supabase `students` table and does not require a student account, PIN, or registration.
3. The server issues a short-lived, signed, HttpOnly cookie containing that student code.
4. The student submits the assessment. The server validates the symptom/details and appends the record to the configured private Google Sheet.
5. The student cannot read service records through this API.

**Identity limitation:** a student code alone does not prove identity. Anyone who knows another student's code may submit a record using that code. Do not use this flow to disclose a student's health history, authorize medication, or replace review by a responsible adult.

## Google Sheet columns

Create a private Google spreadsheet and a tab named `ServiceRecords` (or set `GOOGLE_SHEETS_SHEET_NAME`). Add this header row in row 1:

`timestamp | student_code | symptom | symptom_details | urgency | assessment_status | source`

The API appends rows beginning at row 2. Values are sent with `RAW` input mode and strings beginning with formula characters are escaped.

## Google Cloud setup

1. In Google Cloud Console, create/select a project and enable **Google Sheets API**.
2. Create a service account and create a JSON key for it. Treat this JSON as a password.
3. Copy the service account email and private key into the Vercel environment variables below. Never commit the JSON key, put it in browser code, or use a `NEXT_PUBLIC_` prefix.
4. Share the spreadsheet with the service account email as an **Editor**. Keep general link sharing disabled. Give access only to authorized staff and the service account.
5. Copy the spreadsheet ID from its URL. It is the text between `/d/` and `/edit`.

## Environment variables

Set these in Vercel → Project → Settings → Environment Variables, then redeploy:

- `GOOGLE_SHEETS_SPREADSHEET_ID`
- `GOOGLE_SHEETS_SHEET_NAME` (optional; defaults to `ServiceRecords`)
- `GOOGLE_SERVICE_ACCOUNT_EMAIL`
- `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` (private key from the JSON key; preserve PEM begin/end lines; in Vercel you may paste multiline or use literal `\n`)
- `MEDSAFE_SESSION_SECRET` (random string at least 32 characters)

For local development, copy `.env.example` to `.env.local` and fill in the values. Do not commit `.env.local`.

## Install and run

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
```

## Important scope limitation in this ZIP

This archive contains the student assessment portal and its API only. It does not contain a staff login, staff dashboard, or staff-side service-history viewer. Therefore, new records can be reviewed by authorized staff in the private Google Sheet itself. A staff dashboard that reads the Sheet must be added from the actual staff-dashboard source project and must enforce staff authentication and role authorization on the server.

## Security, privacy, and production readiness

- The rate limiter in this sample is in-memory. It is not durable across serverless instances or restarts. Replace it with a shared durable rate limiter before public production use.
- Student-code-only entry is vulnerable to impersonation. Consider a supervised kiosk or another school-approved control if accurate attribution is required.
- Health information about students may be sensitive personal data. Complete the school's PDPA/privacy review, establish lawful basis and guardian/student notices, minimize collected details, define retention/deletion and breach procedures, and restrict spreadsheet access.
- Do not store unnecessary medical information in the Sheet. Do not publish the spreadsheet or expose its URL in the student-facing browser.
- Keep the Google private key and session secret server-only. Rotate them if exposed.
- The API has no read endpoint for students. Do not add one based only on student code.
- This archive has not been connected to or tested against the user's live Google Cloud project or spreadsheet.

## Multi-symptom assessment update

The student portal now allows selecting multiple symptoms on the home screen before continuing to the assessment form. Each selected symptom displays its own follow-up questions, and the submission API validates and accepts a list of symptom IDs. The selected symptom labels are stored together in the existing assessment destination.

Google Sheets credentials and live submission have not been configured or tested as part of this update. The student-code verification and symptom-selection interface can be reviewed independently; successful persistence still depends on configuring the existing server-side destination.

## Medication guidance prototype (draft)

The student assessment now collects age, weight, allergy status, chronic conditions, and current medicines. The result screen provides symptom-based self-care guidance and routes medicine candidates to responsible staff review. It does **not** calculate or display a student-specific dose, authorize dispensing, or replace a pharmacist/clinician-approved protocol. See `MEDICATION-GUIDANCE-DRAFT.md` for the current draft rules, stock verification list, and references.

Before production, the school must have a responsible healthcare professional review and approve product-specific protocols and the complete workflow. Google Sheets submission still requires the server-side environment variables described in `.env.example`.
