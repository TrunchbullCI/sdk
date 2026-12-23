import assert from "node:assert/strict"
import test from "node:test"
import { artifactView } from "./artifact-view.ts"

test("turn artifact views preserve semantic selections and reject duplicate participants", () => {
  const view = artifactView.turns({
    participants: ["player1", "player2"],
    turns: [
      {
        id: "turn-1",
        label: "Turn 1",
        turn: 1,
        decisions: [
          {
            ref: { participantId: "player1", ordinal: 0 },
            phase: "action",
            selection: {
              value: "move 1",
              label: "Megahorn",
              kind: "move",
            },
            alternatives: [],
          },
        ],
      },
    ],
  })

  assert.equal(view.kind, "turns")
  assert.equal(view.turns[0]?.decisions[0]?.selection.label, "Megahorn")
  assert.throws(
    () =>
      artifactView.turns({ participants: ["player1", "player1"], turns: [] }),
    /Turn artifact view is invalid/u
  )
})
