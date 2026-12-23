import { pcsKnowledgeSchema, normalizeRevisionLabel } from "./schema";

const stop = new Set(["как", "что", "это", "или", "для", "при", "мне", "пожалуйста", "почему", "объясни", "объяснить", "правило", "правила", "пишется", "пишутся", "слово", "слова", "пример", "примеры", "русский", "язык", "егэ", "огэ"]);
function terms(query: string): string[] {
  return [...new Set((query.toLowerCase().match(/[а-яёa-z0-9]{3,30}/gu) ?? [])
    .filter(t => !stop.has(t))
    .map(t => t.length > 6 ? t.slice(0, 6) : t))].slice(0, 8);
}

// Only public, structurally valid v2 knowledge is eligible. No answer keys,
// legacy objectives, editorial history, draft resources, or private profiles.
export async function findPublishedPcsKnowledge(sb: any, query: string) {
  const tokens = terms(query);
  if (!tokens.length) return [];
  const filters = tokens.flatMap(t => [
    `title.ilike.%${t}%`, `theory.ilike.%${t}%`,
    `source_json->knowledge->>intuition.ilike.%${t}%`,
  ]).join(",");
  const { data, error } = await sb.from("learning_objectives")
    .select("id,topic_id,pcs_key,pcs_version,objective_type,status,is_public,version,revision_label,source_json")
    .eq("objective_type", "knowledge").eq("pcs_version", "2.0")
    .eq("status", "published").eq("is_public", true)
    .or(filters).order("pcs_key", { ascending: true }).limit(30);
  if (error) throw new Error("Published PCS lookup failed");
  const ranked = (data ?? []).flatMap((r: any) => {
    if (r.objective_type !== "knowledge" || r.pcs_version !== "2.0" ||
        r.status !== "published" || r.is_public !== true) return [];
    const parsed = pcsKnowledgeSchema.safeParse(r.source_json);
    if (!parsed.success) return [];
    const p = parsed.data, m = p.metadata;
    if (m.status !== "published" || m.id !== r.pcs_key || normalizeRevisionLabel(m.version) !== (r.revision_label ?? (r.version === 1 ? "1.0" : null)) ||
        (m.subtopic ?? m.topic).toLowerCase() !== String(r.topic_id).toLowerCase()) return [];
    const title = p.knowledge.question.toLowerCase();
    const content = [p.knowledge.rule, p.knowledge.intuition, ...p.examples.correct.map(e => e.statement)].join(" ").toLowerCase();
    const score = tokens.reduce((n, t) => n + (title.includes(t) ? 4 : 0) + (content.includes(t) ? 1 : 0), 0);
    if (!score) return [];
    return [{ score, source: { id: m.id, version: normalizeRevisionLabel(m.version), question: p.knowledge.question,
      intuition: p.knowledge.intuition, rule: p.knowledge.rule, why: p.knowledge.why, self_check: p.knowledge.self_check,
      examples: p.examples, typical_mistakes: p.typical_mistakes.mistakes,
      references: p.references.map(ref => ({ title: ref.title, url: ref.url ?? null })) } }];
  }).sort((a: any,b: any) => b.score-a.score || a.source.id.localeCompare(b.source.id));
  const result: any[] = []; let budget = 12000;
  for (const { source } of ranked.slice(0, 4)) {
    const size = JSON.stringify(source).length;
    if (size > budget) continue;
    result.push(source); budget -= size;
  }
  return result;
}
