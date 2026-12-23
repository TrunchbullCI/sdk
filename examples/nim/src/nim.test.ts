import assert from "node:assert/strict"
import test from "node:test"
import { createSimulationDriverProtocol } from "@trunchbull/simulation/driver"
import simulation from "../simulation.config.ts"
import { handlers, schemas } from "./nim.ts"

async function startGame(configuration: unknown) {
  const events: unknown[] = []
  const protocol = createSimulationDriverProtocol(handlers, {
    ...schemas,
    onLifecycleEvent: (event) => {
      events.push(event)
    },
  })
  const request = async (method: string, params: unknown = {}) => {
    const response = await protocol.handle({ id: method, method, params })
    if (!response.ok) throw new Error(response.error.message)
    return response.result as Record<string, unknown>
  }
  await request("start", {
    sessionId: "test",
    seed: 1,
    participants: [
      { id: "first", role: "first" },
      { id: "second", role: "second" },
    ],
    configuration,
  })
  const take = (participantId: string, choice: string) =>
    request("dispatch", { participantId, action: { choice } })
  return { events, request, take }
}

test("taking the last stone ends the game, requests the eval and scores the winner", async () => {
  const { events, request, take } = await startGame({ stones: 4 })
  await take("first", "3")
  assert.equal((await request("snapshot")).ended, false)
  assert.equal(events.length, 0)

  await take("second", "1")
  assert.equal((await request("status")).state, "completed")
  assert.equal((events[0] as { evalId: string }).evalId, "last-stone")

  const grade = await simulation.evals.stages[0].grade({
    stageId: "last-stone",
    result: await request("snapshot"),
  })
  assert.deepEqual(grade, {
    participantScores: { first: 0, second: 1 },
    passed: true,
  })
})

test("invalid, illegal and out-of-turn actions are rejected without changing the game", async () => {
  const { request, take } = await startGame({ stones: 2 })
  assert.match(
    String((await take("first", "4")).message),
    /^The action is invalid/u
  )
  assert.equal((await take("first", "3")).message, "Too few stones left.")
  assert.equal((await take("second", "1")).message, "Not your turn.")
  assert.equal((await request("snapshot")).stones, 2)
})

test("the pile defaults to 21 stones and invalid configuration fails start", async () => {
  const { request } = await startGame({})
  assert.equal((await request("snapshot")).stones, 21)
  await assert.rejects(startGame({ stones: 0 }), /configuration is invalid/u)
})
