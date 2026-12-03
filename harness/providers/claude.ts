import { summarizeTranscript } from "../transcript.ts";
import type { Provider } from "./provider.ts";

const COMMAND = "claude";
const EFFORT_FLAG = "--effort";

export const claude: Provider = {
  name: "claude",
  apiKeyEnv: "ANTHROPIC_API_KEY",
  baseUrlEnv: "ANTHROPIC_BASE_URL",
  egressHost: "api.anthropic.com",
  cliVersion: "2.1.311",
  reportsCostUsd: true,
  effortEnv: "CLAUDE_CODE_EFFORT_LEVEL",
  runEnv: { DISABLE_TELEMETRY: "1", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" },
  versionArgv: () => [COMMAND, "--version"],
  reviewArgv: ({ model, effort, budgetUsd, tools }) => [
    COMMAND,
    "-p",
    "--model",
    model,
    EFFORT_FLAG,
    effort,
    "--setting-sources",
    "",
    "--strict-mcp-config",
    "--output-format",
    "stream-json",
    "--verbose",
    "--thinking-display",
    "summarized",
    "--no-session-persistence",
    "--max-budget-usd",
    budgetUsd,
    "--tools",
    tools,
    "--allowedTools",
    tools,
  ],
  commandEffort: (command) => {
    const index = command.indexOf(EFFORT_FLAG);
    return index === -1 ? null : (command[index + 1] ?? null);
  },
  summarizeTranscript,
};
