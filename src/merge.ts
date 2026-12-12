import { type AuditRow, auditCsv } from './core.js';
import { platformLabel, readAuditFile } from './snapshot.js';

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
    if (incoming === original || incoming === row.status) continue;
    const label = `${platformLabel(row)} — ${row.area}`;
    if (row.status !== original) {
      conflicts.push(`- ${label}: base ${original}, current ${row.status}, teammate ${incoming}`);
      continue;
    }
    changes.push(`- ${label}: ${original} → ${incoming}`);
    row.status = incoming;
  }
  return {conflicts, changes, csv: conflicts.length ? '' : auditCsv(current)};
}
