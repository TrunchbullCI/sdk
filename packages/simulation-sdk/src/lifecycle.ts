export interface RunEvalReceipt {
  requestId: string
  evalId: string | null
  status: "queued"
}

export interface RunEvalEvent {
  type: "run_eval"
  requestId: string
  evalId: string | null
}

export type SimulationLifecycleEvent = RunEvalEvent
export type SimulationLifecycleEmitter = (
  event: SimulationLifecycleEvent
) => void | Promise<void>

let lifecycleEmitter: SimulationLifecycleEmitter | null = null

/** @internal Installed by the trusted child-process supervisor transport. */
export function installSimulationLifecycleEmitter(
  emitter: SimulationLifecycleEmitter
): void {
  lifecycleEmitter = emitter
}

/** Requests the named compiled eval, or the next pending eval in order. */
export async function runEval(evalId?: string): Promise<RunEvalReceipt> {
  if (evalId !== undefined && !validIdentifier(evalId)) {
    throw new TypeError("Evaluation ID is invalid.")
  }
  const receipt: RunEvalReceipt = {
    requestId: crypto.randomUUID(),
    evalId: evalId ?? null,
    status: "queued",
  }
  if (!lifecycleEmitter) {
    throw new Error("Simulation lifecycle transport is not installed.")
  }
  await lifecycleEmitter({
    type: "run_eval",
    requestId: receipt.requestId,
    evalId: receipt.evalId,
  })
  return receipt
}

export function retryActivation(): ModelFailureDisposition {
  return { action: "retry_activation" }
}

export function continueSimulation(): ModelFailureDisposition {
  return { action: "continue_simulation" }
}

export function failSimulation(input: {
  reason: string
}): ModelFailureDisposition {
  requireReason(input.reason)
  return { action: "fail_simulation", reason: input.reason }
}

export function resolveSimulation(input: {
  winner: string | readonly string[]
  losers: string | readonly string[]
  forfeited?: string | readonly string[]
  reason: string
  runEval?: string | "next" | false
}): ModelFailureDisposition {
  requireReason(input.reason)
  const winnerParticipantIds = participantIds(input.winner, "winner")
  const loserParticipantIds = participantIds(input.losers, "loser")
  const forfeitedParticipantIds = input.forfeited
    ? participantIds(input.forfeited, "forfeited participant")
    : []
  const overlap = winnerParticipantIds.find((id) =>
    loserParticipantIds.includes(id)
  )
  if (overlap) {
    throw new TypeError(`Participant ${overlap} cannot both win and lose.`)
  }
  if (
    typeof input.runEval === "string" &&
    input.runEval !== "next" &&
    !validIdentifier(input.runEval)
  ) {
    throw new TypeError("Resolution evaluation ID is invalid.")
  }
  return {
    action: "resolve_simulation",
    winnerParticipantIds,
    loserParticipantIds,
    forfeitedParticipantIds,
    reason: input.reason,
    runEval: input.runEval ?? "next",
  }
}

function participantIds(
  value: string | readonly string[],
  label: string
): string[] {
  const values = typeof value === "string" ? [value] : [...value]
  if (values.length === 0 || values.some((id) => !validIdentifier(id))) {
    throw new TypeError(`A valid ${label} participant is required.`)
  }
  if (new Set(values).size !== values.length) {
    throw new TypeError(`${label} participants must be unique.`)
  }
  return values
}

function validIdentifier(value: string): boolean {
  return /^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$/u.test(value)
}

function requireReason(reason: string): void {
  if (reason.trim().length === 0) {
    throw new TypeError("A simulation disposition requires a reason.")
  }
}
import type {
  ModelFailureDisposition,
  ModelFailureEvent,
} from "@trunchbull/simulation-contracts"
