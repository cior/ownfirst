import fs from 'node:fs';
import { type AuditRow, markdownEscape, readAuditCsv } from './core.js';

function snapshot(file: string, label: string, template: AuditRow[]) {
  let text: string;
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > 128 * 1024) throw new Error();
    text = fs.readFileSync(file, 'utf8');
  } catch {
    throw new Error(`Choose a readable ${label} CSV file of 128 KB or less.`);
  }
  try {
    return readAuditCsv(text, template, true);
  } catch {
    throw new Error(`Invalid ${label} audit. Use a complete ownfirst platform CSV with only status edits.`);
  }
}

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
      if (from !== status) changes.push({platform, area, from, to: status, unverified});
    }
  }
  return {comparedChecks, added, removed, changes};
}

export function compareAudits(earlier: string, current: string, template: AuditRow[], format: 'md' | 'json'): string {
  const report = compareAuditRows(snapshot(earlier, 'earlier', template), snapshot(current, 'current', template));
  if (format === 'json') return JSON.stringify({version: 1, ...report}, null, 2) + '\n';
  const {comparedChecks, added, removed, changes} = report;
  const name = (item: Pick<AuditRow, 'platform' | 'unverified'>) =>
    markdownEscape(item.platform) + (item.unverified ? ' (Unverified guidance)' : '');
  const lines = ['# Audit changes', '',
    comparedChecks ? `${changes.length} of ${comparedChecks} shared checks changed.` : 'No platforms in common.'];
  if (added.length) lines.push('', '## Added to the audit', '', ...added.map(item => `- ${name(item)}`));
  if (removed.length) lines.push('', '## Removed from the audit', '', ...removed.map(item => `- ${name(item)}`));
  if (changes.length) lines.push('', '## Changed checks', '',
    ...changes.map(item => `- ${name(item)} — ${item.area}: ${item.from} → ${item.to}`));
  return lines.join('\n') + '\n';
}
