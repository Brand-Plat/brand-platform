# Addressing, phone and delivery zones

Street addresses are unreliable in Addis Ababa. A delivery address is a **pin plus structured area fields plus a landmark plus a reachable phone number**. Free-text fields accept Ethiopic (Ge'ez) script and Latin script; the interface is English.

## Address fields (stored encrypted in the identity vault; PII:location)
| Field | Rule |
|---|---|
| contact_name | required; free text; any script |
| contactPhone | required; E.164 `+251[79]\d{8}`; accept 09, 07 and +251 on input |
| city | `ADDIS_ABABA` (only value at launch) |
| subCity | required; one of the sub-cities in the reference list below |
| woreda | required; integer or text from the dictionary for that sub-city |
| kebele | optional |
| area_name | required; neighbourhood or well-known area (for example a square, church, hospital, school); suggestions from our own normalised area dictionary |
| landmark | required; free text (`VALIDATION_LANDMARK_REQUIRED`); the most important field for riders |
| house_or_building | optional |
| pin | required from Stage A: `{lat,lng}` inside Ethiopia's bounding box (lat 3–15, lng 33–48) and inside a delivery zone |
| delivery_notes | optional; short |
Stored coordinates and provider results: store the pin the customer chose and our own normalised names. Never store or cache provider geocoding results beyond their terms.

## Sub-cities (reference list, confirm with the city administration)
Addis Ketema · Akaky Kaliti · Arada · Bole · Gullele · Kirkos · Kolfe Keranio · Lideta · Nifas Silk-Lafto · Yeka · Lemi Kura. Woreda numbering differs by sub-city and changes; keep it as editable data, not code.

## Own address data
Every delivered order enriches `area_name` and landmark dictionaries (normalised, de-duplicated, reviewed by staff). This is our asset and is what improves delivery accuracy over time.

## Maps
Display through `MapSource` (Google in the browser or app with consent, or Gebeta tiles); search through `PlaceSearch` (Gebeta first). The pin may also come from device location with permission. If the map fails or the customer declines it, the structured fields and landmark still work (pin optional until the zone check is enforced; delivery partner may call).

## Delivery zones
`delivery.delivery_zones` with name, fee, polygon. Zone found by point-in-polygon in application code at launch (PostGIS only if the database offers it). Fees are per zone and shown before payment. Out-of-zone pins: `DELIVERY_PIN_OUT_OF_ZONE`. Zones are edited by staff with audit.

## Delivery windows
Explicit start and end instants, shown as `08:00–12:00` or with AM/PM. Never the traditional Ethiopian clock.

## Rider contact and proof
The partner calls before arrival (phone required). Delivery is confirmed with the one-time delivery code (hashed at rest; plaintext SMS only). Failed attempts record a reason; reschedule through SMS link.

## Privacy
Addresses and pins are personal data: vault only; masked in staff screens unless the role allows reveal (each reveal logged); never in logs, analytics, URLs or error details; included in access and erasure workflows.

## Tests
Phone normalisation vectors (09…, 07…, +251…, with spaces and dashes; rejects landlines and wrong lengths); bounding-box checks; point-in-polygon with edge cases; landmark required; Ethiopic input accepted and round-tripped; address snapshot immutability on orders; masking.
