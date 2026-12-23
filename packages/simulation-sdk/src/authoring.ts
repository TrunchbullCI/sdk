import { Type } from "typebox"
import { Check } from "typebox/value"
import type {
  ModelFailureDisposition,
  ModelFailureEvent,
} from "@trunchbull/simulation-contracts"

const IdentifierSchema = Type.String({
  minLength: 1,
  maxLength: 128,
  pattern: "^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$",
})

const PackageScriptNameSchema = Type.String({
  minLength: 1,
  maxLength: 128,
  pattern: "^[a-zA-Z0-9][a-zA-Z0-9:_-]*$",
})

const ParticipantDeclarationSchema = Type.Union([
  Type.Object(
    {
      kind: Type.Literal("candidate_model"),
      systemPrompt: Type.Optional(Type.String({ minLength: 1 })),
    },
    { additionalProperties: false }
  ),
  Type.Object(
    {
      kind: Type.Literal("fixed_model"),
      model: Type.String({ minLength: 1, maxLength: 256 }),
      systemPrompt: Type.Optional(Type.String({ minLength: 1 })),
    },
    { additionalProperties: false }
  ),
  Type.Object(
    {
      kind: Type.Literal("model_slot"),
      allowedModels: Type.Array(Type.String({ minLength: 1, maxLength: 256 }), {
        minItems: 1,
        uniqueItems: true,
      }),
      defaultModel: Type.Optional(
        Type.String({ minLength: 1, maxLength: 256 })
      ),
      systemPrompt: Type.Optional(Type.String({ minLength: 1 })),
    },
    { additionalProperties: false }
  ),
  Type.Object(
    {
      kind: Type.Literal("scripted"),
      entrypoint: Type.String({ minLength: 1, maxLength: 1_024 }),
    },
    { additionalProperties: false }
  ),
])

const SimulationProjectSchema = Type.Object(
  {
    name: IdentifierSchema,
    version: Type.String({ minLength: 1, maxLength: 128 }),
    build: Type.Object(
      {
        script: PackageScriptNameSchema,
      },
      { additionalProperties: false }
    ),
    driver: Type.String({ minLength: 1, maxLength: 1_024 }),
    models: Type.Record(IdentifierSchema, ParticipantDeclarationSchema),
    evals: Type.Object(
      {
        kind: Type.Literal("ordered_eval_suite"),
        stages: Type.Array(
          Type.Object(
            {
              id: IdentifierSchema,
              task: Type.String({ minLength: 1 }),
              participants: Type.Optional(
                Type.Array(IdentifierSchema, { minItems: 1, uniqueItems: true })
              ),
              seed: Type.Optional(Type.Number()),
              disclosure: Type.Optional(
                Type.Enum(["public_sample", "private"])
              ),
              grade: Type.Function([Type.Unknown()], Type.Unknown()),
            },
            { additionalProperties: false }
          ),
          { minItems: 1 }
        ),
      },
      { additionalProperties: false }
    ),
    systemPrompt: Type.Optional(Type.String({ minLength: 1 })),
    onModelFailure: Type.Optional(
      Type.Function([Type.Unknown()], Type.Unknown())
    ),
  },
  { additionalProperties: false }
)

export interface SimulationBuild {
  /** The single package.json script executed during publication. */
  script: string
}

export interface SimulationDriverDeclaration {
  readonly kind: "child_process"
  /** Repository-relative JavaScript entrypoint produced by the build script. */
  readonly entrypoint: string
  readonly protocolVersion: 1
}

export interface ModelParticipantOptions {
  systemPrompt?: string
}

export interface FixedModelParticipantOptions extends ModelParticipantOptions {
  model: string
}

export interface ModelSlotParticipantOptions extends ModelParticipantOptions {
  allowedModels: readonly string[]
  defaultModel?: string
}

export interface ScriptedParticipantOptions {
  entrypoint: string
}

export type SimulationParticipantDeclaration =
  | {
      readonly kind: "candidate_model"
      readonly systemPrompt?: string
    }
  | {
      readonly kind: "fixed_model"
      readonly model: string
      readonly systemPrompt?: string
    }
  | {
      readonly kind: "model_slot"
      readonly allowedModels: readonly string[]
      readonly defaultModel?: string
      readonly systemPrompt?: string
    }
  | {
      readonly kind: "scripted"
      readonly entrypoint: string
    }

export interface SimulationStageGrade {
  participantScores: Readonly<Record<string, number>>
  passed?: boolean
  metadata?: unknown
}

export interface SimulationStageGradeContext<RESULT = unknown> {
  stageId: string
  result: RESULT
}

export interface SimulationEvalStage<
  ROLE extends string = string,
  RESULT = unknown,
> {
  id: string
  task: string
  participants?: readonly ROLE[]
  seed?: number
  disclosure?: "public_sample" | "private"
  grade(
    context: SimulationStageGradeContext<RESULT>
  ): SimulationStageGrade | Promise<SimulationStageGrade>
}

export interface SimulationEvalSuite<
  STAGES extends readonly SimulationEvalStage[] =
    readonly SimulationEvalStage[],
> {
  readonly kind: "ordered_eval_suite"
  readonly stages: STAGES
}

export interface SimulationProjectInput<
  MODELS extends Record<string, SimulationParticipantDeclaration>,
  STAGES extends readonly SimulationEvalStage<keyof MODELS & string>[],
> {
  name: string
  version: string
  build: SimulationBuild
  /** Repository-relative JavaScript entrypoint produced by the build script. */
  driver: string
  models: MODELS
  evals: SimulationEvalSuite<STAGES>
  systemPrompt?: string
  onModelFailure?(
    event: ModelFailureEvent
  ): ModelFailureDisposition | Promise<ModelFailureDisposition>
}

export interface SimulationProjectDefinition<
  MODELS extends Record<string, SimulationParticipantDeclaration>,
  STAGES extends readonly SimulationEvalStage<keyof MODELS & string>[],
> extends Omit<SimulationProjectInput<MODELS, STAGES>, "driver"> {
  driver: SimulationDriverDeclaration
}

export function candidateModel(
  options: ModelParticipantOptions = {}
): SimulationParticipantDeclaration & { readonly kind: "candidate_model" } {
  return { kind: "candidate_model", ...options }
}

export function fixedModel(
  options: FixedModelParticipantOptions
): SimulationParticipantDeclaration & { readonly kind: "fixed_model" } {
  requireNonEmpty(options.model, "A fixed model participant requires a model.")
  return { kind: "fixed_model", ...options }
}

export function modelSlot(
  options: ModelSlotParticipantOptions
): SimulationParticipantDeclaration & { readonly kind: "model_slot" } {
  if (options.allowedModels.length === 0) {
    throw new TypeError("A model slot requires at least one allowed model.")
  }
  if (
    options.defaultModel !== undefined &&
    !options.allowedModels.includes(options.defaultModel)
  ) {
    throw new TypeError("A model slot default must be an allowed model.")
  }
  return { kind: "model_slot", ...options }
}

export function scriptedParticipant(
  options: ScriptedParticipantOptions
): SimulationParticipantDeclaration & { readonly kind: "scripted" } {
  validateRepositoryPath(options.entrypoint, "scripted participant entrypoint")
  return { kind: "scripted", ...options }
}

export function defineEvals<
  const STAGES extends readonly SimulationEvalStage[],
>(stages: STAGES): SimulationEvalSuite<STAGES> {
  if (stages.length === 0) {
    throw new TypeError("A simulation requires at least one evaluation stage.")
  }
  const ids = new Set<string>()
  for (const stage of stages) {
    if (!Check(IdentifierSchema, stage.id)) {
      throw new TypeError(`Evaluation stage ID ${stage.id} is invalid.`)
    }
    if (ids.has(stage.id)) {
      throw new TypeError(`Evaluation stage ID ${stage.id} is duplicated.`)
    }
    requireNonEmpty(stage.task, `Evaluation stage ${stage.id} requires a task.`)
    ids.add(stage.id)
  }
  return { kind: "ordered_eval_suite", stages }
}

export function createSim<
  const MODELS extends Record<string, SimulationParticipantDeclaration>,
  const STAGES extends readonly SimulationEvalStage<keyof MODELS & string>[],
>(
  definition: SimulationProjectInput<MODELS, STAGES>
): SimulationProjectDefinition<MODELS, STAGES> {
  if (!Check(SimulationProjectSchema, definition)) {
    throw new TypeError("Simulation definition is invalid.")
  }
  const roles = Object.keys(definition.models)
  if (roles.length === 0 || roles.length > 16) {
    throw new TypeError("A simulation requires between one and 16 model roles.")
  }
  for (const role of roles) {
    if (!Check(IdentifierSchema, role)) {
      throw new TypeError(`Simulation model role ${role} is invalid.`)
    }
  }
  for (const stage of definition.evals.stages) {
    for (const role of stage.participants ?? roles) {
      if (!(role in definition.models)) {
        throw new TypeError(
          `Evaluation stage ${stage.id} references unknown model role ${role}.`
        )
      }
    }
  }
  validateRepositoryPath(definition.driver, "driver entrypoint")
  if (!definition.driver.endsWith(".js")) {
    throw new TypeError("The driver entrypoint must be built JavaScript.")
  }
  return {
    ...definition,
    driver: {
      kind: "child_process",
      entrypoint: definition.driver,
      protocolVersion: 1,
    },
  }
}

function validateRepositoryPath(path: string, label: string): void {
  requireNonEmpty(path, `The ${label} is required.`)
  if (
    path.startsWith("/") ||
    path.startsWith("\\") ||
    path.split(/[\\/]/u).includes("..")
  ) {
    throw new TypeError(`The ${label} must stay within the repository.`)
  }
}

function requireNonEmpty(value: string, message: string): void {
  if (value.trim().length === 0) throw new TypeError(message)
}
