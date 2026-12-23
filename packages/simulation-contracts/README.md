# @trunchbull/simulation-contracts

The [TypeBox](https://github.com/sinclairzx81/typebox) schemas and types shared
by the Trunchbull simulation SDK, the `trunchbull` CLI and the Trunchbull runtime.

**Source and issues: [github.com/TrunchbullCI/sdk](https://github.com/TrunchbullCI/sdk)**

**To write a simulation, install
[`@trunchbull/simulation`](https://www.npmjs.com/package/@trunchbull/simulation)
instead.** It depends on this package and re-exports it.

Install this package on its own only if you need to validate Trunchbull's data
yourself:

```sh
npm install @trunchbull/simulation-contracts
```

It is ESM only and needs Node.js 20 or newer.

| Import                                    | Contents                                                                                                       |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `@trunchbull/simulation-contracts`        | Sessions, participants, model failure events, releases, deployments and source files, plus the grader protocol |
| `@trunchbull/simulation-contracts/grader` | Only the grader protocol: the `POST /evaluate` request and response that a containerized grader handles        |

For example, to check in a test that your grader container's response is valid:

```ts
import { normalizeGraderEvaluateResponse } from "@trunchbull/simulation-contracts/grader"

// Throws a GraderProtocolError if the response breaks the protocol.
const evaluation = normalizeGraderEvaluateResponse({ score: 1 })
console.log(evaluation.passed) // true
```

## Documentation

- [Simulation SDK reference](https://trunchbull.dev/docs/reference/simulation-sdk)
- [Evaluators](https://trunchbull.dev/docs/evals/evaluators)

## License

[MIT](https://github.com/TrunchbullCI/sdk/blob/main/LICENSE)
