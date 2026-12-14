# Calendar, clock and holidays

## Storage and conversion
Store UTC. Convert to East Africa Time (UTC+3, no daylight saving) at the edge. Derived local dates use `Africa/Addis_Ababa`. The Ethiopian calendar is a **display and fiscal-period layer** in `packages/domain-et` (conversion library with tests), never a storage format.

## Ethiopian calendar essentials (verify with tests against a trusted converter)
Twelve months of 30 days plus Pagume of 5 days (6 in a leap year); the year number is about 7 or 8 years behind the Gregorian year. Ethiopian New Year (Meskerem 1) falls on 11 September, or on 12 September in the Gregorian year before a Gregorian leap year (for example 12 September 2027).

## Traditional Ethiopian clock (the trap)
The Ethiopian clock starts the day at about 06:00. Ethiopian hour = `((hour24 − 6) mod 12)`, with 0 shown as 12. Examples: 06:00 = 12:00 (day begins), 07:00 = 1:00, 12:00 (noon) = 6:00, 18:00 = 12:00 (night begins), 19:00 = 1:00. People may say "2 o'clock" meaning 08:00. Rules: never use the traditional clock in data, copy, SMS or APIs; delivery windows are explicit (`08:00–12:00`); support staff scripts mention the ambiguity; inbound free text that mentions times is not parsed automatically.

## Where each representation appears
| Context | Representation |
|---|---|
| Database, API, events | UTC ISO 8601 |
| Customer screens and SMS | East Africa Time, 24-hour or AM/PM; Gregorian date; holiday names in campaigns may include the Ethiopian name |
| Invoices | Issue instant UTC and the local date; whether the Ethiopian calendar date must be printed is TO CONFIRM |
| Ledger periods | Explicit instants with Ethiopian-month labels |
| Reports for the accountant | Ethiopian month and Gregorian date |

## Holidays
Configurable table `calendar.holidays` (date, name, type, affects_delivery, affects_cut_off); never hard-coded. Dates of Islamic holidays depend on moon sighting. Reported 2027 dates (verify against the official list): Genna 7 January; Timkat 19 January; Adwa Victory Day 2 March; Eid al-Fitr about 9–10 March; Good Friday (Siklet) 30 April; Fasika (Easter) 2 May; Eid al-Adha about 16–17 May; Enkutatash 12 September; Meskel 28 September. Other national holidays (for example Labour Day and Patriots' Victory Day) must be added from the official list.
Effects: delivery promises and cut-offs skip holidays; carriers' closures are configured; SLA clocks (72-hour style timers) pause for configured holidays; campaign calendar planning.

## Tests
UTC ↔ EAT conversion across day boundaries; Ethiopian date conversion vectors (month ends, Pagume, leap years, New Year on 11 and 12 September); clock conversion table; delivery-slot generation across holidays; period boundaries.
