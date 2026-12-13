import { type AuditRow, csvCell } from './core.js';
import { platformLabel, readAuditFile } from './snapshot.js';
import { taskCsv } from './status.js';

// Both inputs contain complete platforms with checks in template order.
export function compareAuditRows(earlier: AuditRow[], current: AuditRow[], platforms?: string[], areaFilter = '') {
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
  const available = new Set([...after.keys(), ...before.keys()]);
  const selectedPlatformsOnly = platforms && platforms.length < available.size ? true : undefined;
  const added = [];
  const removed = [];
  const changes = [];
  const stillOpen = [];
  const reopened = [];
  const tasks: Record<'stillOpen' | 'reopened', AuditRow[]> = {stillOpen: [], reopened: []};
  const closed = [];
  const closedTotals = {reviewed: 0, notApplicable: 0};
  const isOpen = (mark: AuditRow['status']) => mark === 'Pending' || mark === 'Follow up';
  let comparedChecks = 0;
  for (const platform of platforms ?? available) {
    const previous = before.get(platform);
    const rows = after.get(platform);
    if (!rows) {
      if (!previous) throw new Error(`Platform missing from both audits: ${platform}`);
      removed.push({platform, unverified: previous[0]!.unverified});
      continue;
    }
    if (!previous) {
      added.push({platform, unverified: rows[0]!.unverified});
      continue;
    }
    for (const [index, row] of rows.entries()) {
      const {area, status, unverified} = row;
      if (areaFilter && area !== areaFilter) continue;
      comparedChecks++;
      const from = previous[index]!.status;
      const check = {platform, area, from, to: status, unverified};
      if (from !== status) changes.push(check);
      if (isOpen(status)) {
        if (isOpen(from)) {
          stillOpen.push(check);
          tasks.stillOpen.push(row);
        } else {
          reopened.push(check);
          tasks.reopened.push(row);
        }
      } else if (isOpen(from)) {
        closed.push(check);
        if (status === 'Reviewed') closedTotals.reviewed++;
        else closedTotals.notApplicable++;
      }
    }
  }
  return {comparedChecks, selectedPlatformsOnly, added, removed, changes, stillOpen, reopened, tasks, closed, closedTotals};
}

export function comparisonLines(checks: ReturnType<typeof compareAuditRows>['stillOpen'], label: typeof platformLabel) {
  return checks.map(item => {
    const marks = item.from === item.to ? item.to : `${item.from} → ${item.to}`;
    return `- ${label(item)} — ${item.area}: ${marks}`;
  });
}

type ComparisonFilter = 'stillOpen' | 'reopened' | 'closed';

export function comparisonCsv(result: ReturnType<typeof compareAuditRows>, filter?: ComparisonFilter) {
  const rows = [['Event', 'Platform', 'Area', 'Earlier', 'Current', 'Warning']];
  const warning = (item: {unverified: boolean}) => item.unverified ? 'Unverified guidance' : '';
  if (!filter) {
    for (const item of result.added) rows.push(['Added to audit', item.platform, '', '', '', warning(item)]);
    for (const item of result.removed) rows.push(['Removed from audit', item.platform, '', '', '', warning(item)]);
  }
  const event = filter ? {stillOpen: 'Open in both reviews', reopened: 'Reopened', closed: 'Closed'}[filter] : 'Changed';
  for (const item of result[filter ?? 'changes']) {
    rows.push([event, item.platform, item.area, item.from, item.to, warning(item)]);
  }
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function compareAudits(earlier: string, current: string, template: AuditRow[], format: 'md' | 'json' | 'csv' | 'task-csv', filter?: ComparisonFilter, platforms?: string[], areaFilter = ''): string {
  const result = compareAuditRows(
    readAuditFile(earlier, 'earlier', template), readAuditFile(current, 'current', template), platforms, areaFilter);
  if (format === 'csv') return comparisonCsv(result, filter);
  if (format === 'task-csv') {
    if (!filter || filter === 'closed') throw new Error('Use --format task-csv with --still-open or --reopened.');
    return taskCsv(result.tasks[filter], true);
  }
  const {comparedChecks, selectedPlatformsOnly, added, removed, changes, closedTotals} = result;
  const scope = selectedPlatformsOnly ? ['Selected platforms only.', ''] : [];
  const area = areaFilter || undefined;
  if (area) scope.push(`Area: ${area}`, '');
  const shared = `${comparedChecks} shared ${comparedChecks === 1 ? 'check' : 'checks'}`;
  if (filter) {
    const checks = result[filter];
    const totals = filter === 'closed' ? closedTotals : undefined;
    if (format === 'json') return JSON.stringify({version: 1, area, comparedChecks, selectedPlatformsOnly, totals, [filter]: checks}, null, 2) + '\n';
    const [title, description] = {
      stillOpen: ['Open in both reviews', `${checks.length === 1 ? 'was' : 'were'} open in both reviews`],
      reopened: ['Reopened checks', 'reopened'],
      closed: ['Newly closed checks', 'closed']
    }[filter];
    const lines = [`# ${title}`, '', ...scope,
      comparedChecks ? `${checks.length} of ${shared} ${description}.` : 'No platforms in common.'];
    if (totals && comparedChecks) lines.push(`${totals.reviewed} Reviewed · ${totals.notApplicable} N/A`);
    if (checks.length) lines.push('', ...comparisonLines(checks, platformLabel));
    return lines.join('\n') + '\n';
  }
  if (format === 'json') return JSON.stringify({version: 1, area, comparedChecks, selectedPlatformsOnly, added, removed, changes}, null, 2) + '\n';
  const lines = ['# Audit changes', '', ...scope,
    comparedChecks ? `${changes.length} of ${shared} changed.` : 'No platforms in common.'];
  if (added.length) lines.push('', '## Added to the audit', '', ...added.map(item => `- ${platformLabel(item)}`));
  if (removed.length) lines.push('', '## Removed from the audit', '', ...removed.map(item => `- ${platformLabel(item)}`));
  if (changes.length) lines.push('', '## Changed checks', '',
    ...changes.map(item => `- ${platformLabel(item)} — ${item.area}: ${item.from} → ${item.to}`));
  return lines.join('\n') + '\n';
}
