# Import landed cost

Stage A. Purchasing is manual (see ../architecture/DATA_SCHEMA.md: purchases, inbound parcels, costs). Duty rates by tariff line are **not verified**; the calculator takes them as inputs.

## Tax and duty stack (reported; confirm with the accountant and the customs tariff)
1. Customs duty: rate by tariff line, one of 0, 5, 10, 20, 30 or 35%, on CIF value (goods + insurance + freight).
2. Excise: only for specified goods.
3. VAT 15% on (CIF + duty + excise); recoverable if registered and documents are valid.
4. Surtax 10% on (CIF + duty + VAT + excise).
5. Withholding at import: base and rate unconfirmed; configurable.
Imports go through banks for foreign exchange and need permits as applicable; clearing is done by agents; the platform records declarations and costs.

## Worked example (illustrative; invented figures; duty band 20%)
| Item | ETB |
|---|---|
| Goods | 1,000,000 |
| Freight | 120,000 |
| Insurance | 10,000 |
| **CIF** | **1,130,000** |
| Duty 20% of CIF | 226,000 |
| VAT 15% of (CIF + duty) | 203,400 |
| Surtax 10% of (CIF + duty + VAT) | 155,940 |
| Clearing and inland | 40,000 |
| **Total landed incl. VAT** | **1,755,340** |
| Total landed if VAT is recoverable | 1,551,940 |
Border multiplier by duty band on CIF (before clearing and inland): 0% → 1.265; 10% → 1.3915; 20% → 1.518; 30% → 1.6445; 35% → 1.7078.

## Cost lines
Types: GOODS, FREIGHT, INSURANCE, DUTY, EXCISE, SURTAX, VAT, CLEARING, INLAND, HANDLING, OTHER. Each has `recoverable` (VAT only), `allocationBasis` (VALUE, WEIGHT, VOLUME, QUANTITY), document reference and posting date.

## Allocation and unit cost
Allocate each cost type over batch lines using largest-remainder integer allocation; unit cost = line cost / quantity with remainder on the last unit (MONEY_AND_ROUNDING.md). Receiving finalises batch landed cost; later cost entries (late invoices) create a variance posted to account 5040 and, if configured, revalue remaining stock.

## Foreign exchange
The purchase carries the foreign currency, amounts and a manual exchange-rate snapshot (micro-units). The exchange rate floats; the platform's margin guard flags colours whose margin falls below `MARGIN_FLOOR_BPS` after a cost or rate change and blocks promotions that would price below landed cost without approval.

## Estimates versus actuals
At purchase time the buyer enters an estimate; after clearance actuals replace it; variance reports by purchase and source.

## Tests
Known-answer example above; allocation conservation properties; recoverable VAT split; variance posting; margin guard.
