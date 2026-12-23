import assert from "node:assert/strict"
import test from "node:test"
import { artifact } from "./artifact.ts"

test("artifact creates a nameable custom evidence descriptor", () => {
  const descriptor = artifact(
    {
      source: { path: "artifacts/purchase-receipt.pdf" },
      mediaType: "application/pdf",
      purpose: "grader_evidence",
      metadata: { orderId: "order-42" },
    },
    { name: "Purchase receipt", idempotencyKey: "receipt-order-42" }
  )

  assert.deepEqual(descriptor, {
    kind: "custom_evidence",
    name: "Purchase receipt",
    source: { path: "artifacts/purchase-receipt.pdf" },
    mediaType: "application/pdf",
    purpose: "grader_evidence",
    metadata: { orderId: "order-42" },
    idempotencyKey: "receipt-order-42",
  })
})
