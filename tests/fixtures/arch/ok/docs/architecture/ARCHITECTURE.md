# Architecture

## Modules (names are final; tags show first stage)
| Module | Owns | Publishes events | Stage |
|---|---|---|---|
| inventory | stock | stock.changed | 0 |
| orders | orders | order.approved | 0 |

## Seams

