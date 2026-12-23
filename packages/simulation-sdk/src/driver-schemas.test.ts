import assert from "node:assert/strict"
import test from "node:test"
import { type } from "arktype"
import { z } from "zod"
import {
  createSimulationDriverProtocol,
  type SimulationDriverProtocol,
} from "./driver.ts"

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false
function assertType<T extends true>(_value?: T): void {}

const participants = [{ id: "player-1", role: "player" }]

function start(id: string, configuration: unknown) {
  return {
    id,
    method: "start",
    params: { sessionId: "session-1", seed: 7, participants, configuration },
  }
}

function dispatch(id: string, action: unknown) {
  return {
    id,
    method: "dispatch",
    params: { participantId: "player-1", action },
  }
}

const zodSchemas = {
  actionSchema: z.object({
    choice: z.enum(["accept", "decline"]),
    reason: z.string().trim().min(1).optional(),
  }),
  configurationSchema: z.object({ rounds: z.number().int().positive() }),
}

const arktypeSchemas = {
  actionSchema: type({
    choice: "'accept' | 'decline'",
    "reason?": "string > 0",
  }),
  configurationSchema: type({ rounds: "number.integer > 0" }),
}

function typedProtocol(
  schemas: typeof zodSchemas | typeof arktypeSchemas,
  dispatched: unknown[]
): SimulationDriverProtocol {
  return createSimulationDriverProtocol(
    {
      start: ({ configuration }) => ({ rounds: configuration.rounds, turn: 0 }),
      dispatch: ({ runtime, action }) => {
        dispatched.push(action)
        runtime.turn += 1
        return { status: "committed", revision: runtime.turn }
      },
      observe: ({ runtime }) => ({
        legalActions: ["accept", "decline"],
        ...runtime,
      }),
      status: ({ runtime }) => ({
        state: "action_required",
        revision: runtime.turn,
        readyParticipantIds: ["player-1"],
      }),
      snapshot: ({ runtime }) => runtime,
      stop: () => undefined,
    },
    schemas
  )
}

for (const [library, schemas] of [
  ["zod", zodSchemas],
  ["arktype", arktypeSchemas],
] as const) {
  test(`${library} schemas validate configuration and actions in the driver`, async () => {
    const dispatched: unknown[] = []
    const protocol = typedProtocol(schemas, dispatched)

    const invalidStart = await protocol.handle(start("1", { rounds: 0 }))
    assert.equal(invalidStart.ok, false)
    assert.equal(!invalidStart.ok && invalidStart.error.code, "invalid_request")
    assert.match(
      !invalidStart.ok ? invalidStart.error.message : "",
      /^The simulation configuration is invalid: rounds: /u
    )

    assert.deepEqual(await protocol.handle(start("2", { rounds: 3 })), {
      id: "2",
      ok: true,
      result: { started: true },
    })

    assert.deepEqual(
      await protocol.handle(
        dispatch("3", { choice: "accept", reason: "Good." })
      ),
      { id: "3", ok: true, result: { status: "committed", revision: 1 } }
    )

    const rejected = await protocol.handle(dispatch("4", { choice: "fold" }))
    assert.equal(rejected.ok, true)
    const result = rejected.ok
      ? (rejected.result as {
          status: string
          revision: number
          message: string
        })
      : null
    assert.equal(result?.status, "rejected")
    assert.equal(result?.revision, 1)
    assert.match(result?.message ?? "", /^The action is invalid: choice: /u)

    assert.deepEqual(dispatched, [{ choice: "accept", reason: "Good." }])
  })
}

test("the driver passes a schema's parsed output to its handlers", async () => {
  const dispatched: unknown[] = []
  const protocol = typedProtocol(zodSchemas, dispatched)
  await protocol.handle(start("1", { rounds: 1 }))
  await protocol.handle(
    dispatch("2", { choice: "decline", reason: "  Late.  " })
  )
  assert.deepEqual(dispatched, [{ choice: "decline", reason: "Late." }])
})

test("handler types are inferred from the schemas", () => {
  for (const schemas of [zodSchemas, arktypeSchemas] as const) {
    createSimulationDriverProtocol(
      {
        start: ({ configuration }) => {
          assertType<Equal<typeof configuration, { rounds: number }>>()
          return { turn: 0 }
        },
        dispatch: ({ action }) => {
          assertType<
            Equal<
              typeof action,
              { choice: "accept" | "decline"; reason?: string }
            >
          >()
          return null
        },
        observe: () => null,
        status: ({ runtime }) => ({
          state: "waiting",
          revision: runtime.turn,
          readyParticipantIds: [],
        }),
        snapshot: () => null,
        stop: () => undefined,
      },
      schemas
    )
  }
})

test("without schemas, actions and configuration pass through unchanged", async () => {
  const seen: unknown[] = []
  const protocol = createSimulationDriverProtocol({
    start: ({ configuration }) => {
      seen.push(configuration)
      return { revision: 0 }
    },
    dispatch: ({ action }) => {
      seen.push(action)
      return { status: "committed", revision: 1 }
    },
    observe: () => null,
    status: () => ({ state: "waiting", revision: 0, readyParticipantIds: [] }),
    snapshot: () => null,
    stop: () => undefined,
  })
  await protocol.handle(start("1", { anything: true }))
  await protocol.handle(dispatch("2", "raw"))
  assert.deepEqual(seen, [{ anything: true }, "raw"])
})
