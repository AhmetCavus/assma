import { createAgentProvider } from "../platform/inference/agent.js";
import { guardRunaway, type InferenceProvider } from "../platform/inference/provider.js";

/** The name under which Yappai Host connects the assistant's agent to assma. */
const agent = createAgentProvider("assistant");

let active = guardRunaway(agent);

/** Tests pass their own provider; without one, the agent answers again. */
export function useAssistantProvider(provider: InferenceProvider = agent): void {
  active = guardRunaway(provider);
}

export const assistantProvider = (): InferenceProvider => active;
