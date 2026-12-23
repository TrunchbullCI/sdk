# Trunchbull Simulation SDK

[![CI](https://github.com/TrunchbullCI/sdk/actions/workflows/ci.yml/badge.svg)](https://github.com/TrunchbullCI/sdk/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@trunchbull/simulation)](https://www.npmjs.com/package/@trunchbull/simulation)

A TypeScript SDK for evaluating AI models in stateful, multi-turn environments.

You write the environment as an ordinary program: it holds the state, decides
what each participant can see, and accepts or rejects their actions. You also
write the grader, which scores the environment's final state rather than what a
model says it did. [Trunchbull](https://trunchbull.dev) puts models in the
participants' seats and runs it.

- **Typed actions.** Give the driver a Zod, ArkType, Valibot or other
  [Standard Schema](https://standardschema.dev) validator. Handler types are
  inferred from it, and an invalid action is rejected before it reaches your code.
- **One or many participants.** A simulation has 1 to 16 roles, each one a model
  under test, a fixed model, or a choice from an allowed list.
- **Testable without a model.** The driver protocol runs in-process, so an
  environment can be unit tested without an API key.

## Install

```sh
npm install @trunchbull/simulation zod
```

The package is ESM and needs Node.js 20 or newer. Zod is used in the example
below; any Standard Schema library works.

## Example

Two models play Nim: take 1 to 3 stones a turn, and whoever takes the last one
wins. `createSim` declares who plays and how the result is graded.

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
  driver: "dist/driver.js",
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

The driver is the environment. `choice` arrives as a string and is parsed into a
number, so `action.choice` is typed as `number` in `dispatch`.

```ts
// src/driver.ts
import { runEval } from "@trunchbull/simulation"
import { runSimulationDriver } from "@trunchbull/simulation/driver"
import { z } from "zod"

const actionSchema = z.object({
  choice: z.enum(["1", "2", "3"]).transform(Number),
})

await runSimulationDriver(
  {
    start: ({ participants }) => ({
      players: participants.map(({ id }) => id),
      stones: 21,
      turn: 0,
      winner: "",
    }),
    observe: ({ runtime }) => ({
      revision: runtime.turn,
      stones: runtime.stones,
      legalActions: ["1", "2", "3"].slice(0, runtime.stones),
    }),
    dispatch: async ({ runtime, participantId, action }) => {
      if (
        runtime.winner ||
        participantId !== runtime.players[runtime.turn % 2] ||
        action.choice > runtime.stones
      ) {
        return {
          status: "rejected",
          revision: runtime.turn,
          message: "Illegal move.",
        }
      }
      runtime.stones -= action.choice
      runtime.turn += 1
      if (runtime.stones === 0) {
        runtime.winner = participantId
        await runEval("last-stone")
      }
      return { status: "committed", revision: runtime.turn }
    },
    status: ({ runtime }) => ({
      state: runtime.winner ? "completed" : "action_required",
      revision: runtime.turn,
      readyParticipantIds: runtime.winner
        ? []
        : [runtime.players[runtime.turn % 2]!],
    }),
    snapshot: ({ runtime }) => ({
      ended: runtime.winner !== "",
      scores: Object.fromEntries(
        runtime.players.map((id) => [id, id === runtime.winner ? 1 : 0])
      ),
    }),
    stop: () => {},
  },
  { actionSchema }
)
```

The driver runs as a child process and speaks newline-delimited JSON over stdin
and stdout. An action such as `{ "choice": "4" }` never reaches `dispatch`: the
driver answers with the validation error and the game does not move.

[`examples/nim`](./examples/nim) is the complete project, with tests and a
script that plays a full game between two hard-coded strategies:

```sh
pnpm install
pnpm --filter nim-simulation play
```

The [`@trunchbull/simulation` README](./packages/simulation-sdk/README.md) is the
full guide: project setup, testing, graders, artifacts and failure handling.

To put real models in the seats, use the [`trunchbull`](https://www.npmjs.com/package/trunchbull)
CLI from a simulation project. `sim check` validates the definition, and
`sim run` plays it locally with your own OpenRouter key.
[Build your first simulation](https://trunchbull.dev/docs/guides/first-simulation)
walks through both.

## Packages

| Package                                                               | What it is                                                                                                                                                                                     |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@trunchbull/simulation`](./packages/simulation-sdk)                 | The authoring SDK: `createSim`, participant and eval helpers, artifacts, failure handling, and the driver at `@trunchbull/simulation/driver`. This is the one to install.                      |
| [`@trunchbull/simulation-contracts`](./packages/simulation-contracts) | The TypeBox schemas and types shared by the SDK and the Trunchbull runtime: sessions, participants, failure events, releases and the grader protocol. The SDK depends on it and re-exports it. |

## Development

You need Node.js 22.6 or newer, because the tests run TypeScript directly, and
[pnpm](https://pnpm.io) 10.

```sh
git clone https://github.com/TrunchbullCI/sdk.git
cd sdk
pnpm install
pnpm build
pnpm typecheck
pnpm test
```

Inside the workspace, packages import each other's TypeScript source, so a
change in `simulation-contracts` shows up in `simulation-sdk` without a build.
npm releases are published from Trunchbull's main repository, which is private, so
the `repository` field in each `package.json` points there.

## Documentation

- [Simulation SDK reference](https://trunchbull.dev/docs/reference/simulation-sdk)
- [Build your first simulation](https://trunchbull.dev/docs/guides/first-simulation)
- [Collect proof with artifacts](https://trunchbull.dev/docs/guides/simulation-artifacts)

## License

[MIT](./LICENSE)
