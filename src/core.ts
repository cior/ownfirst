import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';

export interface Source {url:string;title:string;last_verified:string|null;verification_status:'verified'|'unverified';notes:string}
export interface Platform {id:string;name:string;role:string;avoid:string;client_owns:string;client_steps:string[];check_owner:string[];offboarding:string[];red_flags:string[];sources:Source[]}
const base=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../platforms');
const schema=JSON.parse(fs.readFileSync(path.join(base,'schema.json'),'utf8'));
const AjvConstructor = Ajv as unknown as new (options?: object) => {compile(schema:object):(data:unknown)=>boolean};
const check=new AjvConstructor({allErrors:true}).compile(schema);
export function loadPlatforms():Platform[] {
  const names=fs.readdirSync(base).filter(n=>n.endsWith('.json')&&n!=='schema.json').sort();
  return names.map(name=>{ const data:unknown=JSON.parse(fs.readFileSync(path.join(base,name),'utf8')); if(!check(data)) throw new Error(`Invalid platform data: ${name}`); const p=data as Platform; if(name!==`${p.id}.json`) throw new Error(`Platform id mismatch: ${name}`); for(const s of p.sources){const u=new URL(s.url);if(u.protocol!=='https:' || u.username || u.password) throw new Error(`Invalid source URL in ${name}`);if(s.verification_status==='verified'&&!s.last_verified) throw new Error(`Missing verification date: ${name}`);}return p;});
}
export const auditItems=[
 {area:'Ownership',check:'Identify the client-controlled owner or highest administrative account for each asset.'},
 {area:'Billing',check:'Record who controls billing, payment method, renewal, and subscriptions.'},
 {area:'Access',check:'Record direct, inherited, partner, service and integration access and its scope.'},
 {area:'Security',check:'Confirm MFA, recovery methods and an authorized backup contact where supported.'},
 {area:'Offboarding',check:'List how to revoke agency access and confirm client access continues afterward.'},
 {area:'Evidence',check:'Record the reviewer, review date, and follow-up owner; do not collect passwords or tokens.'}
];
export function safeText(s:string):string {return s.replace(/[\r\n\t]+/g,' ').trim();}
export function markdownEscape(s:string):string{return safeText(s).replace(/([\\`*_{}\[\]<>#!|])/g,'\\$1');}
export function guide(ps:Platform[],client:string,agency:string):string {
 const out=[`# Access guide: ${markdownEscape(client)}`,`Prepared for ${markdownEscape(client)} by ${markdownEscape(agency)}.`, '', 'Use this as a checklist, not proof of account ownership or a substitute for current provider documentation. Choose permissions based on the actual tasks. Never send passwords, recovery codes, or tokens.', ''];
 for(const p of ps){out.push(`## ${p.name}`,...(p.sources.some(s=>s.verification_status==='unverified') ? ['**UNVERIFIED GUIDANCE:** One or more sources could not be independently checked. Confirm this platform’s current documentation before use.'] : []),`- Starting access: ${p.role}`,`- Avoid unless necessary: ${p.avoid}`,`- Client controls: ${p.client_owns}`,'','### Client steps',...p.client_steps.map(s=>`- ${s}`),'','### Check ownership',...p.check_owner.map(s=>`- ${s}`),'','### Offboarding',...p.offboarding.map(s=>`- ${s}`),'','### Red flags',...p.red_flags.map(s=>`- ${s}`),'','### Sources',...p.sources.map(s=>`- ${s.title}: ${s.url} (${s.verification_status}; ${s.last_verified??'not checked'}). ${s.notes}`),'');}
 out.push('## Day-one ownership audit',...auditItems.map(a=>`- [ ] **${a.area}:** ${a.check}`),'');return out.join('\n');
}
export function clientMessage(ps:Platform[],client:string,agency:string):string {
 const lines=[`Subject: Access for your project`, '', `Hi ${safeText(client)},`, '', `To get started, ${safeText(agency)} will need access to the platforms below. Please keep ownership, billing and recovery under your control, and invite us individually rather than sharing passwords.`, ''];
 for(const p of ps){ lines.push(`- ${p.name}: ${p.role}`);if(p.sources.some(source=>source.verification_status==='unverified')) lines.push('  Please confirm the current provider instructions before granting access; part of this guidance is unverified.'); }
 lines.push('', 'We will confirm the exact permissions needed for the agreed work before you send an invitation. When the work ends, you can remove our access.', '', `Thanks,`, safeText(agency), '');return lines.join('\n');
}
export const statuses = ['Pending', 'Reviewed', 'Follow up', 'N/A'] as const;
export interface AuditRow {
  platform: string;
  area: string;
  check: string;
  status: typeof statuses[number];
  unverified: boolean;
}

export function platformAudit(platform: Platform): AuditRow[] {
  const unverified = platform.sources.some(source => source.verification_status === 'unverified');
  return auditItems.map(({area, check}) => ({
    platform: platform.name,
    area,
    check: area === 'Ownership' ? `${check} Client controls: ${platform.client_owns}` : check,
    status: 'Pending',
    unverified
  }));
}

export function planRecheck(rows: AuditRow[], selected: AuditRow[], area: string, includeNA: boolean) {
  const platforms = new Set(selected.map(row => row.platform));
  const changes: string[] = [];
  const marks = rows.map(row => {
    if (!platforms.has(row.platform) || (area && row.area !== area)) return row.status;
    if (row.status !== 'Reviewed' && !(includeNA && row.status === 'N/A')) return row.status;
    const warning = row.unverified ? ' (Unverified guidance)' : '';
    changes.push(`- ${row.platform}${warning} — ${row.area}: ${row.status} → Pending`);
    return 'Pending' as const;
  });
  return {marks, changes};
}

export function selectFollowUps(current: AuditRow[], scope: 'all' | 'new' | 'reminders', earlier?: AuditRow[]): AuditRow[] {
  const flagged = current.filter(row => row.status === 'Follow up');
  if (scope === 'all') return flagged;
  if (!earlier) return [];
  return flagged.filter(row => {
    const repeated = earlier.some(previous => previous.status === 'Follow up' &&
      previous.platform === row.platform && previous.area === row.area);
    return scope === 'reminders' ? repeated : !repeated;
  });
}

export function followUpQuestions(rows: AuditRow[], areaFilter = '', reminder = false): string {
  const flagged = rows.filter(row => row.status === 'Follow up' && (!areaFilter || row.area === areaFilter));
  if (!flagged.length) return '';
  const questions: Record<string, string> = {
    Ownership: 'Who on your team holds owner or administrator access?',
    Billing: 'Who manages billing and renewals?',
    Access: 'Which people and integrations still need access, and for what work?',
    Security: 'Has your team checked sign-in protection and account recovery with a backup contact?',
    Offboarding: 'Who will remove our access and check that your team can still sign in?',
    Evidence: 'Who reviewed this, when did they review it, and who will handle any next steps?'
  };
  const lines = [reminder
    ? 'These questions are still open in our review. Could you share an update?'
    : 'Could you help us confirm the following items for each platform listed?', ''];
  for (const {area} of auditItems) {
    const names = flagged.filter(row => row.area === area).map(row => row.platform);
    if (names.length) lines.push(`- ${names.join(', ')} — ${questions[area]}`);
  }
  const warnings = new Set(flagged.filter(row => row.unverified).map(row => row.platform));
  if (warnings.size) {
    lines.push('', `Unverified guidance for ${[...warnings].join(', ')}. Please check the provider’s current instructions.`);
  }
  lines.push('', 'Please leave out passwords, codes, tokens and payment details.');
  return lines.join('\n');
}

export function csvCell(value: string): string {
  const prefix = /^\s*[=+\-@]/.test(value) ? "'" : '';
  return '"' + prefix + value.replace(/"/g, '""') + '"';
}

export function auditCsv(rows: AuditRow[]): string {
  const lines = rows.map(row => [
    row.platform, row.area, row.check, row.status, row.unverified ? 'Unverified guidance' : ''
  ].map(csvCell).join(','));
  return ['platform,area,check,status,warning', ...lines].join('\r\n') + '\r\n';
}

// Accept quoted and unquoted cells, including doubled quotes and commas in checks.
export function readCsv(text: string, columns: 5 | 6 = 5): string[][] {
  const csv = text.replace(/^\uFEFF/, '');
  const cell = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/y;
  const records = [];
  while (cell.lastIndex < csv.length) {
    const record = [];
    for (let i = 0; i < columns; i++) {
      const match = cell.exec(csv);
      if (!match || (match[3] === ',') !== (i < columns - 1)) throw new Error('Invalid CSV');
      record.push(match[1] === undefined ? match[2]! : match[1].replace(/""/g, '"'));
    }
    records.push(record);
  }
  return records;
}

// Both the offline page and CLI match the exported cells, including any warning.
// Comparisons can infer the platform selection, but each platform must be complete.
export function readAuditCsv(text: string, rows: AuditRow[], inferPlatforms = false): AuditRow[] {
  const [header, ...records] = readCsv(text);
  const [expectedHeader, ...expected] = readCsv(auditCsv(rows));
  if (!records.length || JSON.stringify(header) !== JSON.stringify(expectedHeader)) {
    throw new Error('Unexpected audit format');
  }
  const key = ([platform, area, check, , warning]: string[]) => JSON.stringify([platform, area, check, warning]);
  const included = new Set(records.map(record => record[0]));
  const byCheck = new Map<string, AuditRow['status']>();
  for (const record of records) {
    const status = statuses.find(mark => mark === record[3]);
    if (!status || byCheck.has(key(record))) throw new Error('Invalid mark');
    byCheck.set(key(record), status);
  }
  const result: AuditRow[] = [];
  expected.forEach((record, index) => {
    if (inferPlatforms && !included.has(record[0])) return;
    const status = byCheck.get(key(record));
    if (!status) throw new Error('Missing or changed check');
    byCheck.delete(key(record));
    result.push({...rows[index]!, status});
  });
  if (byCheck.size) throw new Error('Unexpected checks');
  return result;
}

export function audit(format:'md'|'json'|'csv', platforms?: Platform[]):string {
 if (platforms) {
   if (format === 'csv') return auditCsv(platforms.flatMap(platformAudit));
   if (format === 'json') return JSON.stringify({version: 1, items: platforms.flatMap(platformAudit)}, null, 2) + '\n';
   const lines = ['# Day-one ownership audit'];
   for (const platform of platforms) {
     const rows = platformAudit(platform);
     lines.push('', `## ${markdownEscape(platform.name)}`, '');
     if (rows[0]?.unverified) lines.push('**UNVERIFIED GUIDANCE** — confirm current provider instructions.', '');
     for (const row of rows) lines.push(`- [ ] **${row.area}:** ${markdownEscape(row.check)}`);
   }
   return lines.join('\n') + '\n';
 }
 if(format==='json')return JSON.stringify({version:1,items:auditItems},null,2)+'\n';
 if(format==='csv')return ['area,check',...auditItems.map(a=>`${csvCell(a.area)},${csvCell(a.check)}`)].join('\n')+'\n';
 return '# Day-one ownership audit\n\n'+auditItems.map(a=>`- [ ] **${a.area}:** ${a.check}`).join('\n')+'\n';
}
export function html(markdown:string):string {
 const esc=(s:string)=>s.replace(/\\([\\`*_{}\[\]<>#!|])/g,'$1').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
 const body=markdown.split('\n').map(line=>{if(line.startsWith('### '))return `<h3>${esc(line.slice(4))}</h3>`;if(line.startsWith('## '))return `<h2>${esc(line.slice(3))}</h2>`;if(line.startsWith('# '))return `<h1>${esc(line.slice(2))}</h1>`;if(line.startsWith('- '))return `<p>${esc(line)}</p>`;return line?`<p>${esc(line)}</p>`:'';}).join('\n');
 return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Access guide</title></head><body>${body}</body></html>\n`;
}
const allowed=new Set(['support.google.com','www.facebook.com','www.icann.org','www.cisa.gov','wordpress.org','help.webflow.com','vercel.com','developers.cloudflare.com']);
export async function checkLinks(ps:Platform[],fetcher:typeof fetch=fetch):Promise<{url:string;ok:boolean;detail:string}[]> {
 const urls=[...new Set(ps.flatMap(p=>p.sources.map(s=>s.url)))];const results=[];
 for(const url of urls){const u=new URL(url);if(u.protocol!=='https:' || !allowed.has(u.hostname)||u.port||u.username||u.password){results.push({url,ok:false,detail:'host not allowed'});continue;}try{const res=await fetcher(url,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(8000)});results.push({url,ok:res.ok,detail:`HTTP ${res.status}${res.status>=300&&res.status<400?' (redirect not followed)':''}`});}catch{results.push({url,ok:false,detail:'request failed or timed out'});}}
 return results;
}
