// Server-only access to assigned revisions. A superseded version remains
// usable for its existing assignment, never in the general published bank.
// Manual withdrawal (no successor evidence) or archive withholds the text/key.
export function assignedRevisionVisible(row: any, kind: "material" | "task"): boolean {
  if (!row) return false;
  if (kind === "material" ? row.status === "published" && row.is_public === true : row.is_published === true) return true;
  return row.revision_state === "deprecated" && !!row.revision_events?.at(-1)?.successor_id;
}
export function publicAssignedRevision(row: any, kind: "material" | "task") {
  if (!assignedRevisionVisible(row,kind)) return null;
  const { revision_state, revision_events, status, is_public, is_published, ...safe } = row;
  return safe;
}
