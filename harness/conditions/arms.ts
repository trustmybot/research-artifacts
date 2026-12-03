import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { NOTES } from "./authornote/arms.ts";

export const ARMS_CONFIG_PATH = join(import.meta.dirname, "arms.json");

export interface ArmProfile {
  promptPath: string;
  tools: string;
  includeSpec: boolean;
  includeEnvironment: boolean;
  includeDiff: boolean;
  upstreamBase: boolean;
  authorsNote: string | null;
}

export type Arm = string;

type ArmEntry = Omit<ArmProfile, "authorsNote">;

export interface ArmRegistry {
  arms: readonly Arm[];
  controlArm: Arm;
  usage: string;
  isArm(value: string): value is Arm;
  armProfile(arm: Arm): ArmProfile;
  parseArms(value: string): Arm[] | null;
}

// Arm ids join run IDs and GCP resource names, and parseArms splits on commas.
const ARM_ID = /^[a-z][a-z0-9]*$/;
const FLAGS = {
  includeSpec: "include_spec",
  includeEnvironment: "include_environment",
  includeDiff: "include_diff",
  upstreamBase: "upstream_base",
} as const;

function parseEntry(arm: string, raw: unknown, path: string): ArmEntry {
  if (!ARM_ID.test(arm)) throw new Error(`${path}: arm id ${arm} must match ${ARM_ID}`);
  const entry = (raw ?? {}) as Record<string, unknown>;
  const { prompt, tools } = entry;
  if (typeof prompt !== "string" || prompt === "") throw new Error(`${path}: arm ${arm} needs a prompt path`);
  const promptPath = join(dirname(path), prompt);
  if (!existsSync(promptPath)) throw new Error(`${path}: arm ${arm} prompt ${promptPath} does not exist`);
  if (typeof tools !== "string" || tools === "") throw new Error(`${path}: arm ${arm} needs a tools list`);
  const flags = Object.fromEntries(
    Object.entries(FLAGS).map(([field, key]) => {
      const value = entry[key];
      if (typeof value !== "boolean") throw new Error(`${path}: arm ${arm} needs ${key} true or false`);
      return [field, value];
    }),
  ) as Record<keyof typeof FLAGS, boolean>;
  return { promptPath, tools, ...flags };
}

export function loadArmRegistry(path: string = ARMS_CONFIG_PATH): ArmRegistry {
  const config = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
  const rawArms = config.arms;
  if (rawArms === null || typeof rawArms !== "object" || Array.isArray(rawArms) || Object.keys(rawArms).length === 0) {
    throw new Error(`${path}: arms must be a non-empty object of arm profiles`);
  }
  const profiles = new Map(Object.entries(rawArms).map(([arm, raw]) => [arm, parseEntry(arm, raw, path)]));
  const controlArm = config.control_arm;
  if (typeof controlArm !== "string" || !profiles.has(controlArm)) {
    throw new Error(`${path}: control_arm must name a listed arm`);
  }
  const arms = [...profiles.keys()];
  const isArm = (value: string): value is Arm => profiles.has(value);
  return {
    arms,
    controlArm,
    usage: `a comma list of distinct arms from ${arms.join(", ")}`,
    isArm,
    armProfile(arm) {
      const profile = profiles.get(arm);
      if (profile === undefined) throw new Error(`unknown arm ${arm}`);
      return { ...profile, authorsNote: authorsNote(arm) };
    },
    parseArms(value) {
      const listed = value.split(",");
      if (!listed.every(isArm) || new Set(listed).size !== listed.length) return null;
      return arms.filter((arm) => listed.includes(arm));
    },
  };
}

const registry = loadArmRegistry();

export const ARMS: readonly Arm[] = registry.arms;
export const CONTROL_ARM: Arm = registry.controlArm;
export const ARMS_USAGE = registry.usage;
export const isArm = registry.isArm;
export const armProfile = registry.armProfile;
export const parseArms = registry.parseArms;

export function authorsNote(arm: Arm): string | null {
  return NOTES[arm] ?? null;
}
