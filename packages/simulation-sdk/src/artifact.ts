import { Type, type Static } from "typebox"
import { Check } from "typebox/value"

const ArtifactNameSchema = Type.String({
  minLength: 1,
  maxLength: 160,
  pattern: ".*\\S.*",
})

const ArtifactSourceSchema = Type.Union([
  Type.Object(
    { path: Type.String({ minLength: 1, maxLength: 1_024 }) },
    { additionalProperties: false }
  ),
  Type.Object({ text: Type.String() }, { additionalProperties: false }),
  Type.Object({ json: Type.Unknown() }, { additionalProperties: false }),
])

const ArtifactMetadataSchema = Type.Object(
  {
    source: ArtifactSourceSchema,
    mediaType: Type.String({ minLength: 3, maxLength: 255 }),
    purpose: Type.String({ minLength: 1, maxLength: 128 }),
    metadata: Type.Optional(
      Type.Record(Type.String({ minLength: 1, maxLength: 128 }), Type.Unknown())
    ),
  },
  { additionalProperties: false }
)

const ArtifactOptionsSchema = Type.Object(
  {
    name: ArtifactNameSchema,
    idempotencyKey: Type.Optional(
      Type.String({ minLength: 1, maxLength: 256 })
    ),
  },
  { additionalProperties: false }
)

const SimulationArtifactDescriptorSchema = Type.Object(
  {
    kind: Type.Literal("custom_evidence"),
    name: ArtifactNameSchema,
    source: ArtifactSourceSchema,
    mediaType: Type.String({ minLength: 3, maxLength: 255 }),
    purpose: Type.String({ minLength: 1, maxLength: 128 }),
    metadata: Type.Optional(
      Type.Record(Type.String({ minLength: 1, maxLength: 128 }), Type.Unknown())
    ),
    idempotencyKey: Type.Optional(
      Type.String({ minLength: 1, maxLength: 256 })
    ),
  },
  { additionalProperties: false }
)

export type SimulationArtifactSource = Static<typeof ArtifactSourceSchema>
export type SimulationArtifactMetadata = Static<typeof ArtifactMetadataSchema>
export type SimulationArtifactOptions = Static<typeof ArtifactOptionsSchema>

export interface SimulationArtifactDescriptor {
  readonly kind: "custom_evidence"
  readonly name: string
  readonly source: SimulationArtifactSource
  readonly mediaType: string
  readonly purpose: string
  readonly metadata?: Readonly<Record<string, unknown>>
  readonly idempotencyKey?: string
}

/**
 * Describes custom evidence for `context.evidence.save()`.
 *
 * The name is a searchable display name. It never becomes an R2 key segment;
 * the trusted payload service generates the scoped object key when saving.
 */
export function artifact(
  metadata: SimulationArtifactMetadata,
  options: SimulationArtifactOptions
): SimulationArtifactDescriptor {
  if (!Check(ArtifactMetadataSchema, metadata)) {
    throw new TypeError("Artifact metadata is invalid")
  }
  if (!Check(ArtifactOptionsSchema, options)) {
    throw new TypeError("Artifact options are invalid")
  }

  return {
    kind: "custom_evidence",
    ...metadata,
    ...options,
    name: options.name.trim(),
  }
}

export function parseSimulationArtifactDescriptors(
  input: unknown
): readonly SimulationArtifactDescriptor[] {
  const schema = Type.Array(SimulationArtifactDescriptorSchema, {
    maxItems: 128,
  })
  if (!Check(schema, input)) {
    throw new TypeError("Simulation driver artifacts are invalid")
  }
  return input as SimulationArtifactDescriptor[]
}
