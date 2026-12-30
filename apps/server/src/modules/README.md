# Server modules

A module is a folder here, named as in the Modules table of [ARCHITECTURE.md](../../../../docs/architecture/ARCHITECTURE.md). The example to copy from is `config`: its factory is [config/index.ts](config/index.ts) and its routes are in [config/http/health.ts](config/http/health.ts). The reasons are in [ADR-0054](../../../../docs/adr/0054-plain-fastify-5-with-an-explicit-composition-root-domain-code-framework-free.md).

## Folders

| Path in the module | Holds                                                                     | May import                                      |
| ------------------ | ------------------------------------------------------------------------- | ----------------------------------------------- |
| `index.ts`         | the factory and the facade's type; the only file other modules may import | everything in the module                        |
| `domain/`          | business rules as plain functions and types                               | no framework, database, network or file package |
| `infra/`           | database queries and provider adapters                                    | `domain/`                                       |
| `http/`            | route handlers                                                            | `domain/`, `infra/`                             |

Make a folder when it gets its first file. `pnpm test:arch` checks these rules.

## Factory

- `index.ts` exports one function, `create<Name>Module(deps)`. It returns `{ facade, routes?, jobs? }`, the `Module` type of [module.ts](../module.ts).
- `deps` lists what the module needs by name: `logger`, resources, and the facades of other modules. The module reads no environment variable and builds nothing it could be given.
- Only [composition-root.ts](../composition-root.ts) calls the factory. Add the call to `shippedParts`, after those of the modules whose facades it is given. A resource the module needs is opened there too, and closed there at stop.
- The facade is the only thing other modules call. It is `{}` until one needs it.

## Routes

- A route is `route(operation, handler)`: an operation of `packages/contracts` and the code that answers it. Path, method, statuses and the checks of query and body come from the operation, so write the contract first ([adding an API operation](../../../../docs/guides/adding-an-api-operation-or-error.md)).
- The handler gets `{ params, query, body }`. The query and the body have passed the contract; a path parameter is unchecked text.
- Sign-in, permissions and the `Idempotency-Key` are not checked yet, so the server refuses to start with a route that needs one. T0-034, T0-035 and T0-032 add those checks.
- An answer whose `stateCode` is a pending state of the error catalogue is sent with 202, any other with the operation's success status.
- To refuse, throw `ProblemError` with a code of the error catalogue; one with status 422 also takes the refused fields. Any other error is answered as a masked 500 and logged.

## Jobs

A job is `{ name, run(signal) }`. The worker process starts it once and aborts `signal` when it must stop. `run` then finishes or releases what it holds and returns within the shutdown time ([shutdown.ts](../shutdown.ts)). A job that throws is not started again. Each job logs one line when it ends, `worker.job.<name>.completed`.

## Tests

- Tests sit beside the file they test, as [config/http/health.test.ts](config/http/health.test.ts) does.
- Test rules in `domain/` directly. Test routes with `appWith` of [run-http.ts](../../test/run-http.ts), which gives an app without a listener and the log lines it wrote.
- A log line may hold only ids, numbers, times and the words of [telemetry-vocabulary.ts](../telemetry-vocabulary.ts). Add the names of new tables, queues and providers there.
