import { type AuditRow, markdownEscape } from './core.js';
import { platformLabel, readAuditFile } from './snapshot.js';

interface PlatformStatus {
  platform: string;
  unverified: boolean;
  followUp: string[];
  pending: string[];
  reviewed: number;
  notApplicable: number;
}

export function auditStatus(current: string, template: AuditRow[], format: 'md' | 'json') {
  const rows = readAuditFile(current, 'current', template);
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
    return {open, text: JSON.stringify({version: 1, open, totals, platforms}, null, 2) + '\n'};
  }
  const lines = [
    '# Audit status', '',
    `${open} of ${rows.length} checks open.`, '',
    `Follow up: ${totals.followUp} · Pending: ${totals.pending} · Reviewed: ${totals.reviewed} · N/A: ${totals.notApplicable}`, '',
    'These marks describe the saved review. They cannot verify live account access.'
  ];
  for (const group of platforms) {
    lines.push('', `## ${platformLabel(group)}`, '');
    if (group.followUp.length) lines.push(`- Follow up: ${group.followUp.map(markdownEscape).join(', ')}`);
    if (group.pending.length) lines.push(`- Pending: ${group.pending.map(markdownEscape).join(', ')}`);
    lines.push(`- Reviewed: ${group.reviewed} · N/A: ${group.notApplicable}`);
  }
  return {open, text: lines.join('\n') + '\n'};
}
