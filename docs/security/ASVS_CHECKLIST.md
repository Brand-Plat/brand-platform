# ASVS checklist

Stage: `[0]` placeholder, filled by T0-051. Status: **not started**. Nothing in this file claims that any requirement is met.

Target (ADR-0043, SECURITY_TESTING.md section 1): OWASP ASVS 5.0.0 level 2 for the whole application; level 3 for the ledger, payments, authentication, session management and the identity vault.

T0-051 copies each requirement at those levels from the published standard into a table with the columns `Requirement | Level | Status | Evidence or task`. Status is one of `met` (names the test or document that shows it), `not applicable` (with the reason) or `gap` (names a task). A requirement with no status is a gap. The Stage A gate fails while any row is a gap without a task or any `met` row without evidence.
