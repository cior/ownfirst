import { type AuditRow, markdownEscape } from './core.js';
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
export function statusReport(audit: AuditRow[], format: 'md' | 'json', areaFilter = '', partial = false, view: 'summary' | 'tasks' = 'summary') {
  const rows = areaFilter ? audit.filter(row => row.area === areaFilter) : audit;
  const scope = {version: 1, area: areaFilter || undefined, selectedPlatformsOnly: partial || undefined};
  const heading = view === 'tasks' ? '# Open audit tasks' : '# Audit status';
  const lines = [
    areaFilter ? `${heading} — ${markdownEscape(areaFilter)}` : heading, '',
    ...(partial ? ['Selected platforms only.', ''] : [])
  ];
  if (view === 'tasks') {
    const tasks = rows.filter(row => row.status === 'Follow up' || row.status === 'Pending');
    const open = tasks.length;
    if (format === 'json') {
      return {open, text: JSON.stringify({...scope, open, tasks}, null, 2) + '\n'};
    }
    if (!open) lines.push('No open checks in this selection.');
    for (const task of tasks) {
      lines.push(`- [ ] **${platformLabel(task)} — ${markdownEscape(task.area)}** (${task.status}) ${markdownEscape(task.check)}`);
    }
    return {open, text: lines.join('\n') + '\n'};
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
  if (format === 'json') {
    const report = {...scope, open, totals, platforms};
    return {open, text: JSON.stringify(report, null, 2) + '\n'};
  }
  lines.push(
    `${open} of ${rows.length} ${rows.length === 1 ? 'check' : 'checks'} open.`, '',
    `Follow up: ${totals.followUp} · Pending: ${totals.pending} · Reviewed: ${totals.reviewed} · N/A: ${totals.notApplicable}`, '',
    'These marks describe this review. They cannot verify live account access.'
  );
  if (areaFilter) {
    lines.push('', ...rows.map(row => `- ${platformLabel(row)} — ${row.status}`));
  } else {
    for (const group of platforms) {
      lines.push('', `## ${platformLabel(group)}`, '');
      if (group.followUp.length) lines.push(`- Follow up: ${group.followUp.map(markdownEscape).join(', ')}`);
      if (group.pending.length) lines.push(`- Pending: ${group.pending.map(markdownEscape).join(', ')}`);
      lines.push(`- Reviewed: ${group.reviewed} · N/A: ${group.notApplicable}`);
    }
  }
  return {open, text: lines.join('\n') + '\n'};
}
