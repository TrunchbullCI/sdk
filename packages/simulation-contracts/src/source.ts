import { Type, type Static, type TSchema } from "typebox"
import { Check } from "typebox/value"

const SimulationIdSchema = Type.String({ format: "uuid" })
const ReleaseIdSchema = Type.String({ format: "uuid" })
const CommitShaSchema = Type.String({ pattern: "^[a-f0-9]{40}$" })

export const SimulationSourceReleaseIdentitySchema = Type.Object(
  {
    simulationId: SimulationIdSchema,
    releaseId: ReleaseIdSchema,
  },
  { additionalProperties: false }
)

export const SimulationSourceFileRequestSchema = Type.Object(
  {
    simulationId: SimulationIdSchema,
    releaseId: ReleaseIdSchema,
    path: Type.String({ minLength: 1, maxLength: 1_024 }),
  },
  { additionalProperties: false }
)

export const StoreSimulationSourceReleaseInputSchema = Type.Object(
  {
    simulationId: SimulationIdSchema,
    releaseId: ReleaseIdSchema,
    repositoryUrl: Type.String({ format: "uri", maxLength: 500 }),
    requestedRef: Type.String({ minLength: 1, maxLength: 240 }),
    commitSha: CommitShaSchema,
    directory: Type.String({ maxLength: 500 }),
    replace: Type.Optional(Type.Boolean()),
  },
  { additionalProperties: false }
)

export const SimulationSourceReleaseReceiptSchema = Type.Object(
  {
    simulationId: SimulationIdSchema,
    releaseId: ReleaseIdSchema,
    repositoryUrl: Type.String({ format: "uri", maxLength: 500 }),
    requestedRef: Type.String({ minLength: 1, maxLength: 240 }),
    commitSha: CommitShaSchema,
    directory: Type.String({ maxLength: 500 }),
    storedAt: Type.String({ format: "date-time" }),
    created: Type.Boolean(),
  },
  { additionalProperties: false }
)

export const SimulationSourceReleaseIndexSchema = Type.Object(
  {
    simulationId: SimulationIdSchema,
    releaseId: ReleaseIdSchema,
    repositoryUrl: Type.String({ format: "uri", maxLength: 500 }),
    requestedRef: Type.String({ minLength: 1, maxLength: 240 }),
    commitSha: CommitShaSchema,
    directory: Type.String({ maxLength: 500 }),
    storedAt: Type.String({ format: "date-time" }),
    files: Type.Array(Type.String({ minLength: 1, maxLength: 1_024 }), {
      maxItems: 20_000,
      uniqueItems: true,
    }),
  },
  { additionalProperties: false }
)

export const SimulationSourceFileSchema = Type.Object(
  {
    simulationId: SimulationIdSchema,
    releaseId: ReleaseIdSchema,
    path: Type.String({ minLength: 1, maxLength: 1_024 }),
    content: Type.String({ maxLength: 1_100_000 }),
    sizeBytes: Type.Integer({ minimum: 0, maximum: 1_000_000 }),
  },
  { additionalProperties: false }
)

export type StoreSimulationSourceReleaseInput = Static<
  typeof StoreSimulationSourceReleaseInputSchema
>
export type SimulationSourceReleaseIdentity = Static<
  typeof SimulationSourceReleaseIdentitySchema
>
export type SimulationSourceFileRequest = Static<
  typeof SimulationSourceFileRequestSchema
>
export type SimulationSourceReleaseReceipt = Static<
  typeof SimulationSourceReleaseReceiptSchema
>
export type SimulationSourceReleaseIndex = Static<
  typeof SimulationSourceReleaseIndexSchema
>
export type SimulationSourceFile = Static<typeof SimulationSourceFileSchema>

export function parseStoreSimulationSourceReleaseInput(
  input: unknown
): StoreSimulationSourceReleaseInput {
  return parseSchema(
    StoreSimulationSourceReleaseInputSchema,
    input,
    "The simulation source release request is invalid."
  )
}

export function parseSimulationSourceReleaseIdentity(
  input: unknown
): SimulationSourceReleaseIdentity {
  return parseSchema(
    SimulationSourceReleaseIdentitySchema,
    input,
    "The simulation source release identity is invalid."
  )
}

export function parseSimulationSourceFileRequest(
  input: unknown
): SimulationSourceFileRequest {
  return parseSchema(
    SimulationSourceFileRequestSchema,
    input,
    "The simulation source file request is invalid."
  )
}

export function parseSimulationSourceReleaseReceipt(
  input: unknown
): SimulationSourceReleaseReceipt {
  return parseSchema(
    SimulationSourceReleaseReceiptSchema,
    input,
    "The simulation source release receipt is invalid."
  )
}

export function parseSimulationSourceReleaseIndex(
  input: unknown
): SimulationSourceReleaseIndex {
  return parseSchema(
    SimulationSourceReleaseIndexSchema,
    input,
    "The simulation source release index is invalid."
  )
}

export function parseSimulationSourceFile(
  input: unknown
): SimulationSourceFile {
  return parseSchema(
    SimulationSourceFileSchema,
    input,
    "The simulation source file is invalid."
  )
}

function parseSchema<T extends TSchema>(
  schema: T,
  input: unknown,
  message: string
): Static<T> {
  if (!Check(schema, input)) throw new TypeError(message)
  return input as Static<T>
}
