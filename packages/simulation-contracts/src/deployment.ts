import { Type, type TSchema } from "typebox"
import { Check } from "typebox/value"
import {
  SimulationBrowserConfigurationSchema,
  SimulationDeploymentIdSchema,
} from "./simulation.ts"

export const SIMULATION_CONTAINER_BASE_IMAGE =
  "docker.io/library/node@sha256:7cc56ef285a8568121537d17b05e72128f01b89c54607b51acf084a50ef483f3"

export const SimulationContainerInstanceTypeSchema = Type.Enum([
  "lite",
  "basic",
  "standard-1",
  "standard-2",
  "standard-3",
  "standard-4",
])
export type SimulationContainerInstanceType = Type.Static<
  typeof SimulationContainerInstanceTypeSchema
>

export const SimulationBuildArtifactSchema = Type.Object(
  {
    repositoryName: Type.String({
      minLength: 1,
      maxLength: 128,
      pattern: "^[A-Za-z0-9._-]+$",
    }),
    commitSha: Type.String({ pattern: "^[a-f0-9]{40,64}$" }),
  },
  { additionalProperties: false }
)
export type SimulationBuildArtifact = Type.Static<
  typeof SimulationBuildArtifactSchema
>

export const DeploySimulationRequestSchema = Type.Object(
  {
    deploymentId: SimulationDeploymentIdSchema,
    commitSha: Type.String({ pattern: "^[a-f0-9]{40}$" }),
    buildDigest: Type.String({ pattern: "^[a-f0-9]{64}$" }),
    buildArtifact: SimulationBuildArtifactSchema,
    artifactRemote: Type.String({ pattern: "^https://" }),
    contextDirectory: Type.Literal("repository"),
    sourceDirectory: Type.String({
      maxLength: 1_024,
      pattern: "^(?!/)(?!.*(?:^|/)\\.\\.(?:/|$)).*$",
    }),
    driverEntrypoint: Type.String({
      minLength: 1,
      maxLength: 1_024,
      pattern: "^(?!/)(?!.*(?:^|/)\\.\\.(?:/|$)).+$",
    }),
    dockerfilePath: Type.String({
      minLength: 1,
      maxLength: 512,
      pattern: "^(?!/)(?!.*(?:^|/)\\.\\.(?:/|$)).+$",
    }),
    compiledFiles: Type.Array(
      Type.Object(
        {
          path: Type.String({
            minLength: 1,
            maxLength: 1_024,
            pattern: "^(?!/)(?!.*(?:^|/)\\.\\.(?:/|$)).+$",
          }),
          sha256: Type.String({ pattern: "^[a-f0-9]{64}$" }),
          sizeBytes: Type.Integer({ minimum: 1, maximum: 100_000_000 }),
        },
        { additionalProperties: false }
      ),
      { minItems: 3, maxItems: 16 }
    ),
    definition: Type.Object(
      {
        name: Type.String({ minLength: 1, maxLength: 128 }),
        version: Type.String({ minLength: 1, maxLength: 128 }),
        tools: Type.Array(Type.String({ minLength: 1, maxLength: 128 }), {
          minItems: 1,
          uniqueItems: true,
        }),
        actionTools: Type.Array(Type.String({ minLength: 1, maxLength: 128 }), {
          minItems: 1,
          uniqueItems: true,
        }),
        browser: Type.Optional(
          Type.Union([SimulationBrowserConfigurationSchema, Type.Null()])
        ),
      },
      { additionalProperties: false }
    ),
    invocationSecret: Type.String({ minLength: 32, maxLength: 512 }),
    compatibilityDate: Type.String({ format: "date" }),
    instanceType: SimulationContainerInstanceTypeSchema,
    maxInstances: Type.Integer({ minimum: 1, maximum: 20 }),
  },
  { additionalProperties: false }
)
export type DeploySimulationRequest = Type.Static<
  typeof DeploySimulationRequestSchema
>

export const DeploySimulationResponseSchema = Type.Object(
  {
    ok: Type.Literal(true),
    runtime: Type.Literal("cloudflare_container"),
    deploymentId: SimulationDeploymentIdSchema,
    workerName: Type.String({ minLength: 1 }),
    workerUrl: Type.String({ format: "uri" }),
    mcpUrl: Type.String({ format: "uri" }),
    applicationId: Type.String({ minLength: 1 }),
    applicationName: Type.String({ minLength: 1 }),
    namespaceId: Type.String({ minLength: 1 }),
    imageReference: Type.String({ minLength: 1, maxLength: 2_048 }),
    imageDigest: Type.String({ pattern: "^sha256:[a-f0-9]{64}$" }),
  },
  { additionalProperties: false }
)
export type DeploySimulationResponse = Type.Static<
  typeof DeploySimulationResponseSchema
>

export const DestroySimulationDeploymentRequestSchema = Type.Object(
  {
    deploymentId: SimulationDeploymentIdSchema,
    workerName: Type.String({ minLength: 1, maxLength: 255 }),
    applicationId: Type.String({ minLength: 1, maxLength: 255 }),
  },
  { additionalProperties: false }
)
export type DestroySimulationDeploymentRequest = Type.Static<
  typeof DestroySimulationDeploymentRequestSchema
>

export const DestroySimulationDeploymentResponseSchema = Type.Object(
  {
    ok: Type.Literal(true),
    runtime: Type.Literal("cloudflare_container"),
    deploymentId: SimulationDeploymentIdSchema,
    destroyed: Type.Literal(true),
  },
  { additionalProperties: false }
)
export type DestroySimulationDeploymentResponse = Type.Static<
  typeof DestroySimulationDeploymentResponseSchema
>

export function parseDeploySimulationRequest(
  input: unknown
): DeploySimulationRequest {
  const parsed = parseSchema(
    DeploySimulationRequestSchema,
    input,
    "Simulation deployment request is invalid."
  )
  const tools = new Set(parsed.definition.tools)
  if (parsed.definition.actionTools.some((toolName) => !tools.has(toolName))) {
    throw new TypeError(
      "Every simulation action tool must be included in the tool manifest."
    )
  }
  const compiledPaths = new Set(parsed.compiledFiles.map((file) => file.path))
  if (compiledPaths.size !== parsed.compiledFiles.length) {
    throw new TypeError("Compiled simulation file paths must be unique.")
  }
  if (!compiledPaths.has(parsed.dockerfilePath)) {
    throw new TypeError(
      "The simulation Dockerfile must be included in the compiled files."
    )
  }
  const driverPath = parsed.sourceDirectory
    ? `${parsed.sourceDirectory}/${parsed.driverEntrypoint}`
    : parsed.driverEntrypoint
  if (!compiledPaths.has(driverPath)) {
    throw new TypeError(
      "The simulation driver must be included in the compiled files."
    )
  }
  return parsed
}

export function parseDestroySimulationDeploymentRequest(
  input: unknown
): DestroySimulationDeploymentRequest {
  return parseSchema(
    DestroySimulationDeploymentRequestSchema,
    input,
    "Simulation deployment destroy request is invalid."
  )
}

export function parseDeploySimulationResponse(
  input: unknown
): DeploySimulationResponse {
  return parseSchema(
    DeploySimulationResponseSchema,
    input,
    "Simulation deployment response is invalid."
  )
}

function parseSchema<T extends TSchema>(
  schema: T,
  input: unknown,
  message: string
): Type.Static<T> {
  if (!Check(schema, input)) throw new TypeError(message)
  return input as Type.Static<T>
}
