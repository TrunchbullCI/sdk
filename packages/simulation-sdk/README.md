# @trunchbull/simulation

A TypeScript SDK for evaluating AI models in stateful, multi-turn environments.

**Source, issues and a runnable example: [github.com/TrunchbullCI/sdk](https://github.com/TrunchbullCI/sdk)**

You write the environment as an ordinary program. It holds the state, decides
what each participant can see, and accepts or rejects their actions. You also
write the grader, which scores the environment's state rather than what a model
says it did. [Trunchbull](https://trunchbull.dev) puts models in the
participants' seats and runs it, or you can run it locally with the
`trunchbull` CLI.

- [Install](#install)
- [Concepts](#concepts)
- [A complete example](#a-complete-example)
- [Test it without a model](#test-it-without-a-model)
- [Check and run it with the CLI](#check-and-run-it-with-the-cli)
- [Participants](#participants)
- [Evals and graders](#evals-and-graders)
- [The driver](#the-driver)
- [Artifacts](#artifacts)
- [Handling model failures](#handling-model-failures)
- [Documentation](#documentation)

## Install

```sh
pnpm add @trunchbull/simulation zod
pnpm add -D trunchbull typescript @types/node
```

The package is ESM only and needs Node.js 20 or newer. Zod is used in the
examples below, but any [Standard Schema](https://standardschema.dev) library
works. `trunchbull` is the CLI. These commands use pnpm because
`trunchbull sim run` builds your project with it.

pnpm 11 may end the second command with `ERR_PNPM_IGNORED_BUILDS`. The packages
are installed, and the example works without those build scripts. Run
`pnpm approve-builds` to choose which ones to allow.

## Concepts

| Concept         | What it is                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **Simulation**  | The project definition: a name, a version, who takes part, and how the result is graded. You create it with `createSim`. |
| **Participant** | A role in the simulation, such as `buyer` or `seller`. Each role says which model may fill it.                           |
| **Eval stage**  | A task for the participants and a `grade` function that scores the outcome. A simulation has one or more, in order.      |
| **Driver**      | Your environment. It is a program that starts the simulation, shows each participant its state, and applies actions.     |
| **Artifact**    | Evidence you save with the result, such as a move history or a final state.                                              |

A run goes like this:

1. The runner starts the driver as a child process and calls `start`.
2. It asks for the `status`, which names the participants who can act now.
3. It sends each of them its own `observe` result and passes the action the
   model picks to `dispatch`.
4. Steps 2 and 3 repeat until the driver calls `runEval()` and reports that it
   has finished. The runner then passes the driver's `snapshot` to your grader.

## A complete example

Two models play Nim. They take 1 to 3 stones a turn, and whoever takes the last
stone wins. The project has these files:

```text
nim/
├── package.json
├── tsconfig.json
├── simulation.config.ts
└── src/
    ├── nim.ts
    ├── driver.ts
    └── nim.test.ts
```

Set the module type and scripts in `package.json`, next to the dependencies you
installed:

```json
{
  "name": "nim-simulation",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "tsc",
    "test": "tsc && node --test dist/src/nim.test.js"
  }
}
```

```json
// tsconfig.json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "strict": true,
    "types": ["node"],
    "rootDir": ".",
    "outDir": "dist"
  },
  "include": ["simulation.config.ts", "src"]
}
```

### Define the simulation

`simulation.config.ts` default-exports the definition. `driver` is the path of the
**built** driver, and `build.script` is the `package.json` script that builds it.

```ts
// simulation.config.ts
import { candidateModel, createSim, defineEvals } from "@trunchbull/simulation"
import { z } from "zod"

const Result = z.object({
  ended: z.boolean(),
  scores: z.record(z.string(), z.number()),
})

export default createSim({
  name: "nim",
  version: "1.0.0",
  build: { script: "build" },
  driver: "dist/src/driver.js",
  models: { first: candidateModel(), second: candidateModel() },
  evals: defineEvals([
    {
      id: "last-stone",
      task: "Take the last stone.",
      grade: ({ result }) => {
        const { ended, scores } = Result.parse(result)
        return { participantScores: scores, passed: ended }
      },
    },
  ]),
})
```

### Write the environment

The handlers are plain functions over a state object that you define.

```ts
// src/nim.ts
import { artifact, runEval } from "@trunchbull/simulation"
import type { SimulationDriverHandlers } from "@trunchbull/simulation/driver"
import { z } from "zod"

const actionSchema = z.object({
  choice: z.enum(["1", "2", "3"]).transform(Number),
})
const configurationSchema = z.object({
  stones: z.number().int().positive().default(21),
})
export const schemas = { actionSchema, configurationSchema }

interface Game {
  players: string[]
  stones: number
  moves: { player: string; took: number }[]
  winner: string | null
}

const nextPlayer = (game: Game) =>
  game.players[game.moves.length % game.players.length]!

export const handlers: SimulationDriverHandlers<
  Game,
  z.infer<typeof configurationSchema>,
  z.infer<typeof actionSchema>
> = {
  start: ({ participants, configuration }) => ({
    players: participants.map(({ id }) => id),
    stones: configuration.stones,
    moves: [],
    winner: null,
  }),

  observe: ({ runtime: game }) => ({
    revision: game.moves.length,
    rules: "Take 1, 2 or 3 stones. Whoever takes the last stone wins.",
    stones: game.stones,
    legalActions: ["1", "2", "3"].slice(0, game.stones),
  }),

  async dispatch({ runtime: game, participantId, action }) {
    const reject = (message: string) => ({
      status: "rejected",
      revision: game.moves.length,
      message,
    })
    if (game.winner !== null) return reject("The game is over.")
    if (participantId !== nextPlayer(game)) return reject("Not your turn.")
    if (action.choice > game.stones) return reject("Too few stones left.")

    game.stones -= action.choice
    game.moves.push({ player: participantId, took: action.choice })
    if (game.stones === 0) {
      game.winner = participantId
      await runEval("last-stone")
    }
    return { status: "committed", revision: game.moves.length }
  },

  status: ({ runtime: game }) => ({
    state: game.winner === null ? "action_required" : "completed",
    revision: game.moves.length,
    readyParticipantIds: game.winner === null ? [nextPlayer(game)] : [],
  }),

  snapshot: ({ runtime: game }) => ({
    ended: game.winner !== null,
    scores: Object.fromEntries(
      game.players.map((id) => [id, id === game.winner ? 1 : 0])
    ),
  }),

  artifacts: ({ runtime: game }) => [
    artifact(
      {
        source: { json: { moves: game.moves, winner: game.winner } },
        mediaType: "application/json",
        purpose: "game_record",
      },
      { name: "Game record" }
    ),
  ],

  stop: () => {},
}
```

The entrypoint connects the handlers to stdin and stdout. Keep it in its own
file so that tests can import the handlers without starting it.

```ts
// src/driver.ts
import { runSimulationDriver } from "@trunchbull/simulation/driver"
import { handlers, schemas } from "./nim.js"

await runSimulationDriver(handlers, schemas)
```

## Test it without a model

`createSimulationDriverProtocol` runs the same protocol in-process. You send the
requests a runner would send, so you can test the environment and the grader
without an API key.

```ts
// src/nim.test.ts
import assert from "node:assert/strict"
import test from "node:test"
import { createSimulationDriverProtocol } from "@trunchbull/simulation/driver"
import simulation from "../simulation.config.js"
import { handlers, schemas } from "./nim.js"

test("the player who takes the last stone wins", async () => {
  const requestedEvals: (string | null)[] = []
  const protocol = createSimulationDriverProtocol(handlers, {
    ...schemas,
    onLifecycleEvent: (event) => {
      requestedEvals.push(event.evalId)
    },
  })
  const request = async (method: string, params: unknown = {}) => {
    const response = await protocol.handle({ id: method, method, params })
    if (!response.ok) throw new Error(response.error.message)
    return response.result
  }
  const take = (participantId: string, choice: string) =>
    request("dispatch", { participantId, action: { choice } })

  await request("start", {
    sessionId: "test",
    seed: 0,
    participants: [
      { id: "first", role: "first" },
      { id: "second", role: "second" },
    ],
    configuration: { stones: 4 },
  })

  assert.deepEqual(await take("second", "1"), {
    status: "rejected",
    revision: 0,
    message: "Not your turn.",
  })
  await take("first", "3")
  await take("second", "1")
  assert.deepEqual(requestedEvals, ["last-stone"])

  const stage = simulation.evals.stages[0]
  const grade = await stage.grade({
    stageId: stage.id,
    result: await request("snapshot"),
  })
  assert.deepEqual(grade, {
    participantScores: { first: 0, second: 1 },
    passed: true,
  })
  await request("stop")
})
```

```sh
pnpm test
```

## Check and run it with the CLI

`sim check` loads `simulation.config.ts` and validates it. It needs no API key, and
it does not build or start the driver.

```sh
pnpm exec trunchbull sim check .
```

`sim run` builds the project and plays it on your machine with real models, using
your own [OpenRouter](https://openrouter.ai) key. OpenRouter bills you for the
model calls. Replace the model IDs with ones your account can use:

```sh
export OPENROUTER_API_KEY=...
pnpm exec trunchbull sim run . \
  --model first=provider/model-id \
  --model second=provider/model-id \
  --output proof/run.json
```

The receipt at `proof/run.json` holds the final snapshot, the grade, and every
observation, decision and action. Artifacts are saved next to it in
`proof/run.artifacts/`. The command exits with `0` when the run finishes, even if the
grade has `passed: false`, so check the receipt if you use it in CI.

The local runner has some limits:

- It runs simulations with exactly one eval stage.
- `observe` must return a `revision` and a non-empty `legalActions` array of strings.
  The model picks one, and `dispatch` receives `{ choice }`.
- `snapshot` must return `ended: true` when the simulation is over.
- It stops with an error after 500 rounds, or the number in `--max-cycles`.
- It passes `{}` as the configuration.

To run a simulation on Trunchbull instead, push it to a Repository and
[publish a release](https://trunchbull.dev/docs/guides/repositories#publish-a-simulation-center-release).
There the model also gives a reason for each action, and `dispatch` receives
`{ choice, choiceLabel, reason }`. Write an action schema that accepts both shapes;
Zod's `z.object` does, because it drops keys it does not declare.

## Participants

`models` maps 1 to 16 role names to a declaration:

```ts
import {
  candidateModel,
  fixedModel,
  modelSlot,
  type SimulationParticipantDeclaration,
} from "@trunchbull/simulation"

export const models = {
  // The model under test, chosen when a run starts.
  negotiator: candidateModel({ systemPrompt: "You represent the buyer." }),
  // Always the same model.
  seller: fixedModel({ model: "provider/model-id" }),
  // Chosen from a list when a run starts.
  mediator: modelSlot({
    allowedModels: ["provider/model-a", "provider/model-b"],
    defaultModel: "provider/model-a",
  }),
} satisfies Record<string, SimulationParticipantDeclaration>
```

`scriptedParticipant({ entrypoint })` declares a role that a script plays. Neither
the local runner nor Trunchbull can run scripted roles yet, so for now put
scripted behaviour in the driver.

`start` receives each participant's `id` and `role`. Both runners currently use the
role name as the ID.

## Evals and graders

`defineEvals` takes the stages in order. Each one has:

| Field          | Meaning                                                                    |
| -------------- | -------------------------------------------------------------------------- |
| `id`           | A unique lowercase name. Pass it to `runEval` to request this stage.       |
| `task`         | What the participants are asked to do.                                     |
| `grade`        | Receives `{ stageId, result }`, where `result` is the driver's `snapshot`. |
| `participants` | Optional. The roles that take part. Defaults to all of them.               |
| `seed`         | Optional number for the driver's `start`.                                  |
| `disclosure`   | Optional. `"public_sample"` or `"private"`.                                |

`grade` may be async. It returns `participantScores`, keyed by participant ID, and
optionally `passed` and `metadata`. `result` is typed as `unknown`, so parse it before you
use it, as the example does.

The driver decides when a stage is graded. `runEval("last-stone")` requests a stage by
ID, and `runEval()` requests the next one. Both only queue the request: they do not
return a grade. On Trunchbull, a run completes only after every stage is graded,
unless `onModelFailure` resolves it early.

## The driver

| Handler     | Receives                                           | Returns                                                                            |
| ----------- | -------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `start`     | `{ sessionId, seed, participants, configuration }` | Your state, passed to every other handler as `runtime`                             |
| `observe`   | `{ runtime, participantId }`                       | What this participant can see                                                      |
| `dispatch`  | `{ runtime, participantId, action }`               | `{ status: "committed", revision }` or `{ status: "rejected", revision, message }` |
| `status`    | `{ runtime }`                                      | `{ state, revision, readyParticipantIds }`                                         |
| `snapshot`  | `{ runtime }`                                      | The state your grader scores                                                       |
| `artifacts` | `{ runtime }`                                      | Optional. Up to 128 artifacts                                                      |
| `stop`      | `{ runtime }`                                      | Nothing. Release resources here                                                    |

Every handler can be sync or async.

- `revision` is a non-negative integer that identifies the state. Increase it each
  time an action changes the state.
- `state` is `"action_required"`, `"waiting"`, `"completed"` or `"failed"`. A failed status
  also needs a `message`.
- If `readyParticipantIds` names several participants, they act at the same time.
- `seed` is typed as `unknown`. The local runner passes the stage's number, or `0`.
  Trunchbull passes an array of four integers that starts with it.
- Return values must be JSON-serializable.
- Stdout carries the protocol. Write logs to stderr with `console.error`.

### Typed actions and configuration

`actionSchema` and `configurationSchema` accept any Standard Schema validator, such as
Zod, Valibot or ArkType. Handlers receive the parsed output, so transforms and
defaults apply: in the example, `choice` arrives as `"3"` and `action.choice` is the
number `3`.

If you write the handlers inline, their types are inferred from the schemas. This
is the same idea with ArkType:

```ts
import { createSimulationDriverProtocol } from "@trunchbull/simulation/driver"
import { type } from "arktype"

export const protocol = createSimulationDriverProtocol(
  {
    start: ({ configuration }) => ({ total: 0, target: configuration.target }),
    observe: ({ runtime }) => ({
      revision: runtime.total,
      legalActions: ["add"],
    }),
    dispatch: ({ runtime, action }) => {
      runtime.total += action.choice === "add" ? 1 : 0
      return { status: "committed", revision: runtime.total }
    },
    status: ({ runtime }) => ({
      state: runtime.total < runtime.target ? "action_required" : "completed",
      revision: runtime.total,
      readyParticipantIds: ["player"],
    }),
    snapshot: ({ runtime }) => runtime,
    stop: () => {},
  },
  {
    actionSchema: type({ choice: "'add'" }),
    configurationSchema: type({ target: "number" }),
  }
)
```

- An invalid action never reaches `dispatch`. The driver answers with
  `status: "rejected"` and the validation message.
- An invalid configuration makes `start` fail with an `invalid_request` error.
- Without a schema, the value is passed through as `unknown`.

## Artifacts

A grade says whether the task passed. An artifact keeps the evidence. Return
artifacts from the optional `artifacts` handler, which runs after the last grade and
before `stop`. A source is one of:

- `{ json: value }`
- `{ text: "..." }`
- `{ path: "proof/final.png" }`, a file inside the project

The local runner saves all three and records each one's SHA-256 and size in the
receipt. Trunchbull currently saves only `json` sources, so use JSON for anything
you need in both places.

## Handling model failures

On Trunchbull, a model call can time out, hit a limit or return something
unusable. By default that fails the run. Add `onModelFailure` to `createSim` to decide
what happens instead:

```ts
import {
  failSimulation,
  resolveSimulation,
  retryActivation,
  type ModelFailureDisposition,
  type ModelFailureEvent,
} from "@trunchbull/simulation"

export function onModelFailure(
  event: ModelFailureEvent
): ModelFailureDisposition {
  if (event.retryable && event.attempt < 3) return retryActivation()
  if (event.code === "provider_error") {
    return failSimulation({ reason: event.message })
  }
  const opponent = event.participantId === "first" ? "second" : "first"
  return resolveSimulation({
    winner: opponent,
    losers: event.participantId,
    forfeited: event.participantId,
    reason: "The player could not make a move.",
    runEval: false,
  })
}
```

| Helper                                                              | Effect                                                                                                                             |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `retryActivation()`                                                 | Asks the model again. If the failure is not `retryable`, the run fails.                                                            |
| `continueSimulation()`                                              | Skips the failure and keeps the run going.                                                                                         |
| `failSimulation({ reason })`                                        | Ends the run as failed.                                                                                                            |
| `resolveSimulation({ winner, losers, forfeited, reason, runEval })` | Ends the run with a result, such as a forfeit. `runEval` defaults to `"next"`, which grades the next stage; `false` skips grading. |

The local runner does not call `onModelFailure`. A failed model call ends a local run
with an error.

## Documentation

- [Build your first simulation](https://trunchbull.dev/docs/guides/first-simulation)
- [Simulation SDK reference](https://trunchbull.dev/docs/reference/simulation-sdk)
- [Simulation CLI reference](https://trunchbull.dev/docs/reference/simulation-cli)
- [Simulation evals](https://trunchbull.dev/docs/evals/simulation-evals)
- [Collect proof with artifacts](https://trunchbull.dev/docs/guides/simulation-artifacts)

Report bugs in [TrunchbullCI/sdk](https://github.com/TrunchbullCI/sdk/issues).

## License

[MIT](https://github.com/TrunchbullCI/sdk/blob/main/LICENSE)
