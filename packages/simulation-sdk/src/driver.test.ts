import assert from "node:assert/strict"
import test from "node:test"
import { artifact } from "./artifact.ts"
import { createSimulationDriverProtocol } from "./driver.ts"

interface Runtime {
  actions: string[]
}

function request(
  id: string,
  method:
    | "start"
    | "dispatch"
    | "observe"
    | "status"
    | "snapshot"
    | "artifacts"
    | "stop",
  params: Record<string, unknown>
) {
  return { id, method, params }
}

test("driver protocol owns one runtime across the complete lifecycle", async () => {
  let stoppedActions: string[] | undefined
  const protocol = createSimulationDriverProtocol<Runtime>({
    start: () => ({ actions: [] }),
    dispatch: ({ runtime, participantId, action }) => {
      runtime.actions.push(`${participantId}:${String(action)}`)
      return { revision: runtime.actions.length }
    },
    observe: ({ runtime, participantId }) => ({
      participantId,
      actions: [...runtime.actions],
    }),
    status: ({ runtime }) => ({
      state: "action_required",
      revision: runtime.actions.length,
      readyParticipantIds: ["participant-1"],
    }),
    snapshot: ({ runtime }) => ({ actions: [...runtime.actions] }),
    artifacts: ({ runtime }) => [
      artifact(
        {
          source: { text: runtime.actions.join("\n") },
          mediaType: "text/plain",
          purpose: "simulation_replay",
        },
        { name: "Action contract stream" }
      ),
    ],
    stop: ({ runtime }) => {
      stoppedActions = [...runtime.actions]
    },
  })

  assert.deepEqual(
    await protocol.handle(
      request("1", "start", {
        sessionId: "run-1",
        seed: 42,
        participants: [
          { id: "participant-1", role: "player1" },
          { id: "participant-2", role: "player2" },
        ],
        configuration: {},
      })
    ),
    { id: "1", ok: true, result: { started: true } }
  )
  assert.deepEqual(
    await protocol.handle(
      request("2", "dispatch", {
        participantId: "participant-1",
        action: "move 1",
      })
    ),
    { id: "2", ok: true, result: { revision: 1 } }
  )
  assert.deepEqual(await protocol.handle(request("3", "snapshot", {})), {
    id: "3",
    ok: true,
    result: { actions: ["participant-1:move 1"] },
  })
  assert.deepEqual(await protocol.handle(request("4", "artifacts", {})), {
    id: "4",
    ok: true,
    result: [
      {
        kind: "custom_evidence",
        name: "Action contract stream",
        source: { text: "participant-1:move 1" },
        mediaType: "text/plain",
        purpose: "simulation_replay",
      },
    ],
  })
  assert.deepEqual(await protocol.handle(request("5", "stop", {})), {
    id: "5",
    ok: true,
    result: { stopped: true },
  })
  assert.deepEqual(stoppedActions, ["participant-1:move 1"])
})

test("driver protocol rejects calls before start and duplicate starts", async () => {
  const protocol = createSimulationDriverProtocol({
    start: () => ({}),
    dispatch: () => null,
    observe: () => null,
    status: () => ({
      state: "waiting",
      revision: 0,
      readyParticipantIds: [],
    }),
    snapshot: () => null,
    stop: () => undefined,
  })

  const beforeStart = await protocol.handle(request("1", "snapshot", {}))
  assert.equal(beforeStart.ok, false)
  if (!beforeStart.ok) assert.equal(beforeStart.error.code, "invalid_state")

  await protocol.handle(
    request("2", "start", {
      sessionId: "run-1",
      seed: 1,
      participants: [{ id: "participant-1", role: "player1" }],
      configuration: {},
    })
  )
  const duplicate = await protocol.handle(
    request("3", "start", {
      sessionId: "run-1",
      seed: 1,
      participants: [{ id: "participant-1", role: "player1" }],
      configuration: {},
    })
  )
  assert.equal(duplicate.ok, false)
  if (!duplicate.ok) assert.equal(duplicate.error.code, "invalid_state")
})

test("driver protocol converts hook failures into bounded errors", async () => {
  const protocol = createSimulationDriverProtocol({
    start: () => ({}),
    dispatch: () => {
      throw new Error("illegal choice")
    },
    observe: () => null,
    status: () => ({
      state: "waiting",
      revision: 0,
      readyParticipantIds: [],
    }),
    snapshot: () => null,
    stop: () => undefined,
  })
  await protocol.handle(
    request("1", "start", {
      sessionId: "run-1",
      seed: 1,
      participants: [{ id: "participant-1", role: "player1" }],
      configuration: {},
    })
  )

  assert.deepEqual(
    await protocol.handle(
      request("2", "dispatch", {
        participantId: "participant-1",
        action: "move 99",
      })
    ),
    {
      id: "2",
      ok: false,
      error: { code: "driver_failure", message: "illegal choice" },
    }
  )
})

test("driver protocol rejects malformed requests", async () => {
  const protocol = createSimulationDriverProtocol({
    start: () => ({}),
    dispatch: () => null,
    observe: () => null,
    status: () => ({
      state: "waiting",
      revision: 0,
      readyParticipantIds: [],
    }),
    snapshot: () => null,
    stop: () => undefined,
  })

  assert.deepEqual(await protocol.handle({ method: "start" }), {
    id: null,
    ok: false,
    error: { code: "invalid_request", message: "Driver request is invalid." },
  })
})
