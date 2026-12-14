# API contracts: Staff return management

Conventions, field types and the rules every route here obeys are in [README.md](README.md). This file is the only place these routes are defined; [../API_SURFACE.md](../API_SURFACE.md) lists them.

### `GET /returns`: listReturnCases

Stage [A] · module `returns` · auth: staff session, permission `returns.manage` · no idempotency key · success `200` · requirements RET-006

Staff queue of return cases.

**Query parameters**

| Field | Type | Required | Rules |
|---|---|---|---|
| `status` | enum(REQUESTED,APPROVED,RECEIVED,INSPECTED,REFUNDED,REJECTED) | no |  |
| `cursor` | string | no |  |
| `limit` | int | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `items` | array<object> | yes | `returnId`, `orderId`, `status`, `openedAt`, `dueAt` |
| `nextCursor` | string\|null | yes |  |

**Errors:** `VALIDATION_FAILED`

### `GET /returns/{returnId}`: getReturnCase

Stage [A] · module `returns` · auth: staff session, permission `returns.manage` · no idempotency key · success `200` · requirements RET-006

Case with lines, reasons, evidence assets and history.

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `returnId` | id | yes |  |
| `status` | string | yes |  |
| `lines` | array<object> | yes |  |
| `history` | array<object> | yes |  |

**Errors:** `RESOURCE_NOT_FOUND`

### `POST /returns/{returnId}/decisions`: decideReturnCase

Stage [A] · module `returns` · auth: staff session, permission `returns.manage` · `Idempotency-Key` required · success `200` · requirements RET-001, RET-004

Approve or reject. Rejection needs a reason; statutory rights are never removed (RET-001).

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `decision` | enum(APPROVE,REJECT) | yes |  |
| `reason` | string | no |  |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `returnId` | id | yes |  |
| `status` | string | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`, `VALIDATION_FAILED`, `RESOURCE_NOT_FOUND`

### `POST /returns/{returnId}/inspections`: inspectReturn

Stage [A] · module `returns` · auth: staff session, permission `returns.inspect` · `Idempotency-Key` required · success `200` · requirements RET-003

Record the grade per line (A as new, B minor imperfection, C needs cleaning, D damaged; BR-RET-006); the grade drives restock or write-off (INV-010). A line the customer did not send back is recorded with `received` false and no grade. Receipt scanning uses `POST /returns/{id}/receipts` (warehouse API); refunds use `POST /refunds`.

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `lines` | array<object> | yes | `lineId`, `received` (bool), `grade` (A, B, C, D; required when `received` is true, absent otherwise), `note` (optional) |

**Response body**

| Field | Type | Required | Rules |
|---|---|---|---|
| `returnId` | id | yes |  |
| `status` | enum(INSPECTED) | yes |  |

**Errors:** `STATE_INVALID_TRANSITION`
