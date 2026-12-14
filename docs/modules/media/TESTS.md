# Media — tests that must pass

Written before implementation. Categories follow ../../testing/TESTING_GUIDE.md.

| Type | What |
|---|---|
| property | Derived image pipeline is idempotent; keys never contain personal data |
| integration | Upload to a real S3-compatible store (local container) and read back the derived sizes |
| failure | Kill the worker mid-derivation; the job resumes without duplicate rows |
| unit | Magic-byte detection table; EXIF stripping |

## Per-requirement tests
Every requirement ID in SPEC.md has at least one test named `MED-NNN` in its title so the traceability check can find it.

| Requirement | Type | Test title |
|---|---|---|
| MED-001 | security | `MED-001: executable disguised with .jpg extension is rejected by magic bytes` |
| MED-002 | unit | `MED-002: image below IMAGE_MIN_SHORT_SIDE_PX returns MEDIA_RESOLUTION_TOO_LOW` |
| MED-003 | unit | `MED-003: edited asset without originalAssetId fails approval with MEDIA_PROVENANCE_REQUIRED` |
| MED-004 | integration | `MED-004: derived public images strip EXIF GPS and identifying metadata` |
| MED-005 | replay | `MED-005: derived image generation job is idempotent by (assetId, size, format)` |
| MED-006 | integration | `MED-006: media.ready emits once only after all IMAGE_REQUIRED_SHOTS are approved` |
| MED-007 | unit | `MED-007: uploader cannot self-approve AI-edited asset` |
| MED-008 | integration | `MED-008: duplicate sha256 upload links to existing approved asset` |
| MED-009 | integration | `MED-009: replacing image creates new content-hashed URL while keeping old URL valid` |

## Invariants (property or database level)
- Original uploads are never overwritten; edits are new assets pointing at originalAssetId
- A media asset served publicly has an approvedAt timestamp
- Object keys contain no personal data and no customer ids
