import assert from "node:assert/strict"
import test from "node:test"
import { Check } from "typebox/value"
import {
  DeploySimulationRequestSchema,
  DestroySimulationDeploymentRequestSchema,
  parseDeploySimulationRequest,
} from "./deployment.ts"

const deploymentId = "11111111-1111-4111-8111-111111111111"

const compiledFiles = [
  { path: "dist/driver.js", sha256: "c".repeat(64), sizeBytes: 10 },
  {
    path: ".trunchbull-simulation-build/definition.mjs",
    sha256: "d".repeat(64),
    sizeBytes: 10,
  },
  {
    path: ".trunchbull-simulation-build/runtime.mjs",
    sha256: "e".repeat(64),
    sizeBytes: 10,
  },
  {
    path: ".trunchbull-simulation-build/Dockerfile",
    sha256: "f".repeat(64),
    sizeBytes: 10,
  },
]

const deploymentBase = {
  deploymentId,
  commitSha: "a".repeat(40),
  buildDigest: "b".repeat(64),
  buildArtifact: {
    repositoryName: "simulation-test",
    commitSha: "c".repeat(40),
  },
  artifactRemote:
    "https://git.example.com/simulation-test.git",
  contextDirectory: "repository" as const,
  sourceDirectory: "",
  driverEntrypoint: "dist/driver.js",
  dockerfilePath: ".trunchbull-simulation-build/Dockerfile",
  compiledFiles,
  invocationSecret: "s".repeat(32),
  compatibilityDate: "2026-08-06",
  instanceType: "lite" as const,
  maxInstances: 1,
}

test("simulation deployment rejects source path traversal", () => {
  assert.equal(
    Check(DeploySimulationRequestSchema, {
      ...deploymentBase,
      compiledFiles: [
        ...compiledFiles,
        { path: "../secret", sha256: "0".repeat(64), sizeBytes: 2 },
      ],
      definition: {
        name: "test",
        version: "1.0.0",
        tools: ["choose"],
        actionTools: ["choose"],
        browser: null,
      },
      invocationSecret: "s".repeat(32),
      compatibilityDate: "2026-08-06",
      instanceType: "lite",
      maxInstances: 1,
    }),
    false
  )
})

test("simulation destruction requires all Cloudflare resource identities", () => {
  assert.equal(
    Check(DestroySimulationDeploymentRequestSchema, {
      deploymentId,
      workerName: `simulation-${deploymentId}`,
      applicationId: "application-id",
    }),
    true
  )
  assert.equal(
    Check(DestroySimulationDeploymentRequestSchema, {
      deploymentId,
      workerName: `simulation-${deploymentId}`,
    }),
    false
  )
})

test("simulation deployment action tools must exist in the tool manifest", () => {
  assert.throws(
    () =>
      parseDeploySimulationRequest({
        ...deploymentBase,
        definition: {
          name: "test",
          version: "1.0.0",
          tools: ["observe"],
          actionTools: ["choose"],
          browser: null,
        },
      }),
    /action tool must be included/
  )
})

test("simulation deployment pins the packaged driver path", () => {
  assert.throws(
    () =>
      parseDeploySimulationRequest({
        ...deploymentBase,
        driverEntrypoint: "dist/other-driver.js",
        definition: {
          name: "test",
          version: "1.0.0",
          tools: ["choose"],
          actionTools: ["choose"],
          browser: null,
        },
      }),
    /driver must be included/
  )
})
