import { runEval } from "@trunchbull/simulation"
import type { SimulationDriverHandlers } from "@trunchbull/simulation/driver"
import { z } from "zod"

const actionSchema = z.object({
  choice: z.enum(["1", "2", "3"]).transform(Number),
})
const configurationSchema = z.object({
  stones: z.number().int().positive().default(21),
})
export const schemas = { actionSchema, configurationSchema }

interface Game {
  players: string[]
  stones: number
  turn: number
  winner: string | null
}

const nextPlayer = (game: Game) => game.players[game.turn % game.players.length]

export const handlers: SimulationDriverHandlers<
  Game,
  z.infer<typeof configurationSchema>,
  z.infer<typeof actionSchema>
> = {
  start: ({ participants, configuration }) => ({
    players: participants.map(({ id }) => id),
    stones: configuration.stones,
    turn: 0,
    winner: null,
  }),

  observe: ({ runtime: game }) => ({
    revision: game.turn,
    rules: "Take 1, 2 or 3 stones. Whoever takes the last stone wins.",
    stones: game.stones,
    legalActions: ["1", "2", "3"].slice(0, game.stones),
  }),

  async dispatch({ runtime: game, participantId, action }) {
    if (game.winner !== null || participantId !== nextPlayer(game)) {
      return {
        status: "rejected",
        revision: game.turn,
        message: "Not your turn.",
      }
    }
    if (action.choice > game.stones) {
      return {
        status: "rejected",
        revision: game.turn,
        message: "Too few stones left.",
      }
    }
    game.stones -= action.choice
    game.turn += 1
    if (game.stones === 0) {
      game.winner = participantId
      await runEval("last-stone")
    }
    return {
      status: "committed",
      revision: game.turn,
      output: { stones: game.stones },
    }
  },

  status: ({ runtime: game }) => ({
    state: game.winner === null ? "action_required" : "completed",
    revision: game.turn,
    readyParticipantIds: game.winner === null ? [nextPlayer(game)!] : [],
  }),

  snapshot: ({ runtime: game }) => ({
    ended: game.winner !== null,
    stones: game.stones,
    scores: Object.fromEntries(
      game.players.map((id) => [id, id === game.winner ? 1 : 0])
    ),
  }),

  stop: () => {},
}
