# Mobile apps

React Native with Expo; one codebase for Android and iOS. Android and iOS ship together at Stage B (`CFG-009`, `TB-015`, [ADR-0034](../adr/0034-joint-mobile-release-versioning-and-platform-headers.md)); the installable web app covers customers until then.

## Constraints
Android is about 95% of the market; Apple has no App Store storefront for Ethiopia (iOS users may need a foreign Apple ID); Google Play allows developer registration and free apps but not merchant sales (physical goods are sold through our own checkout); networks are 4G or worse and uneven; many devices are low-end; some phones may lack Google services (unresearched); push services are offshore.

## Architecture [B]
- Shared packages: `contracts` (typed API client), `errors`, `domain-et`, `design-tokens`, `maps`.
- Data layer: query cache with retries and optimistic updates; client-generated idempotency keys on every write; small payloads; paginated lists; adaptive image widths; data-saver mode.
- Offline: browse cached catalogue pages; local cart with queued sync; safe retry; clear states for pending payment and offline.
- Server-driven home and editorial blocks from the content module (same blocks as web) so content ships without app releases.
- Auth: OTP login; tokens in platform secure storage; device binding; biometric unlock optional; session revocation.
- Payments: wallet flows via redirect or USSD-push confirmation from the provider; deep link back; the app polls payment status; no card data on device.
- Push: **content-free** ("You have an update"); details fetched on open; user can disable; token handling reviewed with counsel (C-020).
- Deep links: product, look, creator and order links open in the app; web fallback.
- Maps: Google or Gebeta map component behind `MapSource`; Gebeta `PlaceSearch`; consent before map load; pin stored as coordinates plus our own fields.
- Versioning: `App-Version` (semver `MAJOR.MINOR.PATCH`) and `App-Platform` (`ANDROID` or `IOS`) headers; independent per-platform minimum-version gates (`APP_MIN_VERSION_ANDROID`, `APP_MIN_VERSION_IOS`) returning HTTP 426 `APP_VERSION_UNSUPPORTED` with a forced update screen; compatibility window of at least two releases (`N`, `N-1`, `N-2`); remote config and kill switches (`mobile.enabled`, superseding retired `mobile.android_enabled`); over-the-air (OTA) updates for JavaScript-only changes after the update-server decision (native code, permissions, or minimum-API-version changes require store releases on both platforms).
- Observability: scrubbed crash and error reports to GlitchTip; performance traces for cold start and checkout steps; no personal data.
- Release: Android and iOS ship together as one functional release (independent store build numbers). Public release and staged rollouts on both platforms begin only after both Google Play and Apple App Store approve the release; if one store review is delayed, the approved build is held rather than launching Android-first (ADR-0034). Apple developer enrolment and distribution feasibility are a Stage B release blocker, never permission to silently revert to Android-first.

## Screens by stage
| Stage | Screens |
|---|---|
| B | Home blocks, category, search, product detail with size and measurements, cart, checkout (address with map pin, wallet payment, pending states), order list and detail with tracking and delivery code, returns, account, notifications settings, support entry |
| C | Creators and looks, follow, saved items, personalised feed, deep links from social posts |
| D | Campaign pages, creator dashboards (if offered) |
| E | Platform-specific polish, widgets |

## Performance targets (design targets, to test on cheap Android phones over throttled links)
Cold start under 4 s on a low-end device; install size small (target under about 30 MB); product list scroll without jank; checkout steps under 2 s per step on 4G.

## Open items
Apple distribution and developer enrolment feasibility (Stage B release blocker per ADR-0034); devices without Google services; update-server hosting; gift-card sale inside the app under store policy (unresearched); push token legal view.
