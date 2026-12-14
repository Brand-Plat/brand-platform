# Money and rounding (one-way door)

Status: **rules below are the default proposal; the accountant must confirm them before the first real invoice (open question Q-004, task X-010).** All arithmetic lives in `packages/domain-et`; no other code computes VAT, proration or rounding.

## Representation
- Currency ETB; 100 santim = 1 birr. Integer santim everywhere (`*_minor`, `bigint` in the database; JSON integers in APIs; JavaScript numbers are safe below 2^53, ledger sums use `bigint`).
- Customer-facing list prices are VAT-inclusive and set in **whole birr** (config `PRICE_MUST_BE_WHOLE_BIRR`, default true). Santim values arise only from VAT decomposition, discount allocation and proration.
- Display: `ETB 2,355` when santim is zero, `ETB 2,355.50` otherwise; thousands separator comma; no negative zero.
- Foreign-currency amounts exist only for purchase cost tracking. Store the exchange rate as integer micro-units (rate × 1,000,000) per purchase; convert with `round_half_up(amountMinor × rate_micro / 1,000,000)`. Customers never see foreign currency.

## Rounding primitive
`round_half_up(a / b)` for positive integers = `floor((2a + b) / (2b))`. Never use floating point.

## VAT decomposition (gross → net + VAT), line level
For a line with paid gross `G` (after discount allocation) and rate `r` in basis points (15% = 1500):
`net = round_half_up(G × 10000 / (10000 + r))`, `vat = G − net`.
The VAT is the remainder, so `net + vat = G` always. Invoice totals are the **sum of line values**, never recomputed from the invoice total. Delivery fees are their own line with their own decomposition.

### Known-answer vectors (rate 1500)
| Gross (santim) | Net | VAT |
|---|---|---|
| 10000 (100.00) | 8696 | 1304 |
| 9999 | 8695 | 1304 |
| 235500 (2,355.00) | 204783 | 30717 |
| 1150 | 1000 | 150 |
| 11500 | 10000 | 1500 |
| 450000 | 391304 | 58696 |
| 114 | 99 | 15 |
| 50 | 43 | 7 |
| 1 | 1 | 0 |
| 999999 | 869564 | 130435 |

## Discount allocation (largest remainder)
Order-level discounts are allocated across lines pro rata to **list gross**, using integers: `share_i = floor(D × w_i / Σw)`, then the leftover santim go one each to the lines with the largest remainders (ties broken by lower line index). Each line's paid gross = list gross − allocated discount; then decompose per line.
Vectors: `D=100, w=[1000,2000,3000] → [17,33,50]`; `D=100, w=[100,100,100] → [34,33,33]`; `D=1, w=[5,5] → [1,0]`.
Worked example: lines `[45000, 120000, 235500]`, `D=5000` → allocation `[562,1498,2940]` → paid `[44438,118502,232560]` → decomposition `(38642 net, 5796 vat)`, `(103045, 15457)`, `(202226, 30334)` → total VAT `51587` (equals invoice-level decomposition of the total, 343913 net, 51587 VAT, in this example; line-level is the rule when they differ).

## Refund and credit-note proration
Partial refunds of a line with quantity `q`, paid gross `G`, original VAT `V`:
- refund gross for the k-th partial refund of one unit: `round_half_up(G / q)`; the **final** refund of the line takes the remainder `G − already refunded`.
- VAT in a refund: `round_half_up(V × refund_gross / G)`; the final refund takes `V − VAT already refunded`.
- net = refund gross − VAT.
Vector: `G=10000, V=1304, q=3` → refunds `(3333 gross, 435 vat, 2898 net)`, `(3333, 435, 2898)`, `(3334, 434, 2900)`; sums `10000 / 1304 / 8696`.
Refunds never exceed paid gross per line or captured amount per tender. Credit notes mirror these numbers.

## Landed cost allocation
Costs (freight, insurance, duty, surtax, clearing, handling) are allocated to batch lines by value, weight, volume or quantity as configured per cost type, with largest-remainder allocation so allocated costs sum exactly. Unit cost = round_half_up(total line cost / quantity) with the last unit absorbing the remainder, so batch cost is conserved. See IMPORT_LANDED_COST.md.

## Weighted average cost
`new_avg = round_half_up((on_hand_qty × old_avg + received_qty × batch_unit_cost) / (on_hand_qty + received_qty))`; inventory valuation = Σ(quantity × average) reconciled against account 1100; rounding differences post to `5040`.

## Tests required
All vectors above as known-answer tests; property tests: decomposition `net + vat = G`; allocation sums exactly and is within 1 santim of exact share; refund sequences sum exactly to line values; landed-cost allocation conserves totals; discount monotonicity at order level (one more santim of discount lowers the total paid by exactly 1). Per-line monotonicity does NOT hold for largest-remainder allocation (for example weights [7,5,9], D 10 to 11 moves line 2 from 3 to 2); a line may shift by at most 1 santim, which is accepted.

## Open items
Confirm: line-level rounding, half-up rule, remainder-to-VAT convention, whether delivery VAT follows the goods rate, treatment of discounts on the invoice (shown as separate lines or netted), and whether the authority's system imposes its own rounding.
