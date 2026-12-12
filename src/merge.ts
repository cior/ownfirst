import { type AuditRow, auditCsv } from './core.js';
import { platformLabel, readAuditFile } from './snapshot.js';

type Mark = AuditRow['status'];

export function mergeDecision(original: Mark, current: Mark, incoming: Mark) {
  if (incoming === original || incoming === current) return 'keep';
  return current === original ? 'take' : 'conflict';
}

export function mergeAudits(baseFile: string, currentFile: string, teammateFile: string, template: AuditRow[]) {
  const base = readAuditFile(baseFile, 'base', template);
  // Strict validation returns both copies in base order, even after spreadsheet sorting.
  const current = readAuditFile(currentFile, 'current', base, false);
  const teammate = readAuditFile(teammateFile, 'teammate', base, false);
  const conflicts: string[] = [];
  const changes: string[] = [];
  for (const [index, row] of current.entries()) {
    const original = base[index]!.status;
    const incoming = teammate[index]!.status;
    const decision = mergeDecision(original, row.status, incoming);
    if (decision === 'keep') continue;
    const label = `${platformLabel(row)} — ${row.area}`;
    if (decision === 'conflict') {
      conflicts.push(`- ${label}: base ${original}, current ${row.status}, teammate ${incoming}`);
      continue;
    }
    changes.push(`- ${label}: ${original} → ${incoming}`);
    row.status = incoming;
  }
  return {conflicts, changes, csv: conflicts.length ? '' : auditCsv(current)};
}
