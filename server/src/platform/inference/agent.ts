import { agents, AgentError, type AgentErrorKind, type AgentMessage } from "yappio-ai";
import {
  ModelError,
  rethrowIfAborted,
  shortDetail,
  type InferenceProvider,
  type ModelErrorCode,
  type StructuredRequest,
} from "./provider.js";
import { strictSchema } from "./schema.js";

/** Longer than any task may take; each task's own timeout ends a request earlier. */
const TIMEOUT_MS = 20 * 60 * 1000;

const PROBLEMS: Partial<Record<AgentErrorKind, [ModelErrorCode, string]>> = {
  "not-connected": ["unreachable", "Connect an agent under this name to assma in Yappai Host."],
  unreachable: ["unreachable", "The agent does not answer; check in Yappai Host that it runs."],
  timeout: ["unreachable", "The agent did not answer in time."],
  unauthorized: ["auth", "The agent refused assma's key; click Apply in assma's Agents tab."],
  "not-found": ["model_not_found", "The agent is missing or too old to stream answers."],
  "too-large": ["context_length", "The request is longer than the agent's limits.maxInputChars."],
  "invalid-input": ["bad_request", "The agent rejected the request."],
  truncated: ["truncated", "The answer reached the agent's limits.maxOutputTokens."],
  busy: ["rate_limited", "The agent is busy."],
};

/** Answers through an agent in Yappai Host, which brings its own instructions and model. */
export function createAgentProvider(connection: string): InferenceProvider {
  return {
    modelId: connection,
    modelAvailable: (signal) =>
      Promise.resolve()
        .then(() => agents.get(connection).isReady(signal ? { signal } : {}))
        .catch(() => false),
    async *streamStructured({ messages, schema }: StructuredRequest, signal) {
      const system = messages.filter((message) => message.role === "system");
      const turns = messages.filter(
        (message): message is AgentMessage => message.role !== "system",
      );
      try {
        yield* agents.get(connection).stream(turns, {
          instructions: system.map((message) => message.content).join("\n\n"),
          jsonSchema: strictSchema(schema),
          timeoutMs: TIMEOUT_MS,
          ...(signal ? { signal } : {}),
        });
      } catch (error) {
        rethrowIfAborted(signal, error);
        const [code, hint] = (error instanceof AgentError && PROBLEMS[error.kind]) || [
          "provider_error" as const,
          "The agent failed while answering; see its log.",
        ];
        throw new ModelError(code, `${connection}: ${hint}`, shortDetail(error));
      }
    },
  };
}
