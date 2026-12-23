import assert from "node:assert/strict"
import test from "node:test"
import {
  createSim,
  defineEvals,
  fixedModel,
  candidateModel,
  modelSlot,
  resolveSimulation,
} from "./index.ts"
import * as simulation from "./index.ts"

const grade = () => ({ participantScores: { player1: 1 }, passed: true })

test("createSim preserves typed model roles and ordered stages", async () => {
  const simulation = createSim({
    name: "pokemon-showdown",
    version: "1.0.0",
    build: { script: "build:simulation" },
    driver: "./dist/pokemon-driver.js",
    models: {
      player1: candidateModel({ systemPrompt: "Win the battle." }),
      player2: fixedModel({ model: "openai/gpt-5" }),
    },
    evals: defineEvals([
      {
        id: "complete-battle",
        task: "Complete one Pokémon battle.",
        participants: ["player1", "player2"],
        grade,
      },
    ]),
    onModelFailure: (event) =>
      resolveSimulation({
        winner: event.participantId === "player1" ? "player2" : "player1",
        losers: event.participantId,
        forfeited: event.participantId,
        reason: `${event.participantId} forfeited.`,
        runEval: "complete-battle",
      }),
  })

  assert.deepEqual(simulation.driver, {
    kind: "child_process",
    entrypoint: "./dist/pokemon-driver.js",
    protocolVersion: 1,
  })
  assert.deepEqual(Object.keys(simulation.models), ["player1", "player2"])
  assert.equal(simulation.evals.stages[0]?.id, "complete-battle")
  const disposition = await simulation.onModelFailure?.({
    sessionId: "11111111-1111-4111-8111-111111111111",
    evalId: "complete-battle",
    participantId: "player2",
    activationId: "activation-1",
    simulatorRevision: 4,
    attempt: 1,
    retryable: false,
    code: "provider_error",
    message: "Provider unavailable.",
  })
  assert.equal(disposition?.action, "resolve_simulation")
})

test("defineEvals rejects duplicate stage IDs", () => {
  assert.throws(
    () =>
      defineEvals([
        { id: "battle", task: "First battle.", grade },
        { id: "battle", task: "Second battle.", grade },
      ]),
    /duplicated/u
  )
})

test("createSim rejects stages referencing unknown model roles", () => {
  assert.throws(
    () =>
      createSim({
        name: "pokemon-showdown",
        version: "1.0.0",
        build: { script: "build:simulation" },
        driver: "dist/driver.js",
        models: { player1: candidateModel() },
        evals: defineEvals([
          {
            id: "battle",
            task: "Battle.",
            participants: ["opponent"],
            grade,
          },
        ]),
      } as never),
    /unknown model role opponent/u
  )
})

test("createSim compiles a string driver to the child-process declaration", () => {
  const simulation = createSim({
    name: "pokemon-showdown",
    version: "1.0.0",
    build: { script: "build:simulation" },
    driver: "dist/driver.js",
    models: { player1: candidateModel() },
    evals: defineEvals([{ id: "battle", task: "Complete a battle.", grade }]),
  })

  assert.equal(
    JSON.stringify(simulation.driver),
    '{"kind":"child_process","entrypoint":"dist/driver.js","protocolVersion":1}'
  )
  assert.deepEqual(Object.keys(simulation), [
    "name",
    "version",
    "build",
    "driver",
    "models",
    "evals",
  ])
})

test("createSim rejects driver paths that are not built JavaScript in the repository", () => {
  const project = (driver: unknown) =>
    createSim({
      name: "pokemon-showdown",
      version: "1.0.0",
      build: { script: "build:simulation" },
      driver,
      models: { player1: candidateModel() },
      evals: defineEvals([{ id: "battle", task: "Battle.", grade }]),
    } as never)

  assert.throws(() => project("../driver.js"), /within the repository/u)
  assert.throws(() => project("/abs/driver.js"), /within the repository/u)
  assert.throws(
    () => project("dist\\..\\..\\driver.js"),
    /within the repository/u
  )
  assert.throws(() => project("src/driver.ts"), /built JavaScript/u)
  assert.throws(() => project("   "), /driver entrypoint is required/u)
  assert.throws(() => project(""), /Simulation definition is invalid/u)
  assert.throws(
    () =>
      project({
        kind: "child_process",
        entrypoint: "dist/driver.js",
        protocolVersion: 1,
      }),
    /Simulation definition is invalid/u
  )
})

test("the SDK exports only the createSim project API", () => {
  for (const removed of [
    "defineSim",
    "defineSimulation",
    "defineBrowserSurface",
    "simulationDriver",
    "modelParticipant",
    "simulationToolContext",
    "parseSimulationToolContext",
    "SimulationToolContextSchema",
    "typeboxSchema",
    "committedAction",
    "rejectedAction",
    "tool",
    "jsonSchema",
    "Type",
  ]) {
    assert.equal(removed in simulation, false, `${removed} is still exported`)
  }
  for (const kept of [
    "createSim",
    "defineEvals",
    "candidateModel",
    "fixedModel",
    "modelSlot",
    "scriptedParticipant",
    "artifact",
    "artifactView",
    "runEval",
    "resolveSimulation",
  ]) {
    assert.notEqual(
      simulation[kept as keyof typeof simulation],
      undefined,
      `${kept} is missing`
    )
  }
})

test("modelSlot requires its default to be allowed", () => {
  assert.throws(() =>
    modelSlot({
      allowedModels: ["openai/gpt-5"],
      defaultModel: "anthropic/claude",
    })
  )
})

test("createSim validates declarations supplied without typed helpers", () => {
  assert.throws(
    () =>
      createSim({
        name: "pokemon-showdown",
        version: "1.0.0",
        build: { script: "build:simulation" },
        driver: "dist/driver.js",
        models: { player1: { kind: "fixed_model", model: "" } },
        evals: defineEvals([
          { id: "battle", task: "Complete a battle.", grade },
        ]),
      }),
    /Simulation definition is invalid/u
  )
})
