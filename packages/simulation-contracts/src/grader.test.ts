import assert from "node:assert/strict"
import test from "node:test"
import * as root from "./index.ts"
import {
  GRADER_CONTAINER_PORT,
  GRADER_PROTOCOL_VERSION,
  GRADER_REQUEST_TIMEOUT_MS,
  GraderProtocolError,
  MAX_GRADER_DETAILS_BYTES,
  MAX_GRADER_INLINE_ATTACHMENT_BYTES,
  MAX_GRADER_REQUEST_BYTES,
  MAX_GRADER_RESPONSE_BYTES,
  isGraderEvaluateRequest,
  normalizeGraderEvaluateResponse,
  unknownGraderResponseKeys,
  type GraderEvaluateRequest,
} from "./grader.ts"

const request: GraderEvaluateRequest = {
  protocolVersion: 1,
  caseId: "page-1",
  output: "text",
  caseData: { ruleKey: "doc-1" },
  attachments: [
    {
      path: "documents/page-1.pdf",
      mediaType: "application/pdf",
      sha256: "a".repeat(64),
      sizeBytes: 12,
    },
  ],
  toolCalls: [],
  finishReason: "stop",
  usage: { inputTokens: 1, outputTokens: 2 },
}

test("the grader protocol limits are the platform's", () => {
  assert.equal(GRADER_PROTOCOL_VERSION, 1)
  assert.equal(GRADER_CONTAINER_PORT, 8080)
  assert.equal(GRADER_REQUEST_TIMEOUT_MS, 60_000)
  assert.equal(MAX_GRADER_REQUEST_BYTES, 8_000_000)
  assert.equal(MAX_GRADER_RESPONSE_BYTES, 64_000)
  assert.equal(MAX_GRADER_DETAILS_BYTES, 32_000)
  assert.equal(MAX_GRADER_INLINE_ATTACHMENT_BYTES, 4_500_000)
})

test("the package root exports the grader protocol", () => {
  assert.equal(root.isGraderEvaluateRequest, isGraderEvaluateRequest)
  assert.equal(
    root.normalizeGraderEvaluateResponse,
    normalizeGraderEvaluateResponse
  )
  assert.equal(root.GraderProtocolError, GraderProtocolError)
})

test("grader requests accept the platform shape and refuse other shapes", () => {
  assert.equal(isGraderEvaluateRequest(request), true)
  assert.equal(
    isGraderEvaluateRequest({
      ...request,
      documentParser: {
        provider: "llamaparse",
        pipeline: "agentic",
        result: { job: { status: "COMPLETED" } },
      },
    }),
    true
  )
  assert.equal(
    isGraderEvaluateRequest({
      ...request,
      normalizedToolCalls: [],
      attachments: [{ ...request.attachments[0]!, contentBase64: "JVBERi0=" }],
      usage: { ...request.usage, costUsd: 0.0012 },
    }),
    true
  )
  assert.equal(
    isGraderEvaluateRequest({ ...request, protocolVersion: 2 }),
    false
  )
  assert.equal(isGraderEvaluateRequest({ ...request, caseId: "" }), false)
  const { caseData: _caseData, ...withoutCaseData } = request
  assert.equal(isGraderEvaluateRequest(withoutCaseData), false)
  assert.equal(
    isGraderEvaluateRequest({
      ...request,
      attachments: [{ ...request.attachments[0]!, sizeBytes: 0 }],
    }),
    false
  )
})

test("grader responses normalize exactly as the platform scores them", () => {
  assert.deepEqual(normalizeGraderEvaluateResponse({ score: 0.25 }), {
    score: 0.25,
    passed: false,
    message: null,
    details: null,
  })
  assert.equal(normalizeGraderEvaluateResponse({ score: 1 }).passed, true)
  assert.equal(
    normalizeGraderEvaluateResponse({ score: 1, message: "x".repeat(3_000) })
      .message?.length,
    2_000
  )
  assert.deepEqual(
    normalizeGraderEvaluateResponse({
      score: 0.5,
      extra: 1,
      metrics: { f1: 1 },
    }),
    {
      score: 0.5,
      passed: false,
      message: null,
      details: null,
      metrics: { f1: 1 },
    }
  )
  assert.deepEqual(unknownGraderResponseKeys({ score: 0.5, extra: 1 }), [
    "extra",
  ])
  assert.throws(
    () => normalizeGraderEvaluateResponse({ score: 2 }),
    /"score" must be a number between 0 and 1, not 2/
  )
  for (const value of [{ passed: true }, "1", null]) {
    assert.throws(
      () => normalizeGraderEvaluateResponse(value),
      GraderProtocolError
    )
  }
})
