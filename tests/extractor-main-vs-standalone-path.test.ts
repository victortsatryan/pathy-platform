import { describe, expect, it } from "vitest";
import {
  STANDALONE_TOPIC_SOURCE,
  choosePrimaryLearningPath,
  isStandaloneTopicPath,
  mainPathIdsToArchive,
} from "../src/lib/learning-path-kind";

const main = { id: "multi-week", generated_by: "system", description: "Сформирован по 12 темам.", status: "active" };
const standalone = { id: "standalone", generated_by: STANDALONE_TOPIC_SOURCE, description: "Выбранная тема для изучения.", status: "active" };
const legacy = { id: "old-topic", generated_by: "system", description: "Выбранная тема для изучения.", status: "active" };
const archived = { id: "archived-main", generated_by: "system", description: "Сформирован по 4 темам.", status: "archived" };

describe("primary study path vs standalone topic", () => {
  it("never replaces the active multi-week route with a newer standalone topic", () => {
    expect(choosePrimaryLearningPath([standalone, main])).toEqual(main);
  });

  it("recognizes legacy standalone topic routes created by PR #38", () => {
    expect(isStandaloneTopicPath(legacy)).toBe(true);
    expect(choosePrimaryLearningPath([legacy, standalone, main])).toEqual(main);
  });

  it("keeps a prior main route reachable even when it is archived", () => {
    expect(choosePrimaryLearningPath([standalone, archived])).toEqual(archived);
    expect(choosePrimaryLearningPath([archived, main, standalone])).toEqual(main);
  });

  it("does not treat an unmarked one-step main route as an isolated topic", () => {
    const oneStepMain = { id: "one-step", generated_by: "system", description: "Сформирован по 1 темам.", status: "active" };
    expect(isStandaloneTopicPath(oneStepMain)).toBe(false);
    expect(choosePrimaryLearningPath([standalone, oneStepMain])).toEqual(oneStepMain);
  });

  it("does not invent a primary route when the student has only single topics", () => {
    expect(choosePrimaryLearningPath([standalone, legacy])).toBeNull();
    expect(choosePrimaryLearningPath([])).toBeNull();
  });

  it("archives only real main routes, never standalone lessons or their results", () => {
    expect(mainPathIdsToArchive([main, standalone, legacy, archived])).toEqual(["multi-week", "archived-main"]);
    expect(mainPathIdsToArchive([main, standalone, legacy], "multi-week")).toEqual([]);
  });

  it("keeps topic classification stable when a topic has been completed", () => {
    const completed = { ...standalone, status: "completed" };
    expect(isStandaloneTopicPath(completed)).toBe(true);
    expect(choosePrimaryLearningPath([completed, main])).toEqual(main);
  });
});
