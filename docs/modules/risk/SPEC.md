# Risk and fraud — specification

## Purpose
Score orders, accounts and payment attempts with transparent rules, record decisions and labels, and route risky cases to review. No machine-learning model at launch.

## Source of knowledge and reference study
Volume 6 revised (payment risk) and Stripe-style rule engines as concepts only; no open-source fraud engine is adopted.

## Ethiopia notes
Prepaid only removes cash-on-delivery risk but not stolen-wallet, account-takeover, return-abuse and promo-abuse risk. Signals use device hash, velocity and order properties; no raw IPs or personal data in stored decisions. Wallet second-factor thresholds apply (docs/ethiopia/PAYMENTS_ET.md).

## Data, events, permissions
Tables: risk.rules, decisions, labels, risk_reviews, dry_runs.
Publishes: risk.decision. Consumes: checkout.started, payment.failed, login.flagged, return.requested, order.placed.
Permissions: risk.rules.edit, risk.review. Configuration: CHECKOUT_NEW_ACCOUNT_MAX_MINOR, RISK_REVIEW_SLA_MINUTES. Errors: RISK_REVIEW_REQUIRED, RISK_STEP_UP_REQUIRED, APPROVAL_REQUIRED, APPROVAL_SELF_NOT_ALLOWED, AUTH_OTP_EXPIRED, AUTH_OTP_INVALID, AUTH_OTP_RATE_LIMITED, RESOURCE_NOT_FOUND, RISK_DRY_RUN_REQUIRED, STATE_INVALID_TRANSITION.
Business rules: BR-CHK new-account cap, BR-PAY (step-up) (../../product/BUSINESS_RULES.md).
Contracts: [risk.md](../../api/contracts/risk.md). Routes tagged with module `risk` in those files.

## Requirements
Requirement IDs are `RSK-NNN`. Stage tag shows when to implement. Acceptance criteria are Given/When/Then and become tests first. First drafts: refine at the start of the stage that implements them.

| ID | Stage | Requirement | Acceptance |
|---|---|---|---|
| RSK-001 | [A] | Rules are data (condition on named signals, action ALLOW, STEP_UP, REVIEW, BLOCK, weight) with versions; evaluation is deterministic and side-effect free. | Given a fixed rule version and signal set, when risk evaluation runs repeatedly, then the same decision is returned. |
| RSK-002 | [A] | Signals: account age, device age and trust, order value, new-account cap, address change right before order, failed payment velocity, promo and code use, return rate. | Given a new account order above the new-account cap, when risk signals are evaluated, then the decision is at least REVIEW. |
| RSK-003 | [A] | The decision is made before payment is requested; STEP_UP adds a verification step, REVIEW holds the order in a review queue within RISK_REVIEW_SLA_MINUTES. | Given a checkout order, when risk returns REVIEW, then the order does not allocate stock until approved. |
| RSK-004 | [A] | Every decision is stored with rule ids, signal values (non-personal), version and outcome; decisions are append-only. | Given an evaluated risk decision, when a reviewer inspects it, then rule ids and signal inputs are shown. |
| RSK-005 | [A] | Review queue with approve, reject and request-more-information outcomes, each producing a label (GOOD, FRAUD, ABUSE, UNKNOWN). | Given an item in the risk review queue, when a reviewer approves it, then a GOOD label is stored. |
| RSK-006 | [A] | A dry-run mode evaluates a new rule version against recent labelled decisions and reports hits and false positives before activation. | Given a candidate rule version, when dry-run evaluates recent labelled decisions, then the report shows predicted effects. |
| RSK-007 | [A] | Rate limits and lockouts for OTP, login, promo and gift-code attempts are coordinated with identity and stored-value. | Given repeated failed gift-code attempts, when the threshold is reached, then the account is limited. |
| RSK-008 | [A] | Return abuse signals (rate, serial wardrobing indicators) produce a REVIEW on returns, never an automatic denial of statutory rights. | Given a customer with a high return rate, when a return is evaluated, then a staff review is requested rather than an automatic denial. |
| RSK-009 | [B] | Provider risk scores (wallet risk flags) are consumed as signals when providers expose them. | Given a provider flag, then it appears as a signal. |
| RSK-010 | [C] | A learned model may be added behind the same decision interface only after enough labelled data exists. | Given a learned model, when scored against the stored labelled decisions, then it is activated only if it beats the rule engine on the same set and every decision still stores its reasons. |

## State machines
See ../../architecture/STATE_MACHINES.md for this module's machines. Transitions not listed are illegal.

## Out of scope for the current stage
Everything tagged with a later stage. Keep the interfaces compatible; do not build it.
