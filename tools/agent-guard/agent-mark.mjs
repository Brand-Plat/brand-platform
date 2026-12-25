// The mark on every agent a script launches (FD-001 item 9). A marked agent starts no factory run and answers no
// founder gate: the guard (hook.mjs) and the runtime (tools/factory/run.mjs) both refuse it. A launcher that forgets
// the mark would grant the permission, so tests/agent-guard/guard.test.mjs checks every launch under tools/.
export const AGENT_MARK = "FACTORY_AGENT";

/** The environment for an agent a script launches. */
export const launchedEnv = (base) => ({ ...base, [AGENT_MARK]: "1" });

/** True in an agent a script launched; an empty mark still counts. */
export const isLaunched = (env) => env[AGENT_MARK] !== undefined;
