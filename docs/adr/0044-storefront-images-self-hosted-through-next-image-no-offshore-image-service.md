# ADR-0044: Storefront images are self-hosted through next/image; no offshore image service

Status: Proposed
Stage: 0
Date: 2026-12-06
Owner: Repository owner
Supersedes: None
Superseded by: None
RFC/Issue: T0-017

## Context
The legacy storefront served images and one video through Cloudinary (`next-cloudinary`, host `res.cloudinary.com`). ADR-0015 keeps everything onshore at launch and allows offshore services only for source hosting, CI, previews and design tools with synthetic data. `TECH_STACK.md` states that nothing offshore may receive personal data. A visitor's IP address reaches any host that serves an image, creator and story photos show real people, and whether transient offshore processing counts as a transfer under Proclamation 1321/2024 is still open with counsel (`COMPLIANCE_REGISTER.md` C-017 and C-020, Q-026). The dependency register listed `next-cloudinary` as "review" with a founder decision owed at T0-017. `MEDIA.md` already specifies onshore derivatives, immutable content-hash names and a CDN only after reachability tests.

## Decision
- The storefront serves images with `next/image` (optimiser backed by `sharp`) from the application's own origin. No runtime request goes to `res.cloudinary.com`.
- `next-cloudinary` is removed, together with its CSP and `remotePatterns` entry, its CSS import and the `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` setting.
- Editorial story and brand images live under `public/media/` (Git LFS) until the media module (`MED-001`, `MED-005`) takes over ingestion and derivatives. Product imagery continues to use its existing sources.
- Story video is not served yet. The one Cloudinary-hosted video frame was dropped from the Norda story. Video will be served from onshore object storage through a native `<video>` element when the media module covers it.
- An on-the-fly transform service such as imgproxy is not adopted now. Revisit it when the media worker needs transforms that `next/image` cannot do.

## Consequences
- Production no longer depends on an offshore image service, which closes the founder decision on `next-cloudinary`.
- Image delivery loses Cloudinary's automatic format and quality negotiation. `next/image` negotiates AVIF and WebP and resizes by `sizes`, which covers the storefront's use.
- The Norda story has three frames instead of four until a video file is supplied. Its product-card image for frame 2 reuses the frame image, because the original product-card image was not retrievable.
- `sharp` is a transitive dependency of `next`. The build host needs its native binary.

## Revisit trigger
When counsel answers Q-026, when CDN mode 2 passes reachability tests, or when the media module ships derivatives and video.
