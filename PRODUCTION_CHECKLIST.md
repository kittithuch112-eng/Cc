# Production readiness checklist

The assessment-only student flow is a prototype and is not production-ready for real student health data or medication administration.

- [ ] Identity limitation accepted and documented: student code alone does not prove identity and permits impersonation by anyone who knows the code. Do not expose student records or authorize medication through this flow.
- [ ] Replace in-memory rate limiting with a durable shared limiter and test abuse/lockout behavior.
- [ ] Review cookie/session signing, expiration, origin validation, HTTPS, logout, and secret rotation.
- [ ] Keep the Supabase service key server-only. It bypasses RLS; review every server-side query and mutation for strict scoping and validation.
- [ ] Keep RLS enabled and test student/staff policies independently.
- [ ] Clinical governance: signed approval of symptom triage and every medicine protocol by qualified professionals.
- [ ] School governance: named responsible adults and documented coverage when the infirmary is unattended.
- [ ] Staff identity: individual accounts, MFA, role-based access, periodic access review.
- [ ] Database: separate dev/staging/prod projects; reviewed migrations; least-privilege RLS; backups and restore tests.
- [ ] API: server-side validation, durable rate limiting, audit logging, monitoring, and incident alerts.
- [ ] Medication safety: exact product/strength/form, allergy checks, duplicate/previous-dose checks, expiry/stock checks, independent adult approval and administration record.
- [ ] No unattended dispensing: fail closed if authorized adult is not physically responsible and available.
- [ ] Privacy: PDPA review, guardian/school notices and lawful basis, data minimization, retention/deletion policy, breach response.
- [ ] Security: dependency review, secret scanning, penetration test, logging without unnecessary health data.
- [ ] Operations: emergency escalation plan, staff training, downtime process, incident reporting.
- [ ] Accessibility and device testing across supported phones, tablets and desktops.
- [ ] End-to-end test with a dedicated test student in a non-production Supabase project before deployment.
