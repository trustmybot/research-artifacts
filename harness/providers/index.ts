import { claude } from "./claude.ts";
import { codex } from "./codex.ts";
import { cursor } from "./cursor.ts";
import { gemini } from "./gemini.ts";
import type { Provider } from "./provider.ts";

export type { Provider, ProviderModelIds, ReviewInvocation, RunFile } from "./provider.ts";
export { apiKeyEnvs, egressTarget, egressTargets, egressUrl, withoutApiKeys } from "./provider.ts";

export const PROVIDERS: Readonly<Record<string, Provider>> = { claude, codex, gemini, cursor };
export const ALL_PROVIDERS: readonly Provider[] = Object.values(PROVIDERS);
