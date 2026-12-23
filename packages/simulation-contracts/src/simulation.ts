import { Type, type TSchema } from "typebox"
import { Check } from "typebox/value"

export const SimulationSessionIdSchema = Type.String({ format: "uuid" })
export type SimulationSessionId = Type.Static<typeof SimulationSessionIdSchema>

export const SimulationDeploymentIdSchema = Type.String({ format: "uuid" })
export type SimulationDeploymentId = Type.Static<
  typeof SimulationDeploymentIdSchema
>

export const ParticipantIdSchema = Type.String({
  minLength: 1,
  maxLength: 128,
  pattern: "^[A-Za-z0-9_-]+$",
})
export type ParticipantId = Type.Static<typeof ParticipantIdSchema>

export const ModelKeySchema = Type.String({ minLength: 1, maxLength: 240 })
export type ModelKey = Type.Static<typeof ModelKeySchema>

export const SimulatorRevisionSchema = Type.Integer({ minimum: 0 })
export type SimulatorRevision = Type.Static<typeof SimulatorRevisionSchema>

const SimulationSeedValueSchema = Type.Integer({
  minimum: 0,
  maximum: 4_294_967_295,
})
export const SimulationSeedSchema = Type.Tuple([
  SimulationSeedValueSchema,
  SimulationSeedValueSchema,
  SimulationSeedValueSchema,
  SimulationSeedValueSchema,
])
export type SimulationSeed = Type.Static<typeof SimulationSeedSchema>

export const PayloadReferenceSchema = Type.Object(
  {
    key: Type.String({ minLength: 1, maxLength: 1_024 }),
    sha256: Type.String({ pattern: "^[a-f0-9]{64}$" }),
    sizeBytes: Type.Integer({ minimum: 0 }),
    contentType: Type.Enum(["application/json", "text/plain"]),
  },
  { additionalProperties: false }
)
export type PayloadReference = Type.Static<typeof PayloadReferenceSchema>

export const SimulationParticipantSchema = Type.Object(
  {
    id: ParticipantIdSchema,
    modelKey: ModelKeySchema,
    gatewayModelId: Type.String({ minLength: 1, maxLength: 240 }),
    costPer1kInput: Type.Number({ minimum: 0 }),
    costPer1kOutput: Type.Number({ minimum: 0 }),
    role: Type.String({ minLength: 1, maxLength: 240 }),
    instructions: Type.Union([Type.String({ maxLength: 20_000 }), Type.Null()]),
  },
  { additionalProperties: false }
)
export type SimulationParticipant = Type.Static<
  typeof SimulationParticipantSchema
>

export const SimulationBrowserConfigurationSchema = Type.Object(
  {
    startPath: Type.String({
      minLength: 1,
      maxLength: 1_024,
      pattern: "^/(?!/)(?!.*(?:^|/)\\.\\.(?:/|$)).*$",
    }),
    viewport: Type.Object(
      {
        width: Type.Integer({ minimum: 320, maximum: 3_840 }),
        height: Type.Integer({ minimum: 320, maximum: 2_160 }),
      },
      { additionalProperties: false }
    ),
    timeoutMs: Type.Integer({ minimum: 60_000, maximum: 3_600_000 }),
  },
  { additionalProperties: false }
)
export type SimulationBrowserConfiguration = Type.Static<
  typeof SimulationBrowserConfigurationSchema
>

export const SimulationBrowserCapabilitySchema = Type.Object(
  { url: Type.String({ format: "uri", maxLength: 4_096 }) },
  { additionalProperties: false }
)
export type SimulationBrowserCapability = Type.Static<
  typeof SimulationBrowserCapabilitySchema
>

export const SimulatorInitializeRequestSchema = Type.Object(
  {
    sessionId: SimulationSessionIdSchema,
    participants: Type.Array(SimulationParticipantSchema, {
      minItems: 1,
      maxItems: 16,
    }),
    configuration: Type.Unknown(),
    seed: SimulationSeedSchema,
  },
  { additionalProperties: false }
)
export type SimulatorInitializeRequest = Type.Static<
  typeof SimulatorInitializeRequestSchema
>

export const ParticipantActivationLimitsSchema = Type.Object(
  {
    maxSteps: Type.Integer({ minimum: 1, maximum: 1_000 }),
    maxOutputTokens: Type.Integer({ minimum: 1, maximum: 1_000_000 }),
    maxToolCalls: Type.Integer({ minimum: 1 }),
    deadlineAt: Type.String({ format: "date-time" }),
  },
  { additionalProperties: false }
)
export type ParticipantActivationLimits = Type.Static<
  typeof ParticipantActivationLimitsSchema
>

export const SimulationRunScopeSchema = Type.Object(
  {
    userId: Type.String({ minLength: 1, maxLength: 128 }),
    simulationId: Type.String({ minLength: 1, maxLength: 128 }),
    releaseId: Type.Union([Type.String({ format: "uuid" }), Type.Null()]),
    simulationVersion: Type.String({ minLength: 1, maxLength: 128 }),
    runId: Type.String({ minLength: 1, maxLength: 128 }),
    trialId: Type.String({ minLength: 1, maxLength: 128 }),
    attemptId: Type.String({ minLength: 1, maxLength: 128 }),
    name: Type.String({ minLength: 1, maxLength: 240 }),
    objective: Type.String({ maxLength: 20_000 }),
    topology: Type.String({ minLength: 1, maxLength: 120 }),
  },
  { additionalProperties: false }
)
export type SimulationRunScope = Type.Static<typeof SimulationRunScopeSchema>

export const CreateSimulationSessionInputSchema = Type.Object(
  {
    sessionId: SimulationSessionIdSchema,
    deploymentId: SimulationDeploymentIdSchema,
    scope: SimulationRunScopeSchema,
    participants: Type.Array(SimulationParticipantSchema, {
      minItems: 1,
      maxItems: 16,
    }),
    configurationReference: PayloadReferenceSchema,
    simulator: Type.Object(
      {
        origin: Type.String({ format: "uri", maxLength: 2_048 }),
        invocationTokenCiphertext: Type.String({ minLength: 1 }),
        mcpPath: Type.String({ pattern: "^/", maxLength: 256 }),
        actionTools: Type.Array(Type.String({ minLength: 1, maxLength: 128 }), {
          minItems: 1,
          uniqueItems: true,
        }),
      },
      { additionalProperties: false }
    ),
    seed: SimulationSeedSchema,
    limits: ParticipantActivationLimitsSchema,
    deadlineAt: Type.String({ format: "date-time" }),
  },
  { additionalProperties: false }
)
export type CreateSimulationSessionInput = Type.Static<
  typeof CreateSimulationSessionInputSchema
>

export const SimulationPayloadWriteSchema = Type.Object(
  {
    artifactId: Type.String({ format: "uuid" }),
    scope: SimulationRunScopeSchema,
    sessionId: SimulationSessionIdSchema,
    participantId: Type.Union([ParticipantIdSchema, Type.Null()]),
    activationId: Type.Union([Type.String({ format: "uuid" }), Type.Null()]),
    evalId: Type.Union([
      Type.String({ minLength: 1, maxLength: 128 }),
      Type.Null(),
    ]),
    name: Type.String({ minLength: 1, maxLength: 240 }),
    kind: Type.String({ minLength: 1, maxLength: 120 }),
    purpose: Type.String({ minLength: 1, maxLength: 240 }),
    field: Type.String({ minLength: 1, maxLength: 120 }),
    contentType: Type.Enum(["application/json", "text/plain"]),
    sizeBytes: Type.Integer({ minimum: 0 }),
    sha256: Type.String({ pattern: "^[a-f0-9]{64}$" }),
  },
  { additionalProperties: false }
)
export type SimulationPayloadWrite = Type.Static<
  typeof SimulationPayloadWriteSchema
>

export interface SimulationPayloadStoreRpc {
  storeSimulationPayload(
    input: SimulationPayloadWrite,
    body: ReadableStream<Uint8Array>
  ): Promise<PayloadReference>
  readSimulationPayload(
    reference: PayloadReference
  ): Promise<ReadableStream<Uint8Array>>
}

export function simulationPayloadObjectKey(
  input: SimulationPayloadWrite
): string {
  return [
    "v1",
    "users",
    safeKeyPart(input.scope.userId),
    "simulations",
    safeKeyPart(input.scope.simulationId),
    "runs",
    safeKeyPart(input.scope.runId),
    "trials",
    safeKeyPart(input.scope.trialId),
    "attempts",
    safeKeyPart(input.scope.attemptId),
    "artifacts",
    safeKeyPart(input.artifactId),
    safeKeyPart(input.field),
    `${input.sha256}.${input.contentType === "application/json" ? "json" : "txt"}`,
  ].join("/")
}

export const SimulationControlPlaneProjectionSchema = Type.Object(
  {
    scope: SimulationRunScopeSchema,
    sessionId: SimulationSessionIdSchema,
    status: Type.Enum([
      "initializing",
      "running",
      "completed",
      "failed",
      "cancelled",
    ]),
    simulatorRevision: SimulatorRevisionSchema,
    winnerParticipantIds: Type.Array(ParticipantIdSchema, {
      uniqueItems: true,
      maxItems: 16,
    }),
    loserParticipantIds: Type.Array(ParticipantIdSchema, {
      uniqueItems: true,
      maxItems: 16,
    }),
    failureMessage: Type.Union([Type.String(), Type.Null()]),
    startedAt: Type.Union([Type.String({ format: "date-time" }), Type.Null()]),
    completedAt: Type.Union([
      Type.String({ format: "date-time" }),
      Type.Null(),
    ]),
    participants: Type.Array(
      Type.Object(
        {
          id: ParticipantIdSchema,
          modelKey: ModelKeySchema,
          role: Type.String({ minLength: 1, maxLength: 240 }),
          status: Type.String({ minLength: 1, maxLength: 64 }),
          inputTokens: Type.Integer({ minimum: 0 }),
          outputTokens: Type.Integer({ minimum: 0 }),
          toolCallCount: Type.Integer({ minimum: 0 }),
          costUsd: Type.Number({ minimum: 0 }),
        },
        { additionalProperties: false }
      ),
      { minItems: 1, maxItems: 16 }
    ),
    activations: Type.Array(
      Type.Object(
        {
          id: Type.String({ format: "uuid" }),
          participantId: ParticipantIdSchema,
          ordinal: Type.Integer({ minimum: 1 }),
          simulatorRevision: SimulatorRevisionSchema,
          status: Type.String({ minLength: 1, maxLength: 64 }),
          committedToolCallId: Type.Union([Type.String(), Type.Null()]),
          committedToolName: Type.Union([Type.String(), Type.Null()]),
          finishReason: Type.Union([Type.String(), Type.Null()]),
          reasoningAvailable: Type.Boolean(),
          inputTokens: Type.Integer({ minimum: 0 }),
          outputTokens: Type.Integer({ minimum: 0 }),
          toolCallCount: Type.Integer({ minimum: 0 }),
          costUsd: Type.Number({ minimum: 0 }),
          failureMessage: Type.Union([Type.String(), Type.Null()]),
          startedAt: Type.String({ format: "date-time" }),
          completedAt: Type.Union([
            Type.String({ format: "date-time" }),
            Type.Null(),
          ]),
        },
        { additionalProperties: false }
      ),
      { maxItems: 10_000 }
    ),
  },
  { additionalProperties: false }
)
export type SimulationControlPlaneProjection = Type.Static<
  typeof SimulationControlPlaneProjectionSchema
>

export interface SimulationControlPlaneStoreRpc {
  syncSimulationRun(input: SimulationControlPlaneProjection): Promise<void>
}

export function parseSimulationPayloadWrite(
  input: unknown
): SimulationPayloadWrite {
  return parseSchema(
    SimulationPayloadWriteSchema,
    input,
    "Simulation payload write metadata is invalid."
  )
}

export function parseSimulationControlPlaneProjection(
  input: unknown
): SimulationControlPlaneProjection {
  return parseSchema(
    SimulationControlPlaneProjectionSchema,
    input,
    "Simulation control-plane projection is invalid."
  )
}

export function parsePayloadReference(input: unknown): PayloadReference {
  return parseSchema(
    PayloadReferenceSchema,
    input,
    "Simulation payload reference is invalid."
  )
}

function safeKeyPart(value: string): string {
  const safe = value.replaceAll(/[^A-Za-z0-9._-]/g, "-").slice(0, 120)
  return safe || "payload"
}

export const CreateSimulationSessionResultSchema = Type.Object(
  {
    sessionId: SimulationSessionIdSchema,
    status: Type.Literal("initializing"),
    created: Type.Boolean(),
  },
  { additionalProperties: false }
)
export type CreateSimulationSessionResult = Type.Static<
  typeof CreateSimulationSessionResultSchema
>

export const StartSimulationResultSchema = Type.Union([
  Type.Object(
    {
      started: Type.Literal(true),
      status: Type.Literal("running"),
    },
    { additionalProperties: false }
  ),
  Type.Object(
    {
      started: Type.Literal(false),
      status: Type.Enum(["running", "completed", "failed", "cancelled"]),
    },
    { additionalProperties: false }
  ),
])
export type StartSimulationResult = Type.Static<
  typeof StartSimulationResultSchema
>

export const SimulatorInitializationResultSchema = Type.Object(
  {
    externalId: Type.String({ minLength: 1, maxLength: 512 }),
    revision: SimulatorRevisionSchema,
  },
  { additionalProperties: false }
)
export type SimulatorInitializationResult = Type.Static<
  typeof SimulatorInitializationResultSchema
>

export const SimulationRuntimeHealthSchema = Type.Object(
  {
    ok: Type.Literal(true),
    name: Type.String({ minLength: 1, maxLength: 128 }),
    version: Type.String({ minLength: 1, maxLength: 128 }),
    protocol: Type.Literal("trunchbull-simulation-v1"),
    mcpEndpoint: Type.String({ pattern: "^/", maxLength: 256 }),
    tools: Type.Array(Type.String({ minLength: 1, maxLength: 128 }), {
      minItems: 1,
      uniqueItems: true,
    }),
    actionTools: Type.Array(Type.String({ minLength: 1, maxLength: 128 }), {
      minItems: 1,
      uniqueItems: true,
    }),
    browser: Type.Union([SimulationBrowserConfigurationSchema, Type.Null()]),
  },
  { additionalProperties: false }
)
export type SimulationRuntimeHealth = Type.Static<
  typeof SimulationRuntimeHealthSchema
>

const EmptyReadyParticipantsSchema = Type.Array(ParticipantIdSchema, {
  maxItems: 0,
})

export const SimulatorStatusSchema = Type.Union([
  Type.Object(
    {
      state: Type.Literal("waiting"),
      revision: SimulatorRevisionSchema,
      readyParticipants: EmptyReadyParticipantsSchema,
    },
    { additionalProperties: false }
  ),
  Type.Object(
    {
      state: Type.Literal("action_required"),
      revision: SimulatorRevisionSchema,
      readyParticipants: Type.Array(ParticipantIdSchema, {
        minItems: 1,
        uniqueItems: true,
      }),
    },
    { additionalProperties: false }
  ),
  Type.Object(
    {
      state: Type.Literal("completed"),
      revision: SimulatorRevisionSchema,
      readyParticipants: EmptyReadyParticipantsSchema,
    },
    { additionalProperties: false }
  ),
  Type.Object(
    {
      state: Type.Literal("failed"),
      revision: SimulatorRevisionSchema,
      readyParticipants: EmptyReadyParticipantsSchema,
      message: Type.String({ minLength: 1, maxLength: 4_000 }),
    },
    { additionalProperties: false }
  ),
])
export type SimulatorStatus = Type.Static<typeof SimulatorStatusSchema>

export const SimulationActionResultSchema = Type.Union([
  Type.Object(
    {
      status: Type.Literal("committed"),
      revision: SimulatorRevisionSchema,
      output: Type.Unknown(),
    },
    { additionalProperties: false }
  ),
  Type.Object(
    {
      status: Type.Literal("rejected"),
      revision: SimulatorRevisionSchema,
      message: Type.String({ minLength: 1, maxLength: 4_000 }),
      output: Type.Unknown(),
    },
    { additionalProperties: false }
  ),
])
export type SimulationActionResult = Type.Static<
  typeof SimulationActionResultSchema
>

export const ParticipantUsageSchema = Type.Object(
  {
    inputTokens: Type.Integer({ minimum: 0 }),
    outputTokens: Type.Integer({ minimum: 0 }),
    toolCallCount: Type.Integer({ minimum: 0 }),
    costUsd: Type.Number({ minimum: 0 }),
  },
  { additionalProperties: false }
)
export type ParticipantUsage = Type.Static<typeof ParticipantUsageSchema>

export const ModelFailureEventSchema = Type.Object(
  {
    sessionId: SimulationSessionIdSchema,
    evalId: Type.Union([
      Type.String({ minLength: 1, maxLength: 128 }),
      Type.Null(),
    ]),
    participantId: ParticipantIdSchema,
    activationId: Type.String({ format: "uuid" }),
    simulatorRevision: SimulatorRevisionSchema,
    attempt: Type.Integer({ minimum: 1 }),
    retryable: Type.Boolean(),
    code: Type.Enum([
      "provider_error",
      "timeout",
      "step_limit",
      "token_limit",
      "tool_call_limit",
      "invalid_response",
      "interrupted",
    ]),
    message: Type.String({ minLength: 1, maxLength: 4_000 }),
  },
  { additionalProperties: false }
)
export type ModelFailureEvent = Type.Static<typeof ModelFailureEventSchema>

export const ModelFailureDispositionSchema = Type.Union([
  Type.Object(
    { action: Type.Literal("retry_activation") },
    { additionalProperties: false }
  ),
  Type.Object(
    { action: Type.Literal("continue_simulation") },
    { additionalProperties: false }
  ),
  Type.Object(
    {
      action: Type.Literal("fail_simulation"),
      reason: Type.String({ minLength: 1, maxLength: 4_000 }),
    },
    { additionalProperties: false }
  ),
  Type.Object(
    {
      action: Type.Literal("resolve_simulation"),
      winnerParticipantIds: Type.Array(ParticipantIdSchema, {
        minItems: 1,
        uniqueItems: true,
      }),
      loserParticipantIds: Type.Array(ParticipantIdSchema, {
        minItems: 1,
        uniqueItems: true,
      }),
      forfeitedParticipantIds: Type.Array(ParticipantIdSchema, {
        uniqueItems: true,
      }),
      reason: Type.String({ minLength: 1, maxLength: 4_000 }),
      runEval: Type.Union([
        Type.String({ minLength: 1, maxLength: 128 }),
        Type.Literal(false),
      ]),
    },
    { additionalProperties: false }
  ),
])
export type ModelFailureDisposition = Type.Static<
  typeof ModelFailureDispositionSchema
>

export function parseModelFailureEvent(input: unknown): ModelFailureEvent {
  return parseSchema(
    ModelFailureEventSchema,
    input,
    "Model failure event is invalid."
  )
}

export function parseModelFailureDisposition(
  input: unknown
): ModelFailureDisposition {
  const disposition = parseSchema(
    ModelFailureDispositionSchema,
    input,
    "Model failure disposition is invalid."
  )
  if (
    disposition.action === "resolve_simulation" &&
    disposition.winnerParticipantIds.some((participantId) =>
      disposition.loserParticipantIds.includes(participantId)
    )
  ) {
    throw new TypeError("A participant cannot both win and lose.")
  }
  return disposition
}

export const ActivateParticipantInputSchema = Type.Object(
  {
    sessionId: SimulationSessionIdSchema,
    participantId: ParticipantIdSchema,
    simulatorRevision: SimulatorRevisionSchema,
  },
  { additionalProperties: false }
)
export type ActivateParticipantInput = Type.Static<
  typeof ActivateParticipantInputSchema
>

export const ParticipantActivationResultSchema = Type.Union([
  Type.Object(
    {
      kind: Type.Literal("committed"),
      participantId: ParticipantIdSchema,
      simulatorRevision: SimulatorRevisionSchema,
      conversationReference: PayloadReferenceSchema,
      transcriptReference: PayloadReferenceSchema,
      committedToolCallId: Type.String({ minLength: 1 }),
      usage: ParticipantUsageSchema,
    },
    { additionalProperties: false }
  ),
  Type.Object(
    {
      kind: Type.Literal("skipped"),
      participantId: ParticipantIdSchema,
      reason: Type.Enum(["not_ready", "already_claimed"]),
    },
    { additionalProperties: false }
  ),
  Type.Object(
    {
      kind: Type.Literal("exhausted"),
      participantId: ParticipantIdSchema,
      simulatorRevision: SimulatorRevisionSchema,
      conversationReference: PayloadReferenceSchema,
      transcriptReference: PayloadReferenceSchema,
      reason: Type.Enum([
        "step_limit",
        "output_token_limit",
        "tool_call_limit",
        "deadline",
        "model_stopped",
      ]),
      usage: ParticipantUsageSchema,
      disposition: Type.Optional(ModelFailureDispositionSchema),
    },
    { additionalProperties: false }
  ),
  Type.Object(
    {
      kind: Type.Literal("failed"),
      participantId: ParticipantIdSchema,
      simulatorRevision: SimulatorRevisionSchema,
      message: Type.String({ minLength: 1, maxLength: 4_000 }),
      retryable: Type.Boolean(),
      disposition: Type.Optional(ModelFailureDispositionSchema),
    },
    { additionalProperties: false }
  ),
])
export type ParticipantActivationResult = Type.Static<
  typeof ParticipantActivationResultSchema
>

export const SimulationResultSchema = Type.Object(
  {
    winnerParticipantId: Type.Union([ParticipantIdSchema, Type.Null()]),
    participantScores: Type.Record(Type.String(), Type.Number()),
    simulatorRevision: SimulatorRevisionSchema,
    metadataReference: Type.Union([PayloadReferenceSchema, Type.Null()]),
  },
  { additionalProperties: false }
)
export type SimulationResult = Type.Static<typeof SimulationResultSchema>

export const SimulationCleanupResultSchema = Type.Object(
  {
    sessionId: SimulationSessionIdSchema,
    adapterTerminated: Type.Boolean(),
    containerReleased: Type.Boolean(),
    capabilitiesRevoked: Type.Boolean(),
    disposition: Type.Enum([
      "succeeded",
      "partially_succeeded",
      "already_clean",
    ]),
  },
  { additionalProperties: false }
)
export type SimulationCleanupResult = Type.Static<
  typeof SimulationCleanupResultSchema
>

export const CancelSimulationInputSchema = Type.Object(
  {
    sessionId: SimulationSessionIdSchema,
    reason: Type.String({ minLength: 1, maxLength: 2_000 }),
  },
  { additionalProperties: false }
)
export type CancelSimulationInput = Type.Static<
  typeof CancelSimulationInputSchema
>

export const CancelSimulationResultSchema = Type.Object(
  {
    sessionId: SimulationSessionIdSchema,
    cancelled: Type.Boolean(),
    status: Type.Enum(["cancelled", "completed", "failed"]),
    cleanup: SimulationCleanupResultSchema,
  },
  { additionalProperties: false }
)
export type CancelSimulationResult = Type.Static<
  typeof CancelSimulationResultSchema
>

export const WakeSimulationInputSchema = Type.Object(
  {
    sessionId: SimulationSessionIdSchema,
    simulatorRevision: SimulatorRevisionSchema,
  },
  { additionalProperties: false }
)
export type WakeSimulationInput = Type.Static<typeof WakeSimulationInputSchema>

export const WakeSimulationResultSchema = Type.Object(
  { accepted: Type.Boolean() },
  { additionalProperties: false }
)
export type WakeSimulationResult = Type.Static<
  typeof WakeSimulationResultSchema
>

export const SimulationSessionStatusSchema = Type.Enum([
  "initializing",
  "running",
  "completing",
  "completed",
  "cancelling",
  "cancelled",
  "failed",
])
export type SimulationSessionStatus = Type.Static<
  typeof SimulationSessionStatusSchema
>

export const SimulationParticipantStatusSchema = Type.Enum([
  "waiting",
  "ready",
  "activating",
  "committed",
  "completed",
  "failed",
  "cancelled",
])
export type SimulationParticipantStatus = Type.Static<
  typeof SimulationParticipantStatusSchema
>

export const SimulationParticipantSnapshotSchema = Type.Object(
  {
    id: ParticipantIdSchema,
    modelKey: ModelKeySchema,
    status: SimulationParticipantStatusSchema,
    activationRevision: SimulatorRevisionSchema,
    usage: ParticipantUsageSchema,
  },
  { additionalProperties: false }
)
export type SimulationParticipantSnapshot = Type.Static<
  typeof SimulationParticipantSnapshotSchema
>

export const SimulationSnapshotSchema = Type.Object(
  {
    sessionId: SimulationSessionIdSchema,
    status: SimulationSessionStatusSchema,
    simulatorRevision: SimulatorRevisionSchema,
    readyParticipants: Type.Array(ParticipantIdSchema, { uniqueItems: true }),
    participants: Type.Array(SimulationParticipantSnapshotSchema),
    resultReference: Type.Union([PayloadReferenceSchema, Type.Null()]),
    failureMessage: Type.Union([Type.String(), Type.Null()]),
    startedAt: Type.Union([Type.String({ format: "date-time" }), Type.Null()]),
    completedAt: Type.Union([
      Type.String({ format: "date-time" }),
      Type.Null(),
    ]),
  },
  { additionalProperties: false }
)
export type SimulationSnapshot = Type.Static<typeof SimulationSnapshotSchema>

export function parseCreateSimulationSessionInput(
  input: unknown
): CreateSimulationSessionInput {
  const parsed = parseSchema(
    CreateSimulationSessionInputSchema,
    input,
    "Simulation session input is invalid."
  )
  const participantIds = parsed.participants.map(
    (participant) => participant.id
  )
  if (new Set(participantIds).size !== participantIds.length) {
    throw new TypeError("Simulation participant IDs must be unique.")
  }
  if (Date.parse(parsed.limits.deadlineAt) > Date.parse(parsed.deadlineAt)) {
    throw new TypeError(
      "Participant activation deadline cannot exceed the session deadline."
    )
  }
  return parsed
}

export function parseSimulationSessionId(input: unknown): SimulationSessionId {
  return parseSchema(
    SimulationSessionIdSchema,
    input,
    "Simulation session ID is invalid."
  )
}

export function parseSimulationBrowserCapability(
  input: unknown
): SimulationBrowserCapability {
  return parseSchema(
    SimulationBrowserCapabilitySchema,
    input,
    "Simulation browser capability is invalid."
  )
}

export function parseSimulatorInitializeRequest(
  input: unknown
): SimulatorInitializeRequest {
  return parseSchema(
    SimulatorInitializeRequestSchema,
    input,
    "Simulator initialization request is invalid."
  )
}

export function parseActivateParticipantInput(
  input: unknown
): ActivateParticipantInput {
  return parseSchema(
    ActivateParticipantInputSchema,
    input,
    "Participant activation input is invalid."
  )
}

export function parseWakeSimulationInput(input: unknown): WakeSimulationInput {
  return parseSchema(
    WakeSimulationInputSchema,
    input,
    "Simulation wake input is invalid."
  )
}

export function parseCancelSimulationInput(
  input: unknown
): CancelSimulationInput {
  return parseSchema(
    CancelSimulationInputSchema,
    input,
    "Simulation cancellation input is invalid."
  )
}

export function parseSimulatorInitializationResult(
  input: unknown
): SimulatorInitializationResult {
  return parseSchema(
    SimulatorInitializationResultSchema,
    input,
    "Simulator initialization result is invalid."
  )
}

export function parseSimulationRuntimeHealth(
  input: unknown
): SimulationRuntimeHealth {
  return parseSchema(
    SimulationRuntimeHealthSchema,
    input,
    "Simulation runtime health response is invalid."
  )
}

export function parseSimulatorStatus(input: unknown): SimulatorStatus {
  return parseSchema(
    SimulatorStatusSchema,
    input,
    "Simulator status is invalid."
  )
}

export function parseSimulationActionResult(
  input: unknown
): SimulationActionResult {
  return parseSchema(
    SimulationActionResultSchema,
    input,
    "Simulation action result is invalid."
  )
}

export function parseSimulationResult(input: unknown): SimulationResult {
  return parseSchema(
    SimulationResultSchema,
    input,
    "Simulation result is invalid."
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
