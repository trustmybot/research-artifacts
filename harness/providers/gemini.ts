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
import type { Provider } from "./provider.ts";

const COMMAND = "gemini";
const GEMINI_CLI_HOME = "/gemini-home";
export const SYSTEM_SETTINGS_PATH = `${GEMINI_CLI_HOME}/system-settings.json`;
// Gemini reads the prompt from stdin and appends the -p text after it.
const PROMPT_SUFFIX = "Follow the instructions above.";
const WRITE_SETTINGS_THEN_RUN = 'printf "%s" "$2" > "$1" && shift 2 && exec "$@"';
const SHELL_TOOL = "run_shell_command";
const WRITE_TOOL = "write_file";

export const GEMINI_TOOLS: Readonly<Record<string, string>> = {
  Read: "read_file",
  LS: "list_directory",
  Glob: "glob",
  Grep: "grep_search",
  Bash: SHELL_TOOL,
  Write: WRITE_TOOL,
  Edit: "replace",
};

export function geminiCoreTools(tools: string): string[] {
  const names = tools.split(",").map((tool) => tool.trim());
  const unmapped = names.filter((name) => !Object.hasOwn(GEMINI_TOOLS, name));
  if (unmapped.length > 0) {
    throw new Error(`gemini has no tool for ${unmapped.join(", ")}, so it cannot enforce this arm's tools ${tools}`);
  }
  return names.map((name) => GEMINI_TOOLS[name]);
}

interface ThinkingOverride {
  match: { model: string };
  modelConfig: { generateContentConfig: { thinkingConfig: { thinkingLevel: string } } };
}

export interface GeminiSettings {
  tools: { core: string[] };
  modelConfigs: { customOverrides: ThinkingOverride[] };
  privacy: { usageStatisticsEnabled: boolean };
  general: { enableAutoUpdate: boolean; enableAutoUpdateNotification: boolean };
  mcpServers: Record<string, never>;
}

export function geminiSettings(model: string, effort: string, tools: string): GeminiSettings {
  return {
    tools: { core: geminiCoreTools(tools) },
    modelConfigs: {
      customOverrides: [
        {
          match: { model },
          modelConfig: { generateContentConfig: { thinkingConfig: { thinkingLevel: effort.toUpperCase() } } },
        },
      ],
    },
    privacy: { usageStatisticsEnabled: false },
    general: { enableAutoUpdate: false, enableAutoUpdateNotification: false },
    mcpServers: {},
  };
}

function settingsThinkingLevel(command: readonly string[]): string | null {
  const index = command.indexOf(SYSTEM_SETTINGS_PATH);
  if (index === -1) return null;
  let settings: Partial<GeminiSettings> | null;
  try {
    settings = JSON.parse(command[index + 1] ?? "") as Partial<GeminiSettings> | null;
  } catch {
    return null;
  }
  const override = settings?.modelConfigs?.customOverrides?.[0];
  return asString(override?.modelConfig?.generateContentConfig?.thinkingConfig?.thinkingLevel);
}

function toolUses(events: JsonObject[], name?: string): JsonObject[] {
  return events.filter((event) => event.type === "tool_use" && (name === undefined || event.tool_name === name));
}

function parameter(event: JsonObject, key: string): string | null {
  return isObject(event.parameters) ? asString(event.parameters[key]) : null;
}

function finalAssistantText(events: JsonObject[]): string {
  const lastTool = events.findLastIndex((event) => event.type === "tool_use" || event.type === "tool_result");
  return events
    .slice(lastTool + 1)
    .filter((event) => event.type === "message" && event.role === "assistant")
    .map((event) => asString(event.content) ?? "")
    .join("");
}

function failedToolIds(events: JsonObject[]): Set<unknown> {
  return new Set(
    events.filter((event) => event.type === "tool_result" && event.status === "error").map((event) => event.tool_id),
  );
}

export function summarizeGeminiTranscript(stream: string, exitCode: number, timedOut = false): TranscriptSummary {
  const events = parseEvents(stream);
  const init = events.find((event) => event.type === "init");
  const result = events.findLast((event) => event.type === "result");
  const stats = result !== undefined && isObject(result.stats) ? result.stats : null;
  const prompt = asNumber(stats?.input_tokens);
  const total = asNumber(stats?.total_tokens);
  const candidates = asNumber(stats?.output_tokens);
  // The stats omit thought tokens. Total minus prompt counts them as output, as Claude and Codex output counts
  // include reasoning; it also counts any tool-use prompt tokens, which Gemini bills as input.
  const output = prompt === null || total === null ? null : total - prompt;
  const shellUses = toolUses(events, SHELL_TOOL);
  const failed = failedToolIds(events);
  const commands = shellUses.map((event) => parameter(event, "command")).filter((command) => command !== null);
  const written = toolUses(events, WRITE_TOOL)
    .map((event) => parameter(event, "file_path"))
    .filter((path): path is string => path !== null && isTestFilePath(path));

  const summary: TranscriptSummary = {
    verdict: null,
    feedback: null,
    findings: null,
    stop_reason: timedOut ? "verdict_absent:timeout" : `verdict_absent:no_result_event:exit_${exitCode}`,
    model: asString(init?.model),
    model_usage_models: stats !== null && isObject(stats.models) ? Object.keys(stats.models).sort() : null,
    cli_version: null,
    turns: stats === null ? null : 1,
    input_tokens: asNumber(stats?.input),
    output_tokens: output,
    thinking_tokens: output === null || candidates === null ? null : output - candidates,
    cache_read_tokens: asNumber(stats?.cached),
    cache_write_tokens: stats === null ? null : 0,
    cost_usd: null,
    duration_ms: asNumber(stats?.duration_ms),
    tool_calls: toolUses(events).length,
    effective_effort: null,
    thinking_blocks: 0,
    thinking_chars: 0,
    test_files_written: new Set(written).size,
    bash_commands: shellUses.length,
    ...measureShellCommands(commands),
    bash_failures: shellUses.filter((event) => failed.has(event.tool_id)).length,
    skill_invocations: 0,
    skill_args: null,
    skill_findings: null,
    skill_verdict: null,
    skill_failure: "skill_missing:no_invocation",
  };

  const fatal = events.some((event) => event.type === "error" && event.severity === "error");
  if (result?.status === "error" || (result === undefined && fatal && !timedOut)) {
    return { ...summary, stop_reason: "verdict_absent:is_error" };
  }
  if (result === undefined) return summary;
  const extracted = extractVerdict(finalAssistantText(events));
  if ("failure" in extracted) return { ...summary, stop_reason: extracted.failure };
  return { ...summary, ...extracted, stop_reason: "end_turn" };
}

export const gemini: Provider = {
  name: "gemini",
  apiKeyEnv: "GEMINI_API_KEY",
  baseUrlEnv: "GOOGLE_GEMINI_BASE_URL",
  egressHost: "generativelanguage.googleapis.com",
  cliVersion: "0.71.1",
  reportsCostUsd: false,
  runEnv: { GEMINI_CLI_HOME, GEMINI_CLI_SYSTEM_SETTINGS_PATH: SYSTEM_SETTINGS_PATH },
  runFiles: [{ path: GEMINI_CLI_HOME }],
  versionArgv: () => [COMMAND, "--version"],
  assertArmTools: geminiCoreTools,
  // The settings file carries the effort and the tool allowlist, both per run, so the call writes it first.
  reviewArgv: ({ model, effort, tools }) => [
    "sh",
    "-c",
    WRITE_SETTINGS_THEN_RUN,
    "sh",
    SYSTEM_SETTINGS_PATH,
    JSON.stringify(geminiSettings(model, effort, tools)),
    COMMAND,
    "-p",
    PROMPT_SUFFIX,
    "-o",
    "stream-json",
    "-m",
    model,
    "--approval-mode",
    "yolo",
    "--skip-trust",
  ],
  commandEffort: (command) => settingsThinkingLevel(command)?.toLowerCase() ?? null,
  summarizeTranscript: summarizeGeminiTranscript,
};
