import assert from "node:assert/strict"
import test from "node:test"
import { Check } from "typebox/value"
import {
  CompiledSimulationEvalSchema,
  normalizeLegacySimulationDisclosure,
} from "./release.ts"

test("current compiled stages use private disclosure", () => {
  const stage = {
    id: "final",
    ordinal: 0,
    task: "Finish",
    participants: ["player"],
    seed: null,
    disclosure: "private",
  }
  assert.equal(Check(CompiledSimulationEvalSchema, stage), true)
  assert.equal(
    Check(CompiledSimulationEvalSchema, { ...stage, disclosure: "held_out" }),
    false
  )
})

test("legacy inspection and manifest reads normalize only stage disclosure", () => {
  const stage = { id: "final", disclosure: "held_out", task: "held_out" }
  const inspection = { evals: [stage] }
  const manifest = {
    evalSuite: { id: "suite", stages: [stage] },
    releaseDigest: "unchanged",
  }
  const before = JSON.stringify({ inspection, manifest })
  assert.deepEqual(normalizeLegacySimulationDisclosure(inspection), {
    evals: [{ ...stage, disclosure: "private" }],
  })
  assert.deepEqual(normalizeLegacySimulationDisclosure(manifest), {
    ...manifest,
    evalSuite: {
      ...manifest.evalSuite,
      stages: [{ ...stage, disclosure: "private" }],
    },
  })
  assert.equal(JSON.stringify({ inspection, manifest }), before)
})
