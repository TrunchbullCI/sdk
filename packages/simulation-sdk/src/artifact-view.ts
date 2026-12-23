import { Type, type Static } from "typebox"
import { Check } from "typebox/value"

const ArtifactChoiceViewSchema = Type.Object(
  {
    value: Type.String({ minLength: 1, maxLength: 256 }),
    label: Type.String({ minLength: 1, maxLength: 256 }),
    kind: Type.Union([
      Type.Literal("move"),
      Type.Literal("switch"),
      Type.Literal("team"),
      Type.Literal("action"),
    ]),
  },
  { additionalProperties: false }
)

const ArtifactDecisionReferenceSchema = Type.Object(
  {
    participantId: Type.String({ minLength: 1, maxLength: 128 }),
    ordinal: Type.Integer({ minimum: 0 }),
  },
  { additionalProperties: false }
)

const ArtifactTurnDecisionViewSchema = Type.Object(
  {
    ref: ArtifactDecisionReferenceSchema,
    phase: Type.Union([
      Type.Literal("action"),
      Type.Literal("forced-switch"),
      Type.Literal("team-preview"),
    ]),
    selection: ArtifactChoiceViewSchema,
    alternatives: Type.Array(ArtifactChoiceViewSchema, { maxItems: 256 }),
  },
  { additionalProperties: false }
)

const ArtifactTurnViewSchema = Type.Object(
  {
    id: Type.String({ minLength: 1, maxLength: 128 }),
    label: Type.String({ minLength: 1, maxLength: 256 }),
    turn: Type.Integer({ minimum: 0 }),
    decisions: Type.Array(ArtifactTurnDecisionViewSchema, { maxItems: 1_024 }),
  },
  { additionalProperties: false }
)

const ArtifactTurnsViewSchema = Type.Object(
  {
    kind: Type.Literal("turns"),
    schemaVersion: Type.Literal(1),
    participants: Type.Array(Type.String({ minLength: 1, maxLength: 128 }), {
      minItems: 1,
      maxItems: 128,
      uniqueItems: true,
    }),
    turns: Type.Array(ArtifactTurnViewSchema, { maxItems: 10_000 }),
  },
  { additionalProperties: false }
)

export type ArtifactChoiceView = Static<typeof ArtifactChoiceViewSchema>
export type ArtifactTurnDecisionView = Static<
  typeof ArtifactTurnDecisionViewSchema
>
export type ArtifactTurnView = Static<typeof ArtifactTurnViewSchema>
export type ArtifactTurnsView = Static<typeof ArtifactTurnsViewSchema>

function turns(input: {
  participants: readonly string[]
  turns: readonly ArtifactTurnView[]
}): ArtifactTurnsView {
  const view = {
    kind: "turns" as const,
    schemaVersion: 1 as const,
    participants: [...input.participants],
    turns: [...input.turns],
  }
  if (!Check(ArtifactTurnsViewSchema, view)) {
    throw new TypeError("Turn artifact view is invalid")
  }
  return view
}

export const artifactView = Object.freeze({ turns })
