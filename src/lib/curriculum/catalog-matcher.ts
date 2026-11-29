/**
 * Conservative, evidence-first topic matching.
 * A textbook heading is a source observation, not a curriculum ontology node.
 * Never fuzzy-match OCR (false friends: "юродивый" / corrupted letters), and
 * never automatically use a DRAFT or retired curriculum topic.
 */
export interface CurriculumMatchTopic {
  id: string;
  title: string;
  review_status: "draft" | "approved" | "retired";
  aliases: string[];
}
export interface CurriculumMatch {
  topic_id: string | null;
  status: "approved_exact" | "draft_exact" | "ambiguous" | "no_match";
  candidate_ids: string[];
}
export function normalizeCurriculumName(input: string): string {
  return input.normalize("NFKC").toLocaleLowerCase("ru")
    .replace(/ё/g,"е").replace(/§\s*\d+\s*[.:]?\s*/gu," ")
    .replace(/[^а-яa-z0-9]+/gu," ").trim().replace(/\s+/g," ");
}
export function matchCurriculumHeading(
  heading: string, topics: readonly CurriculumMatchTopic[],
): CurriculumMatch {
  const key = normalizeCurriculumName(heading);
  if (key.length < 5 || key.split(" ").every((x) => x.length <= 2)) {
    return { topic_id: null, status: "no_match", candidate_ids: [] };
  }
  const matches = topics.filter((t) => [t.title, ...t.aliases]
    .some((v) => normalizeCurriculumName(v) === key));
  const ids = [...new Set(matches.map((t) => t.id))];
  if (!ids.length) return { topic_id: null, status: "no_match", candidate_ids: [] };
  if (ids.length > 1) return { topic_id: null, status: "ambiguous", candidate_ids: ids };
  const topic = matches[0];
  if (topic.review_status !== "approved") {
    return { topic_id: null, status: "draft_exact", candidate_ids: ids };
  }
  return { topic_id: topic.id, status: "approved_exact", candidate_ids: ids };
}

/**
 * Narrow, transparent content suggestions. A suggestion is not a review,
 * a topic assignment, a publication permission, or a grading key.
 * Only source-scoped student text and approved same-subject catalog entries
 * are considered. Other topics deliberately remain unresolved.
 */
export interface ContentSuggestionTopic extends CurriculumMatchTopic {
  subject_id: string;
}
export interface ContentSuggestionUnit {
  unit_id: string;
  subject_id: string;
  role: string;
  content_text: string;
  source: { sha256: string; source_blocks?: readonly { educational_classification_v06?: {role?: string}; source?: {private_role?: string} }[] };
}
export interface ContentSuggestion {
  topic_id: string;
  topic: string;
  evidence: string;
  explanation: string;
  evidence_type: "orthographic_rule";
}
export function suggestCurriculumContent(
  unit: ContentSuggestionUnit, catalog: readonly ContentSuggestionTopic[], limit = 3,
): { unit_id: string; source_sha256: string; status: "recommendation" | "ambiguous" | "insufficient_evidence" | "private"; reason: string; candidates: ContentSuggestion[] } {
  const base = {unit_id: unit.unit_id, source_sha256: unit.source?.sha256 ?? ""};
  if (unit.role !== "student_material" || unit.source?.source_blocks?.some(b => b?.educational_classification_v06?.role === "teacher_private" || b?.source?.private_role === "teacher_private"))
    return {...base, status:"private", reason:"Материал не предназначен для ученика", candidates:[]};
  if (!unit.unit_id || !unit.subject_id || !/^[a-f0-9]{64}$/.test(base.source_sha256) || !unit.content_text?.trim())
    return {...base, status:"insufficient_evidence", reason:"Недостаточно текста или привязки к источнику", candidates:[]};
  // A paragraph is the evidence boundary: words scattered across an entire
  // exercise or a bare exam number never establish a pedagogical topic.
  const paragraphs = unit.content_text.split(/\n\s*\n/u).map(s => s.replace(/\s+/gu," ").trim()).filter(Boolean);
  const candidates: ContentSuggestion[] = [];
  for (const topic of catalog) {
    if (topic.review_status !== "approved" || topic.subject_id !== unit.subject_id) continue;
    const names = [topic.title, ...topic.aliases].map(normalizeCurriculumName);
    const vowelsAfterSibilants = names.some(n => /гласн\S* после шипящ\S* и ц/u.test(n));
    const checkedRootVowels = names.some(n => /правописани\S* проверяем\S* безударн\S* гласн\S* в корн/u.test(n));
    let evidence = "", explanation = "";
    for (const paragraph of paragraphs) {
      const p = paragraph.toLocaleLowerCase("ru").replace(/ё/g,"е");
      if (vowelsAfterSibilants && /гласн/u.test(p) && /(шипящ|ж\s*,\s*ш\s*,\s*ч\s*,\s*щ)/u.test(p)
          && /(букв|пишет|написан)/u.test(p)) {
        evidence = paragraph; explanation = "Правило написания гласных после шипящих; упоминание звуков служит объяснением букв, а не признаком темы фонетики."; break;
      }
      if (checkedRootVowels && /(безудар|неударя)/u.test(p) && /корн/u.test(p) && /гласн/u.test(p)
          && (/(^|[^а-я])удар(?:я|н)/u.test(p) || /однокор/u.test(p)) && /(провер|однокор|та\s+же)/u.test(p)) {
        evidence = paragraph; explanation = "Правило проверяет гласную в корне ударным слогом или однокоренным словом."; break;
      }
    }
    if (evidence) candidates.push({topic_id:topic.id, topic:topic.title, evidence:evidence.slice(0,500), explanation, evidence_type:"orthographic_rule"});
  }
  candidates.sort((a,b) => a.topic_id.localeCompare(b.topic_id));
  if (!candidates.length) return {...base, status:"insufficient_evidence", reason:"Контекстных признаков поддерживаемого правила недостаточно", candidates:[]};
  const capped = Number.isSafeInteger(limit) ? Math.min(10,Math.max(1,limit)) : 3;
  return {...base, status:candidates.length > 1 ? "ambiguous" : "recommendation", reason:"Только предложение для методического рассмотрения", candidates:candidates.slice(0,capped)};
}
