import { candidateModel, createSim, defineEvals } from "@trunchbull/simulation"
import { z } from "zod"

const Result = z.object({
  ended: z.boolean(),
  scores: z.record(z.string(), z.number()),
})

export default createSim({
  name: "nim",
  version: "1.0.0",
  build: { script: "build" },
  driver: "dist/driver.js",
  models: {
    first: candidateModel(),
    second: candidateModel(),
  },
  evals: defineEvals([
    {
      id: "last-stone",
      task: "Take the last stone.",
      grade: ({ result }) => {
        const { ended, scores } = Result.parse(result)
        return { participantScores: scores, passed: ended }
      },
    },
  ]),
})
