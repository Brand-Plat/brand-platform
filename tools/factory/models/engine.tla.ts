// A model of the factory's state machine (tools/factory/runtime/engine.mjs), checked with TLA-ts
// (factory/DECISIONS.md FD-004). The edges are factory/factory.yaml's, and tests/factory/models.test.mjs fails when
// they drift. The model keeps only what decides where a run goes: the stage, the returns counted against loopLimit,
// whether the last deterministic failure would repeat, and whether the head commit is the one the checks passed. It ends
// where the run stops: one the founder lets go on counts its returns from zero again (FD-001 item 5).

type Stage = "plan" | "plan-review" | "implement" | "verify" | "publish" | "audit-tests" | "review" | "e2e" | "merge" | "handoff" | "end";
type Outcome = "pass" | "fail" | "revise";
type Status = "running" | "end" | "stopped" | "waiting";

const LOOP_LIMIT = 3;
const DETERMINISTIC: Stage[] = ["verify", "publish", "merge", "handoff"];
// every stage after implement checks the head commit, in the order a passing task meets them (FD-005); implement
// makes a new one
const CHECKS: Stage[] = ["verify", "audit-tests", "e2e", "review", "publish"];

const EDGES: Record<string, Partial<Record<Outcome, Stage>>> = {
  plan: { revise: "plan", pass: "plan-review" },
  "plan-review": { revise: "plan", fail: "plan", pass: "implement" },
  implement: { pass: "verify", fail: "implement" },
  verify: { fail: "implement", pass: "audit-tests" },
  "audit-tests": { fail: "implement", pass: "e2e" },
  e2e: { fail: "implement", pass: "review" },
  review: { fail: "implement", pass: "publish" },
  publish: { fail: "implement", pass: "merge" },
  merge: { revise: "implement", fail: "implement", pass: "handoff" },
  handoff: { pass: "end" },
};

let stage: Stage = "plan";
let status: Status = "running";
let returns: 0 | 1 | 2 | 3 | 4 = 0;
let lastDeterministicFail: Stage | null = null;
let planSentBack = false;
let checkedHead: 0 | 1 | 2 | 3 | 4 | 5 = 0;
type Commit = 0 | 1 | 2 | 3 | 4 | 5;
let commit: Commit = 0;
let checksOn: Commit = 0;
let merged = false;
let mergedChecked = false;

/**
 * One stage finishes with `outcome`; a revision the founder asks for is left out, because it takes no return and each
 * one needs a new answer from the founder (FD-018 item 3). `same`
 * says a deterministic failure matches the previous one.
 */
export const step = (outcome: Outcome, same: boolean) => {
  if (status !== "running" || stage === "end") return;
  const to = EDGES[stage]?.[outcome];
  if (to === undefined) return;
  if (outcome === "pass") {
    if (stage === "implement") {
      if (commit === 5) return;
      commit = (commit + 1) as Commit;
      checkedHead = 0;
    }
    if (stage === "verify" && checkedHead === 0) checksOn = commit;
    if (CHECKS.includes(stage) && checkedHead === CHECKS.indexOf(stage)) checkedHead = (checkedHead + 1) as 0 | 1 | 2 | 3 | 4 | 5;
    if (stage === "merge") {
      merged = true;
      mergedChecked = checkedHead === 5 && checksOn === commit;
    }
  } else if (stage === "plan-review") {
    // the planner gets one round since the founder last spoke, and it takes no return; then the founder decides (FD-024)
    if (planSentBack) return;
    planSentBack = true;
  } else {
    const deterministic = DETERMINISTIC.includes(stage);
    if (deterministic && same && lastDeterministicFail === stage) {
      status = "stopped";
      return;
    }
    if (!deterministic && same) return;
    lastDeterministicFail = deterministic ? stage : null;
    if (returns === 4) return;
    returns = (returns + 1) as 0 | 1 | 2 | 3 | 4;
    if (returns > LOOP_LIMIT) {
      status = "stopped";
      return;
    }
  }
  stage = to;
  if (stage === "end") status = "end";
};

/** A provider outage, a founder gate or a stop request pauses the run where it is. */
export const pause = () => {
  if (status !== "running") return;
  status = "waiting";
};

/** `pnpm factory run` resumes a waiting run at the same stage, with its returns. */
export const resume = () => {
  if (status !== "waiting") return;
  status = "running";
};

export const returnsWithinLimit = () => returns <= LOOP_LIMIT + 1 && (status !== "running" || returns <= LOOP_LIMIT);
export const mergesOnlyACheckedHead = () => !merged || mergedChecked;
export const endsOnlyAfterMerge = () => status !== "end" || merged;

/** @fair */
export const fairStep = () => step("pass", false);

/** @eventually */
export const leavesRunning = () => status !== "running";
