import type { TranscriptSummary } from "../transcript.ts";

export interface ReviewInvocation {
  model: string;
  effort: string;
  budgetUsd: string;
  tools: string;
  providerModelIds?: ProviderModelIds;
}

export type ProviderModelIds = Readonly<Record<string, string>>;

export interface RunFile {
  path: string;
  content?: string;
}

export interface Provider {
  name: string;
  apiKeyEnv: string;
  baseUrlEnv: string;
  egressHost: string;
  extraEgressHosts?: readonly string[];
  cliVersion: string;
  reportsCostUsd: boolean;
  effortEnv?: string;
  runEnv?: Readonly<Record<string, string>>;
  runFiles?: readonly RunFile[];
  maxPromptBytes?: number;
  versionArgv(): string[];
  assertArmTools?(tools: string): void;
  reviewArgv(invocation: ReviewInvocation): string[];
  commandEffort(command: readonly string[], providerModelIds?: ProviderModelIds): string | null;
  summarizeTranscript(stream: string, exitCode: number, timedOut?: boolean): TranscriptSummary;
}

function hostTarget(host: string): string {
  return `${host}:443`;
}

export function egressTarget(provider: Provider): string {
  return hostTarget(provider.egressHost);
}

export function egressTargets(providers: readonly Provider[]): string[] {
  const hosts = providers.flatMap((provider) => [provider.egressHost, ...(provider.extraEgressHosts ?? [])]);
  return [...new Set(hosts.map(hostTarget))];
}

export function apiKeyEnvs(providers: readonly Provider[]): string[] {
  return [...new Set(providers.map((provider) => provider.apiKeyEnv))];
}

export function withoutApiKeys(env: NodeJS.ProcessEnv, providers: readonly Provider[]): NodeJS.ProcessEnv {
  const keys = new Set(apiKeyEnvs(providers));
  return Object.fromEntries(Object.entries(env).filter(([name]) => !keys.has(name)));
}

export function egressUrl(provider: Provider): string {
  return `https://${provider.egressHost}/`;
}
