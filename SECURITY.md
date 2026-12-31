# Security Policy

## Supported Versions

Only the `main` branch and the latest tagged release receive security updates.

## Reporting a Vulnerability

**Please do not report security vulnerabilities via public GitHub Issues.**

Instead, [open a private report](https://github.com/preston-bernstein/resale-platform/security/advisories/new), and include:
- A clear description of the vulnerability and affected files/components
- Reproduction steps or a minimal proof of concept
- Potential impact (for example, cross-tenant RLS bypass, OAuth token leakage, webhook signature bypass)

We aim to acknowledge reports within **72 hours** and provide a remediation timeline once reproduced.

## Security Architecture Highlights

- **Multi-tenant DB isolation:** PostgreSQL 18 `FORCE ROW LEVEL SECURITY`, `core.tenant_db_roles`, and `WITH (security_invoker = true)` views.
- **Credential protection:** AES-256-GCM envelope encryption with per-credential DEKs, KEK rotation, and `secrets/master_key.hex` kept strictly outside PostgreSQL backups.
- **Public ingress isolation:** `apps/webhook-ingress` runs read-only with `cap_drop: ALL`, `no-new-privileges`, zero access to `master_key`, and a least-privilege `webhook_ingestor` DB role.
- **Automated scanning:** Gitleaks, CodeQL SAST, Trivy (`vuln,misconfig`), Hadolint, `npm audit --omit=dev`, and CycloneDX SBOM generation run on every PR. OpenSSF Scorecard runs weekly and on each push to `main`.
