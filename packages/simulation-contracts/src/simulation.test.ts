import assert from "node:assert/strict"
import test from "node:test"
import {
  parseCreateSimulationSessionInput,
  parseModelFailureDisposition,
  parseSimulatorStatus,
} from "./simulation.ts"

test("simulator status rejects duplicate ready participants", () => {
  assert.throws(() =>
    parseSimulatorStatus({
      state: "action_required",
      revision: 3,
      readyParticipants: ["p1", "p1"],
    })
  )
})

test("session input rejects duplicate participant identities", () => {
  const input = sessionInput()
  input.participants[1] = { ...input.participants[1]!, id: "alice" }
  assert.throws(
    () => parseCreateSimulationSessionInput(input),
    /participant IDs must be unique/
  )
})

test("participant activation cannot outlive its simulation session", () => {
  const input = sessionInput()
  input.limits.deadlineAt = "2030-01-02T00:00:00.000Z"
  assert.throws(
    () => parseCreateSimulationSessionInput(input),
    /cannot exceed the session deadline/
  )
})

test("session input rejects caller-supplied browser configuration", () => {
  const input = sessionInput()
  assert.throws(() =>
    parseCreateSimulationSessionInput({
      ...input,
      browser: {
        startPath: "/orders",
        viewport: { width: 1_440, height: 900 },
        timeoutMs: 900_000,
      },
    })
  )
})

test("model failure dispositions reject contradictory competitive outcomes", () => {
  assert.throws(
    () =>
      parseModelFailureDisposition({
        action: "resolve_simulation",
        winnerParticipantIds: ["player1"],
        loserParticipantIds: ["player1"],
        forfeitedParticipantIds: [],
        reason: "Invalid outcome.",
        runEval: "next",
      }),
    /both win and lose/u
  )
})

function sessionInput() {
  return {
    sessionId: "11111111-1111-4111-8111-111111111111",
    deploymentId: "22222222-2222-4222-8222-222222222222",
    scope: {
      userId: "user-1",
      simulationId: "pokemon-showdown",
      releaseId: null,
      simulationVersion: "1.0.0",
      runId: "run-1",
      trialId: "trial-1",
      attemptId: "attempt-1",
      name: "Pokemon Showdown",
      objective: "Win the battle.",
      topology: "competitive",
    },
    participants: [participant("alice"), participant("bob")],
    configurationReference: {
      key: "simulation-agent/v1/config.json",
      sha256: "a".repeat(64),
      sizeBytes: 2,
      contentType: "application/json" as const,
    },
    simulator: {
      origin: "https://simulation.example.test",
      invocationTokenCiphertext: "encrypted-token",
      mcpPath: "/mcp",
      actionTools: ["choose"],
    },
    seed: [1, 2, 3, 4],
    limits: {
      maxSteps: 4,
      maxOutputTokens: 1_000,
      maxToolCalls: 8,
      deadlineAt: "2030-01-01T00:00:00.000Z",
    },
    deadlineAt: "2030-01-01T00:00:00.000Z",
  }
}

function participant(id: string) {
  return {
    id,
    modelKey: `${id}-model`,
    gatewayModelId: "openai/gpt-5-mini",
    costPer1kInput: 0.001,
    costPer1kOutput: 0.002,
    role: "player",
    instructions: null,
  }
}
