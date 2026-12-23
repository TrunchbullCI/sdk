import assert from "node:assert/strict"
import test from "node:test"
import {
  installSimulationLifecycleEmitter,
  resolveSimulation,
  runEval,
} from "./lifecycle.ts"

test("runEval emits a next or named durable evaluation request", async () => {
  const events: unknown[] = []
  installSimulationLifecycleEmitter((event) => {
    events.push(event)
  })
  const next = await runEval()
  const named = await runEval("complete-battle")
  assert.equal(next.evalId, null)
  assert.equal(named.evalId, "complete-battle")
  assert.deepEqual(
    events.map((event) => (event as { evalId: string | null }).evalId),
    [null, "complete-battle"]
  )
})

test("resolveSimulation records a competitive model failure outcome", () => {
  assert.deepEqual(
    resolveSimulation({
      winner: "player1",
      losers: "player2",
      forfeited: "player2",
      reason: "Player 2 exhausted its model retries.",
      runEval: "complete-battle",
    }),
    {
      action: "resolve_simulation",
      winnerParticipantIds: ["player1"],
      loserParticipantIds: ["player2"],
      forfeitedParticipantIds: ["player2"],
      reason: "Player 2 exhausted its model retries.",
      runEval: "complete-battle",
    }
  )
})

test("resolveSimulation rejects contradictory outcomes", () => {
  assert.throws(
    () =>
      resolveSimulation({
        winner: "player1",
        losers: "player1",
        reason: "Invalid result.",
      }),
    /both win and lose/u
  )
})
