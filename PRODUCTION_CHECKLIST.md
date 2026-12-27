# Production readiness checklist

- [ ] Google Sheets API enabled in the intended Google Cloud project.
- [ ] Service account key stored only in server-side Vercel environment variables.
- [ ] Spreadsheet shared privately with the service account and authorized staff only.
- [ ] Header row created and sheet tab name matches `GOOGLE_SHEETS_SHEET_NAME`.
- [ ] Test submission verified in a non-production sheet.
- [ ] Replace in-memory rate limiting with a durable shared limiter.
- [ ] Add monitoring, audit controls, retention/deletion policy, and incident response.
- [ ] Complete school PDPA review, guardian/student notices, and lawful-basis assessment.
- [ ] Staff access to the Sheet is individually assigned and periodically reviewed.
- [ ] Student-code impersonation risk accepted and mitigated operationally.
- [ ] Clinical governance: symptom escalation and every medicine protocol reviewed by qualified professionals.
- [ ] No unattended dispensing; adult review remains mandatory.
- [ ] End-to-end testing on supported phones, tablets, and desktops.

## Important

This ZIP contains only the student assessment portal. It does not include a staff login or dashboard. Staff review of submitted records is currently through the private Google Sheet.
