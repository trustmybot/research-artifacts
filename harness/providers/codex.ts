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

const COMMAND = "codex";
const CODEX_HOME = "/codex-home";
const REQUIRED_TOOL = "Bash";
const EFFORT_SETTING = "model_reasoning_effort=";
const TOOL_ITEM_TYPES = new Set(["command_execution", "file_change", "mcp_tool_call", "web_search"]);
const WRITTEN_CHANGE_KINDS = new Set(["add", "update"]);

export function assertBashArm(tools: string, provider = "codex"): void {
  if (!tools.split(",").map((tool) => tool.trim()).includes(REQUIRED_TOOL)) {
    throw new Error(
      `${provider} has no per-tool allowlist, so it runs only arms whose tools include ${REQUIRED_TOOL}; this arm allows ${tools}`,
    );
  }
}

function completedItems(events: JsonObject[]): JsonObject[] {
  const byId = new Map<unknown, JsonObject>();
  const unnamed: JsonObject[] = [];
  for (const event of events) {
    if (event.type !== "item.completed" || !isObject(event.item)) continue;
    if (event.item.id === undefined) unnamed.push(event.item);
    else byId.set(event.item.id, event.item);
  }
  return [...byId.values(), ...unnamed];
}

function sumUsage(usages: JsonObject[], field: string): number | null {
  if (usages.length === 0) return null;
  const values = usages.map((usage) => asNumber(usage[field]));
  return values.includes(null) ? null : (values as number[]).reduce((total, value) => total + value, 0);
}

function writtenTestFiles(changes: JsonObject[]): number {
  const paths = changes.flatMap((item) => (Array.isArray(item.changes) ? item.changes.filter(isObject) : []))
    .filter((change) => WRITTEN_CHANGE_KINDS.has(asString(change.kind) ?? ""))
    .map((change) => asString(change.path))
    .filter((path): path is string => path !== null && isTestFilePath(path));
  return new Set(paths).size;
}

function failedCommand(item: JsonObject): boolean {
  const exitCode = asNumber(item.exit_code);
  return item.status === "failed" || (exitCode !== null && exitCode !== 0);
}

export function summarizeCodexTranscript(stream: string, exitCode: number, timedOut = false): TranscriptSummary {
  const events = parseEvents(stream);
  const items = completedItems(events);
  const ofType = (type: string): JsonObject[] => items.filter((item) => item.type === type);
  const usages = events
    .filter((event) => event.type === "turn.completed" && isObject(event.usage))
    .map((event) => event.usage as JsonObject);
  const input = sumUsage(usages, "input_tokens");
  const cached = sumUsage(usages, "cached_input_tokens");
  const reasoning = ofType("reasoning");
  const commandRuns = ofType("command_execution");
  const commands = commandRuns.map((item) => asString(item.command)).filter((command) => command !== null);

  const summary: TranscriptSummary = {
    verdict: null,
    feedback: null,
    findings: null,
    stop_reason: timedOut ? "verdict_absent:timeout" : `verdict_absent:no_result_event:exit_${exitCode}`,
    model: null,
    model_usage_models: null,
    cli_version: null,
    turns: usages.length === 0 ? null : usages.length,
    // OpenAI counts cached tokens inside input_tokens; the summary keeps them apart, as Claude's usage does.
    input_tokens: input === null || cached === null ? null : input - cached,
    output_tokens: sumUsage(usages, "output_tokens"),
    thinking_tokens: sumUsage(usages, "reasoning_output_tokens"),
    cache_read_tokens: cached,
    cache_write_tokens: usages.length === 0 ? null : 0,
    cost_usd: null,
    duration_ms: null,
    tool_calls: items.filter((item) => TOOL_ITEM_TYPES.has(asString(item.type) ?? "")).length,
    effective_effort: null,
    thinking_blocks: reasoning.length,
    thinking_chars: reasoning.reduce((sum, item) => sum + (asString(item.text)?.length ?? 0), 0),
    test_files_written: writtenTestFiles(ofType("file_change")),
    bash_commands: commandRuns.length,
    ...measureShellCommands(commands),
    bash_failures: commandRuns.filter(failedCommand).length,
    skill_invocations: 0,
    skill_args: null,
    skill_findings: null,
    skill_verdict: null,
    skill_failure: "skill_missing:no_invocation",
  };

  const turnEnd = events.findLast((event) => event.type === "turn.completed" || event.type === "turn.failed");
  const errored = events.some((event) => event.type === "error");
  if (turnEnd?.type === "turn.failed" || (turnEnd === undefined && errored && !timedOut)) {
    return { ...summary, stop_reason: "verdict_absent:is_error" };
  }
  if (turnEnd === undefined) return summary;
  const extracted = extractVerdict(asString(ofType("agent_message").at(-1)?.text) ?? "");
  if ("failure" in extracted) return { ...summary, stop_reason: extracted.failure };
  return { ...summary, ...extracted, stop_reason: "end_turn" };
}

export function codexProvider({ sandboxed }: { sandboxed: boolean }): Provider {
  const sandboxArgs = sandboxed ? ["-s", "workspace-write"] : ["--dangerously-bypass-approvals-and-sandbox"];
  return {
    name: "codex",
    apiKeyEnv: "CODEX_API_KEY",
    baseUrlEnv: "OPENAI_BASE_URL",
    egressHost: "api.openai.com",
    cliVersion: "0.172.0",
    reportsCostUsd: false,
    runEnv: { CODEX_HOME },
    runFiles: [{ path: CODEX_HOME }],
    // `codex --version` prints `codex-cli <version>`; preflight compares the version alone.
    versionArgv: () => ["sh", "-c", `${COMMAND} --version | awk '{print $NF}'`],
    assertArmTools: assertBashArm,
    reviewArgv: ({ model, effort, tools }) => {
      assertBashArm(tools);
      return [
        COMMAND,
        "exec",
        "--json",
        "-m",
        model,
        "-c",
        `${EFFORT_SETTING}${effort}`,
        "-a",
        "never",
        ...sandboxArgs,
        "-c",
        'web_search="disabled"',
        "-c",
        "analytics.enabled=false",
        "-c",
        'otel.metrics_exporter="none"',
        "-c",
        "check_for_update_on_startup=false",
        "--ignore-user-config",
        "--ignore-rules",
        "--ephemeral",
        "--skip-git-repo-check",
        "-",
      ];
    },
    commandEffort: (command) =>
      command.find((arg) => arg.startsWith(EFFORT_SETTING))?.slice(EFFORT_SETTING.length) ?? null,
    summarizeTranscript: summarizeCodexTranscript,
  };
}

export const codex: Provider = codexProvider({ sandboxed: false });
