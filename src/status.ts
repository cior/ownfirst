import { type AuditRow, csvCell, markdownEscape, readCsv } from './core.js';
import { platformLabel } from './snapshot.js';

interface PlatformStatus {
  platform: string;
  unverified: boolean;
  followUp: string[];
  pending: string[];
  reviewed: number;
  notApplicable: number;
}

// Validate unchecked lines too, so a stale or mixed list never applies partially.
export function checkedTasks(report: ReturnType<typeof statusReport>, markdown: string) {
  const {tasks, header, taskLines} = report;
  if (!tasks || !header || !taskLines) throw new Error('No open tasks match these filters.');
  const remaining = new Map(taskLines.map((line, index) => [line, tasks[index]!]));
  const checked = new Set<AuditRow>();
  const unfinished = new Set<AuditRow>();
  const normalized = markdown.replace(/\r\n?/g, '\n').trimEnd();
  const text = normalized.trimStart();
  const body = text.startsWith(header) ? text.slice(header.length) : text;
  const firstLine = normalized.slice(0, normalized.length - body.length).split('\n').length;
  for (const [i, line] of body.split('\n').entries()) {
    if (!line.trim()) continue;
    const key = line.replace(/^- \[[xX]\] /, '- [ ] ');
    const task = remaining.get(key);
    if (!task) throw new Error(`Line ${firstLine + i} is repeated or doesn’t match this report. Check the filters and task text.`);
    remaining.delete(key);
    if (key !== line) checked.add(task);
    else unfinished.add(task);
  }
  if (!checked.size) throw new Error('No tasks marked [x].');
  return {checked, unfinished};
}

// Match the exported cells, including spreadsheet escaping and the original status.
export function checkedCsvTasks(report: ReturnType<typeof statusReport>, csv: string) {
  const {tasks, text} = report;
  if (!tasks?.length) throw new Error('No open tasks match these filters.');
  const [columns, ...expected] = readCsv(text);
  const hint = 'Use a task CSV with a sixth column named Done.';
  let records: string[][];
  try {
    records = readCsv(csv, 6);
  } catch {
    throw new Error(hint);
  }
  if (JSON.stringify(records.shift()) !== JSON.stringify([...columns!, 'Done'])) throw new Error(hint);
  const remaining = new Map(expected.map((cells, index) => [JSON.stringify(cells), tasks[index]!]));
  const checked = new Set<AuditRow>();
  const unfinished = new Set<AuditRow>();
  for (const [index, cells] of records.entries()) {
    const done = cells.pop();
    const key = JSON.stringify(cells);
    const task = remaining.get(key);
    if (!task) throw new Error(`Row ${index + 2} is repeated or doesn’t match this report. Check the filters and original cells.`);
    remaining.delete(key);
    if (done === 'x' || done === 'X') checked.add(task);
    else if (done === '') unfinished.add(task);
    else throw new Error(`Row ${index + 2} needs an x or a blank in Done.`);
  }
  if (!checked.size) throw new Error('No tasks marked x in Done.');
  return {checked, unfinished};
}

// Validate each sheet against the same audit before returning any selections.
export async function checkedCsvBatch<T>(
  report: ReturnType<typeof statusReport>, files: T[], read: (file: T) => string | Promise<string>
) {
  const checked = new Set<AuditRow>();
  const unfinished = new Set<AuditRow>();
  for (const [index, file] of files.entries()) {
    try {
      const sheet = checkedCsvTasks(report, await read(file));
      for (const task of sheet.checked) checked.add(task);
      for (const task of sheet.unfinished) unfinished.add(task);
    } catch (error) {
      if (files.length === 1 || !(error instanceof Error)) throw error;
      throw new Error(`File ${index + 1} of ${files.length}: ${error.message}`);
    }
  }
  // A completion on any sheet takes precedence over blanks on the others.
  for (const task of checked) unfinished.delete(task);
  return {checked, unfinished};
}

export function spreadsheet(table: string[][]) {
  return table.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function taskCsv(tasks: AuditRow[], withDone = false) {
  const table = [
    ['Task', 'Platform', 'Area', 'Status', 'Warning'],
    ...tasks.map(row => [row.check, row.platform, row.area, row.status, row.unverified ? 'Unverified guidance' : ''])
  ];
  if (withDone) table.forEach((row, index) => row.push(index === 0 ? 'Done' : ''));
  return spreadsheet(table);
}

// Callers select whole platforms before we narrow the report to an area.
export function statusReport(
  audit: AuditRow[], format: 'md' | 'json' | 'csv' | 'task-csv', areaFilter = '', partial = false,
  view: 'summary' | 'tasks' | 'matrix' = 'summary', taskStatus: '' | 'Pending' | 'Follow up' = ''
) {
  if (format === 'task-csv' && view !== 'tasks') throw new Error('--format task-csv requires --tasks');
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
    if (format === 'csv' || format === 'task-csv') {
      // Keep a distinct header even when every check in the saved audit is open.
      return {open, tasks, text: taskCsv(tasks, format === 'task-csv')};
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
  if (format === 'csv' && view === 'summary') {
    const scopeLabel = partial ? 'Selected platforms only' : 'All platforms';
    return {open, text: spreadsheet([
      ['Platform', 'Area', 'Open', 'Follow up', 'Pending', 'Reviewed', 'N/A', 'Warning', 'Scope'],
      ...platforms.map(({platform, unverified, followUp, pending, reviewed, notApplicable}) => [
        platform, areaFilter || 'All areas', String(followUp.length + pending.length),
        String(followUp.length), String(pending.length), String(reviewed), String(notApplicable),
        unverified ? 'Unverified guidance' : '', scopeLabel
      ])
    ])};
  }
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
