# Production readiness checklist

## Technical
- [ ] Replace all demo data; remove demo accounts; `OTP_DEV_ECHO=false`, `COOKIE_SECURE=true`
- [ ] Strong secrets in a secret manager; encryption key rotation procedure
- [ ] Live payment gateway (test → live), refunds via gateway API, settlement reconciliation
- [ ] DLT-registered SMS templates; email domain (SPF/DKIM/DMARC)
- [ ] Commercial maps (geocoding, distance matrix, tiles)
- [ ] S3 private storage with encryption; malware scanning of uploads
- [ ] Managed MySQL with backups/PITR, read replicas for reporting; managed Redis
- [ ] HTTPS/HSTS, WAF, CSP tuned, dependency scanning, penetration test (OWASP ASVS)
- [ ] Admin TOTP enforced for all staff; SSO for internal staff; access reviews
- [ ] Monitoring, alerting, on-call runbooks; queue monitoring
- [ ] Load tests for checkout, assignment and realtime; Playwright suite in CI on MySQL 8
- [ ] Accessibility audit (WCAG 2.1 AA)
- [ ] Native apps with background location (see mobile-apps.md)

## Regulatory & operational (India) — needs qualified legal/regulatory advice
- **Drugs and Cosmetics Act & Rules**: only retail-licensed pharmacies (Form 20/21 or applicable) dispense to consumers; verify licences and registered pharmacists; prescription medicines dispensed only against valid prescriptions; maintain dispensing records; keep Schedule H/H1/X and other controlled/prohibited items blocked online unless legally permitted (restricted flag + admin control exists). Track the status of draft e-pharmacy rules.
- **Wholesale licences** do not permit consumer sales — enforced (only verified *retail* licences are eligible).
- **Telemedicine Practice Guidelines / NMC** before any video consultation; verify doctor registrations with the State Medical Council/NMC.
- **Laboratories**: Clinical Establishments registration where applicable; NABL claims must be verified.
- **DPDP Act 2023**: privacy notice, consent records, purpose limitation, data principal rights (access/correction/erasure — deletion request flow exists), breach notification, retention schedules, processor agreements, possible Significant Data Fiduciary obligations for health data.
- **Consumer Protection (E-Commerce) Rules 2020**: seller details, grievance officer (name/contact), return/refund policy, no manipulative pricing, country of origin where required.
- **GST**: GSTIN registration, e-invoicing thresholds, TCS under section 52 for marketplace operators, invoice formats (validate the invoice template).
- **Payments**: RBI payment aggregator rules (via licensed PG), COD cash handling and reconciliation.
- **Delivery partners**: agreements, insurance, Code on Social Security (gig workers) obligations, safe-handling of medicines (cold chain where needed).
- **Advertising**: Drugs & Magic Remedies Act, ASCI codes — no medical claims in banners/content; medically reviewed CMS only.
- All legal documents in the app are **drafts requiring professional legal review**.
