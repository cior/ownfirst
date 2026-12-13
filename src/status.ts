import { type AuditRow, csvCell, markdownEscape } from './core.js';
import { platformLabel } from './snapshot.js';

interface PlatformStatus {
  platform: string;
  unverified: boolean;
  followUp: string[];
  pending: string[];
  reviewed: number;
  notApplicable: number;
}

// Callers select whole platforms before we narrow the report to an area.
export function statusReport(
  audit: AuditRow[], format: 'md' | 'json' | 'csv', areaFilter = '', partial = false,
  view: 'summary' | 'tasks' | 'matrix' = 'summary', taskStatus: '' | 'Pending' | 'Follow up' = ''
) {
  if (format === 'csv' && view === 'summary') throw new Error('Use --matrix or --tasks for CSV status reports.');
  function spreadsheet(table: string[][]) {
    return table.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }
  const rows = areaFilter ? audit.filter(row => row.area === areaFilter) : audit;
  const scope = {version: 1, area: areaFilter || undefined, selectedPlatformsOnly: partial || undefined};
  const heading = {tasks: '# Open audit tasks', summary: '# Audit status', matrix: '# Audit status by area'}[view];
  const lines = [
    areaFilter ? `${heading} — ${markdownEscape(areaFilter)}` : heading, '',
    ...(partial ? ['Selected platforms only.', ''] : [])
  ];
  if (view === 'tasks') {
    const tasks = rows.filter(row => taskStatus ? row.status === taskStatus
      : row.status === 'Follow up' || row.status === 'Pending');
    const open = tasks.length;
    if (format === 'csv') {
      // Keep a distinct header even when every check in the saved audit is open.
      return {open, text: spreadsheet([
        ['Task', 'Platform', 'Area', 'Status', 'Warning'],
        ...tasks.map(row => [row.check, row.platform, row.area, row.status, row.unverified ? 'Unverified guidance' : ''])
      ])};
    }
    if (format === 'json') {
      return {open, text: JSON.stringify({...scope, taskStatus: taskStatus || undefined, open, tasks}, null, 2) + '\n'};
    }
    if (taskStatus) lines.push(`Only checks marked **${taskStatus}**.`, '');
    if (!open) {
      const emptyMessage = taskStatus ? `No checks marked ${taskStatus} in this selection.` : 'No open checks in this selection.';
      return {open, text: [...lines, emptyMessage].join('\n') + '\n', emptyMessage};
    }
    const header = lines.join('\n') + '\n';
    const taskLines = tasks.map(task =>
      `- [ ] **${platformLabel(task)} — ${markdownEscape(task.area)}** (${task.status}) ${markdownEscape(task.check)}`);
    return {open, text: header + taskLines.join('\n') + '\n', tasks, header, taskLines};
  }

  const groups = new Map<string, PlatformStatus>();
  const totals = {followUp: 0, pending: 0, reviewed: 0, notApplicable: 0};
  for (const {platform, unverified, area, status} of rows) {
    let group = groups.get(platform);
    if (!group) {
      group = {platform, unverified, followUp: [], pending: [], reviewed: 0, notApplicable: 0};
      groups.set(platform, group);
    }
    switch (status) {
      case 'Follow up': group.followUp.push(area); totals.followUp++; break;
      case 'Pending': group.pending.push(area); totals.pending++; break;
      case 'Reviewed': group.reviewed++; totals.reviewed++; break;
      case 'N/A': group.notApplicable++; totals.notApplicable++; break;
    }
  }

  const platforms = [...groups.values()];
  const open = totals.pending + totals.followUp;
  const matrix = view === 'matrix' ? {
    areas: [...new Set(rows.map(row => row.area))],
    platforms: platforms.map(({platform, unverified}) => ({
      platform, unverified,
      marks: Object.fromEntries(rows.filter(row => row.platform === platform).map(row => [row.area, row.status]))
    }))
  } : undefined;
  if (format === 'csv' && matrix) {
    const header = partial ? 'Area (selected platforms only)' : 'Area';
    const columns = matrix.platforms.map(({platform, unverified}) =>
      platform + (unverified ? ' (Unverified guidance)' : ''));
    const table = [
      [header, ...columns],
      ...matrix.areas.map(area => [area, ...matrix.platforms.map(column => column.marks[area]!)])
    ];
    return {open, text: spreadsheet(table)};
  }
  if (format === 'json') {
    const report = {...scope, open, totals, ...(matrix ?? {platforms})};
    return {open, text: JSON.stringify(report, null, 2) + '\n'};
  }
  lines.push(
    `${open} of ${rows.length} ${rows.length === 1 ? 'check' : 'checks'} open.`, '',
    `Follow up: ${totals.followUp} · Pending: ${totals.pending} · Reviewed: ${totals.reviewed} · N/A: ${totals.notApplicable}`, '',
    'These marks describe this review. They cannot verify live account access.'
  );
  if (matrix) {
    const line = (cells: string[]) => '| ' + cells.join(' | ') + ' |';
    lines.push('', line(['Area', ...matrix.platforms.map(platformLabel)]),
      line(['---', ...matrix.platforms.map(() => '---')]));
    for (const area of matrix.areas) {
      lines.push(line([markdownEscape(area), ...matrix.platforms.map(column => column.marks[area]!)]));
    }
  } else if (areaFilter) {
    lines.push('', ...rows.map(row => `- ${platformLabel(row)} — ${row.status}`));
  } else {
    for (const group of platforms) {
      lines.push('', `## ${platformLabel(group)}`, '');
      if (group.followUp.length) lines.push(`- Follow up: ${group.followUp.map(markdownEscape).join(', ')}`);
      if (group.pending.length) lines.push(`- Pending: ${group.pending.map(markdownEscape).join(', ')}`);
      lines.push(`- Reviewed: ${group.reviewed} · N/A: ${group.notApplicable}`);
    }
  }
  return {open, text: lines.join('\n') + '\n', matrix};
}
