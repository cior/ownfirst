import type { AuditRow } from './core.js';
import { platformLabel, readAuditFile } from './snapshot.js';

// Both inputs contain complete platforms with checks in template order.
export function compareAuditRows(earlier: AuditRow[], current: AuditRow[]) {
  function byPlatform(rows: AuditRow[]) {
    const groups = new Map<string, AuditRow[]>();
    for (const row of rows) {
      const group = groups.get(row.platform);
      if (group) group.push(row);
      else groups.set(row.platform, [row]);
    }
    return groups;
  }
  const before = byPlatform(earlier);
  const after = byPlatform(current);
  const added = [];
  const removed = [];
  const changes = [];
  const stillOpen = [];
  const reopened = [];
  const isOpen = (mark: AuditRow['status']) => mark === 'Pending' || mark === 'Follow up';
  let comparedChecks = 0;
  for (const [platform, rows] of before) {
    if (!after.has(platform)) removed.push({platform, unverified: rows[0]!.unverified});
  }
  for (const [platform, rows] of after) {
    const previous = before.get(platform);
    if (!previous) {
      added.push({platform, unverified: rows[0]!.unverified});
      continue;
    }
    comparedChecks += rows.length;
    for (const [index, {area, status, unverified}] of rows.entries()) {
      const from = previous[index]!.status;
      const check = {platform, area, from, to: status, unverified};
      if (from !== status) changes.push(check);
      if (isOpen(status)) {
        if (isOpen(from)) stillOpen.push(check);
        else reopened.push(check);
      }
    }
  }
  return {comparedChecks, added, removed, changes, stillOpen, reopened};
}

export function openCheckLines(checks: ReturnType<typeof compareAuditRows>['stillOpen'], label: typeof platformLabel) {
  return checks.map(item => {
    const marks = item.from === item.to ? item.to : `${item.from} → ${item.to}`;
    return `- ${label(item)} — ${item.area}: ${marks}`;
  });
}

export function compareAudits(earlier: string, current: string, template: AuditRow[], format: 'md' | 'json', filter?: 'stillOpen' | 'reopened'): string {
  const {stillOpen, reopened, ...report} = compareAuditRows(readAuditFile(earlier, 'earlier', template), readAuditFile(current, 'current', template));
  const {comparedChecks, added, removed, changes} = report;
  if (filter) {
    const checks = filter === 'reopened' ? reopened : stillOpen;
    if (format === 'json') return JSON.stringify({version: 1, comparedChecks, [filter]: checks}, null, 2) + '\n';
    const title = filter === 'reopened' ? 'Reopened checks' : 'Open in both reviews';
    const description = filter === 'reopened' ? 'reopened' : 'were open in both reviews';
    const lines = [`# ${title}`, '',
      comparedChecks ? `${checks.length} of ${comparedChecks} shared checks ${description}.` : 'No platforms in common.'];
    if (checks.length) lines.push('', ...openCheckLines(checks, platformLabel));
    return lines.join('\n') + '\n';
  }
  if (format === 'json') return JSON.stringify({version: 1, ...report}, null, 2) + '\n';
  const lines = ['# Audit changes', '',
    comparedChecks ? `${changes.length} of ${comparedChecks} shared checks changed.` : 'No platforms in common.'];
  if (added.length) lines.push('', '## Added to the audit', '', ...added.map(item => `- ${platformLabel(item)}`));
  if (removed.length) lines.push('', '## Removed from the audit', '', ...removed.map(item => `- ${platformLabel(item)}`));
  if (changes.length) lines.push('', '## Changed checks', '',
    ...changes.map(item => `- ${platformLabel(item)} — ${item.area}: ${item.from} → ${item.to}`));
  return lines.join('\n') + '\n';
}
