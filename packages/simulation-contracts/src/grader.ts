import { Type } from "typebox"
import { Check } from "typebox/value"

// The wire protocol between Trunchbull and a benchmark's grader container.
// The platform posts one request per graded trial to the container's
// `POST /evaluate` on port 8080 and waits for `GET /health` to answer 2xx
// before the first request. The JSON Schema documents published at
// https://trunchbull.dev/schemas/grader/v1/ are generated from these schemas.
export const GRADER_PROTOCOL_VERSION = 1
export const GRADER_CONTAINER_PORT = 8080
export const GRADER_REQUEST_TIMEOUT_MS = 60_000
export const MAX_GRADER_REQUEST_BYTES = 8_000_000
export const MAX_GRADER_RESPONSE_BYTES = 64_000
export const MAX_GRADER_DETAILS_BYTES = 32_000
// The raw attachment bytes a case may send inline to its grader. Base64 makes
// them 6 MB, which leaves 2 MB of the request for the output and case data.
export const MAX_GRADER_INLINE_ATTACHMENT_BYTES = 4_500_000

const JsonValueSchema = Type.Unknown()

export const GraderEvaluateRequestSchema = Type.Object(
  {
    protocolVersion: Type.Literal(GRADER_PROTOCOL_VERSION),
    caseId: Type.String({ minLength: 1, maxLength: 240 }),
    output: Type.String(),
    caseData: JsonValueSchema,
    attachments: Type.Array(
      Type.Object(
        {
          path: Type.String({ minLength: 1, maxLength: 500 }),
          mediaType: Type.String({ minLength: 1, maxLength: 100 }),
          sha256: Type.String({ pattern: "^[a-f0-9]{64}$" }),
          sizeBytes: Type.Integer({ minimum: 1 }),
          // The file itself, base64, when the case declares
          // `attachmentContent: true`. Graders that do not know it ignore it.
          contentBase64: Type.Optional(Type.String()),
        },
        { additionalProperties: false }
      ),
      { maxItems: 8 }
    ),
    toolCalls: Type.Array(JsonValueSchema),
    // The same tool calls evaluate functions receive, with step positions
    // and invocation statuses. Added after protocol 1 shipped, so graders
    // that do not know the field ignore it.
    normalizedToolCalls: Type.Optional(Type.Array(JsonValueSchema)),
    finishReason: Type.String({ maxLength: 64 }),
    usage: Type.Object(
      {
        inputTokens: Type.Integer({ minimum: 0 }),
        outputTokens: Type.Integer({ minimum: 0 }),
        costUsd: Type.Optional(Type.Number({ minimum: 0 })),
      },
      { additionalProperties: false }
    ),
    // Present when the trial's subject is a parser system (parser/…):
    // the parser's own result document, unmodified, and the upstream
    // pipeline whose settings produced it. `output` then holds a readable
    // rendering only. Graders that do not know the field ignore it.
    documentParser: Type.Optional(
      Type.Object(
        {
          provider: Type.Literal("llamaparse"),
          pipeline: Type.String({ minLength: 1, maxLength: 128 }),
          result: Type.Record(Type.String(), Type.Unknown()),
        },
        { additionalProperties: false }
      )
    ),
  },
  { additionalProperties: false }
)

// Unknown keys are ignored rather than failing the trial; the known ones
// stay strict. `metrics` is checked by the caller against the benchmark's
// declared metric keys, exactly like an evaluate function's.
export const GraderEvaluateResponseSchema = Type.Object({
  score: Type.Number({ minimum: 0, maximum: 1 }),
  passed: Type.Optional(Type.Boolean()),
  message: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  details: Type.Optional(JsonValueSchema),
  metrics: Type.Optional(JsonValueSchema),
})

const GRADER_RESPONSE_KEYS = new Set(
  Object.keys(GraderEvaluateResponseSchema.properties)
)

export type GraderEvaluateRequest = Type.Static<
  typeof GraderEvaluateRequestSchema
>

export type GraderEvaluateResponse = Type.Static<
  typeof GraderEvaluateResponseSchema
>

export interface GraderEvaluation {
  score: number
  passed: boolean
  message: string | null
  details: unknown
  // Present when the grader returned metrics; not yet checked against the
  // benchmark's declared metric keys.
  metrics?: unknown
}

export class GraderProtocolError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "GraderProtocolError"
  }
}

/**
 * Validates a decoded grader response. The score is kept exactly as returned;
 * `passed` defaults to a perfect score rather than a reward threshold.
 */
export function normalizeGraderEvaluateResponse(
  value: unknown
): GraderEvaluation {
  const problem = graderResponseProblem(value)
  if (problem || !Check(GraderEvaluateResponseSchema, value)) {
    throw new GraderProtocolError(problem ?? "The grader response is invalid.")
  }
  const details = value.details ?? null
  if (
    new TextEncoder().encode(JSON.stringify(details)).byteLength >
    MAX_GRADER_DETAILS_BYTES
  ) {
    throw new GraderProtocolError("Grader details exceed 32 KB.")
  }
  const message = value.message ?? null
  return {
    score: value.score,
    passed: value.passed ?? value.score >= 1,
    message: message === null ? null : message.slice(0, 2_000),
    details,
    ...(value.metrics === undefined ? {} : { metrics: value.metrics }),
  }
}

function describedValue(value: unknown) {
  const json = JSON.stringify(value) ?? String(value)
  return json.length <= 80 ? json : `${json.slice(0, 79)}…`
}

// Names the first field that breaks the response contract.
function graderResponseProblem(value: unknown): string | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return `The grader response must be a JSON object, not ${describedValue(value)}.`
  }
  const response = value as Record<string, unknown>
  if (!("score" in response)) {
    return 'The grader response has no "score".'
  }
  if (
    typeof response.score !== "number" ||
    !Number.isFinite(response.score) ||
    response.score < 0 ||
    response.score > 1
  ) {
    return `The grader response "score" must be a number between 0 and 1, not ${describedValue(response.score)}.`
  }
  if (response.passed !== undefined && typeof response.passed !== "boolean") {
    return `The grader response "passed" must be a boolean, not ${describedValue(response.passed)}.`
  }
  if (
    response.message !== undefined &&
    response.message !== null &&
    typeof response.message !== "string"
  ) {
    return `The grader response "message" must be a string or null, not ${describedValue(response.message)}.`
  }
  return null
}

/** Keys of a grader response that the protocol does not define. */
export function unknownGraderResponseKeys(value: unknown): string[] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return []
  }
  return Object.keys(value).filter((key) => !GRADER_RESPONSE_KEYS.has(key))
}

export function isGraderEvaluateRequest(
  value: unknown
): value is GraderEvaluateRequest {
  return Check(GraderEvaluateRequestSchema, value)
}
