import { type AuditRow, auditCsv } from './core.js';
import { platformLabel, readAuditFile, selectAuditRows } from './snapshot.js';

type Mark = AuditRow['status'];

export function mergeDecision(original: Mark, row: AuditRow, incoming: Mark, area: string) {
  if (incoming === original || incoming === row.status) return 'keep';
  if (area && row.area !== area) return 'defer';
  return row.status === original ? 'take' : 'conflict';
}

type Original = {full: string, platforms?: string[]} | {sent: string, platforms: string[]};

export function mergeAudits(source: Original, currentFile: string, teammateFile: string, template: AuditRow[], area: string) {
  const current = readAuditFile(currentFile, 'current', template);
  // Keep references into the full audit so unassigned checks survive the export.
  const mine = source.platforms ? selectAuditRows(current, source.platforms) : current;
  let originalRows: AuditRow[];
  if ('sent' in source) {
    originalRows = readAuditFile(source.sent, 'sent assignment', mine, false);
  } else {
    const base = readAuditFile(source.full, 'base', current, false);
    originalRows = source.platforms ? selectAuditRows(base, source.platforms) : base;
  }
  const teammate = readAuditFile(teammateFile, 'teammate', mine, false);
  let deferred = 0;
  const conflicts: string[] = [];
  const changes: string[] = [];
  for (const [index, row] of mine.entries()) {
    const original = originalRows[index]!.status;
    const incoming = teammate[index]!.status;
    const decision = mergeDecision(original, row, incoming, area);
    if (decision === 'defer') {
      deferred++;
      continue;
    }
    if (decision === 'keep') continue;
    const label = `${platformLabel(row)} — ${row.area}`;
    if (decision === 'conflict') {
      conflicts.push(`- ${label}: base ${original}, current ${row.status}, teammate ${incoming}`);
      continue;
    }
    changes.push(`- ${label}: ${original} → ${incoming}`);
    row.status = incoming;
  }
  return {conflicts, changes, deferred, csv: conflicts.length ? '' : auditCsv(current)};
}
