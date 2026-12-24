import { z } from "zod";

const keyTitle = z.object({ key: z.string().min(1), title: z.string().min(1), order: z.number().int().optional() });

// -------- Learning objective variant (default) --------

export const pcsLearningObjectiveSchema = z.object({
  schema_version: z.string(),
  pcs_version: z.string(),
  kind: z.literal("learning_objective").optional(),
  education_system: z.string(),
  grade: z.union([z.string(), z.number()]).transform((v) => String(v)),
  program: keyTitle,
  subject: keyTitle,
  section: keyTitle,
  topic: keyTitle,
  subtopic: keyTitle.optional(),
  learning_objective: z.object({
    key: z.string().min(1),
    title: z.string().min(1),
    description: z.string().optional(),
    theory: z.string().min(1),
    algorithm: z.string().optional(),
    status: z.enum(["draft", "reviewed", "published", "archived"]).optional(),
  }),
  examples: z.array(z.object({
    title: z.string().optional(),
    statement: z.string(),
    solution: z.string().optional(),
    order: z.number().int().optional(),
  })).optional(),
  task_patterns: z.array(z.object({
    key: z.string().optional(),
    statement_template: z.string(),
    answer_schema: z.any().optional(),
    difficulty: z.number().int().optional(),
    hints: z.any().optional(),
    order: z.number().int().optional(),
  })).min(1),
  materials: z.array(z.object({
    type: z.string().optional(),
    title: z.string(),
    description: z.string().optional(),
    url: z.string().optional(),
    content_text: z.string().optional(),
    video_url: z.string().optional(),
    file_url: z.string().optional(),
    source_name: z.string().optional(),
    license_note: z.string().optional(),
    difficulty: z.number().int().optional(),
    estimated_time_minutes: z.number().int().optional(),
    status: z.string().optional(),
  })).optional(),
  sources: z.array(z.object({
    name: z.string(),
    url: z.string().optional(),
    citation: z.string().optional(),
    license: z.string().optional(),
    order: z.number().int().optional(),
  })).optional(),
  diagnostic: z.object({
    min_tasks: z.number().int().optional(),
    mastery_threshold: z.number().int().optional(),
    difficulty_curve: z.any().optional(),
  }).optional(),
});

export type PcsPayload = z.infer<typeof pcsLearningObjectiveSchema>;
// Kept for backward compatibility with existing imports.
export const pcsSchema = pcsLearningObjectiveSchema;

// -------- Diagnostic test variant --------

const answerType = z.enum(["single", "multiple", "text"]);
const difficulty = z.enum(["easy", "medium", "hard"]);

export const pcsDiagnosticTaskSchema = z.object({
  key: z.string().min(1),
  topic_key: z.string().optional(),
  prompt: z.string().min(1),
  answer_type: answerType.default("single"),
  options: z.array(z.string()).optional(),
  correct_answer: z.union([z.string(), z.array(z.string())]),
  explanation: z.string().optional(),
  difficulty: difficulty.optional(),
  task_type: z.string().optional(),
  tags: z.array(z.string()).optional(),
  points: z.number().int().optional(),
  order: z.number().int().optional(),
  source_name: z.string().optional(),
  source_url: z.string().optional(),
});

export const pcsDiagnosticSchema = z.object({
  schema_version: z.string(),
  pcs_version: z.string(),
  kind: z.literal("diagnostic_test"),
  education_system: z.string(),
  grade: z.union([z.string(), z.number()]).transform((v) => String(v)),
  program: keyTitle.optional(),
  subject: keyTitle,
  diagnostic_test: z.object({
    key: z.string().min(1),
    title: z.string().min(1),
    description: z.string().optional(),
    diagnostic_type: z.string().default("entry"),
    duration_minutes: z.number().int().optional(),
    source_name: z.string().optional(),
    source_url: z.string().optional(),
    is_public: z.boolean().optional(),
    tasks: z.array(pcsDiagnosticTaskSchema).min(1),
  }),
});

export type PcsDiagnosticPayload = z.infer<typeof pcsDiagnosticSchema>;

// -------- PCS v2: an atomic knowledge document (not a lesson or task) --------
const nonBlank = z.string().refine((s) => s.trim().length > 0, "Required text");
const stableId = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
// Existing PCS v1 JSON remains byte-compatible; all successors use major.minor.
export const normalizeRevisionLabel = (value: string): string => value === "1" ? "1.0" : value;
const versionNumber = z.string().regex(/^(?:1|[1-9][0-9]{0,8}\.(?:0|[1-9][0-9]{0,8}))$/);
const example = z.object({ id: stableId, statement: nonBlank, explanation: nonBlank }).strict();
const mistake = z.object({
  id: stableId, description: nonBlank, reason: nonBlank, how_to_avoid: nonBlank,
}).strict();

export const pcsKnowledgeSchema = z.object({
  metadata: z.object({
    id: stableId,
    version: versionNumber,
    status: z.enum(["draft", "review", "approved", "published", "deprecated", "archived"]),
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
    education_system: nonBlank,
    program: z.string().uuid(),
    grade: z.string().nullable().optional(),
    subject: z.string().uuid(),
    topic: z.string().uuid(),
    subtopic: z.string().uuid().nullable().optional(),
    learning_objective: stableId,
  }).strict(),
  knowledge: z.object({
    question: nonBlank, intuition: nonBlank, rule: nonBlank, why: nonBlank, self_check: nonBlank,
  }).strict(),
  examples: z.object({
    correct: z.array(example).min(2),
    incorrect: z.array(example.extend({ correction: nonBlank, mistake_id: stableId })).min(1),
    counter_examples: z.array(example).min(1),
  }).strict(),
  typical_mistakes: z.object({ mistakes: z.array(mistake).min(1) }).strict(),
  relations: z.object({
    prerequisites: z.array(stableId), related: z.array(stableId), next: z.array(stableId),
  }).strict(),
  references: z.array(z.object({
    type: nonBlank, title: nonBlank, edition: z.string().nullable().optional(),
    year: z.number().int().positive().nullable().optional(),
    url: z.string().url().nullable().optional(),
  }).strict()).min(1),
}).strict().superRefine((p, ctx) => {
  const checkUnique = (ids: string[], path: string) => {
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", path: [path], message: "Duplicate ID" });
  };
  const examples = [...p.examples.correct, ...p.examples.incorrect, ...p.examples.counter_examples];
  checkUnique(examples.map((e) => e.id), "examples");
  checkUnique(p.typical_mistakes.mistakes.map((m) => m.id), "typical_mistakes");
  const mistakes = new Set(p.typical_mistakes.mistakes.map((m) => m.id));
  if (p.examples.incorrect.some((e) => !mistakes.has(e.mistake_id))) {
    ctx.addIssue({ code: "custom", path: ["examples", "incorrect"], message: "Unknown mistake ID" });
  }
  const refs = [...p.relations.prerequisites, ...p.relations.related, ...p.relations.next];
  checkUnique(refs, "relations");
  if (refs.includes(p.metadata.id) || refs.some((id) => [p.metadata.topic, p.metadata.subtopic, p.metadata.learning_objective].includes(id))) {
    ctx.addIssue({ code: "custom", path: ["relations"], message: "Relations must target other PCS, not a topic or skill" });
  }
  if (p.metadata.subtopic && p.metadata.subtopic === p.metadata.topic) {
    ctx.addIssue({ code: "custom", path: ["metadata", "subtopic"], message: "Subtopic must differ from topic" });
  }
});
export type PcsKnowledgePayload = z.infer<typeof pcsKnowledgeSchema>;

// The existing import screen is an intake adapter, not an approval/publishing
// writer. All five lifecycle states are readable, but this adapter accepts draft
// only. Unresolved relations remain visible in a draft.
export function validatePcsKnowledgeIntake(json: unknown) {
  return pcsKnowledgeSchema.superRefine((p, ctx) => {
    if (p.metadata.status !== "draft") ctx.addIssue({ code: "custom", path: ["metadata", "status"], message: "Import only accepts draft PCS v2; use editorial publication" });
    if (normalizeRevisionLabel(p.metadata.version) !== "1.0") ctx.addIssue({ code: "custom", path: ["metadata", "version"], message: "Initial draft version must be 1.0; version history belongs to the editorial writer" });
  }).safeParse(json);
}

// -------- Any variant --------

/** True when an uploaded JSON file belongs to the PCS import panel: a legacy
 * PCS file (schema_version + pcs_version) or a PCS v2 knowledge document,
 * whose strict contract has no version keys at the top level. */
export function isPcsImportFile(json: unknown): boolean {
  if (!json || typeof json !== "object" || Array.isArray(json)) return false;
  const o = json as Record<string, unknown>;
  const isSection = (v: unknown) => !!v && typeof v === "object" && !Array.isArray(v);
  return ("schema_version" in o && "pcs_version" in o)
    || (isSection(o["metadata"]) && isSection(o["knowledge"]));
}

export function detectPcsKind(json: unknown): "diagnostic_test" | "learning_objective" | "knowledge" {
  if (json && typeof json === "object" && ("metadata" in json || "knowledge" in json)) return "knowledge";
  if (json && typeof json === "object" && (json as any).kind === "diagnostic_test") {
    return "diagnostic_test";
  }
  return "learning_objective";
}
