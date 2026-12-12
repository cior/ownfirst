import fs from 'node:fs';
import { type AuditRow, markdownEscape, readAuditCsv } from './core.js';

export function readAuditFile(file: string, label: string, template: AuditRow[], inferPlatforms = true) {
  let text: string;
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > 128 * 1024) throw new Error();
    text = fs.readFileSync(file, 'utf8');
  } catch {
    throw new Error(`Choose a readable ${label} CSV file of 128 KB or less.`);
  }
  try {
    return readAuditCsv(text, template, inferPlatforms);
  } catch {
    if (!inferPlatforms) throw new Error(`Invalid ${label} audit. Match every check and platform in the base CSV with only status edits.`);
    throw new Error(`Invalid ${label} audit. Use a complete ownfirst platform CSV with only status edits.`);
  }
}

export function platformLabel(item: Pick<AuditRow, 'platform' | 'unverified'>): string {
  return markdownEscape(item.platform) + (item.unverified ? ' (Unverified guidance)' : '');
}
