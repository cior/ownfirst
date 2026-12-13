import fs from 'node:fs';
import { type AuditRow, markdownEscape, readAuditCsv } from './core.js';

export function readSmallFile(file: string, label: string) {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > 128 * 1024) throw new Error();
    return fs.readFileSync(file, 'utf8');
  } catch {
    throw new Error(`Choose a readable ${label} file of 128 KB or less.`);
  }
}

export function readAuditFile(file: string, label: string, template: AuditRow[], inferPlatforms = true) {
  const text = readSmallFile(file, `${label} CSV`);
  try {
    return readAuditCsv(text, template, inferPlatforms);
  } catch {
    if (!inferPlatforms) throw new Error(`Invalid ${label} audit. Include exactly the expected platforms and all their checks with only status edits.`);
    throw new Error(`Invalid ${label} audit. Use a complete ownfirst platform CSV with only status edits.`);
  }
}

export function selectAuditRows(rows: AuditRow[], names: string[]): AuditRow[] {
  return names.flatMap(name => {
    const selected = rows.filter(row => row.platform === name);
    if (!selected.length) throw new Error(`Platform missing from the audit: ${name}`);
    return selected;
  });
}

export function writeAuditFile(file: string, csv: string) {
  try {
    fs.writeFileSync(file, csv, {encoding: 'utf8', flag: 'wx', mode: 0o600});
  } catch {
    throw new Error('Cannot write audit CSV. Choose a new file in a writable directory.');
  }
}

export function platformLabel(item: Pick<AuditRow, 'platform' | 'unverified'>): string {
  return markdownEscape(item.platform) + (item.unverified ? ' (Unverified guidance)' : '');
}
