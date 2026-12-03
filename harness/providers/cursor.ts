import {
  asNumber,
  asString,
  extractVerdict,
  isObject,
  isTestFilePath,
  measureShellCommands,
  parseEvents,
  type JsonObject,
  type TranscriptSummary,
} from "../transcript.ts";
import { assertBashArm } from "./codex.ts";
import type { Provider, ProviderModelIds } from "./provider.ts";

const NAME = "cursor";
const COMMAND = "agent";
const CURSOR_CONFIG_DIR = "/cursor-home";
export const CLI_CONFIG_PATH = `${CURSOR_CONFIG_DIR}/cli-config.json`;
const WORKSPACE = "/testbed";
const MODEL_FLAG = "--model";
// The CLI takes the prompt only as an argument, so the call writes the config, then reads the runner's stdin into -p.
const WRITE_CONFIG_THEN_RUN =
  'printf "%s" "$2" > "$1" && shift 2 && prompt="$(cat)" && cli="$1" && shift && exec "$cli" -p "$prompt" "$@"';
// Linux caps one exec argument at 128 KiB, its terminating NUL included.
export const MAX_PROMPT_BYTES = 128 * 1024 - 1;
const WRITE_TOOLS = new Set(["Write", "Edit"]);
const ALWAYS_DENIED = ["WebFetch(*)", "Mcp(*:*)"];
const DENY_WRITES = "Write(**)";
const SHELL_CALL = "shellToolCall";
const WRITE_CALL = "writeToolCall";

export interface CursorCliConfig {
  network: { useHttp1ForAgent: boolean };
  permissions: { deny: string[] };
}

export function cursorDenyRules(tools: string): string[] {
  const writes = tools.split(",").some((tool) => WRITE_TOOLS.has(tool.trim()));
  return writes ? [...ALWAYS_DENIED] : [...ALWAYS_DENIED, DENY_WRITES];
}

export function cursorCliConfig(tools: string): CursorCliConfig {
  return { network: { useHttp1ForAgent: true }, permissions: { deny: cursorDenyRules(tools) } };
}

export function cursorModelId(model: string, effort: string, providerModelIds?: ProviderModelIds): string {
  if (providerModelIds === undefined || !Object.hasOwn(providerModelIds, effort)) {
    throw new Error(
      `${NAME} runs ${model} at ${effort} only with provider_model_ids.${effort} in models.json, the Cursor model id for that effort`,
    );
  }
  return providerModelIds[effort];
}

function effortOfModelId(command: readonly string[], providerModelIds?: ProviderModelIds): string | null {
  const index = command.indexOf(MODEL_FLAG);
  if (index === -1 || providerModelIds === undefined) return null;
  const efforts = Object.keys(providerModelIds).filter((effort) => providerModelIds[effort] === command[index + 1]);
  return efforts.length === 1 ? efforts[0] : null;
}

interface ToolCall {
  kind: string;
  args: JsonObject;
  result: JsonObject | null;
}

function toolCallOf(event: JsonObject): ToolCall | null {
  if (!isObject(event.tool_call)) return null;
  const [kind, body] = Object.entries(event.tool_call).find(([, value]) => isObject(value)) ?? [];
  if (kind === undefined || !isObject(body)) return null;
  return {
    kind,
    args: isObject(body.args) ? body.args : {},
    result: isObject(body.result) ? body.result : null,
  };
}

// A call's completed event carries its result, so it replaces the started one; a call cut off keeps the started one.
function toolCalls(events: JsonObject[]): ToolCall[] {
  const byId = new Map<unknown, ToolCall>();
  const unnamed: ToolCall[] = [];
  for (const event of events) {
    if (event.type !== "tool_call") continue;
    const call = toolCallOf(event);
    if (call === null) continue;
    if (event.call_id === undefined) {
      if (event.subtype === "completed") unnamed.push(call);
    } else if (event.subtype === "completed" || !byId.has(event.call_id)) {
      byId.set(event.call_id, call);
    }
  }
  return [...byId.values(), ...unnamed];
}

function succeeded(call: ToolCall): boolean {
  return call.result !== null && isObject(call.result.success);
}

function shellFailed(call: ToolCall): boolean {
  if (!succeeded(call)) return true;
  const exitCode = asNumber((call.result?.success as JsonObject).exitCode);
  return exitCode !== null && exitCode !== 0;
}

function assistantText(event: JsonObject): string {
  const content = isObject(event.message) ? event.message.content : null;
  if (!Array.isArray(content)) return "";
  return content
    .filter((block) => isObject(block) && block.type === "text")
    .map((block) => asString((block as JsonObject).text) ?? "")
    .join("");
}

function finalAssistantText(events: JsonObject[]): string {
  const lastTool = events.findLastIndex((event) => event.type === "tool_call");
  return events
    .slice(lastTool + 1)
    .filter((event) => event.type === "assistant")
    .map(assistantText)
    .join("");
}

export function summarizeCursorTranscript(stream: string, exitCode: number, timedOut = false): TranscriptSummary {
  const events = parseEvents(stream);
  const result = events.findLast((event) => event.type === "result");
  const calls = toolCalls(events);
  const shellCalls = calls.filter((call) => call.kind === SHELL_CALL);
  const commands = shellCalls.map((call) => asString(call.args.command)).filter((command) => command !== null);
  const written = calls
    .filter((call) => call.kind === WRITE_CALL && succeeded(call))
    .map((call) => asString(call.args.path))
    .filter((path): path is string => path !== null && isTestFilePath(path));

  const usage = result !== undefined && isObject(result.usage) ? result.usage : null;
  const summary: TranscriptSummary = {
    verdict: null,
    feedback: null,
    findings: null,
    stop_reason: timedOut ? "verdict_absent:timeout" : `verdict_absent:no_result_event:exit_${exitCode}`,
    model: null,
    model_usage_models: null,
    cli_version: null,
    turns: result === undefined ? null : 1,
    // inputTokens excludes cached input. Whether outputTokens includes reasoningTokens is undocumented.
    input_tokens: asNumber(usage?.inputTokens),
    output_tokens: asNumber(usage?.outputTokens),
    thinking_tokens: asNumber(usage?.reasoningTokens),
    cache_read_tokens: asNumber(usage?.cacheReadTokens),
    cache_write_tokens: asNumber(usage?.cacheWriteTokens),
    cost_usd: null,
    duration_ms: asNumber(result?.duration_ms),
    tool_calls: calls.length,
    effective_effort: null,
    thinking_blocks: 0,
    thinking_chars: 0,
    test_files_written: new Set(written).size,
    bash_commands: shellCalls.length,
    ...measureShellCommands(commands),
    bash_failures: shellCalls.filter(shellFailed).length,
    skill_invocations: 0,
    skill_args: null,
    skill_findings: null,
    skill_verdict: null,
    skill_failure: "skill_missing:no_invocation",
  };

  if (result === undefined) return summary;
  if (result.is_error === true) return { ...summary, stop_reason: "verdict_absent:is_error" };
  const extracted = extractVerdict(asString(result.result) ?? finalAssistantText(events));
  if ("failure" in extracted) return { ...summary, stop_reason: extracted.failure };
  return { ...summary, ...extracted, stop_reason: "end_turn" };
}

export const cursor: Provider = {
  name: NAME,
  apiKeyEnv: "CURSOR_API_KEY",
  baseUrlEnv: "CURSOR_API_ENDPOINT",
  egressHost: "api2.cursor.sh",
  extraEgressHosts: ["api5.cursor.sh"],
  cliVersion: "2026.11.22-e9042b2",
  reportsCostUsd: false,
  runEnv: { CURSOR_CONFIG_DIR, NODE_USE_ENV_PROXY: "1" },
  runFiles: [{ path: CURSOR_CONFIG_DIR }],
  maxPromptBytes: MAX_PROMPT_BYTES,
  versionArgv: () => [COMMAND, "--version"],
  assertArmTools: (tools) => assertBashArm(tools, NAME),
  reviewArgv: ({ model, effort, tools, providerModelIds }) => {
    assertBashArm(tools, NAME);
    return [
      "sh",
      "-c",
      WRITE_CONFIG_THEN_RUN,
      "sh",
      CLI_CONFIG_PATH,
      JSON.stringify(cursorCliConfig(tools)),
      COMMAND,
      "--output-format",
      "stream-json",
      MODEL_FLAG,
      cursorModelId(model, effort, providerModelIds),
      "--force",
      "--trust",
      "--workspace",
      WORKSPACE,
    ];
  },
  commandEffort: effortOfModelId,
  summarizeTranscript: summarizeCursorTranscript,
};
