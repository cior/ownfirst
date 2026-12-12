import { type AuditRow, auditCsv } from './core.js';
import { platformLabel, readAuditFile, selectAuditRows } from './snapshot.js';

type Mark = AuditRow['status'];

export function mergeDecision(original: Mark, current: Mark, incoming: Mark) {
  if (incoming === original || incoming === current) return 'keep';
  return current === original ? 'take' : 'conflict';
}

export function mergeAudits(baseFile: string, currentFile: string, teammateFile: string, template: AuditRow[], platforms?: string[]) {
  const base = readAuditFile(baseFile, 'base', template);
  const current = readAuditFile(currentFile, 'current', base, false);
  // Select the same ordered rows in both full audits. Edits to mine update current in place.
  const originalRows = platforms ? selectAuditRows(base, platforms) : base;
  const mine = platforms ? selectAuditRows(current, platforms) : current;
  const teammate = readAuditFile(teammateFile, 'teammate', originalRows, false);
  const conflicts: string[] = [];
  const changes: string[] = [];
  for (const [index, row] of mine.entries()) {
    const original = originalRows[index]!.status;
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
