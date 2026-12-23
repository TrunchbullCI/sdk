import assert from "node:assert/strict"
import test from "node:test"
import {
  parseSimulationSourceFile,
  parseStoreSimulationSourceReleaseInput,
} from "./source.ts"

test("accepts a pinned public source release", () => {
  const input = {
    simulationId: "49c74e7b-7ae1-45b8-9fb5-e8af16c021c9",
    releaseId: "7cc77dc2-6af5-4b89-9c5e-536fe19aa42d",
    repositoryUrl: "https://github.com/TrunchbullCI/examples",
    requestedRef: "main",
    commitSha: "a".repeat(40),
    directory: "simulations/example",
  }

  assert.deepEqual(parseStoreSimulationSourceReleaseInput(input), input)
})

test("rejects an unpinned source release", () => {
  assert.throws(() =>
    parseStoreSimulationSourceReleaseInput({
      simulationId: "49c74e7b-7ae1-45b8-9fb5-e8af16c021c9",
      releaseId: "7cc77dc2-6af5-4b89-9c5e-536fe19aa42d",
      repositoryUrl: "https://github.com/TrunchbullCI/examples",
      requestedRef: "main",
      commitSha: "main",
      directory: "",
    })
  )
})

test("rejects an oversized source file response", () => {
  assert.throws(() =>
    parseSimulationSourceFile({
      simulationId: "49c74e7b-7ae1-45b8-9fb5-e8af16c021c9",
      releaseId: "7cc77dc2-6af5-4b89-9c5e-536fe19aa42d",
      path: "large.txt",
      content: "x".repeat(1_100_001),
      sizeBytes: 1_100_001,
    })
  )
})
