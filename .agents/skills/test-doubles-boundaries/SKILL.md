---
name: test-doubles-boundaries
description: Use when a test needs a mock, stub, spy or fake, when cleaning up, reducing or removing vi.mock or vi.fn calls in existing tests, when you are tempted to use vi.mock or vi.fn, or when deciding what to replace with a double (network, clock, cookies, next/headers, payment, SMS, fiscal, email). Decides what may be faked and how.
---

# Test doubles and boundaries

The default is to fake nothing. A double couples a test to how the code works instead of what it does. Fake only what the unit cannot run for real or what the outside world observes. Source: Khorikov chapters 2, 5, 8 and 9.

## Two kinds of double

- **Stub**: feeds the code input (a query result, a response, "now"). Never assert that a stub was called; the call is a means, not an outcome, and asserting it breaks the test on every refactor.
- **Mock**: stands in for something the code *changes* in the outside world (sends an SMS, charges a card, publishes an event). Asserting the call is correct here, because the call is the behaviour.

## What may be replaced

| Dependency | Replace it? | How |
|---|---|---|
| Our own module, function or component | No. Run it for real. | Mocking it hides bugs and pins the test to structure. (R-TEST-009) |
| Our database (managed: only our app touches it) | No. Real engine in integration tests. | See `integration-testing`. (R-TEST-020) |
| Payment provider, SMS, email, fiscal service, map or search API, message bus (unmanaged: the outside world sees the traffic) | Yes | Mock our own adapter at the outermost edge, never the vendor SDK or `fetch` inside it. (R-TEST-020) |
| Network from the browser or server | Yes, at the boundary | One fake HTTP server or `fetch` stub per test; the response is test data, not asserted. |
| Framework runtime (`next/headers`, `next/navigation`, cookies) | Yes, in one shared harness | Put the harness in a helper beside the code or in the package's `test-setup.ts`, not re-invented per file. |
| Clock and randomness | Inject or fake | Pass `now` as a value, or `vi.useFakeTimers()` and `vi.setSystemTime(...)`. Never read the real clock. (R-TEST-007) |

## How

1. Use a hand-written fake or spy for a boundary you own: a small class or object that records what it was asked to do and exposes that for the assertion. It beats `vi.fn()` chains because the assertion reads as one line and survives a rewrite of the call sequence.
2. Mock the last type in the chain between the code and the outside world (our adapter), so the test still runs everything above it for real.
3. Assert both that the expected call happened and that no unexpected call did (`toHaveBeenCalledTimes(1)`, or the spy's recorded list equals the expected list). (R-TEST-005)
4. Own the type you fake. Wrap a vendor client in an adapter we define and fake the adapter; never fake a third-party class directly.
5. If the code needs a mock of a concrete class just to keep half its behaviour, the class has two jobs. Split the logic from the out-of-process call; see `testable-design`.
6. Interactions on logs and metrics may be asserted loosely (that the event exists and carries the right fields), since their exact shape is not a contract. Personal data must never appear in them.

## When an interaction assertion is legitimate

It is allowed only when the call crosses to an unmanaged dependency. Mark it so the gate and the reviewer can see why:

```ts
// tq-allow TQ-005 the outgoing SMS is the observable result of this operation
expect(smsSpy.sent).toEqual([{ to: ETHIOPIAN_TEST_NUMBER, template: "otp" }])
```

A suppression with no real reason, or on a stub, is a review failure.

## By stage

Your stage is the task's `stage`, never later than `CURRENT_STAGE` in docs/STAGES.md. Apply every row up to it. A later row only tells you what to keep compatible; build nothing from it.

| Stage | What applies |
|---|---|
| [0] | Fakes at the seams: the Chapa sandbox adapter, the SMS mock (T0-028), fiscal and delivery stubs, `Clock`. Never mock our own modules. |
| [A] | Live adapters get contract tests that replay recorded sandbox responses. Fakes must model duplicate, late and unknown outcomes, not only success. New seams (`NotificationProvider`, `MapSource`, `PlaceSearch`, `AnalyticsSink`) get fakes built against the same interface tests. |
| [B] | The second payment provider and `IdentityVerification` get fakes that pass the same interface contract tests as the real adapters. Push notifications are a boundary. |
| [C] | `SearchIndex` contract tests run against both `PostgresSearchIndex` and `OpenSearchIndex`. Module tests never mock the search engine. |

## Project binding

- Seams the architecture already defines (`docs/architecture/ARCHITECTURE.md`, "Seams") are the intended places to put a fake. Never remove or bypass a seam to make testing easier.
- Provider fakes and recorded sandbox responses for payment, SMS and fiscal: [docs/testing/TEST_INFRASTRUCTURE.md](../../../docs/testing/TEST_INFRASTRUCTURE.md) and [docs/testing/TESTING_GUIDE.md](../../../docs/testing/TESTING_GUIDE.md).
- Fixtures for a fake carry synthetic data only: no real names, phone numbers, addresses or payment identifiers, and no cash-on-delivery path.
- `node tools/check-test-quality.mjs` reports breaches (TQ-005, TQ-007, TQ-009). A file with no entry in `tools/test-quality-baseline.json` must have none; while that file does not exist, this covers every test file.
