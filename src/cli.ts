#!/usr/bin/env node
import fs from 'node:fs';
import { loadPlatforms,platformAudit,guide,audit,auditCsv,html,checkLinks,clientMessage,selectFollowUps,followUpQuestions,auditItems,planRecheck } from './core.js';
import { platformLabel, readAuditFile, readSmallFile, selectAuditRows, writeAuditFile } from './snapshot.js';
import { checkedCsvBatch, checkedTasks, statusReport, taskCsv } from './status.js';
import { compareAudits } from './compare.js';
import { mergeAudits } from './merge.js';
import { buildUi } from './ui.js';
const comparisonFilters = {'--still-open': 'stillOpen', '--reopened': 'reopened', '--closed': 'closed'} as const;
const comparisonFlags = Object.keys(comparisonFilters) as (keyof typeof comparisonFilters)[];
const help=`ownfirst list
ownfirst generate --platforms ga4,gtm --client NAME --agency NAME --format md|html --out FILE
ownfirst message --platforms ga4,gtm --client NAME --agency NAME
ownfirst ui --out FILE
ownfirst audit [--platforms ga4,gtm] --format md|json|csv
ownfirst status --current FILE [--platforms ga4,gtm] [--area AREA] [--tasks | --matrix] [--format md|json|csv|task-csv] [--fail-on-open]
  CSV summarizes counts by platform unless you choose --matrix or --tasks.
  With --tasks, use --task-status pending|follow-up to list one mark.
  With --tasks, use --format task-csv to include a blank Done column for complete --from-csv.
ownfirst complete --current FILE (--from FILE | --from-csv FILE [--from-csv FILE ...]) [--platforms ga4,gtm] [--area AREA] [--task-status pending|follow-up] [--out FILE | --remaining-csv]
  Preview checked Markdown tasks or task CSV rows with x in a sixth column named Done. Use --out to save a new full audit CSV.
  Repeat --from-csv to combine sheets for one audit. An x in any sheet counts once. Every sheet must match.
  Use --remaining-csv to print a fresh task sheet for unfinished rows in the returned lists.
ownfirst recheck --current FILE [--platforms ga4,gtm] [--area AREA] [--include-na] [--out FILE]
ownfirst questions --current FILE [--since FILE | --reminders FILE] [--platforms ga4,gtm] [--area ${auditItems.map(item => item.area.toLowerCase()).join('|')}]
ownfirst compare --earlier FILE --current FILE [--platforms ga4,gtm] [--area AREA] [--format md|json|csv|task-csv] [${comparisonFlags.join(' | ')}]
  With --still-open or --reopened, use --format task-csv to get a blank Done column for complete --from-csv.
ownfirst extract --current FILE --platforms ga4,gtm --out FILE
ownfirst merge --base FILE --current FILE --teammate FILE [--platforms ga4,gtm] [--area AREA] [--out FILE]
ownfirst merge --sent FILE --current FILE --teammate FILE --platforms ga4,gtm [--area AREA] [--out FILE]
ownfirst validate [--check-links]

Offline by default. Guidance is a starting point; confirm platform permissions for the actual work.`;
async function main(args:string[]):Promise<number>{
 const [command,...rest]=args;if(!command || command==='--help'){console.log(help);return 0;}
 const flags: Record<string, string | boolean> = {};
 const taskFiles: string[] = [];
 for (let i = 0; i < rest.length; i++) {
   const key = rest[i]!;
   const taskFile = command === 'complete' && key === '--from-csv';
   if (!key.startsWith('--') || (!taskFile && Object.hasOwn(flags, key))) throw new Error(`Unexpected or repeated argument: ${key}`);
   if (['--check-links', '--fail-on-open', '--tasks', '--matrix', ...comparisonFlags, '--include-na', '--remaining-csv'].includes(key)) {
     flags[key] = true;
     continue;
   }
   const value = rest[++i];
   if (!value || value.startsWith('--')) throw new Error(`Missing value for ${key}`);
   if (taskFile) {
     if (!value.trim()) throw new Error('Missing --from-csv');
     taskFiles.push(value);
   }
   flags[key] = value;
 }
 const allowed: Record<string, string[]> = {
   list: [],
   generate: ['--platforms', '--client', '--agency', '--format', '--out'],
   message: ['--platforms', '--client', '--agency'],
   ui: ['--out'],
   audit: ['--format', '--platforms'],
   status: ['--current', '--platforms', '--area', '--tasks', '--task-status', '--matrix', '--format', '--fail-on-open'],
   complete: ['--current', '--from', '--from-csv', '--platforms', '--area', '--task-status', '--out', '--remaining-csv'],
   recheck: ['--current', '--platforms', '--area', '--include-na', '--out'],
   questions: ['--current', '--since', '--reminders', '--platforms', '--area'],
   compare: ['--earlier', '--current', '--platforms', '--area', '--format', ...comparisonFlags],
   extract: ['--current', '--platforms', '--out'],
   merge: ['--base', '--sent', '--current', '--teammate', '--platforms', '--area', '--out'],
   validate: ['--check-links']
 };
 if (!Object.hasOwn(allowed, command)) throw new Error(`Unknown command: ${command}`);
 for (const key of Object.keys(flags)) {
   if (!allowed[command]!.includes(key)) throw new Error(`Unknown option for ${command}: ${key}`);
 }
 const ps=loadPlatforms();
 if(command==='list'){for(const p of ps)console.log(`${p.id}\t${p.name}\t${p.sources.map(s=>`${s.verification_status}:${s.last_verified??'not checked'}`).join(', ')}`);return 0;}
 if(command==='validate'){console.log(`Validated ${ps.length} platform files against schema.`);if(flags['--check-links']){const results=await checkLinks(ps);for(const r of results)console.log(`${r.ok?'OK':'CHECK'} ${r.url}: ${r.detail}`);return results.some(r=>!r.ok)?1:0;}return 0;}
 const requireString=(flag:string):string=>{const v=flags[flag];if(typeof v!=='string'||!v.trim())throw new Error(`Missing ${flag}`);return v;};
 if(command==='ui'){const output=requireString('--out');fs.writeFileSync(output,buildUi(ps),{encoding:'utf8',flag:'wx',mode:0o600});console.log(`Wrote ${output}`);return 0;}
 const selectPlatforms = () => {
   const ids = requireString('--platforms').split(',');
   if (ids.some(id => !id) || new Set(ids).size !== ids.length) throw new Error('Platform ids must be nonempty and unique');
   return ids.map(id => {
     const platform = ps.find(p => p.id === id);
     if (!platform) throw new Error(`Unknown platform: ${id}`);
     return platform;
   });
 };
 let area = '';
 if ('--area' in flags) {
   const requested = requireString('--area').trim().toLowerCase();
   const match = auditItems.find(item => item.area.toLowerCase() === requested);
   if (!match) throw new Error(`Choose an area from ${auditItems.map(item => item.area).join(', ')}`);
   area = match.area;
 }
 if (command === 'questions' || command === 'recheck' || command === 'status' || command === 'complete') {
   const rows = readAuditFile(requireString('--current'), 'current', ps.flatMap(platformAudit));
   const selected = '--platforms' in flags ? selectAuditRows(rows, selectPlatforms().map(p => p.name)) : rows;
   if (command === 'status' || command === 'complete') {
     const fromCsv = taskFiles.length > 0;
     const format = fromCsv ? 'csv' : flags['--format'] ?? 'md';
     if (format !== 'md' && format !== 'json' && format !== 'csv' && format !== 'task-csv') throw new Error('status format must be md, json, csv, or task-csv');
     if (flags['--tasks'] && flags['--matrix']) throw new Error('Choose either --tasks or --matrix');
     const view = flags['--matrix'] ? 'matrix' : flags['--tasks'] || command === 'complete' ? 'tasks' : 'summary';
     const mark = flags['--task-status'];
     if (mark && view !== 'tasks') throw new Error('--task-status requires --tasks');
     if (mark && mark !== 'pending' && mark !== 'follow-up') throw new Error('Choose pending or follow-up for --task-status');
     const taskStatus = mark === 'pending' ? 'Pending' : mark === 'follow-up' ? 'Follow up' : '';
     const report = statusReport(selected, format, area, selected.length < rows.length, view, taskStatus);
     if (command === 'complete') {
       if (fromCsv === ('--from' in flags)) throw new Error('Choose either --from or --from-csv');
       if (flags['--remaining-csv'] && '--out' in flags) throw new Error('Choose either --remaining-csv or --out');
       const {checked, unfinished} = fromCsv
         ? await checkedCsvBatch(report, taskFiles, file => readSmallFile(file, 'task CSV'))
         : checkedTasks(report, readSmallFile(requireString('--from'), 'Markdown task'));
       if (flags['--remaining-csv']) {
         process.stdout.write(taskCsv([...unfinished], true));
         return 0;
       }
       const changes = rows.filter(row => checked.has(row)).map(row =>
         `- ${platformLabel(row)} — ${row.area}: ${row.status} → Reviewed`);
       const output = '--out' in flags ? requireString('--out') : undefined;
       if (output) writeAuditFile(output, auditCsv(rows.map(row => checked.has(row) ? {...row, status: 'Reviewed'} : row)));
       console.log([output ? 'Wrote full audit CSV.' : 'Preview only. Use --out to save a new CSV.',
         `Checks moving to Reviewed: ${changes.length}`, ...changes].join('\n'));
       return 0;
     }
     process.stdout.write(report.text);
     return flags['--fail-on-open'] && report.open > 0 ? 1 : 0;
   }
   if (command === 'recheck') {
     const {marks, changes} = planRecheck(rows, selected, area, flags['--include-na'] === true);
     const output = '--out' in flags ? requireString('--out') : undefined;
     if (output) writeAuditFile(output, auditCsv(rows.map((row, i) => ({...row, status: marks[i]!}))));
     console.log([output ? 'Wrote full audit CSV.' : 'Preview only. Use --out to save a new CSV.',
       `Checks moving to Pending: ${changes.length}`, ...changes].join('\n'));
     return 0;
   }
   if ('--since' in flags && '--reminders' in flags) throw new Error('Choose either --since or --reminders');
   const scope = '--reminders' in flags ? 'reminders' : '--since' in flags ? 'new' : 'all';
   const earlier = scope === 'all' ? undefined :
     readAuditFile(requireString(scope === 'new' ? '--since' : '--reminders'), 'earlier', ps.flatMap(platformAudit));
   const draft = followUpQuestions(selectFollowUps(selected, scope, earlier), area, scope === 'reminders');
   if (draft) console.log(draft);
   else if (scope === 'reminders') console.error('No checks marked Follow up in both reviews match this selection.');
   else console.error(`No checks ${earlier ? 'newly ' : ''}marked Follow up for the selected platforms${area ? ' in ' + area : ''}.`);
   return 0;
 }
 if (command === 'compare') {
   const format = flags['--format'] ?? 'md';
   if (format !== 'md' && format !== 'json' && format !== 'csv' && format !== 'task-csv') throw new Error('compare format must be md, json, csv, or task-csv');
   const selected = comparisonFlags.filter(key => flags[key]);
   if (selected.length > 1) throw new Error(`Choose only one of ${comparisonFlags.join(', ')}`);
   const filter = selected[0] && comparisonFilters[selected[0]];
   process.stdout.write(compareAudits(requireString('--earlier'), requireString('--current'),
     ps.flatMap(platformAudit), format, filter, '--platforms' in flags ? selectPlatforms().map(p => p.name) : undefined, area));
   return 0;
 }
 if (command === 'extract') {
   const names = selectPlatforms().map(p => p.name);
   const rows = readAuditFile(requireString('--current'), 'current', ps.flatMap(platformAudit));
   const selected = selectAuditRows(rows, names);
   writeAuditFile(requireString('--out'), auditCsv(selected));
   console.log(`Wrote ${selected.length} checks for ${names.join(', ')}.`);
   return 0;
 }
 if (command === 'merge') {
   if ('--sent' in flags && '--base' in flags) throw new Error('Choose either --base or --sent');
   const names = () => selectPlatforms().map(p => p.name);
   const source = '--sent' in flags
     ? {sent: requireString('--sent'), platforms: names()}
     : {full: requireString('--base'), platforms: '--platforms' in flags ? names() : undefined};
   const report = mergeAudits(source, requireString('--current'), requireString('--teammate'), ps.flatMap(platformAudit), area);
   const scope = area ? [`Area: ${area} · Edits outside this area: ${report.deferred}`] : [];
   const output = '--out' in flags ? requireString('--out') : undefined;
   if (report.conflicts.length) {
     console.log(['Conflicting edits. No CSV written.', ...scope, ...report.conflicts].join('\n'));
     return 1;
   }
   if (output) writeAuditFile(output, report.csv);
   console.log([output ? 'Wrote merged CSV.' : 'Preview only. Use --out to save a new CSV.',
     ...scope, `Changes to your copy: ${report.changes.length}`, ...report.changes].join('\n'));
   return 0;
 }
 if (command === 'audit') {
   const format = flags['--format'] ?? 'md';
   if (format !== 'md' && format !== 'json' && format !== 'csv') throw new Error('audit format must be md, json, or csv');
   process.stdout.write(audit(format, Object.hasOwn(flags, '--platforms') ? selectPlatforms() : undefined));
   return 0;
 }
 const selected = selectPlatforms();
 const client=requireString('--client'),agency=requireString('--agency');if(command==='message'){process.stdout.write(clientMessage(selected,client,agency));return 0;}const format=requireString('--format'),output=requireString('--out');if(!['md','html'].includes(format))throw new Error('generate format must be md or html');const rendered=guide(selected,client,agency);fs.writeFileSync(output,format==='html'?html(rendered):rendered,{encoding:'utf8',flag:'wx',mode:0o600});console.log(`Wrote ${output}`);return 0;
}
main(process.argv.slice(2)).then(code=>{process.exitCode=code;}).catch((e:unknown)=>{console.error(`ownfirst: ${e instanceof Error?e.message:'unknown error'}`);process.exitCode=2;});
