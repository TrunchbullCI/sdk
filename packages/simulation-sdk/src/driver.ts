import { createInterface } from "node:readline"
import type { StandardSchemaV1 } from "@standard-schema/spec"
import { Effect } from "effect"
import { Type } from "typebox"
import { Check } from "typebox/value"
import {
  parseSimulationArtifactDescriptors,
  type SimulationArtifactDescriptor,
} from "./artifact.ts"
import {
  installSimulationLifecycleEmitter,
  type SimulationLifecycleEvent,
} from "./lifecycle.ts"

const DriverRequestSchema = Type.Union([
  Type.Object(
    {
      id: Type.String({ minLength: 1, maxLength: 128 }),
      method: Type.Literal("start"),
      params: Type.Object(
        {
          sessionId: Type.String({ minLength: 1, maxLength: 128 }),
          seed: Type.Unknown(),
          participants: Type.Array(
            Type.Object(
              {
                id: Type.String({ minLength: 1, maxLength: 128 }),
                role: Type.String({ minLength: 1, maxLength: 128 }),
              },
              { additionalProperties: false }
            ),
            { minItems: 1, maxItems: 16 }
          ),
          configuration: Type.Unknown(),
        },
        { additionalProperties: false }
      ),
    },
    { additionalProperties: false }
  ),
  Type.Object(
    {
      id: Type.String({ minLength: 1, maxLength: 128 }),
      method: Type.Literal("dispatch"),
      params: Type.Object(
        {
          participantId: Type.String({ minLength: 1, maxLength: 128 }),
          action: Type.Unknown(),
        },
        { additionalProperties: false }
      ),
    },
    { additionalProperties: false }
  ),
  Type.Object(
    {
      id: Type.String({ minLength: 1, maxLength: 128 }),
      method: Type.Literal("observe"),
      params: Type.Object(
        {
          participantId: Type.String({ minLength: 1, maxLength: 128 }),
        },
        { additionalProperties: false }
      ),
    },
    { additionalProperties: false }
  ),
  Type.Object(
    {
      id: Type.String({ minLength: 1, maxLength: 128 }),
      method: Type.Literal("status"),
      params: Type.Object({}, { additionalProperties: false }),
    },
    { additionalProperties: false }
  ),
  Type.Object(
    {
      id: Type.String({ minLength: 1, maxLength: 128 }),
      method: Type.Literal("snapshot"),
      params: Type.Object({}, { additionalProperties: false }),
    },
    { additionalProperties: false }
  ),
  Type.Object(
    {
      id: Type.String({ minLength: 1, maxLength: 128 }),
      method: Type.Literal("artifacts"),
      params: Type.Object({}, { additionalProperties: false }),
    },
    { additionalProperties: false }
  ),
  Type.Object(
    {
      id: Type.String({ minLength: 1, maxLength: 128 }),
      method: Type.Literal("stop"),
      params: Type.Object({}, { additionalProperties: false }),
    },
    { additionalProperties: false }
  ),
])

export type SimulationDriverRequest = Type.Static<typeof DriverRequestSchema>

export interface SimulationDriverParticipant {
  id: string
  role: string
}

export interface SimulationDriverStartContext<CONFIGURATION = unknown> {
  sessionId: string
  seed: unknown
  participants: SimulationDriverParticipant[]
  configuration: CONFIGURATION
}

export interface SimulationDriverDispatchContext<RUNTIME, ACTION = unknown> {
  runtime: RUNTIME
  participantId: string
  action: ACTION
}

export interface SimulationDriverParticipantContext<RUNTIME> {
  runtime: RUNTIME
  participantId: string
}

export interface SimulationDriverRuntimeContext<RUNTIME> {
  runtime: RUNTIME
}

export type SimulationDriverStatus =
  | {
      state: "waiting" | "completed"
      revision: number
      readyParticipantIds: readonly string[]
    }
  | {
      state: "action_required"
      revision: number
      readyParticipantIds: readonly string[]
    }
  | {
      state: "failed"
      revision: number
      readyParticipantIds: readonly string[]
      message: string
    }

export interface SimulationDriverHandlers<
  RUNTIME,
  CONFIGURATION = unknown,
  ACTION = unknown,
  DISPATCH_RESULT = unknown,
  OBSERVATION = unknown,
  SNAPSHOT = unknown,
> {
  start(
    context: SimulationDriverStartContext<CONFIGURATION>
  ): RUNTIME | Promise<RUNTIME>
  dispatch(
    context: SimulationDriverDispatchContext<RUNTIME, ACTION>
  ): DISPATCH_RESULT | Promise<DISPATCH_RESULT>
  observe(
    context: SimulationDriverParticipantContext<RUNTIME>
  ): OBSERVATION | Promise<OBSERVATION>
  status(
    context: SimulationDriverRuntimeContext<RUNTIME>
  ): SimulationDriverStatus | Promise<SimulationDriverStatus>
  snapshot(
    context: SimulationDriverRuntimeContext<RUNTIME>
  ): SNAPSHOT | Promise<SNAPSHOT>
  artifacts?(
    context: SimulationDriverRuntimeContext<RUNTIME>
  ):
    | readonly SimulationArtifactDescriptor[]
    | Promise<readonly SimulationArtifactDescriptor[]>
  stop(context: SimulationDriverRuntimeContext<RUNTIME>): void | Promise<void>
}

export type SimulationDriverResponse =
  | { id: string | null; ok: true; result: unknown }
  | {
      id: string | null
      ok: false
      error: {
        code: "invalid_request" | "invalid_state" | "driver_failure"
        message: string
      }
    }

export interface SimulationDriverProtocol {
  handle(input: unknown): Promise<SimulationDriverResponse>
}

export interface SimulationDriverSchemas<
  CONFIGURATION = unknown,
  ACTION = unknown,
> {
  /** Validates every dispatched action; an invalid action is rejected, not dispatched. */
  actionSchema?: StandardSchemaV1<unknown, ACTION>
  /** Validates the start configuration; invalid configuration fails start. */
  configurationSchema?: StandardSchemaV1<unknown, CONFIGURATION>
}

export interface SimulationDriverProtocolOptions<
  CONFIGURATION = unknown,
  ACTION = unknown,
> extends SimulationDriverSchemas<CONFIGURATION, ACTION> {
  onLifecycleEvent?: (event: SimulationLifecycleEvent) => void | Promise<void>
}

export function createSimulationDriverProtocol<
  RUNTIME,
  CONFIGURATION = unknown,
  ACTION = unknown,
  DISPATCH_RESULT = unknown,
  OBSERVATION = unknown,
  SNAPSHOT = unknown,
>(
  handlers: SimulationDriverHandlers<
    RUNTIME,
    CONFIGURATION,
    ACTION,
    DISPATCH_RESULT,
    OBSERVATION,
    SNAPSHOT
  >,
  options: SimulationDriverProtocolOptions<CONFIGURATION, ACTION> = {}
): SimulationDriverProtocol {
  if (options.onLifecycleEvent) {
    installSimulationLifecycleEmitter(options.onLifecycleEvent)
  }
  let runtime: RUNTIME | undefined
  let started = false

  return {
    async handle(input) {
      if (!Check(DriverRequestSchema, input)) {
        return failure(null, "invalid_request", "Driver request is invalid.")
      }
      const request = input as SimulationDriverRequest
      if (request.method === "start") {
        if (started) {
          return failure(
            request.id,
            "invalid_state",
            "The simulation driver is already started."
          )
        }
        const configuration = await validateWithSchema(
          options.configurationSchema,
          request.params.configuration
        )
        if (!configuration.ok) {
          return failure(
            request.id,
            "invalid_request",
            `The simulation configuration is invalid: ${configuration.message}`
          )
        }
        const result = await invokeDriverHook(() =>
          handlers.start({
            ...request.params,
            configuration: configuration.value as CONFIGURATION,
          })
        )
        if (!result.ok) return hookFailure(request.id, result.error)
        runtime = result.value
        started = true
        return success(request.id, { started: true })
      }
      if (!started) {
        return failure(
          request.id,
          "invalid_state",
          "The simulation driver has not been started."
        )
      }
      const activeRuntime = runtime as RUNTIME
      switch (request.method) {
        case "dispatch": {
          const action = await validateWithSchema(
            options.actionSchema,
            request.params.action
          )
          if (!action.ok) {
            const status = await invokeDriverHook(() =>
              handlers.status({ runtime: activeRuntime })
            )
            if (!status.ok) return hookFailure(request.id, status.error)
            return success(request.id, {
              status: "rejected",
              revision: status.value.revision,
              message: `The action is invalid: ${action.message}`,
            })
          }
          return respondToHook(
            request.id,
            invokeDriverHook(() =>
              handlers.dispatch({
                runtime: activeRuntime,
                participantId: request.params.participantId,
                action: action.value as ACTION,
              })
            )
          )
        }
        case "observe":
          return respondToHook(
            request.id,
            invokeDriverHook(() =>
              handlers.observe({
                runtime: activeRuntime,
                participantId: request.params.participantId,
              })
            )
          )
        case "status":
          return respondToHook(
            request.id,
            invokeDriverHook(() => handlers.status({ runtime: activeRuntime }))
          )
        case "snapshot":
          return respondToHook(
            request.id,
            invokeDriverHook(() =>
              handlers.snapshot({ runtime: activeRuntime })
            )
          )
        case "artifacts":
          return respondToHook(
            request.id,
            invokeDriverHook(async () =>
              parseSimulationArtifactDescriptors(
                handlers.artifacts
                  ? await handlers.artifacts({ runtime: activeRuntime })
                  : []
              )
            )
          )
        case "stop": {
          const result = await invokeDriverHook(() =>
            handlers.stop({ runtime: activeRuntime })
          )
          if (!result.ok) return hookFailure(request.id, result.error)
          runtime = undefined
          started = false
          return success(request.id, { stopped: true })
        }
      }
    },
  }
}

/**
 * Runs the authored side of the supervisor protocol over newline-delimited JSON.
 * Stdout is protocol-only; authored logs belong on stderr.
 */
export function runSimulationDriver<
  RUNTIME,
  CONFIGURATION = unknown,
  ACTION = unknown,
  DISPATCH_RESULT = unknown,
  OBSERVATION = unknown,
  SNAPSHOT = unknown,
>(
  handlers: SimulationDriverHandlers<
    RUNTIME,
    CONFIGURATION,
    ACTION,
    DISPATCH_RESULT,
    OBSERVATION,
    SNAPSHOT
  >,
  schemas: SimulationDriverSchemas<CONFIGURATION, ACTION> = {}
): Promise<void> {
  const protocol = createSimulationDriverProtocol(handlers, {
    ...schemas,
    onLifecycleEvent: (event) => writeProtocolEvent({ event }),
  })
  return Effect.runPromise(
    Effect.tryPromise({
      try: async () => {
        const lines = createInterface({
          input: process.stdin,
          crlfDelay: Infinity,
        })
        for await (const line of lines) {
          if (line.trim().length === 0) continue
          const parsed = await Effect.runPromise(
            Effect.match(
              Effect.try({
                try: () => JSON.parse(line) as unknown,
                catch: () => null,
              }),
              {
                onFailure: () => null,
                onSuccess: (value) => value,
              }
            )
          )
          const response = await protocol.handle(parsed)
          const encoded = await Effect.runPromise(
            Effect.try({
              try: () => `${JSON.stringify(response)}\n`,
              catch: () =>
                `${JSON.stringify(
                  failure(
                    response.id,
                    "driver_failure",
                    "Driver response is not serializable."
                  )
                )}\n`,
            })
          )
          process.stdout.write(encoded)
        }
      },
      catch: (cause) => driverError(cause),
    })
  )
}

function writeProtocolEvent(input: {
  event: SimulationLifecycleEvent
}): Promise<void> {
  return Effect.runPromise(
    Effect.tryPromise({
      try: () =>
        new Promise<void>((resolve, reject) => {
          process.stdout.write(
            `${JSON.stringify({ type: "event", ...input })}\n`,
            (error) => (error ? reject(error) : resolve())
          )
        }),
      catch: (cause) => driverError(cause),
    })
  )
}

interface DriverHookSuccess<T> {
  ok: true
  value: T
}

interface DriverHookFailure {
  ok: false
  error: Error
}

type DriverHookResult<T> = DriverHookSuccess<T> | DriverHookFailure

function invokeDriverHook<T>(
  invoke: () => T | Promise<T>
): Promise<DriverHookResult<T>> {
  return Effect.runPromise(
    Effect.match(
      Effect.tryPromise({
        try: () => Promise.resolve(invoke()),
        catch: (cause) => driverError(cause),
      }),
      {
        onFailure: (error): DriverHookFailure => ({ ok: false, error }),
        onSuccess: (value): DriverHookSuccess<T> => ({ ok: true, value }),
      }
    )
  )
}

type SchemaValidation =
  | { ok: true; value: unknown }
  | { ok: false; message: string }

async function validateWithSchema(
  schema: StandardSchemaV1 | undefined,
  value: unknown
): Promise<SchemaValidation> {
  if (!schema) return { ok: true, value }
  const result = await invokeDriverHook(() =>
    schema["~standard"].validate(value)
  )
  if (!result.ok)
    return { ok: false, message: result.error.message.slice(0, 1_000) }
  if (result.value.issues === undefined) {
    return { ok: true, value: result.value.value }
  }
  return { ok: false, message: describeIssues(result.value.issues) }
}

function describeIssues(issues: ReadonlyArray<StandardSchemaV1.Issue>): string {
  return issues
    .map((issue) => {
      const path = (issue.path ?? [])
        .map((segment) =>
          String(typeof segment === "object" ? segment.key : segment)
        )
        .join(".")
      return path ? `${path}: ${issue.message}` : issue.message
    })
    .join("; ")
    .slice(0, 1_000)
}

async function respondToHook<T>(
  id: string,
  pending: Promise<DriverHookResult<T>>
): Promise<SimulationDriverResponse> {
  const result = await pending
  return result.ok ? success(id, result.value) : hookFailure(id, result.error)
}

function success(id: string, result: unknown): SimulationDriverResponse {
  return { id, ok: true, result }
}

function failure(
  id: string | null,
  code: "invalid_request" | "invalid_state" | "driver_failure",
  message: string
): SimulationDriverResponse {
  return { id, ok: false, error: { code, message } }
}

function hookFailure(id: string, error: Error): SimulationDriverResponse {
  return failure(id, "driver_failure", error.message.slice(0, 1_000))
}

function driverError(cause: unknown): Error {
  return cause instanceof Error ? cause : new Error(String(cause))
}
