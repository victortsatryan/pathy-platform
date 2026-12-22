/**
 * The primary study route and a standalone topic are independent activities.
 * This discriminator lives in an existing learning_paths.generated_by column;
 * no separate database or route engine is required.
 */
export const STANDALONE_TOPIC_SOURCE = "single_topic";

/** PR #38 created single-topic paths without a dedicated source marker. */
export const LEGACY_STANDALONE_TOPIC_DESCRIPTION = "Выбранная тема для изучения.";

export type PathIdentity = {
  id: string;
  status?: string | null;
  generated_by?: string | null;
  description?: string | null;
};

export function isStandaloneTopicPath(path: Pick<PathIdentity, "generated_by" | "description">): boolean {
  return path.generated_by === STANDALONE_TOPIC_SOURCE
    || (path.generated_by === "system" && path.description === LEGACY_STANDALONE_TOPIC_DESCRIPTION);
}

/** Inputs come from listMyLearningPaths, newest first. Prefer an active main
 * route; an archived main remains accessible when the student has no active one.
 * A standalone topic must NEVER silently become the primary route.
 */
export function choosePrimaryLearningPath<T extends PathIdentity>(paths: readonly T[]): T | null {
  const main = paths.filter((path) => !isStandaloneTopicPath(path));
  return main.find((path) => path.status === "active") ?? main[0] ?? null;
}

export function mainPathIdsToArchive(
  paths: readonly PathIdentity[],
  keepPathId?: string,
): string[] {
  return paths
    .filter((path) => path.id !== keepPathId && !isStandaloneTopicPath(path))
    .map((path) => path.id);
}
