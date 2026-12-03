import { ARMS, type Arm } from "../conditions/arms.ts";
import { MODEL_REGISTRY, type Effort, type Model, type ModelRegistry } from "../models.ts";
import { NAME_PARTS, type NamePart, type StudyManifest, type StudyRun } from "./manifest.ts";

export interface GridCell {
  arm: Arm;
  model: Model;
  effort: Effort;
  repeat: number;
}

export interface GridPatch {
  instance_id: string;
}

export interface GridRun<P extends GridPatch> {
  patch: P;
  effort: Effort;
  arm: Arm;
  model: Model;
  repeatNumber: number;
  runOrder: number;
  name: string;
}

export interface GridShard {
  index: number;
  count: number;
}

// mulberry32: every plan since the first smoke batch is ordered by this generator, so it must not change.
export function seededRandom(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function nameSuffix(cell: GridCell, nameParts: readonly NamePart[], registry: ModelRegistry): string {
  const parts: Record<NamePart, string> = {
    arm: `-${cell.arm}`,
    model: `-${registry.shortModel(cell.model)}`,
    repeat: `-r${cell.repeat}`,
  };
  return NAME_PARTS.filter((part) => nameParts.includes(part)).map((part) => parts[part]).join("");
}

// Patches keep their file order; one seeded stream shuffles each patch's cells in turn, so a single-cell plan draws
// nothing from it. Run order counts across the whole plan and names the run as NN-<instance>-<effort><suffix>.
export function planGrid<P extends GridPatch>(
  patches: readonly P[],
  cells: readonly GridCell[],
  seed: number,
  nameParts: readonly NamePart[],
  registry: ModelRegistry = MODEL_REGISTRY,
): GridRun<P>[] {
  const random = seededRandom(seed);
  const ordered = patches.flatMap((patch) => shuffled(cells, random).map((cell) => ({ patch, cell })));
  return ordered.map(({ patch, cell }, index) => {
    const runOrder = index + 1;
    const number = String(runOrder).padStart(2, "0");
    return {
      patch,
      effort: cell.effort,
      arm: cell.arm,
      model: cell.model,
      repeatNumber: cell.repeat,
      runOrder,
      name: `${number}-${patch.instance_id}-${cell.effort}${nameSuffix(cell, nameParts, registry)}`,
    };
  });
}

export function keepShard<P extends GridPatch, R extends { patch: P }>(
  runs: R[],
  patches: readonly P[],
  shard: GridShard | null,
): R[] {
  if (shard === null) return runs;
  const kept = new Set(patches.filter((_, index) => index % shard.count === shard.index));
  return runs.filter((run) => kept.has(run.patch));
}

// Canonical nesting arm > model > effort > repeat, each in its registry's order, so equivalent manifests plan alike.
export function gridCells(run: Pick<StudyRun, "arms" | "models" | "repeats">, registry: ModelRegistry = MODEL_REGISTRY): GridCell[] {
  const arms = ARMS.filter((arm) => run.arms.includes(arm));
  const models = registry.models.flatMap((model) => run.models.filter((entry) => entry.model === model));
  const repeats = [...run.repeats].sort((a, b) => a - b);
  return arms.flatMap((arm) =>
    models.flatMap(({ model, efforts }) =>
      registry
        .effortsFor(model)
        .filter((effort) => efforts.includes(effort))
        .flatMap((effort) => repeats.map((repeat) => ({ arm, model, effort, repeat }))),
    ),
  );
}

export function expandGrid<P extends GridPatch>(
  manifest: StudyManifest,
  patches: readonly P[],
  shard: GridShard | null = null,
  registry: ModelRegistry = MODEL_REGISTRY,
): GridRun<P>[] {
  const { run } = manifest;
  if (shard !== null && run.shards !== undefined && shard.count !== run.shards) {
    throw new Error(`shard ${shard.index}/${shard.count} does not match the ${run.shards} shards study ${manifest.id} declares`);
  }
  const plan = planGrid(patches, gridCells(run, registry), run.seed, run.name_parts, registry);
  return keepShard(plan, patches, shard);
}
