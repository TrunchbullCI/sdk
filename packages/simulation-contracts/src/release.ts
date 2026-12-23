import { Type, type TSchema } from "typebox"
import { Check } from "typebox/value"
import { SimulationContainerInstanceTypeSchema } from "./deployment.ts"

const DigestSchema = Type.String({ pattern: "^[a-f0-9]{64}$" })
const IdentifierSchema = Type.String({
  minLength: 1,
  maxLength: 128,
  pattern: "^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$",
})

export const CompiledSimulationParticipantSchema = Type.Object(
  {
    role: IdentifierSchema,
    kind: Type.Enum([
      "candidate_model",
      "fixed_model",
      "model_slot",
      "scripted",
    ]),
    fixedModel: Type.Union([
      Type.String({ minLength: 1, maxLength: 256 }),
      Type.Null(),
    ]),
    allowedModels: Type.Array(Type.String({ minLength: 1, maxLength: 256 }), {
      maxItems: 256,
      uniqueItems: true,
    }),
    defaultModel: Type.Union([
      Type.String({ minLength: 1, maxLength: 256 }),
      Type.Null(),
    ]),
    systemPrompt: Type.Union([
      Type.String({ minLength: 1, maxLength: 20_000 }),
      Type.Null(),
    ]),
  },
  { additionalProperties: false }
)

export const CompiledSimulationEvalSchema = Type.Object(
  {
    id: IdentifierSchema,
    ordinal: Type.Integer({ minimum: 0 }),
    task: Type.String({ minLength: 1, maxLength: 20_000 }),
    participants: Type.Array(IdentifierSchema, {
      minItems: 1,
      maxItems: 16,
      uniqueItems: true,
    }),
    seed: Type.Union([Type.Number(), Type.Null()]),
    disclosure: Type.Enum(["public_sample", "private"]),
  },
  { additionalProperties: false }
)

export const CompiledSimulationReleaseManifestSchema = Type.Object(
  {
    schemaVersion: Type.Literal(1),
    simulation: Type.Object(
      {
        id: Type.String({ format: "uuid" }),
        name: IdentifierSchema,
        version: Type.String({ minLength: 1, maxLength: 128 }),
        systemPrompt: Type.Union([
          Type.String({ minLength: 1, maxLength: 20_000 }),
          Type.Null(),
        ]),
      },
      { additionalProperties: false }
    ),
    source: Type.Object(
      {
        repositoryUrl: Type.String({ format: "uri", maxLength: 500 }),
        commitSha: Type.String({ pattern: "^[a-f0-9]{40}$" }),
        directory: Type.String({ maxLength: 500 }),
        sourceDigest: DigestSchema,
        lockfileDigest: Type.Union([DigestSchema, Type.Null()]),
      },
      { additionalProperties: false }
    ),
    sdk: Type.Object(
      {
        compilerVersion: Type.Literal("1"),
        runtimeProtocolVersion: Type.Literal(1),
      },
      { additionalProperties: false }
    ),
    image: Type.Object(
      {
        deploymentId: Type.String({ format: "uuid" }),
        applicationId: Type.String({ minLength: 1 }),
        applicationName: Type.String({ minLength: 1 }),
        workerName: Type.String({ minLength: 1 }),
        workerUrl: Type.String({ format: "uri" }),
        imageReference: Type.String({ minLength: 1, maxLength: 2_048 }),
        imageDigest: Type.String({ pattern: "^sha256:[a-f0-9]{64}$" }),
        instanceType: SimulationContainerInstanceTypeSchema,
        architecture: Type.Literal("linux/amd64"),
      },
      { additionalProperties: false }
    ),
    topology: Type.Object(
      {
        participants: Type.Array(CompiledSimulationParticipantSchema, {
          minItems: 1,
          maxItems: 16,
        }),
        tools: Type.Tuple([
          Type.Literal("inspect_state"),
          Type.Literal("submit_action"),
        ]),
        actionTools: Type.Tuple([Type.Literal("submit_action")]),
        browser: Type.Null(),
      },
      { additionalProperties: false }
    ),
    evalSuite: Type.Object(
      {
        id: Type.String({ minLength: 1, maxLength: 160 }),
        name: Type.String({ minLength: 1, maxLength: 240 }),
        stages: Type.Array(CompiledSimulationEvalSchema, {
          minItems: 1,
          maxItems: 2_000,
        }),
      },
      { additionalProperties: false }
    ),
    compiledFiles: Type.Array(
      Type.Object(
        {
          path: Type.String({ minLength: 1, maxLength: 1_024 }),
          sha256: DigestSchema,
          sizeBytes: Type.Integer({ minimum: 1, maximum: 100_000_000 }),
        },
        { additionalProperties: false }
      ),
      { minItems: 3, maxItems: 16 }
    ),
    releaseDigest: DigestSchema,
  },
  { additionalProperties: false }
)

export type CompiledSimulationParticipant = Type.Static<
  typeof CompiledSimulationParticipantSchema
>
export type CompiledSimulationEval = Type.Static<
  typeof CompiledSimulationEvalSchema
>
export type CompiledSimulationReleaseManifest = Type.Static<
  typeof CompiledSimulationReleaseManifestSchema
>

export function parseCompiledSimulationReleaseManifest(
  input: unknown
): CompiledSimulationReleaseManifest {
  return parseSchema(
    CompiledSimulationReleaseManifestSchema,
    normalizeLegacySimulationDisclosure(input),
    "Compiled simulation release manifest is invalid."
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

const LegacyPrivateStageSchema = Type.Object(
  { disclosure: Type.Literal("held_out") },
  { additionalProperties: true }
)
const StoredEvalListSchema = Type.Object(
  { evals: Type.Array(Type.Unknown()) },
  { additionalProperties: true }
)
const StoredEvalSuiteSchema = Type.Object(
  {
    evalSuite: Type.Object(
      { stages: Type.Array(Type.Unknown()) },
      { additionalProperties: true }
    ),
  },
  { additionalProperties: true }
)

/** Read legacy immutable metadata without rewriting its source artifact or digest. */
export function normalizeLegacySimulationDisclosure(input: unknown): unknown {
  const stage = (value: unknown) =>
    Check(LegacyPrivateStageSchema, value)
      ? { ...value, disclosure: "private" }
      : value
  if (Check(StoredEvalListSchema, input)) {
    return { ...input, evals: input.evals.map(stage) }
  }
  if (Check(StoredEvalSuiteSchema, input)) {
    return {
      ...input,
      evalSuite: {
        ...input.evalSuite,
        stages: input.evalSuite.stages.map(stage),
      },
    }
  }
  return input
}
