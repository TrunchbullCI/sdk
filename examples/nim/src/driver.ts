import { runSimulationDriver } from "@trunchbull/simulation/driver"
import { handlers, schemas } from "./nim.ts"

await runSimulationDriver(handlers, schemas)
