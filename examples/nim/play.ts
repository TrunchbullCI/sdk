import { spawn } from "node:child_process"
import { createInterface } from "node:readline"
import simulation from "./simulation.config.ts"

const driver = spawn(process.execPath, [simulation.driver.entrypoint], {
  cwd: import.meta.dirname,
  stdio: ["pipe", "pipe", "inherit"],
})
const lines = createInterface({ input: driver.stdout })[Symbol.asyncIterator]()

async function request(method: string, params: unknown = {}): Promise<any> {
  driver.stdin.write(`${JSON.stringify({ id: method, method, params })}\n`)
  for (;;) {
    const line = await lines.next()
    if (line.done) throw new Error("The driver exited early.")
    const message = JSON.parse(line.value)
    if (message.type === "event") {
      console.log(`driver requested eval: ${message.event.evalId}`)
    } else if (message.ok) {
      return message.result
    } else {
      throw new Error(message.error.message)
    }
  }
}

const strategies: Record<string, (stones: number) => number> = {
  first: (stones) => stones % 4 || 1,
  second: (stones) => Math.min(stones, 1 + Math.floor(Math.random() * 3)),
}

await request("start", {
  sessionId: "local-game",
  seed: 1,
  participants: Object.keys(simulation.models).map((id) => ({ id, role: id })),
  configuration: {},
})

for (;;) {
  const status = await request("status")
  if (status.state === "completed") break
  const participantId: string = status.readyParticipantIds[0]
  const { stones } = await request("observe", { participantId })
  const choice = String(strategies[participantId]!(stones))
  console.log(`${participantId} sees ${stones} stones, takes ${choice}`)
  await request("dispatch", { participantId, action: { choice } })
}

const stage = simulation.evals.stages[0]
const result = await request("snapshot")
console.log("grade:", await stage.grade({ stageId: stage.id, result }))

await request("stop")
driver.stdin.end()
