import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {audit,checkLinks,guide,html,loadPlatforms} from '../dist/core.js';
import {statusReport} from '../dist/status.js';
import {compareAuditRows, comparisonCsv} from '../dist/compare.js';
const run=(...args)=>spawnSync(process.execPath,['dist/cli.js',...args],{encoding:'utf8'});
test('all platform files validate and carry provenance',()=>{const p=loadPlatforms();assert.equal(p.length,9);for(const item of p){assert.ok(item.sources.length);assert.ok(item.role&&item.avoid&&item.client_owns);for(const s of item.sources){assert.ok(s.url.startsWith('https://'));if(s.verification_status==='verified')assert.match(s.last_verified,/^\d{4}-\d{2}-\d{2}$/);}}});
test('list, validate, errors, and unknown flags',()=>{assert.equal(run('validate').status,0);const list=run('list');assert.equal(list.status,0);assert.match(list.stdout,/ga4/);assert.equal(run('xyz').status,2);assert.equal(run('list','--invalid','x').status,2);assert.equal(run('audit','--format','html').status,2);});
test('audit emits ownership, recovery and revocation in all formats',()=>{const m=audit('md');assert.match(m,/Billing/);assert.match(m,/recovery/);assert.match(m,/revoke/);const j=JSON.parse(audit('json'));assert.equal(j.items.length,6);assert.match(audit('csv'),/^area,check\n/);});
test('generates markdown and HTML with escaped user input; never overwrites',t=>{const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ownfirst-test-'));t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));const output=path.join(tmp,'guide.html');let result=run('generate','--platforms','ga4,gtm','--client','<script>alert(1)</script>','--agency','Northwind','--format','html','--out',output);assert.equal(result.status,0,result.stderr);const text=fs.readFileSync(output,'utf8');assert.ok(!text.includes('<script>'));assert.match(text,/&lt;script&gt;/);assert.match(text,/Google Analytics 4/);assert.match(text,/Tag Manager/);assert.match(text,/Day-one ownership audit/);result=run('generate','--platforms','ga4','--client','A','--agency','B','--format','md','--out',output);assert.equal(result.status,2);assert.equal(fs.readFileSync(output,'utf8'),text);});
test('rejects bad platform selection and missing flags',()=>{assert.equal(run('generate','--platforms','bogus','--client','A','--agency','B','--format','md','--out','x').status,2);assert.equal(run('generate','--platforms','ga4').status,2);assert.equal(run('generate','--platforms','ga4,ga4','--client','A','--agency','B','--format','md','--out','x').status,2);});
test('guide contains source links, review status, and no unfilled user placeholders',()=>{const doc=guide(loadPlatforms().filter(p=>p.id==='ga4'),'Acme Bakery','Northwind Studio');assert.match(doc,/https:\/\/support.google.com/);assert.match(doc,/verified; 2026-12-09/);assert.ok(!doc.includes('<CLIENT>'));assert.match(html(doc),/<!doctype html>/);});
test('link check uses opt-in mocked requests and rejects untrusted hosts',async()=>{let calls=0;const fake=async()=>{calls++;return new Response(null,{status:200});};const ps=loadPlatforms().slice(0,1);const ok=await checkLinks(ps,fake);assert.equal(calls,1);assert.equal(ok[0].ok,true);ps[0].sources[0].url='https://example.invalid/private';const bad=await checkLinks(ps,fake);assert.equal(calls,1);assert.equal(bad[0].detail,'host not allowed');});

test('unverified platforms carry visible caveats in Markdown and HTML',()=>{const ps=loadPlatforms().filter(p=>['hosting','meta'].includes(p.id));const md=guide(ps,'Acme Bakery','Northwind Studio');assert.equal((md.match(/UNVERIFIED GUIDANCE/g)||[]).length,2);const output=html(md);assert.equal((output.match(/UNVERIFIED GUIDANCE/g)||[]).length,2);assert.match(md,/vercel.com\/docs/);assert.match(md,/developers.cloudflare.com/);});
test('Google Ads warns about billing and starts with read-only for reporting',()=>{const p=loadPlatforms().find(p=>p.id==='google-ads');assert.match(p.role,/Read-only/);assert.match(p.role,/billing/);});

test('message generates reviewable text without requiring network',()=>{const res=run('message','--platforms','google-ads,hosting','--client','Acme Bakery','--agency','Northwind Studio');assert.equal(res.status,0,res.stderr);assert.match(res.stdout,/Hi Acme Bakery/);assert.match(res.stdout,/Read-only/);assert.match(res.stdout,/unverified/);assert.doesNotMatch(res.stdout,/undefined|null/);});

test('offline UI executes locally, generates selected guide and message, and resets stale output',async t=>{
 const {JSDOM, VirtualConsole} = await import('jsdom');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ownfirst-ui-'));t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));const out=path.join(tmp,'ui.html');
 let result=run('ui','--out',out);assert.equal(result.status,0,result.stderr);const text=fs.readFileSync(out,'utf8');assert.match(text,/connect-src 'none'/);assert.ok(!/\b(?:src|href)="https?:/i.test(text));
 assert.equal(run('ui','--out',out).status,2);
 const errors=[];const virtualConsole=new VirtualConsole();virtualConsole.on('jsdomError',e=>errors.push(e));
 const dom=new JSDOM(text,{runScripts:'dangerously',virtualConsole,url:'https://example.invalid'});t.after(()=>dom.window.close());const doc=dom.window.document;
 assert.equal(doc.querySelectorAll('input[name=platform]').length,9);const form=doc.querySelector('#builder');form.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));assert.match(doc.querySelector('#form-status').textContent,/both names/);assert.equal(doc.querySelector('#output').hidden,true);
 doc.querySelector('#client').value='<img src=x onerror=alert(1)>';doc.querySelector('#agency').value='Northwind Studio';doc.querySelector('input[value=hosting]').checked=true;form.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));
 assert.equal(doc.querySelector('#output').hidden,false);assert.match(doc.querySelector('#guide').value,/UNVERIFIED GUIDANCE/);assert.match(doc.querySelector('#message').value,/unverified/);assert.equal(doc.querySelectorAll('img').length,0);
 let copied='';Object.defineProperty(dom.window.navigator,'clipboard',{value:{writeText:async value=>{copied=value;}}});doc.querySelector('#copy-message').click();await new Promise(resolve=>setImmediate(resolve));assert.match(copied,/Northwind Studio/);assert.match(doc.querySelector('#action-status').textContent,/Copied/);
 const downloaded=[];dom.window.URL.createObjectURL=()=> 'blob:example';dom.window.URL.revokeObjectURL=()=>{};dom.window.HTMLAnchorElement.prototype.click=function(){downloaded.push(this.download);};doc.querySelector('#download-md').click();doc.querySelector('#download-html').click();assert.deepEqual(downloaded,['ownfirst-guide.md','ownfirst-guide.html']);
 form.dispatchEvent(new dom.window.Event('input',{bubbles:true}));assert.equal(doc.querySelector('#output').hidden,true);assert.deepEqual(errors,[]);
});

test('UI data is escaped against script breakout',async()=>{const {buildUi}=await import('../dist/ui.js');const p=loadPlatforms().slice(0,1);p[0].name='</script><script>alert(1)</script>';const page=buildUi(p);assert.ok(!page.includes('</script><script>alert(1)'));assert.match(page,/\\u003c\/script>/);});

test('scoped audit keeps platform order, guidance and ownership context in all formats', () => {
  const args = ['audit', '--platforms', 'hosting,ga4'];
  const md = run(...args);
  assert.equal(md.status, 0, md.stderr);
  assert.match(md.stdout, /## Hosting[\s\S]*UNVERIFIED GUIDANCE[\s\S]*## Google Analytics 4/);
  assert.equal(md.stdout.match(/- \[ \]/g).length, 12);
  const json = run(...args, '--format', 'json');
  assert.equal(json.status, 0, json.stderr);
  const {items} = JSON.parse(json.stdout);
  assert.equal(items.length, 12);
  assert.ok(items.every(row => row.status === 'Pending'));
  assert.ok(items.slice(0, 6).every(row => row.platform === 'Hosting' && row.unverified));
  assert.ok(items.slice(6).every(row => row.platform === 'Google Analytics 4' && !row.unverified));
  assert.match(items[0].check, /service inventory/);
  assert.match(items[6].check, /business account/);
  const csv = run(...args, '--format', 'csv');
  assert.equal(csv.status, 0, csv.stderr);
  assert.match(csv.stdout, /^platform,area,check,status,warning\r\n"Hosting","Ownership"/);
  assert.equal(csv.stdout.match(/"Unverified guidance"/g).length, 6);
  assert.equal(csv.stdout.match(/"Pending"/g).length, 12);
  for (const ids of ['unknown', 'ga4,ga4', 'ga4,']) {
    const bad = run('audit', '--platforms', ids);
    assert.equal(bad.status, 2);
    assert.equal(bad.stdout, '');
  }
});

test('scoped CSV quotes commas and quotes and protects formula-like platform names', () => {
  const platform = {...loadPlatforms()[0], name: '  =Test, "Demo"'};
  assert.ok(audit('csv', [platform]).split('\r\n')[1].startsWith(`"'  =Test, ""Demo""","Ownership",`));
});

function comparisonFiles(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ownfirst-compare-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const earlier = path.join(dir, 'sample-before.csv');
  const current = path.join(dir, 'sample-after.csv');
  const compare = (...args) => run('compare', '--earlier', earlier, '--current', current, ...args);
  return {earlier, current, compare};
}

function mergeFiles(t) {
  const {earlier: base, current} = comparisonFiles(t);
  const teammate = path.join(path.dirname(base), 'sample-teammate.csv');
  const output = path.join(path.dirname(base), 'sample-merged.csv');
  const merge = (...args) => run('merge', '--base', base, '--current', current, '--teammate', teammate, ...args);
  const blank = audit('csv', loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id)));
  const marked = (...marks) => {
    let index = 0;
    return blank.replace(/"Pending"/g, () => `"${marks[index++] ?? 'Pending'}"`);
  };
  return {base, current, teammate, output, merge, marked};
}

test('extract shares only assigned checks and merge brings edits back into the full audit', async t => {
  const {base, current, teammate, output, merge, marked} = mergeFiles(t);
  const original = marked('Follow up', 'Reviewed', 'N/A', 'Reviewed', 'Reviewed', 'Pending', 'Reviewed', 'N/A');
  const [header, ...rows] = original.trimEnd().split('\r\n');
  const sorted = '\uFEFF' + [header, ...rows.reverse()].join('\n');
  fs.writeFileSync(base, sorted);
  const result = run('extract', '--current', base, '--platforms', 'hosting', '--out', teammate);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /6 checks for Hosting/);
  assert.doesNotMatch(result.stdout, /Analytics|sample-/);
  const subset = fs.readFileSync(teammate, 'utf8');
  const hosting = audit('csv', loadPlatforms().filter(p => p.id === 'hosting'));
  assert.equal(subset, hosting.replace('"Pending"', '"Reviewed"').replace('"Pending"', '"N/A"'));
  assert.equal(run('status', '--current', teammate).status, 0);
  assert.equal(fs.readFileSync(base, 'utf8'), sorted);

  const mine = marked('N/A', 'Reviewed', 'N/A', 'Reviewed', 'Reviewed', 'Pending', 'Reviewed', 'N/A', 'Follow up');
  fs.writeFileSync(current, mine);
  const {window, get, resume} = await setupFixture(t, loadPlatforms());
  window.confirm = () => true;
  await resume(subset);
  const ownership = get('#audit-platforms select');
  assert.equal(ownership.value, 'Reviewed');
  ownership.value = 'Pending';
  ownership.dispatchEvent(new window.Event('change', {bubbles: true}));
  fs.writeFileSync(teammate, await downloadAudit(window, get));
  assert.equal(merge().status, 2);
  const preview = merge('--platforms', 'hosting');
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /Hosting \(Unverified guidance\) — Ownership: Reviewed → Pending/);
  assert.doesNotMatch(preview.stdout, /Analytics|sample-/);
  assert.equal(fs.existsSync(output), false);
  const save = merge('--platforms', 'hosting', '--out', output);
  assert.equal(save.status, 0, save.stderr);
  assert.equal(fs.readFileSync(output, 'utf8'),
    marked('N/A', 'Reviewed', 'N/A', 'Reviewed', 'Reviewed', 'Pending', 'Pending', 'N/A', 'Follow up'));
  assert.equal(fs.readFileSync(current, 'utf8'), mine);
});

test('assigned platforms can be reordered and conflicting edits still block the entire merge', t => {
  const {base, current, teammate, output, merge} = mergeFiles(t);
  const platforms = loadPlatforms().filter(p => ['ga4', 'gtm', 'hosting'].includes(p.id));
  const full = audit('csv', platforms);
  fs.writeFileSync(base, full);
  fs.writeFileSync(current, full.replace('"Pending"', '"Reviewed"'));
  const result = run('extract', '--current', base, '--platforms', 'hosting,ga4', '--out', teammate);
  assert.equal(result.status, 0, result.stderr);
  const subset = fs.readFileSync(teammate, 'utf8');
  assert.equal(subset, audit('csv', platforms.filter(p => p.id !== 'gtm').reverse()));
  fs.writeFileSync(teammate, subset.replace('"Pending"', '"N/A"').replaceAll('"Pending"', '"Follow up"'));
  const save = () => merge('--platforms', 'ga4,hosting', '--out', output);
  const conflict = save();
  assert.equal(conflict.status, 1);
  assert.match(conflict.stdout, /Google Analytics 4 — Ownership: base Pending, current Reviewed, teammate Follow up/);
  assert.equal(fs.existsSync(output), false);
  fs.writeFileSync(current, full);
  assert.equal(save().status, 0);
  const expected = full.split('\r\n').map(line => {
    if (line.startsWith('"Google Tag Manager"')) return line;
    if (line.startsWith('"Hosting","Ownership"')) return line.replace('"Pending"', '"N/A"');
    return line.replace('"Pending"', '"Follow up"');
  }).join('\r\n');
  assert.equal(fs.readFileSync(output, 'utf8'), expected);
});

test('extract and scoped merge reject incomplete or unexpected input without writing', t => {
  const {base, current, teammate, output, merge, marked} = mergeFiles(t);
  const extract = ids => run('extract', '--current', base, '--platforms', ids, '--out', output);
  const save = ids => merge('--platforms', ids, '--out', output);
  const rejects = result => {
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /sample-|DemoCell/);
    assert.equal(fs.existsSync(output), false);
  };
  const hosting = audit('csv', loadPlatforms().filter(p => p.id === 'hosting'));
  fs.writeFileSync(base, marked('DemoCell'));
  rejects(extract('hosting'));
  fs.writeFileSync(base, marked());
  fs.writeFileSync(current, marked());
  fs.writeFileSync(teammate, hosting);
  for (const ids of ['ga4,gtm', 'hosting,hosting', 'unknown', 'ga4,']) {
    rejects(extract(ids));
    rejects(save(ids));
  }
  rejects(run('extract', '--current', base, '--out', output));
  rejects(run('extract', '--current', base, '--platforms', 'hosting', '--out', base));
  assert.equal(fs.readFileSync(base, 'utf8'), marked());
  rejects(save('ga4'));
  rejects(save('hosting,ga4'));
  for (const bad of [marked(), hosting.replace('Unverified guidance', ''), hosting.split('\r\n').slice(0, -2).join('\n')]) {
    fs.writeFileSync(teammate, bad);
    rejects(save('hosting'));
  }
  fs.writeFileSync(teammate, hosting);
  fs.writeFileSync(current, hosting);
  rejects(save('hosting'));
});

test('merge --sent compares two assignment files and preserves the rest of the current audit', t => {
  const {base: sent, current, teammate, output, marked} = mergeFiles(t);
  const hosting = audit('csv', loadPlatforms().filter(p => p.id === 'hosting'));
  const original = hosting.replace('Pending', 'Reviewed');
  const [header, ...rows] = original.trimEnd().split('\r\n');
  fs.writeFileSync(sent, [header, ...rows.reverse()].join('\n'));
  fs.writeFileSync(teammate, hosting.replace(/("Billing".*?)"Pending"/, '$1"Follow up"'));
  const mine = mark => marked('N/A', 'Reviewed', 'Pending', 'Pending', 'Pending', 'Pending', mark, 'Pending', 'Reviewed');
  const merge = (...args) => run('merge', '--sent', sent, '--current', current, '--teammate', teammate,
    '--platforms', 'hosting', ...args);
  fs.writeFileSync(current, mine('N/A'));
  const conflict = merge('--out', output);
  assert.equal(conflict.status, 1, conflict.stderr);
  assert.match(conflict.stdout, /Ownership: base Reviewed, current N\/A, teammate Pending/);
  assert.equal(fs.existsSync(output), false);
  fs.writeFileSync(current, mine('Reviewed'));
  const preview = merge();
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /Changes to your copy: 2/);
  assert.match(preview.stdout, /Hosting \(Unverified guidance\) — Ownership: Reviewed → Pending/);
  assert.doesNotMatch(preview.stdout, /Analytics|sample-/);
  assert.equal(fs.existsSync(output), false);
  const saved = merge('--out', output);
  assert.equal(saved.status, 0, saved.stderr);
  assert.equal(fs.readFileSync(output, 'utf8'), mine('Pending').replace(/("Hosting","Billing".*?)"Pending"/, '$1"Follow up"'));
  assert.equal(fs.readFileSync(current, 'utf8'), mine('Reviewed'));
});

test('merge --sent requires an explicit, exact assignment and validates unassigned rows too', t => {
  const {base: sent, current, teammate, output, marked} = mergeFiles(t);
  const hosting = audit('csv', loadPlatforms().filter(p => p.id === 'hosting'));
  const save = (...args) => {
    const result = run('merge', '--sent', sent, '--current', current, '--teammate', teammate, '--out', output, ...args);
    assert.equal(result.status, 2, result.stdout);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /sample-|DemoCell/);
    assert.equal(fs.existsSync(output), false);
  };
  fs.writeFileSync(current, marked());
  fs.writeFileSync(teammate, hosting);
  fs.writeFileSync(sent, hosting);
  save();
  save('--platforms', 'hosting', '--base', current);
  save('--platforms', 'hosting,ga4');
  for (const invalid of [marked(), hosting.replace('Unverified guidance', ''), hosting.trimEnd().split('\r\n').slice(0, -1).join('\n')]) {
    fs.writeFileSync(sent, invalid);
    save('--platforms', 'hosting');
  }
  fs.writeFileSync(sent, hosting);
  fs.writeFileSync(current, marked('DemoCell'));
  save('--platforms', 'hosting');
  fs.writeFileSync(current, marked());
  fs.writeFileSync(teammate, marked());
  save('--platforms', 'hosting');
});

test('merge previews only incoming changes and writes a restorable CSV in template order', t => {
  const {base, current, teammate, output, merge, marked} = mergeFiles(t);
  const original = marked('Reviewed', 'Follow up', 'Pending', 'N/A', 'Reviewed', 'Pending', 'Reviewed');
  const mine = marked('Reviewed', 'N/A', 'Reviewed', 'N/A', 'Reviewed', 'Pending', 'Reviewed');
  const theirs = marked('Follow up', 'Follow up', 'Reviewed', 'N/A', 'Reviewed', 'Pending', 'Pending');
  const [header, ...rows] = theirs.trimEnd().split('\r\n');
  const sorted = '\uFEFF' + [header, ...rows.reverse()].join('\n');
  fs.writeFileSync(base, original);
  fs.writeFileSync(current, mine);
  fs.writeFileSync(teammate, sorted);
  const preview = merge();
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /Preview only/);
  assert.match(preview.stdout, /Changes to your copy: 2/);
  assert.match(preview.stdout, /Google Analytics 4 — Ownership: Reviewed → Follow up/);
  assert.match(preview.stdout, /Hosting \(Unverified guidance\) — Ownership: Reviewed → Pending/);
  assert.doesNotMatch(preview.stdout, /Billing|Access|sample-/);
  assert.equal(fs.existsSync(output), false);
  const saved = merge('--out', output);
  assert.equal(saved.status, 0, saved.stderr);
  assert.equal(fs.readFileSync(output, 'utf8'), marked('Follow up', 'N/A', 'Reviewed', 'N/A', 'Reviewed'));
  assert.equal(run('status', '--current', output).status, 0);
  assert.equal(fs.readFileSync(base, 'utf8'), original);
  assert.equal(fs.readFileSync(current, 'utf8'), mine);
  assert.equal(fs.readFileSync(teammate, 'utf8'), sorted);
});

test('merge --area keeps other marks, counts excluded edits and still validates every row', t => {
  const {base, current, teammate, output, merge, marked} = mergeFiles(t);
  fs.writeFileSync(base, marked('Pending', 'Reviewed'));
  fs.writeFileSync(current, marked('Reviewed', 'Reviewed', 'Pending', 'N/A', 'Reviewed'));
  const theirs = marked('Follow up', 'Pending', 'Reviewed', 'N/A');
  fs.writeFileSync(teammate, theirs.replace('Follow up', 'Invalid'));
  assert.equal(merge('--area', 'billing', '--out', output).status, 2);
  fs.writeFileSync(teammate, theirs);
  assert.equal(merge('--area', 'unknown', '--out', output).status, 2);
  const conflict = merge('--area', 'ownership', '--out', output);
  assert.equal(conflict.status, 1);
  assert.match(conflict.stdout, /Area: Ownership .*Edits outside this area: 2/);
  assert.doesNotMatch(conflict.stdout, /Billing|Access/);
  const preview = merge('--area', ' Billing ');
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /Area: Billing .*Edits outside this area: 2/);
  assert.match(preview.stdout, /Billing: Reviewed → Pending/);
  assert.doesNotMatch(preview.stdout, /Ownership|Access/);
  assert.equal(fs.existsSync(output), false);
  assert.equal(merge('--area', 'billing', '--out', output).status, 0);
  assert.equal(fs.readFileSync(output, 'utf8'), marked('Reviewed', 'Pending', 'Pending', 'N/A', 'Reviewed'));
});

test('merge --sent limits incoming edits to the assigned platform and chosen area together', t => {
  const {base, current, teammate, output, marked} = mergeFiles(t);
  const hosting = audit('csv', loadPlatforms().filter(p => p.id === 'hosting'));
  fs.writeFileSync(base, hosting);
  fs.writeFileSync(current, marked('N/A', 'Reviewed', 'Pending', 'Pending', 'Pending', 'Pending', 'Reviewed'));
  fs.writeFileSync(teammate, hosting.replace('Pending', 'N/A').replace('Pending', 'Follow up'));
  const result = run('merge', '--sent', base, '--current', current, '--teammate', teammate,
    '--platforms', 'hosting', '--area', 'billing', '--out', output);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Hosting \(Unverified guidance\) — Billing: Pending → Follow up/);
  assert.doesNotMatch(result.stdout, /Ownership|Analytics/);
  assert.equal(fs.readFileSync(output, 'utf8'),
    marked('N/A', 'Reviewed', 'Pending', 'Pending', 'Pending', 'Pending', 'Reviewed', 'Follow up'));
});

test('merge reports every disagreement and withholds even uncontested edits until resolved', t => {
  const {base, current, teammate, output, merge, marked} = mergeFiles(t);
  fs.writeFileSync(base, marked('Follow up', 'Reviewed'));
  fs.writeFileSync(current, marked('Reviewed', 'Reviewed', 'N/A'));
  fs.writeFileSync(teammate, marked('Pending', 'Follow up', 'Follow up'));
  const result = merge('--out', output);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stdout, /Ownership: base Follow up, current Reviewed, teammate Pending/);
  assert.match(result.stdout, /Access: base Pending, current N\/A, teammate Follow up/);
  assert.doesNotMatch(result.stdout, /Billing|sample-|Client controls/);
  assert.equal(fs.existsSync(output), false);
  fs.writeFileSync(current, marked('Pending', 'Reviewed', 'Follow up'));
  assert.equal(merge('--out', output).status, 0);
  assert.equal(fs.readFileSync(output, 'utf8'), marked('Pending', 'Follow up', 'Follow up'));
});

test('merge rejects invalid copies, different platform sets and overwrites without disclosing file details', t => {
  const {base, current, teammate, output, merge, marked} = mergeFiles(t);
  const rejects = result => {
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /sample-|DemoCell/);
    assert.equal(fs.existsSync(output), false);
  };
  const save = () => merge('--out', output);
  const ga4 = audit('csv', loadPlatforms().filter(p => p.id === 'ga4'));
  fs.writeFileSync(base, marked());
  fs.writeFileSync(current, marked());
  rejects(save());
  for (const bad of [ga4, marked().replace('Unverified guidance', ''), marked('DemoCell')]) {
    fs.writeFileSync(teammate, bad);
    rejects(save());
  }
  fs.writeFileSync(teammate, marked('Reviewed'));
  fs.writeFileSync(current, ga4);
  rejects(save());
  fs.writeFileSync(current, marked());
  fs.writeFileSync(base, ga4);
  rejects(save());
  fs.writeFileSync(base, marked());
  rejects(merge('--out', current));
  assert.equal(fs.readFileSync(current, 'utf8'), marked());
  rejects(merge('--format', 'json'));
  rejects(run('merge', '--current', current, '--teammate', teammate));
});

test('CLI status lists open areas by platform and counts all marks after spreadsheet sorting', t => {
  const {current} = comparisonFiles(t);
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const [header, ...rows] = audit('csv', platforms).trimEnd().split('\r\n');
  const marks = ['Reviewed', 'Follow up', 'Pending', 'Reviewed', 'N/A', 'Follow up',
    'Pending', 'N/A', 'Reviewed', 'Follow up', 'Reviewed', 'Reviewed'];
  const marked = rows.map((row, i) => row.replace('"Pending"', marks[i]));
  const csv = '\uFEFF' + [header, ...marked.reverse()].join('\n');
  fs.writeFileSync(current, csv);
  const status = (...args) => run('status', '--current', current, ...args);
  const md = status();
  assert.equal(md.status, 0, md.stderr);
  assert.match(md.stdout, /5 of 12 checks open/);
  assert.match(md.stdout, /## Google Analytics 4\n\n- Follow up: Billing, Evidence\n- Pending: Access\n- Reviewed: 2 · N\/A: 1/);
  assert.match(md.stdout, /## Hosting \(Unverified guidance\)\n\n- Follow up: Security\n- Pending: Ownership/);
  assert.doesNotMatch(md.stdout, /sample-|\.csv|Client controls/);
  const json = status('--fail-on-open', '--format', 'json');
  assert.equal(json.status, 1, json.stderr);
  assert.deepEqual(JSON.parse(json.stdout), {
    version: 1, open: 5,
    totals: {followUp: 3, pending: 2, reviewed: 5, notApplicable: 2},
    platforms: [
      {platform: 'Google Analytics 4', unverified: false, followUp: ['Billing', 'Evidence'],
        pending: ['Access'], reviewed: 2, notApplicable: 1},
      {platform: 'Hosting', unverified: true, followUp: ['Security'],
        pending: ['Ownership'], reviewed: 3, notApplicable: 1}
    ]
  });
  assert.equal(fs.readFileSync(current, 'utf8'), csv);
});

test('status can flag either open mark and keeps N/A distinct from Reviewed', t => {
  const {current} = comparisonFiles(t);
  const blank = audit('csv', loadPlatforms().filter(p => p.id === 'hosting'));
  for (const mark of ['Pending', 'Follow up', 'Reviewed', 'N/A']) {
    fs.writeFileSync(current, blank.replaceAll('Pending', 'N/A').replace('"N/A"', `"${mark}"`));
    const result = run('status', '--current', current, '--fail-on-open');
    const open = ['Pending', 'Follow up'].includes(mark) ? 1 : 0;
    assert.equal(result.status, open, result.stderr);
    assert.ok(result.stdout.includes(`${open} of 6 checks open.`));
    assert.match(result.stdout, /Hosting \(Unverified guidance\)/);
    if (!open) assert.doesNotMatch(result.stdout, /^- (Pending|Follow up):/m);
    if (mark === 'N/A') assert.match(result.stdout, /Reviewed: 0 · N\/A: 6/);
  }
});

test('status distinguishes input errors from open checks without partial output or file details', t => {
  const {current} = comparisonFiles(t);
  const status = (...args) => run('status', '--current', current, '--fail-on-open', ...args);
  const rejects = result => {
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /sample-|DemoCell/);
  };
  rejects(status());
  const csv = audit('csv', loadPlatforms().filter(p => p.id === 'hosting'));
  for (const bad of [csv.replace('Pending', 'DemoCell'), csv.replace('Unverified guidance', ''),
    csv.trimEnd().split('\r\n').slice(0, -1).join('\n'), 'x'.repeat(128 * 1024 + 1)]) {
    fs.writeFileSync(current, bad);
    rejects(status('--format', 'json'));
    rejects(status('--format', 'csv'));
  }
  fs.writeFileSync(current, csv);
  rejects(status('--format', 'xml'));
  rejects(status('--fail-on-open'));
  rejects(run('status'));
  rejects(run('audit', '--fail-on-open'));
});

test('CLI comparison separates platform changes from shared checks and matches sorted rows', t => {
  const {earlier, current, compare} = comparisonFiles(t);
  const platforms = loadPlatforms();
  const csv = (...ids) => audit('csv', ids.map(id => platforms.find(p => p.id === id)));
  const before = csv('hosting', 'ga4', 'gtm').replace('"Pending"', '"Follow up"');
  const [header, ...rows] = csv('ga4', 'meta', 'hosting').trimEnd().split('\r\n');
  rows[1] = rows[1].replace('"Pending"', 'N/A');
  rows[6] = rows[6].replace('"Pending"', '"Follow up"');
  rows[12] = rows[12].replace('"Pending"', '"Reviewed"');
  const after = '\uFEFF' + [header, ...rows.reverse()].join('\n');
  fs.writeFileSync(earlier, before);
  fs.writeFileSync(current, after);

  const md = compare();
  assert.equal(md.status, 0, md.stderr);
  assert.match(md.stdout, /2 of 12 shared checks changed/);
  assert.match(md.stdout, /Added to the audit\n\n- Meta Business Portfolio \(Unverified guidance\)/);
  assert.match(md.stdout, /Removed from the audit\n\n- Google Tag Manager/);
  assert.match(md.stdout, /Hosting \(Unverified guidance\) — Ownership: Follow up → Reviewed/);
  assert.doesNotMatch(md.stdout, /sample-|\.csv|Evidence/);
  const json = compare('--format', 'json');
  assert.equal(json.status, 0, json.stderr);
  assert.deepEqual(JSON.parse(json.stdout), {
    version: 1, comparedChecks: 12,
    added: [{platform: 'Meta Business Portfolio', unverified: true}],
    removed: [{platform: 'Google Tag Manager', unverified: false}],
    changes: [
      {platform: 'Google Analytics 4', area: 'Billing', from: 'Pending', to: 'N/A', unverified: false},
      {platform: 'Hosting', area: 'Ownership', from: 'Follow up', to: 'Reviewed', unverified: true}
    ]
  });
  assert.equal(fs.readFileSync(earlier, 'utf8'), before);
  assert.equal(fs.readFileSync(current, 'utf8'), after);
});

test('compare --platforms limits comparison reports and allows platforms from either review', t => {
  const {earlier, current, compare} = comparisonFiles(t);
  const platforms = loadPlatforms();
  const csv = ids => audit('csv', platforms.filter(p => ids.includes(p.id)));
  const before = csv(['ga4', 'hosting', 'gtm']).split('\r\n')
    .map(row => row.includes('"Ownership"') ? row.replace('Pending', 'Reviewed') : row).join('\r\n');
  fs.writeFileSync(earlier, before);
  fs.writeFileSync(current, csv(['ga4', 'hosting', 'meta']));
  const selected = (...args) => compare('--platforms', 'hosting', ...args);
  for (const args of [[], ['--reopened'], ['--still-open']]) {
    const md = selected(...args);
    assert.equal(md.status, 0, md.stderr);
    assert.match(md.stdout, /Selected platforms only\.\n\n\d of 6 shared checks/);
    const json = selected(...args, '--format', 'json');
    const report = JSON.parse(json.stdout);
    assert.equal(report.selectedPlatformsOnly, true);
    assert.equal(report.comparedChecks, 6);
    assert.doesNotMatch(md.stdout + json.stdout, /Google|Meta|sample-/);
    if (args[0] === '--still-open') assert.equal(report.stillOpen.length, 5);
    else assert.match(md.stdout, /Hosting \(Unverified guidance\) — Ownership: Reviewed → Pending/);
  }
  const partial = compare('--platforms', 'gtm,meta', '--format', 'json');
  assert.deepEqual(JSON.parse(partial.stdout), {
    version: 1, selectedPlatformsOnly: true, comparedChecks: 0, changes: [],
    removed: [{platform: 'Google Tag Manager', unverified: false}],
    added: [{platform: 'Meta Business Portfolio', unverified: true}]
  });
  const all = compare('--platforms', 'hosting,ga4,meta,gtm');
  assert.doesNotMatch(all.stdout, /Selected platforms only/);
  assert.match(all.stdout, /Hosting[\s\S]*Google Analytics 4/);
});

test('compare validates the full files and rejects invalid selections before printing anything', t => {
  const {earlier, current, compare} = comparisonFiles(t);
  const csv = audit('csv', loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id)));
  fs.writeFileSync(earlier, csv);
  fs.writeFileSync(current, csv);
  function reject(ids) {
    const result = compare('--platforms', ids, '--format', 'json');
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /sample-|invalid-cell/);
  }
  for (const ids of ['hosting,gtm', 'unknown', 'hosting,hosting', 'hosting,']) reject(ids);
  for (const file of [earlier, current]) {
    fs.writeFileSync(file, csv.replace('Pending', 'invalid-cell'));
    reject('hosting');
    fs.writeFileSync(file, csv);
  }
});

function sortedHostingCsv(other, marks) {
  const [header, ...rows] = audit('csv', loadPlatforms().filter(p => [other, 'hosting'].includes(p.id))).trimEnd().split('\r\n');
  let index = 0;
  const marked = rows.map(row => row.startsWith('"Hosting"') ? row.replace('Pending', marks[index++]) : row);
  return [header, ...marked.reverse()].join('\n');
}

test('comparison task sheets carry current open tasks back into a full audit', t => {
  const {earlier, current, compare} = comparisonFiles(t);
  const before = sortedHostingCsv('ga4', ['Follow up', 'N/A', 'Pending', 'Reviewed', 'Reviewed', 'Pending']);
  const after = sortedHostingCsv('gtm', ['Reviewed', 'Pending', 'Follow up', 'Reviewed', 'Reviewed', 'Pending']);
  fs.writeFileSync(earlier, before);
  fs.writeFileSync(current, after);
  const sheet = (...args) => compare('--format', 'task-csv', ...args);
  const header = '"Task","Platform","Area","Status","Warning","Done"\r\n';
  const reopened = sheet('--reopened');
  assert.equal(reopened.status, 0, reopened.stderr);
  assert.ok(reopened.stdout.startsWith(header));
  assert.equal(reopened.stdout.trimEnd().split('\r\n').length, 2);
  assert.match(reopened.stdout, /"Record who controls billing.*,"Hosting","Billing","Pending","Unverified guidance",""\r\n$/);
  assert.equal(sheet('--reopened', '--area', 'access').stdout, header);
  assert.equal(sheet('--still-open', '--platforms', 'gtm,ga4').stdout, header);
  const open = sheet('--still-open');
  assert.equal(open.status, 0, open.stderr);
  assert.equal(open.stdout.trimEnd().split('\r\n').length, 3);
  assert.match(open.stdout, /"Hosting","Access","Follow up","Unverified guidance",""/);
  assert.match(open.stdout, /"Hosting","Evidence","Pending","Unverified guidance",""/);
  const file = path.join(path.dirname(current), 'tasks.csv');
  const out = path.join(path.dirname(current), 'updated.csv');
  fs.writeFileSync(file, open.stdout.replace(',""\r\n', ',"x"\r\n'));
  const save = run('complete', '--current', current, '--from-csv', file, '--out', out);
  assert.equal(save.status, 0, save.stderr);
  const changes = run('compare', '--earlier', current, '--current', out, '--format', 'json');
  assert.deepEqual(JSON.parse(changes.stdout).changes, [
    {platform: 'Hosting', area: 'Access', from: 'Follow up', to: 'Reviewed', unverified: true}
  ]);
  for (const bad of [sheet(), sheet('--closed')]) {
    assert.equal(bad.status, 2);
    assert.equal(bad.stdout, '');
    assert.match(bad.stderr, /--still-open or --reopened/);
  }
  fs.writeFileSync(earlier, before.replace('Google Analytics 4', 'Invalid'));
  const invalid = sheet('--reopened', '--platforms', 'hosting');
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, '');
});

test('comparison CSV separates platform events, preserves both marks and validates excluded rows', t => {
  const {earlier, current, compare} = comparisonFiles(t);
  const before = sortedHostingCsv('ga4', ['Follow up', 'N/A', 'Pending', 'Reviewed', 'Reviewed', 'Pending']);
  const after = sortedHostingCsv('gtm', ['Reviewed', 'Pending', 'Follow up', 'Reviewed', 'Reviewed', 'Pending']);
  fs.writeFileSync(earlier, before);
  fs.writeFileSync(current, after);
  const csv = (...args) => compare('--format', 'csv', ...args);
  const header = '"Event","Platform","Area","Earlier","Current","Warning"\r\n';
  const billing = '"Hosting","Billing","N/A","Pending","Unverified guidance"\r\n';
  const report = csv('--area', 'billing');
  assert.equal(report.status, 0, report.stderr);
  assert.equal(report.stdout, header +
    '"Added to audit","Google Tag Manager","","","",""\r\n' +
    '"Removed from audit","Google Analytics 4","","","",""\r\n' +
    '"Changed",' + billing);
  assert.equal(csv('--reopened', '--platforms', 'hosting').stdout, header + '"Reopened",' + billing);
  assert.equal(csv('--closed').stdout, header +
    '"Closed","Hosting","Ownership","Follow up","Reviewed","Unverified guidance"\r\n');
  assert.equal(csv('--still-open').stdout, header +
    '"Open in both reviews","Hosting","Access","Pending","Follow up","Unverified guidance"\r\n' +
    '"Open in both reviews","Hosting","Evidence","Pending","Pending","Unverified guidance"\r\n');
  assert.equal(csv('--closed', '--area', 'billing').stdout, header);
  fs.writeFileSync(current, after.replace('Google Tag Manager', 'Invalid'));
  const invalid = csv('--platforms', 'hosting', '--area', 'billing');
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, '');
});

test('comparison CSV escapes quoted platform names and formula-like cells', () => {
  const result = compareAuditRows([], [{platform: '=Demo, "A"', unverified: true}]);
  assert.equal(comparisonCsv(result).split('\r\n')[1], `"Added to audit","'=Demo, ""A""","","","","Unverified guidance"`);
});

test('compare --area narrows all reports after validating both complete audits', t => {
  const {earlier, current, compare} = comparisonFiles(t);
  const before = sortedHostingCsv('ga4', ['Reviewed', 'N/A', 'Reviewed', 'Pending', 'Reviewed', 'Pending']);
  const after = sortedHostingCsv('gtm', ['Follow up', 'Pending', 'Pending', 'Pending', 'Pending', 'Pending']);
  fs.writeFileSync(earlier, before);
  fs.writeFileSync(current, after);
  const billing = (...args) => compare('--area', ' BILLING ', ...args);
  const md = billing();
  assert.equal(md.status, 0, md.stderr);
  assert.match(md.stdout, /Area: Billing\n\n1 of 1 shared check changed/);
  assert.match(md.stdout, /Google Tag Manager[\s\S]*Google Analytics 4[\s\S]*Billing: N\/A → Pending/);
  assert.doesNotMatch(md.stdout, /Ownership|Access|Offboarding/);
  const reopened = billing('--reopened', '--platforms', 'hosting', '--format', 'json');
  assert.deepEqual(JSON.parse(reopened.stdout), {
    version: 1, area: 'Billing', selectedPlatformsOnly: true, comparedChecks: 1,
    reopened: [{platform: 'Hosting', area: 'Billing', from: 'N/A', to: 'Pending', unverified: true}]
  });
  assert.deepEqual(JSON.parse(billing('--still-open', '--format', 'json').stdout).stillOpen, []);
  const open = compare('--area', 'evidence', '--still-open');
  assert.match(open.stdout, /1 of 1 shared check was open in both reviews/);
  assert.doesNotMatch(open.stdout, /Security/);
  const disjoint = billing('--platforms', 'ga4,gtm', '--format', 'json');
  const report = JSON.parse(disjoint.stdout);
  assert.equal(report.area, 'Billing');
  assert.equal(report.comparedChecks, 0);
  assert.equal(report.added.length, 1);
  assert.equal(report.removed.length, 1);
  function reject(result) {
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /sample-|invalid-cell/);
  }
  reject(compare('--area', 'unknown'));
  for (const [file, text] of [[earlier, before], [current, after]]) {
    fs.writeFileSync(file, text.replace('Pending', 'invalid-cell'));
    reject(billing('--format', 'json'));
    fs.writeFileSync(file, text);
  }
});

test('compare --still-open includes unchanged and switched open marks only on shared platforms', t => {
  const {earlier, current, compare} = comparisonFiles(t);
  const platforms = loadPlatforms();
  fs.writeFileSync(earlier, sortedHostingCsv('ga4', ['Pending', 'Follow up', 'Pending', 'Follow up', 'Reviewed', 'Pending']));
  fs.writeFileSync(current, sortedHostingCsv('gtm', ['Pending', 'Follow up', 'Follow up', 'Pending', 'Follow up', 'N/A']));
  const md = compare('--still-open');
  assert.equal(md.status, 0, md.stderr);
  assert.match(md.stdout, /4 of 6 shared checks were open in both reviews/);
  assert.match(md.stdout, /Hosting \(Unverified guidance\) — Billing: Follow up\n/);
  assert.match(md.stdout, /Access: Pending → Follow up/);
  assert.match(md.stdout, /Security: Follow up → Pending/);
  assert.doesNotMatch(md.stdout, /Google|sample-|\.csv|Offboarding|Evidence/);
  const json = compare('--still-open', '--format', 'json');
  assert.equal(json.status, 0, json.stderr);
  const hosting = {platform: 'Hosting', unverified: true};
  assert.deepEqual(JSON.parse(json.stdout), {
    version: 1, comparedChecks: 6, stillOpen: [
      {...hosting, area: 'Ownership', from: 'Pending', to: 'Pending'},
      {...hosting, area: 'Billing', from: 'Follow up', to: 'Follow up'},
      {...hosting, area: 'Access', from: 'Pending', to: 'Follow up'},
      {...hosting, area: 'Security', from: 'Follow up', to: 'Pending'}
    ]
  });
  fs.writeFileSync(current, audit('csv', platforms.filter(p => p.id === 'hosting')).replaceAll('Pending', 'Reviewed'));
  assert.match(compare('--still-open').stdout, /0 of 6 shared checks/);
  fs.writeFileSync(current, audit('csv', platforms.filter(p => p.id === 'gtm')));
  assert.match(compare('--still-open').stdout, /No platforms in common/);
});

test('CLI distinguishes unchanged audits from audits with no shared platforms', t => {
  const {earlier, current, compare} = comparisonFiles(t);
  const platforms = loadPlatforms();
  const first = audit('csv', platforms.slice(0, 1));
  fs.writeFileSync(earlier, first);
  fs.writeFileSync(current, first);
  assert.equal(compare().stdout, '# Audit changes\n\n0 of 6 shared checks changed.\n');
  fs.writeFileSync(current, audit('csv', platforms.slice(1, 2)));
  const report = compare();
  assert.equal(report.status, 0, report.stderr);
  assert.match(report.stdout, /No platforms in common\.[\s\S]*Added to the audit[\s\S]*Removed from the audit/);
  assert.doesNotMatch(report.stdout, /Changed checks/);
});

test('compare --reopened isolates all four transitions on shared platforms', t => {
  const {earlier, current, compare} = comparisonFiles(t);
  const platforms = loadPlatforms();
  const hosting = audit('csv', platforms.filter(p => p.id === 'hosting'));
  const before = ['Reviewed', 'Reviewed', 'N/A', 'N/A', 'Follow up', 'Reviewed'];
  const after = ['Pending', 'Follow up', 'Pending', 'Follow up', 'Pending', 'N/A'];
  fs.writeFileSync(earlier, sortedHostingCsv('ga4', before));
  fs.writeFileSync(current, sortedHostingCsv('gtm', after));
  const md = compare('--reopened');
  assert.equal(md.status, 0, md.stderr);
  assert.match(md.stdout, /4 of 6 shared checks reopened/);
  assert.match(md.stdout, /Hosting \(Unverified guidance\) — Billing: Reviewed → Follow up/);
  assert.doesNotMatch(md.stdout, /Google|sample-|\.csv|Offboarding|Evidence/);
  const json = compare('--reopened', '--format', 'json');
  assert.equal(json.status, 0, json.stderr);
  assert.deepEqual(JSON.parse(json.stdout), {
    version: 1, comparedChecks: 6,
    reopened: ['Ownership', 'Billing', 'Access', 'Security'].map((area, index) => ({
      platform: 'Hosting', area, from: before[index], to: after[index], unverified: true
    }))
  });
  const conflict = compare('--still-open', '--reopened');
  assert.equal(conflict.status, 2);
  assert.equal(conflict.stdout, '');
  fs.writeFileSync(current, hosting.replaceAll('Pending', 'Reviewed'));
  assert.match(compare('--reopened').stdout, /0 of 6 shared checks reopened/);
  fs.writeFileSync(current, audit('csv', platforms.filter(p => p.id === 'gtm')));
  assert.match(compare('--reopened').stdout, /No platforms in common/);
});

test('compare --closed counts Reviewed and N/A separately for previously open shared checks', t => {
  const {earlier, current, compare} = comparisonFiles(t);
  const before = ['Pending', 'Follow up', 'Pending', 'Follow up', 'Reviewed', 'Follow up'];
  const after = ['Reviewed', 'Reviewed', 'N/A', 'N/A', 'N/A', 'Pending'];
  fs.writeFileSync(earlier, sortedHostingCsv('ga4', before));
  fs.writeFileSync(current, sortedHostingCsv('gtm', after).replaceAll('"Pending",""', '"Reviewed",""'));
  const md = compare('--closed');
  assert.equal(md.status, 0, md.stderr);
  assert.match(md.stdout, /4 of 6 shared checks closed\.\n2 Reviewed · 2 N\/A/);
  assert.match(md.stdout, /Hosting \(Unverified guidance\) — Billing: Follow up → Reviewed/);
  assert.doesNotMatch(md.stdout, /Google|sample-|\.csv|Offboarding|Evidence/);
  const report = (...args) => JSON.parse(compare('--closed', '--format', 'json', ...args).stdout);
  const closed = ['Ownership', 'Billing', 'Access', 'Security'].map((area, index) => ({
    platform: 'Hosting', area, from: before[index], to: after[index], unverified: true
  }));
  assert.deepEqual(report(), {
    version: 1, comparedChecks: 6, totals: {reviewed: 2, notApplicable: 2}, closed
  });
  assert.deepEqual(report('--platforms', 'hosting', '--area', 'access'), {
    version: 1, area: 'Access', selectedPlatformsOnly: true, comparedChecks: 1,
    totals: {reviewed: 0, notApplicable: 1}, closed: [closed[2]]
  });
  assert.match(compare('--closed', '--area', 'offboarding').stdout, /0 of 1 shared check closed/);
  assert.match(compare('--closed', '--platforms', 'ga4,gtm').stdout, /No platforms in common/);
  for (const other of ['--still-open', '--reopened']) {
    const conflict = compare('--closed', other);
    assert.equal(conflict.status, 2);
    assert.equal(conflict.stdout, '');
  }
});

test('CLI rejects incomplete or invalid comparisons without printing filenames, cells or partial reports', t => {
  const {earlier, current, compare} = comparisonFiles(t);
  const valid = audit('csv', loadPlatforms().filter(p => p.id === 'hosting'));
  const lines = valid.trimEnd().split('\r\n');
  const rejects = result => {
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /sample-|DemoCell/);
  };
  fs.writeFileSync(earlier, valid);
  rejects(compare());
  for (const bad of [
    lines[0], audit('csv'), lines.slice(0, -1).join('\n'), valid + lines[1],
    valid.replace('Pending', 'DemoCell'), valid.replace('Unverified guidance', ''),
    valid.replaceAll('Hosting', 'DemoCell'), 'x'.repeat(128 * 1024 + 1)
  ]) {
    fs.writeFileSync(current, bad);
    rejects(compare('--format', 'json'));
  }
  fs.writeFileSync(current, valid);
  fs.writeFileSync(earlier, valid.replace('Identify', 'DemoCell'));
  rejects(compare());
  rejects(compare('--still-open', '--format', 'json'));
  rejects(compare('--reopened', '--format', 'json'));
  rejects(compare('--closed', '--format', 'json'));
  rejects(run('status', '--current', current, '--still-open'));
  rejects(compare('--format', 'csv'));
  rejects(run('compare', '--current', current));
});

test('offline audit tracks independent marks, exports current CSV and guards unsaved changes', async t => {
  const {JSDOM} = await import('jsdom');
  const {buildUi} = await import('../dist/ui.js');
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window} = new JSDOM(buildUi(platforms), {runScripts: 'dangerously'});
  t.after(() => window.close());
  const get = selector => window.document.querySelector(selector);
  const submit = () => get('#builder').requestSubmit();
  get('#client').value = 'Demo Bakery';
  get('#agency').value = 'Demo Studio';
  get('[value=ga4]').click();
  get('[value=hosting]').click();
  submit();
  const groups = window.document.querySelectorAll('#audit-platforms details');
  assert.equal(groups.length, 2);
  assert.match(groups[1].querySelector('summary').textContent, /Unverified guidance/);
  assert.match(get('#audit-counts').textContent, /Pending: 12/);

  let blob, filename;
  window.URL.createObjectURL = value => { blob = value; return 'blob:example'; };
  window.URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = function () { filename = this.download; };
  async function exportCsv() {
    get('#download-audit').click();
    assert.equal(filename, 'ownfirst-audit.csv');
    const reader = new window.FileReader();
    return new Promise((resolve, reject) => {
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });
  }
  assert.equal(await exportCsv(), audit('csv', platforms));
  function mark(group, index, status) {
    const select = groups[group].querySelectorAll('select')[index];
    select.value = status;
    select.dispatchEvent(new window.Event('change', {bubbles: true}));
  }
  mark(0, 0, 'Reviewed');
  mark(1, 0, 'Follow up');
  mark(1, 1, 'N/A');
  submit();
  assert.equal(get('#audit-counts').textContent, 'Pending: 9 · Reviewed: 1 · Follow up: 1 · N/A: 1');
  const csv = await exportCsv();
  get('#audit-area').value = 'Billing';
  get('#audit-area').dispatchEvent(new window.Event('change'));
  assert.equal(await exportCsv(), csv);
  assert.match(csv, /"Google Analytics 4","Ownership",.*,"Reviewed",""/);
  assert.match(csv, /"Hosting","Ownership",.*,"Follow up","Unverified guidance"/);
  assert.doesNotMatch(csv, /Demo Bakery|Demo Studio/);

  window.confirm = () => false;
  get('[value=ga4]').click();
  submit();
  assert.equal(get('#output').hidden, false);
  assert.equal(get('[value=ga4]').checked, true);
  assert.equal(get('#audit-area').value, 'Billing');
  assert.equal(await exportCsv(), csv);
  window.confirm = () => true;
  get('#client').value = 'New Bakery';
  get('#client').dispatchEvent(new window.Event('input', {bubbles: true}));
  submit();
  assert.equal(await exportCsv(), audit('csv', platforms));
  assert.equal(get('#audit-area').value, '');
  assert.equal(get('#area-counts').textContent, '');
  assert.match(get('#guide').value, /New Bakery/);
});

async function setupFixture(t, platforms) {
  const {JSDOM, VirtualConsole} = await import('jsdom');
  const {buildUi} = await import('../dist/ui.js');
  const errors = [];
  const virtualConsole = new VirtualConsole().on('jsdomError', error => errors.push(error));
  const {window} = new JSDOM(buildUi(platforms), {runScripts: 'dangerously', virtualConsole});
  t.after(() => { window.close(); assert.deepEqual(errors, []); });
  const get = selector => window.document.querySelector(selector);
  get('#client').value = 'Demo Bakery';
  get('#agency').value = 'Demo Studio';
  let finished;
  window.FileReader = class extends window.FileReader {
    constructor() {
      super();
      finished = new Promise(resolve => this.addEventListener('loadend', resolve));
    }
  };
  async function chooseFile(file, text, name = 'review.csv') {
    finished = undefined;
    const files = [text].flat().map(body => new window.File([body], name, {type: 'text/csv'}));
    Object.defineProperty(file, 'files', {value: files, configurable: true});
    file.dispatchEvent(new window.Event('change', {bubbles: true}));
    if (file.id !== 'task-file') return finished;
    // A task batch starts its next reader after validating the previous file.
    let pending;
    do {
      pending = finished;
      await pending;
      await new Promise(resolve => setImmediate(resolve));
    } while (pending !== finished);
  }
  const values = () => Array.from(window.document.querySelectorAll('#audit-platforms select'), s => s.value);
  const resume = text => chooseFile(get('#resume-file'), text);
  return {window, get, values, resume, chooseFile};
}

async function restoreFixture(t, platforms) {
  const {window, get, values, chooseFile} = await setupFixture(t, platforms);
  for (const input of window.document.querySelectorAll('input[name=platform]')) input.click();
  get('#builder').requestSubmit();
  for (const [button, input] of [['#restore-audit', '#audit-file'], ['#compare-audit', '#compare-file'], ['#merge-audit', '#merge-file']]) {
    let opened = false;
    get(input).click = () => { opened = true; };
    get(button).click();
    assert.ok(opened);
  }
  const restore = text => chooseFile(get('#audit-file'), text);
  const compare = text => chooseFile(get('#compare-file'), text);
  const merge = text => chooseFile(get('#merge-file'), text);
  const base = text => chooseFile(get('#base-file'), text, 'original.csv');
  const returned = text => chooseFile(get('#assignment-file'), text);
  const sent = text => chooseFile(get('#sent-file'), text, 'sent.csv');
  return {window, get, restore, compare, merge, base, returned, sent, values, chooseFile};
}

test('resume detects platforms from a sorted CSV and rebuilds the guide, marks and questions', async t => {
  const platforms = loadPlatforms();
  const {window, get, resume} = await setupFixture(t, platforms);
  let opened = false;
  get('#resume-file').click = () => { opened = true; };
  get('#agency').value = '  ';
  get('#resume-audit').click();
  assert.equal(opened, false);
  assert.equal(window.document.activeElement, get('#agency'));
  get('#agency').value = 'Demo Studio';
  get('[value=gtm]').click();
  get('#resume-audit').click();
  assert.ok(opened);
  const selected = platforms.filter(p => ['ga4', 'hosting'].includes(p.id));
  const csv = audit('csv', selected).replace('Pending', 'Reviewed').replaceAll(
    '"Pending","Unverified guidance"', '"Follow up","Unverified guidance"');
  const [header, ...rows] = csv.trimEnd().split('\r\n');
  const prompts = [];
  window.confirm = message => { prompts.push(message); return true; };
  await resume([header, ...rows.reverse()].join('\n'));
  assert.equal(prompts.length, 1);
  assert.match(prompts[0], /Demo Bakery.*no client name/);
  assert.match(prompts[0], /Google Analytics 4, Hosting/);
  assert.match(prompts[0], /Pending: 5 · Reviewed: 1 · Follow up: 6 · N\/A: 0/);
  assert.ok(get('#resume-setup').hidden);
  assert.ok(get('#undo-audit').disabled && get('#redo-audit').disabled);
  assert.equal(get('#output').hidden, false);
  assert.equal(get('#guide').value, guide(selected, 'Demo Bakery', 'Demo Studio'));
  assert.match(get('#message').value, /Demo Studio/);
  assert.match(get('#follow-up-draft').value, /Unverified guidance for Hosting/);
  assert.deepEqual(Array.from(window.document.querySelectorAll('[name=platform]:checked'), box => box.value), ['ga4', 'hosting']);
  assert.equal(await downloadAudit(window, get), csv);
  get('#builder').requestSubmit();
  assert.equal(await downloadAudit(window, get), csv);
});

test('invalid or canceled resume leaves manual selections intact and a new guide starts pending', async t => {
  const platforms = loadPlatforms();
  const {window, get, resume, values} = await setupFixture(t, platforms);
  const csv = audit('csv', platforms.filter(p => p.id === 'hosting')).replace('Pending', 'Reviewed');
  get('[value=gtm]').click();
  let prompts = 0;
  window.confirm = () => { prompts++; return false; };
  await resume('a'.repeat(128 * 1024 + 1));
  assert.match(get('#form-status').textContent, /128 KB/);
  for (const invalid of [csv.split('\r\n').slice(0, -2).join('\n'), csv.replace('Unverified guidance', ''), csv.replace('Reviewed', 'Done')]) {
    await resume(invalid);
    assert.match(get('#form-status').textContent, /complete ownfirst CSV/);
  }
  assert.equal(prompts, 0);
  await resume(csv);
  assert.equal(prompts, 1);
  assert.match(get('#form-status').textContent, /canceled/);
  assert.ok(get('#output').hidden);
  assert.ok(get('[value=gtm]').checked);
  assert.equal(get('[value=hosting]').checked, false);
  assert.deepEqual(values(), []);
  get('#builder').requestSubmit();
  assert.deepEqual(values(), Array(6).fill('Pending'));
  assert.ok(get('#resume-setup').hidden);
});

test('unfinished resume cannot replace a newer setup or a guide created manually', async t => {
  const platforms = loadPlatforms();
  const {window, get, resume, values} = await setupFixture(t, platforms);
  const csv = audit('csv', platforms).replace('Pending', 'Reviewed');
  let prompts = 0;
  window.confirm = () => { prompts++; return true; };
  const first = resume(csv);
  get('[value=ga4]').click();
  await first;
  assert.equal(prompts, 0);
  const second = resume(csv);
  get('#builder').requestSubmit();
  await second;
  await resume(csv);
  assert.equal(prompts, 0);
  assert.deepEqual(values(), Array(6).fill('Pending'));
});

test('offline assignment sends only selected platforms and merges sorted returns against the full original', async t => {
  const platforms = ['ga4', 'gtm', 'hosting'].map(id => loadPlatforms().find(p => p.id === id));
  const {window, get, returned, base, values} = await restoreFixture(t, platforms);
  const edit = (index, mark) => {
    const select = window.document.querySelectorAll('#audit-platforms select')[index];
    select.value = mark;
    select.dispatchEvent(new window.Event('change'));
  };
  edit(0, 'Reviewed');
  edit(12, 'Follow up');
  const original = await downloadAudit(window, get);
  get('#assignment').open = true;
  assert.ok(get('#download-assignment').disabled && get('#assignment-audit').disabled);
  get('input[name=assigned][value=hosting]').click();
  get('input[name=assigned][value=ga4]').click();
  assert.match(get('#assignment-count').textContent, /12 of 18/);
  get('#audit-area').value = 'Billing';
  get('#audit-area').dispatchEvent(new window.Event('change'));
  const sent = await downloadAudit(window, get, '#download-assignment');
  assert.equal(sent, audit('csv', [platforms[0], platforms[2]])
    .replace('Pending', 'Reviewed').replace(/("Hosting".*?)"Pending"/, '$1"Follow up"'));
  assert.doesNotMatch(sent, /Demo Bakery|Demo Studio|Tag Manager/);
  const teammate = await setupFixture(t, platforms);
  teammate.window.confirm = () => true;
  await teammate.resume(sent);
  assert.deepEqual(teammate.values(), values().slice(0, 6).concat(values().slice(12)));

  edit(6, 'Reviewed');
  edit(12, 'N/A');
  const [header, ...rows] = sent.replace('Reviewed', 'Pending').replace('Follow up', 'Reviewed').trimEnd().split('\r\n');
  await returned([header, ...rows.reverse()].join('\n'));
  assert.match(get('#merge-source').textContent, /Assigned platforms only: Google Analytics 4, Hosting/);
  await base(original);
  assert.match(get('#merge-details').value, /Ownership: Reviewed → Pending/);
  assert.match(get('#merge-choices').textContent, /Hosting .*Original: Follow up .*Yours: N\/A .*Teammate: Reviewed/);
  assert.ok(get('#apply-merge').disabled);
  const choice = get('#merge-choices select');
  choice.value = 'Reviewed';
  choice.dispatchEvent(new window.Event('change'));
  get('#apply-merge').click();
  assert.equal(await downloadAudit(window, get), audit('csv', platforms)
    .replace(/("Google Tag Manager".*?)"Pending"/, '$1"Reviewed"')
    .replace(/("Hosting".*?)"Pending"/, '$1"Reviewed"'));
});

test('offline sent assignment maps nonadjacent platforms, resolves conflicts and undoes as one edit', async t => {
  const platforms = ['ga4', 'gtm', 'hosting'].map(id => loadPlatforms().find(p => p.id === id));
  const {window, get, returned, sent, restore, values} = await restoreFixture(t, platforms);
  window.confirm = () => true;
  const full = audit('csv', platforms);
  await restore(full.replace('Pending', 'Reviewed').replace(/("Hosting".*?)"Pending"/, '$1"Follow up"'));
  get('input[name=assigned][value=ga4]').click();
  get('input[name=assigned][value=hosting]').click();
  const original = await downloadAudit(window, get, '#download-assignment');
  const [header, ...rows] = original.trimEnd().split('\r\n');
  await restore(full.replace('Pending', 'Reviewed').replace(/("Google Tag Manager".*?)"Pending"/, '$1"N/A"'));
  const before = values();
  await returned(original.replace('Reviewed', 'Pending').replace('Follow up', 'Reviewed'));
  assert.equal(get('#sent-audit').hidden, false);
  let opened = false;
  get('#sent-file').click = () => { opened = true; };
  get('#sent-audit').click();
  assert.ok(opened);
  await sent([header, ...rows.reverse()].join('\n'));
  assert.match(get('#merge-source').textContent, /sent\.csv.*Assigned platforms only: Google Analytics 4, Hosting/);
  assert.match(get('#merge-choices').textContent, /Hosting .*Original: Follow up .*Yours: Pending .*Teammate: Reviewed/);
  assert.match(get('#merge-draft').value, /Hosting \(Unverified guidance\) — Ownership\n  Original: Follow up · My mark: Pending · Your mark: Reviewed/);
  assert.doesNotMatch(get('#merge-draft').value, /Google|Demo|\.csv/);
  assert.ok(get('#apply-merge').disabled && get('#sent-audit').hidden);
  assert.deepEqual(values(), before);
  const choice = get('#merge-choices select');
  choice.value = 'Reviewed';
  choice.dispatchEvent(new window.Event('change'));
  get('#apply-merge').click();
  assert.deepEqual(values(), before.with(0, 'Pending').with(12, 'Reviewed'));
  get('#undo-audit').click();
  assert.deepEqual(values(), before);
});

test('sent originals are restricted to the active assignment and stale reads cannot apply', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {get, returned, sent, merge, values} = await restoreFixture(t, platforms);
  const full = audit('csv', platforms);
  const subset = audit('csv', platforms.filter(p => p.id === 'hosting'));
  await merge(full);
  assert.ok(get('#sent-audit').hidden);
  const hosting = get('input[name=assigned][value=hosting]');
  hosting.click();
  for (const invalid of [full, subset.replace('Unverified guidance', ''), audit('csv', platforms.filter(p => p.id === 'ga4'))]) {
    await returned(subset);
    await sent(invalid);
    assert.match(get('#restore-status').textContent, /exactly the assigned platforms/);
    assert.ok(get('#merge-preview').hidden && get('#apply-merge').disabled);
  }
  await returned(subset.replace('Pending', 'Reviewed'));
  const reading = sent(subset);
  hosting.click();
  await reading;
  assert.ok(get('#merge-preview').hidden && get('#apply-merge').disabled);
  assert.deepEqual(values(), Array(12).fill('Pending'));
});

test('assignment rejects mismatches and stale reads without weakening full audit imports', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, returned, merge, restore, base, values} = await restoreFixture(t, platforms);
  const hosting = get('input[name=assigned][value=hosting]');
  hosting.click();
  const subset = audit('csv', platforms.filter(p => p.id === 'hosting')).replace('Pending', 'Reviewed');
  for (const invalid of [audit('csv', platforms), audit('csv', platforms.filter(p => p.id === 'ga4')),
    subset.replace('Unverified guidance', ''), subset.split('\r\n').slice(0, -2).join('\n')]) {
    await returned(invalid);
    assert.match(get('#restore-status').textContent, /exactly the assigned platforms/);
    assert.ok(get('#merge-preview').hidden);
  }
  for (const read of [merge, restore, base]) {
    if (read === base) await returned(subset);
    await read(subset);
    assert.match(get('#restore-status').textContent, /same platforms/);
    assert.ok(get('#merge-preview').hidden);
  }
  const loading = returned(subset);
  hosting.click();
  await loading;
  assert.ok(get('#merge-preview').hidden && get('#download-assignment').disabled);
  hosting.click();
  await returned(subset);
  hosting.click();
  assert.ok(get('#merge-preview').hidden && get('#fill-pending').disabled);
  assert.deepEqual(values(), Array(12).fill('Pending'));
  hosting.click();
  await returned(subset);
  get('#fill-pending').click();
  assert.equal(await downloadAudit(window, get), audit('csv', platforms)
    .replace(/("Hosting".*?)"Pending"/, '$1"Reviewed"'));
  get('input[name=platform][value=ga4]').click();
  get('#builder').requestSubmit();
  assert.ok(get('#assignment').hidden && get('#assignment-audit').disabled);
});

test('shared original stages independent edits and requires a choice for every conflict across areas', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, restore, compare, merge, base, values} = await restoreFixture(t, platforms);
  const blank = audit('csv', platforms);
  function csv(marks, sort = false) {
    let i = 0;
    const text = blank.replaceAll('"Pending"', () => `"${marks[i++] ?? 'Pending'}"`);
    if (!sort) return text;
    const [header, ...rows] = text.trimEnd().split('\r\n');
    return [header, ...rows.reverse()].join('\n');
  }
  const original = ['Follow up', 'Reviewed', 'N/A', 'Pending', 'Pending', 'Pending', 'Reviewed'];
  const mine = ['Follow up', 'Reviewed', 'Pending', 'N/A', 'Reviewed', 'Pending', 'N/A'];
  const theirs = ['Reviewed', 'Pending', 'N/A', 'N/A', 'Follow up', 'Pending', 'Follow up'];
  window.confirm = () => true;
  await restore(csv(mine));
  await compare(csv(mine));
  get('#audit-area').value = 'Billing';
  get('#audit-area').dispatchEvent(new window.Event('change'));
  await merge(csv(theirs, true));
  let opened = false;
  get('#base-file').click = () => { opened = true; };
  get('#base-audit').click();
  assert.ok(opened);
  await base(csv(original, true));
  assert.match(get('#merge-source').textContent, /original\.csv.*review\.csv.*Demo Bakery/);
  assert.match(get('#merge-summary').textContent, /updates: 2 .*resolve: 2 of 2/);
  assert.match(get('#merge-details').value, /Ownership: Follow up → Reviewed/);
  assert.match(get('#merge-details').value, /Billing: Reviewed → Pending/);
  assert.match(get('#merge-choices').textContent, /Hosting \(Unverified guidance\) — Ownership · Original: Reviewed/);
  assert.ok(get('#fill-pending').hidden && get('#fill-pending').disabled);
  const apply = get('#apply-merge');
  assert.ok(!apply.hidden && apply.disabled);
  const [first, second] = window.document.querySelectorAll('#merge-choices select');
  function choose(select, mark) {
    select.value = mark;
    select.dispatchEvent(new window.Event('change'));
  }
  choose(first, 'Reviewed');
  assert.match(get('#merge-summary').textContent, /resolve: 1 of 2/);
  apply.click();
  assert.equal(await downloadAudit(window, get), csv(mine));
  choose(second, 'Follow up');
  assert.equal(apply.disabled, false);
  choose(first, '');
  assert.ok(apply.disabled);
  choose(first, 'Reviewed');
  apply.click();
  const expected = ['Reviewed', 'Pending', 'Pending', 'N/A', 'Reviewed', 'Pending', 'Follow up'];
  assert.deepEqual(values(), [...expected, ...Array(5).fill('Pending')]);
  assert.equal(await downloadAudit(window, get), csv(expected));
  assert.match(get('#area-counts').textContent, /Billing · Pending: 2/);
  assert.match(get('#follow-up-draft').value, /Hosting — Who on your team/);
  assert.match(get('#comparison-summary').textContent, /3 of 12/);
  assert.match(get('#restore-status').textContent, /Checks changed: 3/);
  assert.ok(get('#merge-preview').hidden);
  assert.equal(get('#merge-choices').childElementCount, 0);
  assert.equal(get('#undo-audit').textContent, 'Undo merge');
  get('#undo-audit').click();
  assert.equal(await downloadAudit(window, get), csv(mine));
  assert.ok(get('#merge-preview').hidden);
  assert.match(get('#comparison-summary').textContent, /0 of 12/);
  get('#redo-audit').click();
  assert.equal(await downloadAudit(window, get), csv(expected));
});

test('a shared original allows uncontested edits back to Pending without reviving a locally reopened check', async t => {
  const platforms = loadPlatforms().filter(p => p.id === 'ga4');
  const {window, get, restore, merge, base} = await restoreFixture(t, platforms);
  const blank = audit('csv', platforms);
  const original = blank.replaceAll('Pending', 'Reviewed');
  const mine = original.replace('Reviewed', 'Pending');
  const theirs = original.replace(/("Evidence",.*)"Reviewed"/, '$1"Pending"');
  window.confirm = () => true;
  await restore(mine);
  await merge(theirs);
  assert.equal(get('#fill-pending').disabled, false);
  await base(original);
  assert.equal(get('#merge-choices').childElementCount, 0);
  assert.match(get('#merge-details').value, /Evidence: Reviewed → Pending/);
  assert.equal(await downloadAudit(window, get), mine);
  get('#apply-merge').click();
  assert.equal(await downloadAudit(window, get), theirs.replace('Reviewed', 'Pending'));
});

test('teammate questions include only unresolved marks in the chosen area without changing the audit', async t => {
  const platforms = loadPlatforms().filter(p => p.id === 'hosting');
  const {window, get, restore, merge, base, values} = await restoreFixture(t, platforms);
  const blank = audit('csv', platforms);
  window.confirm = () => true;
  await restore(blank.replace('Pending', 'Reviewed').replace('Pending', 'N/A'));
  const before = values();
  await merge(blank.replaceAll('Pending', 'Follow up'));
  const panel = get('#merge-questions');
  const draft = get('#merge-draft');
  const button = get('#copy-disagreements');
  assert.ok(!panel.hidden && !button.disabled);
  assert.match(draft.value, /Ownership\n  My mark: Reviewed · Your mark: Follow up/);
  assert.match(draft.value, /Billing\n  My mark: N\/A · Your mark: Follow up/);
  assert.doesNotMatch(draft.value, /Original|Pending|Access|Demo|\.csv/);
  panel.open = true;
  button.click();
  assert.equal(window.document.activeElement, draft);
  assert.equal(draft.selectionStart, 0);
  assert.equal(draft.selectionEnd, draft.value.length);

  await base(blank);
  function select(selector, value) {
    const input = get(selector);
    input.value = value;
    input.dispatchEvent(new window.Event('change'));
  }
  select('#merge-area', 'Billing');
  panel.open = true;
  let copied;
  Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => { copied = text; }}});
  button.click();
  assert.equal(copied, 'Which mark should we keep for each of these checks?\n\n' +
    '- Hosting (Unverified guidance) — Billing\n  Original: Pending · My mark: N/A · Your mark: Follow up');
  select('#merge-choices select', 'Follow up');
  assert.ok(panel.hidden && button.disabled);
  assert.equal(draft.value, '');
  select('#merge-area', '');
  assert.match(draft.value, /Ownership/);
  assert.doesNotMatch(draft.value, /Billing|Access/);
  assert.deepEqual(values(), before);
  select('#merge-area', 'Billing');
  select('#merge-choices select', '');
  assert.equal(draft.value, copied);
  await merge('invalid');
  assert.ok(panel.hidden && button.disabled);
  assert.equal(draft.value, '');
});

test('editing a disputed check resets its choice and dismissing a merge discards staged decisions', async t => {
  const platforms = loadPlatforms().filter(p => p.id === 'ga4');
  const {window, get, restore, merge, base} = await restoreFixture(t, platforms);
  const blank = audit('csv', platforms);
  const mine = blank.replaceAll('Pending', 'Reviewed');
  const theirs = blank.replaceAll('Pending', 'Follow up');
  window.confirm = () => true;
  await restore(mine);
  await merge(theirs);
  await base(blank);
  for (const select of window.document.querySelectorAll('#merge-choices select')) {
    select.value = 'Follow up';
    select.dispatchEvent(new window.Event('change'));
  }
  assert.equal(get('#apply-merge').disabled, false);
  const edit = get('#audit-platforms select');
  edit.value = 'N/A';
  edit.dispatchEvent(new window.Event('change'));
  assert.ok(get('#apply-merge').disabled);
  assert.equal(get('#merge-choices select').value, '');
  assert.match(get('#merge-summary').textContent, /resolve: 1 of 6/);
  const choice = get('#merge-choices select');
  choice.value = 'N/A';
  choice.dispatchEvent(new window.Event('change'));
  assert.equal(get('#apply-merge').disabled, false);
  get('#undo-audit').click();
  assert.equal(edit.value, 'Reviewed');
  assert.ok(get('#apply-merge').disabled);
  assert.match(get('#merge-summary').textContent, /resolve: 1 of 6/);
  get('#redo-audit').click();
  get('#close-merge').click();
  await merge(theirs);
  await base(blank);
  assert.match(get('#merge-summary').textContent, /resolve: 6 of 6/);
  get('#close-merge').click();
  assert.equal(await downloadAudit(window, get), mine.replace('Reviewed', 'N/A'));
});

test('invalid or stale originals cannot apply a teammate preview, including during another file read', async t => {
  const platforms = loadPlatforms().filter(p => p.id === 'hosting');
  const {window, get, merge, base, values} = await restoreFixture(t, platforms);
  const blank = audit('csv', platforms);
  const theirs = blank.replace('Pending', 'Reviewed');
  for (const bad of [blank.replace('Unverified guidance', ''), audit('csv', loadPlatforms()), 'x'.repeat(131073)]) {
    await merge(theirs);
    await base(bad);
    assert.match(get('#restore-status').textContent, /No marks changed|128 KB/);
    assert.ok(get('#merge-preview').hidden && get('#apply-merge').disabled);
    assert.deepEqual(values(), Array(6).fill('Pending'));
  }
  await merge(theirs);
  const reading = base(blank);
  const edit = get('#audit-platforms select');
  edit.value = 'N/A';
  edit.dispatchEvent(new window.Event('change'));
  await reading;
  assert.ok(get('#merge-preview').hidden);
  await merge(theirs);
  await Promise.all([base(blank), merge(blank)]);
  assert.ok(get('#apply-merge').hidden);
  assert.equal(get('#base-audit').hidden, false);
  await base(blank);
  assert.ok(get('#apply-merge').disabled);
  assert.equal(values()[0], 'N/A');
});

test('offline area selection limits fills, survives loading the original and excludes hidden choices', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, merge, base, restore} = await restoreFixture(t, platforms);
  const {marked} = mergeFiles(t);
  const mine = marked('Reviewed');
  const theirs = marked('N/A', 'Reviewed', 'Follow up');
  window.confirm = () => true;
  await restore(mine);
  await merge(theirs);
  const area = get('#merge-area');
  function choose(value) {
    area.value = value;
    area.dispatchEvent(new window.Event('change'));
  }
  choose('Billing');
  assert.match(get('#merge-summary').textContent, /fill: 1 .*Disagreements: 0 .*Edits outside this area: 2/);
  assert.doesNotMatch(get('#merge-details').value, /Ownership|Access/);
  get('#fill-pending').click();
  assert.equal(await downloadAudit(window, get), marked('Reviewed', 'Reviewed'));
  get('#undo-audit').click();
  await base(marked());
  assert.equal(area.value, 'Billing');
  assert.equal(get('#apply-merge').disabled, false);
  get('#clear-updates').click();
  choose('Ownership');
  assert.ok(get('#apply-merge').disabled);
  const choice = get('#merge-choices select');
  choice.value = 'N/A';
  choice.dispatchEvent(new window.Event('change'));
  choose('');
  assert.equal(get('#merge-choices select').value, 'N/A');
  assert.match(get('#merge-summary').textContent, /updates: 1 .*resolve: 0 of 1 .*Skipped: 1/);
  choose('Billing');
  assert.ok(get('#apply-merge').disabled);
  get('#select-updates').click();
  get('#apply-merge').click();
  assert.equal(await downloadAudit(window, get), marked('Reviewed', 'Reviewed'));
  get('#undo-audit').click();
  assert.equal(await downloadAudit(window, get), mine);
  await merge(theirs);
  assert.equal(area.value, '');
  assert.match(get('#merge-summary').textContent, /fill: 2 .*Disagreements: 1/);
});

test('choosing updates fills only selected pending checks and keeps skipped checks available', async t => {
  const platforms = ['ga4', 'hosting'].map(id => loadPlatforms().find(p => p.id === id));
  const {window, get, merge, values} = await restoreFixture(t, platforms);
  const blank = audit('csv', platforms);
  const chosen = blank.replace('Pending', 'Reviewed').replace(/("Hosting".*?)"Pending"/, '$1"Follow up"');
  const incoming = chosen.replace('Pending', 'N/A');
  const [header, ...rows] = incoming.trimEnd().split('\r\n');
  get('#audit-area').value = 'Billing';
  get('#audit-area').dispatchEvent(new window.Event('change'));
  await merge([header, ...rows.reverse()].join('\n'));
  const boxes = () => [...window.document.querySelectorAll('#merge-updates input')];
  get('#merge-selection summary').click();
  assert.equal(boxes().length, 3);
  assert.ok(boxes().every(box => box.checked));
  assert.match(boxes()[2].parentElement.textContent, /Hosting \(Unverified guidance\) — Ownership → Follow up/);
  get('#clear-updates').click();
  assert.ok(get('#fill-pending').disabled && get('#merge-details').hidden);
  assert.match(get('#merge-summary').textContent, /fill: 0 .*Skipped: 3/);
  get('#select-updates').click();
  assert.ok(boxes().every(box => box.checked));
  boxes()[1].click();
  assert.match(get('#merge-summary').textContent, /fill: 2 .*Skipped: 1/);
  assert.doesNotMatch(get('#merge-details').value, /Billing/);
  assert.deepEqual(values(), Array(12).fill('Pending'));
  get('#fill-pending').click();
  assert.match(get('#restore-status').textContent, /Filled pending checks: 2/);
  assert.equal(await downloadAudit(window, get), chosen);
  assert.ok(get('#fill-pending').disabled);
  assert.deepEqual(boxes().map(box => box.checked), [false]);
  get('#undo-audit').click();
  assert.deepEqual(values(), Array(12).fill('Pending'));
  assert.deepEqual(boxes().map(box => box.checked), [true, false, true]);
  get('#redo-audit').click();
  assert.equal(await downloadAudit(window, get), chosen);
  get('#close-merge').click();
  assert.equal(boxes().length, 0);
  await merge(incoming);
  assert.ok(boxes()[0].checked && !get('#fill-pending').disabled);
  get('#fill-pending').click();
  assert.equal(await downloadAudit(window, get), incoming);
});

test('skipping assigned edits preserves local marks and still requires an explicit conflict choice', async t => {
  const platforms = ['ga4', 'hosting'].map(id => loadPlatforms().find(p => p.id === id));
  const {window, get, returned, sent, restore} = await restoreFixture(t, platforms);
  const full = audit('csv', platforms);
  const original = audit('csv', platforms.slice(1)).replace('Pending', 'Reviewed');
  const mine = full.replace('Pending', 'N/A')
    .replace(/("Hosting".*?)"Pending"/, '$1"Reviewed"')
    .replace(/("Hosting","Access".*?)"Pending"/, '$1"N/A"');
  window.confirm = () => true;
  await restore(mine);
  get('input[name=assigned][value=hosting]').click();
  await returned(original.replace('Pending', 'Follow up').replace('Pending', 'Reviewed').replace('Reviewed', 'Pending'));
  get('#merge-updates input').click();
  await sent(original);
  const [ownership, billing] = window.document.querySelectorAll('#merge-updates input');
  assert.match(ownership.parentElement.textContent, /Ownership: Reviewed → Pending/);
  assert.equal(billing.checked, false);
  ownership.click();
  assert.match(get('#merge-summary').textContent, /updates: 0 .*resolve: 1 of 1 .*Skipped: 2/);
  assert.ok(get('#apply-merge').disabled);
  const choice = get('#merge-choices select');
  choice.value = 'Reviewed';
  choice.dispatchEvent(new window.Event('change'));
  assert.equal(get('#apply-merge').disabled, false);
  get('#select-updates').click();
  assert.equal(choice.value, 'Reviewed');
  ownership.click();
  get('#apply-merge').click();
  const expected = mine.replace(/("Hosting".*?)"Pending"/, '$1"Follow up"')
    .replace(/("Hosting","Access".*?)"N\/A"/, '$1"Reviewed"');
  assert.equal(await downloadAudit(window, get), expected);
  get('#undo-audit').click();
  assert.equal(await downloadAudit(window, get), mine);
});

test('teammate preview handles every pair of marks and fills only pending checks across all areas', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'gtm', 'hosting'].includes(p.id));
  const {window, get, restore, compare, merge, values} = await restoreFixture(t, platforms);
  const blank = audit('csv', platforms);
  const statuses = ['Pending', 'Reviewed', 'Follow up', 'N/A'];
  const local = [...statuses.flatMap(mark => Array(4).fill(mark)), 'Pending', 'Pending'];
  const incoming = [...statuses, ...statuses, ...statuses, ...statuses, 'Follow up', 'Pending'];
  const markedCsv = marks => {
    let i = 0;
    return blank.replaceAll('"Pending"', () => `"${marks[i++]}"`);
  };
  window.confirm = () => true;
  await restore(markedCsv(local));
  await compare(blank);
  get('#audit-area').value = 'Billing';
  get('#audit-area').dispatchEvent(new window.Event('change'));
  const [header, ...rows] = markedCsv(incoming).trimEnd().split('\r\n');
  const sorted = [header, ...rows.reverse()].join('\n');
  await merge(sorted);
  assert.deepEqual(values(), local);
  assert.equal(get('#merge-preview').hidden, false);
  assert.match(get('#merge-source').textContent, /review\.csv belongs to Demo Bakery.*no client name/);
  assert.match(get('#merge-summary').textContent, /fill: 4 · Disagreements: 6/);
  const details = get('#merge-details');
  assert.match(details.value, /Google Analytics 4 — Billing → Reviewed/);
  assert.match(details.value, /Hosting \(Unverified guidance\) — Offboarding → Follow up/);
  assert.match(details.value, /Hosting \(Unverified guidance\) — Billing · Yours: N\/A · Teammate: Reviewed/);
  assert.doesNotMatch(details.value, /Demo Bakery|Demo Studio|review\.csv/);
  get('#fill-pending').click();
  const expected = [...statuses, ...local.slice(4, 16), 'Follow up', 'Pending'];
  assert.deepEqual(values(), expected);
  assert.equal(get('#area-counts').textContent, 'Billing · Pending: 0 · Reviewed: 2 · Follow up: 0 · N/A: 1');
  assert.match(get('#follow-up-draft').value, /Hosting — Who will remove/);
  assert.match(get('#comparison-summary').textContent, /16 of 18/);
  assert.match(get('#merge-summary').textContent, /fill: 0 · Disagreements: 6/);
  assert.doesNotMatch(details.value, /Proposed updates/);
  assert.ok(get('#fill-pending').disabled);
  await merge(sorted);
  assert.ok(get('#fill-pending').disabled);
  assert.deepEqual(values(), expected);
  assert.equal(await downloadAudit(window, get), markedCsv(expected));
});

test('teammate preview follows edits and closes without applying on dismissal, bad files or guide changes', async t => {
  const platforms = loadPlatforms().filter(p => p.id === 'hosting');
  const {window, get, merge, restore, values} = await restoreFixture(t, platforms);
  const csv = audit('csv', platforms).replace('Pending', 'Follow up');
  const select = get('#audit-platforms select');
  const edit = mark => {
    select.value = mark;
    select.dispatchEvent(new window.Event('change'));
  };
  const closed = () => {
    assert.ok(get('#merge-preview').hidden);
    assert.ok(get('#fill-pending').disabled);
    assert.equal(get('#merge-source').textContent, '');
    assert.equal(get('#merge-details').value, '');
    assert.equal(get('#merge-summary').textContent, '');
  };
  await merge(csv);
  edit('Reviewed');
  assert.match(get('#merge-summary').textContent, /fill: 0 · Disagreements: 1/);
  assert.ok(get('#fill-pending').disabled);
  edit('Follow up');
  assert.ok(get('#merge-details').hidden);
  edit('Pending');
  assert.equal(get('#fill-pending').disabled, false);
  get('#close-merge').click();
  closed();
  assert.equal(window.document.activeElement, get('#merge-audit'));
  for (const invalid of [csv.replace('Unverified guidance', ''), 'x'.repeat(128 * 1024 + 1)]) {
    await merge(csv);
    await merge(invalid);
    closed();
    assert.match(get('#restore-status').textContent, /No marks changed|128 KB/);
  }
  assert.deepEqual(values(), Array(6).fill('Pending'));
  const reading = merge(csv);
  edit('N/A');
  await reading;
  closed();
  assert.equal(values()[0], 'N/A');
  window.confirm = () => true;
  await Promise.all([merge(csv), restore(csv)]);
  closed();
  assert.equal(values()[0], 'Follow up');
  await merge(csv);
  get('#client').value = 'Other Bakery';
  get('#builder').requestSubmit();
  closed();
  assert.deepEqual(values(), Array(6).fill('Pending'));
});

test('review by area opens every platform and restores the previous layout across area switches', async t => {
  const platforms = loadPlatforms();
  const {window, get, values} = await restoreFixture(t, platforms);
  const groups = [...get('#audit-platforms').querySelectorAll('details')];
  const picker = get('#audit-area');
  const choose = area => {
    picker.value = area;
    picker.dispatchEvent(new window.Event('change'));
  };
  const areas = ['', 'Ownership', 'Billing', 'Access', 'Security', 'Offboarding', 'Evidence'];
  assert.deepEqual(Array.from(picker.options, option => option.value), areas);
  groups[1].open = true;
  for (const area of areas.slice(1)) {
    choose(area);
    for (const group of groups) {
      assert.ok(group.open);
      const visible = [...group.querySelectorAll('.audit-check')].filter(label =>
        window.getComputedStyle(label).display !== 'none'
      );
      assert.equal(visible.length, 1);
      assert.equal(visible[0].querySelector('strong').textContent, area);
    }
    assert.equal(get('#area-counts').textContent, `${area} · Pending: 9 · Reviewed: 0 · Follow up: 0 · N/A: 0`);
    assert.equal(get('#audit-platforms').querySelectorAll('summary .platform-warning').length, 2);
    groups[0].open = false;
  }
  choose('');
  assert.deepEqual(groups.filter(group => group.open), [groups[1]]);
  assert.equal(get('#audit-platforms').querySelectorAll('[hidden]').length, 0);
  assert.equal(get('#area-counts').textContent, '');
  assert.deepEqual(values(), Array(54).fill('Pending'));
});

test('status and area filters intersect, retain the full export and restore the original layout', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, restore, compare} = await restoreFixture(t, platforms);
  const groups = [...get('#audit-platforms').children];
  groups[0].open = true;
  const choose = (selector, value) => {
    get(selector).value = value;
    get(selector).dispatchEvent(new window.Event('change'));
  };
  const visible = () => [...get('#audit-platforms').querySelectorAll('details:not([hidden]) .audit-check:not([hidden]) select')];
  const blank = audit('csv', platforms);
  const csv = blank.replace('Pending', 'Reviewed').replace('Pending', 'Follow up').replace('Pending', 'N/A');
  window.confirm = () => true;
  choose('#audit-status', 'open');
  await restore(csv);
  assert.equal(visible().length, 10);
  assert.ok(visible().every(select => ['Pending', 'Follow up'].includes(select.value)));
  for (const [mark, count] of [['Pending', 9], ['Reviewed', 1], ['Follow up', 1], ['N/A', 1]]) {
    choose('#audit-status', mark);
    assert.equal(visible().length, count);
    assert.ok(visible().every(select => select.value === mark));
  }
  choose('#audit-area', 'Billing');
  assert.ok(groups.every(group => group.hidden));
  assert.match(get('#status-matches').textContent, /0 of 2 checks match.*All statuses/);
  choose('#audit-status', 'Pending');
  assert.deepEqual(visible(), [get('select[aria-label="Hosting — Billing status"]')]);
  assert.ok(groups[0].hidden && groups[1].open);
  assert.match(groups[1].querySelector('summary').textContent, /Unverified guidance/);
  assert.match(get('#area-counts').textContent, /Pending: 1 .*Follow up: 1/);
  await compare(blank);
  assert.match(get('#comparison-summary').textContent, /3 of 12/);
  assert.match(get('#follow-up-draft').value, /Google Analytics 4 — Who manages billing/);
  assert.equal(await downloadAudit(window, get), csv);
  choose('#audit-area', '');
  assert.equal(visible().length, 9);
  choose('#audit-status', '');
  assert.equal(visible().length, 12);
  assert.deepEqual(groups.map(group => group.open), [true, false]);
  assert.equal(get('#status-matches').textContent, '');
});

test('a focused mark can change again before leaving the filtered checklist', async t => {
  const platforms = loadPlatforms().filter(p => p.id === 'ga4');
  const {window, get} = await restoreFixture(t, platforms);
  const picker = get('#audit-status');
  picker.value = 'open';
  picker.dispatchEvent(new window.Event('change'));
  const select = get('#audit-platforms select');
  const label = select.closest('label');
  select.focus();
  for (const mark of ['Reviewed', 'Follow up', 'N/A']) {
    select.value = mark;
    select.dispatchEvent(new window.Event('change'));
    assert.equal(window.document.activeElement, select);
    assert.equal(label.hidden, false);
    assert.equal(get('#status-matches').textContent.includes('will hide'), mark !== 'Follow up');
  }
  picker.focus();
  assert.ok(label.hidden);
  assert.equal(get('#status-matches').textContent, '5 of 6 checks match.');
  assert.match(get('#audit-counts').textContent, /N\/A: 1/);
});

test('merging can reveal hidden platforms and a new guide clears both filters', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, merge} = await restoreFixture(t, platforms);
  get('#audit-status').value = 'Follow up';
  get('#audit-area').value = 'Ownership';
  get('#audit-status').dispatchEvent(new window.Event('change'));
  const group = get('#audit-platforms details');
  assert.ok(group.hidden);
  const csv = audit('csv', platforms).replace('Pending', 'Follow up').replace('Pending', 'Reviewed');
  await merge(csv);
  get('#fill-pending').click();
  assert.ok(!group.hidden && group.open);
  assert.equal(get('#status-matches').textContent, '1 of 2 checks match.');
  assert.equal(await downloadAudit(window, get), csv);
  get('[value=hosting]').click();
  get('#builder').requestSubmit();
  assert.equal(get('#audit-status').value, '');
  assert.equal(get('#audit-area').value, '');
  assert.equal(get('#status-matches').textContent, '');
  assert.equal(get('#audit-platforms [hidden]'), null);
});

test('area totals follow edits and CSV restores while questions and comparisons include hidden checks', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, restore, compare} = await restoreFixture(t, platforms);
  get('#audit-area').value = 'Billing';
  get('#audit-area').dispatchEvent(new window.Event('change'));
  const blank = audit('csv', platforms);
  window.confirm = () => true;
  await restore(blank.replace('Pending', 'Follow up').replace('Pending', 'N/A'));
  assert.equal(get('#area-counts').textContent, 'Billing · Pending: 1 · Reviewed: 0 · Follow up: 0 · N/A: 1');
  await compare(blank);
  const billing = get('select[aria-label="Hosting — Billing status"]');
  billing.value = 'Follow up';
  billing.dispatchEvent(new window.Event('change'));
  assert.equal(get('#area-counts').textContent, 'Billing · Pending: 0 · Reviewed: 0 · Follow up: 1 · N/A: 1');
  assert.equal(get('#audit-counts').textContent, 'Pending: 9 · Reviewed: 0 · Follow up: 2 · N/A: 1');
  assert.match(get('#follow-up-draft').value, /Google Analytics 4 — Who on your team/);
  assert.match(get('#follow-up-draft').value, /Hosting — Who manages billing/);
  assert.match(get('#changes').value, /Ownership: Pending → Follow up/);
  assert.match(get('#comparison-summary').textContent, /3 of 12/);
  get('[value=ga4]').click();
  get('#builder').requestSubmit();
  assert.equal(get('#audit-area').value, '');
  assert.equal(get('#area-counts').textContent, '');
  assert.equal(get('#audit-platforms details').open, false);
  assert.equal(get('select[aria-label="Hosting — Billing status"]').value, 'Follow up');
});

test('expanding a restored audit keeps marks on the right platform and clears the old comparison', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, restore, compare, values} = await restoreFixture(t, platforms);
  const submit = () => get('#builder').requestSubmit();
  get('[value=ga4]').click();
  submit();
  const hosting = audit('csv', platforms.slice(1));
  const marked = hosting.replace('Pending', 'Follow up').replace('Pending', 'N/A').replace('Pending', 'Reviewed');
  window.confirm = () => true;
  await restore(marked);
  await compare(hosting);
  assert.match(get('#changes').value, /Pending → Reviewed/);

  const prompts = [];
  window.confirm = message => { prompts.push(message); return false; };
  get('[value=ga4]').click();
  submit();
  assert.deepEqual(prompts, []);
  assert.deepEqual(values(), [...Array(6).fill('Pending'), 'Follow up', 'N/A', 'Reviewed', 'Pending', 'Pending', 'Pending']);
  assert.equal(get('#audit-counts').textContent, 'Pending: 9 · Reviewed: 1 · Follow up: 1 · N/A: 1');
  assert.match(get('#follow-up-draft').value, /Unverified guidance for Hosting/);
  assert.doesNotMatch(get('#follow-up-draft').value, /Analytics/);
  assert.equal(get('#changes').value, '');
  assert.ok(get('#comparison').hidden);
  await compare(audit('csv', platforms));
  assert.match(get('#comparison-summary').textContent, /3 of 12/);
  get('[value=ga4]').click();
  submit();
  assert.deepEqual(prompts, []);
  await compare(marked);
  assert.match(get('#comparison-summary').textContent, /0 of 6/);
});

test('cancel keeps the full audit, confirmed removal forgets only removed marks, and agency changes reset all', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, restore, compare, values} = await restoreFixture(t, platforms);
  const submit = () => get('#builder').requestSubmit();
  const csv = audit('csv', platforms);
  window.confirm = () => true;
  await restore(csv.replaceAll('Pending', 'Follow up'));
  await compare(csv);
  const prompts = [];
  window.confirm = message => { prompts.push(message); return false; };
  get('[value=hosting]').click();
  submit();
  assert.equal(prompts.length, 1);
  assert.match(prompts[0], /Hosting/);
  assert.doesNotMatch(prompts[0], /Analytics/);
  assert.ok(get('[value=hosting]').checked);
  assert.deepEqual(values(), Array(12).fill('Follow up'));
  assert.match(get('#comparison-summary').textContent, /12 of 12/);

  window.confirm = message => { prompts.push(message); return true; };
  get('[value=hosting]').click();
  submit();
  assert.deepEqual(values(), Array(6).fill('Follow up'));
  assert.doesNotMatch(get('#follow-up-draft').value, /Hosting|Unverified/);
  get('[value=hosting]').click();
  submit();
  assert.deepEqual(values(), [...Array(6).fill('Follow up'), ...Array(6).fill('Pending')]);
  assert.equal(prompts.length, 2);
  get('#agency').value = 'Other Studio';
  get('[value=hosting]').click();
  submit();
  assert.equal(prompts.length, 3);
  assert.deepEqual(values(), Array(6).fill('Pending'));
  assert.ok(get('#follow-up').hidden);
});

test('client questions group only flagged checks and keep warnings specific to those platforms', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'gtm', 'hosting', 'meta'].includes(p.id));
  const {window, get, compare, values} = await restoreFixture(t, platforms);
  const panel = get('#follow-up');
  const draft = get('#follow-up-draft');
  assert.ok(panel.hidden);
  const mark = (label, value) => {
    const select = get(`select[aria-label="${label} status"]`);
    select.value = value;
    select.dispatchEvent(new window.Event('change'));
  };
  mark('Google Analytics 4 — Billing', 'Follow up');
  mark('Google Tag Manager — Billing', 'Follow up');
  mark('Google Tag Manager — Access', 'Reviewed');
  mark('Hosting — Ownership', 'Follow up');
  mark('Hosting — Billing', 'N/A');
  mark('Hosting — Offboarding', 'Follow up');
  assert.equal(panel.hidden, false);
  panel.open = true;
  const before = values();
  await compare(audit('csv', platforms).replaceAll('Pending', 'Follow up'));
  assert.deepEqual(draft.value.split('\n').filter(line => line.startsWith('- ')), [
    '- Hosting — Who on your team holds owner or administrator access?',
    '- Google Analytics 4, Google Tag Manager — Who manages billing and renewals?',
    '- Hosting — Who will remove our access and check that your team can still sign in?'
  ]);
  assert.equal(draft.value.match(/Unverified guidance for Hosting/g).length, 1);
  assert.match(draft.value, /leave out passwords/);
  assert.doesNotMatch(draft.value, /Meta|Demo Bakery|Demo Studio|review\.csv/);
  let copied;
  Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => { copied = text; }}});
  get('#copy-follow-up').click();
  assert.equal(copied, draft.value);
  assert.deepEqual(values(), before);
  mark('Hosting — Ownership', 'Reviewed');
  mark('Hosting — Offboarding', 'N/A');
  assert.doesNotMatch(draft.value, /Hosting|Unverified/);
  mark('Google Analytics 4 — Billing', 'Reviewed');
  assert.doesNotMatch(draft.value, /Analytics/);
  assert.match(draft.value, /Tag Manager/);
  mark('Google Tag Manager — Billing', 'Pending');
  assert.ok(panel.hidden);
  assert.equal(panel.open, false);
  assert.equal(draft.value, '');
});

test('offline and CLI questions share a draft and omit excluded platforms and warnings', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'gtm', 'hosting'].includes(p.id));
  const {window, get, restore} = await restoreFixture(t, platforms);
  window.confirm = () => true;
  const csv = audit('csv', platforms).replaceAll('"Pending"', '"Follow up"');
  const [header, ...rows] = csv.trimEnd().split('\r\n');
  const sorted = [header, ...rows.reverse()].join('\n');
  const {current} = comparisonFiles(t);
  fs.writeFileSync(current, sorted);
  const questions = (...args) => run('questions', '--current', current, ...args);
  await restore(sorted);
  const draft = get('#follow-up-draft');
  assert.equal(questions().stdout, draft.value + '\n');
  assert.match(draft.value, /Unverified guidance for Hosting/);
  get('#follow-up').open = true;
  get('#question-platforms input[value=hosting]').click();
  const selected = questions('--platforms', 'ga4,gtm');
  assert.equal(selected.status, 0, selected.stderr);
  assert.equal(selected.stdout, draft.value + '\n');
  assert.equal(selected.stdout.match(/^- Google Analytics 4, Google Tag Manager — /gm).length, 6);
  assert.doesNotMatch(selected.stdout, /Hosting|Unverified|Demo|sample-|\.csv/);
  let copied;
  Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => { copied = text; }}});
  get('#copy-follow-up').click();
  assert.equal(copied, draft.value);
  get('#question-platforms input[value=ga4]').click();
  get('#question-platforms input[value=gtm]').click();
  assert.equal(draft.value, '');
  assert.ok(get('#copy-follow-up').disabled);
  assert.match(get('#question-status').textContent, /Select a platform/);
  assert.equal(await downloadAudit(window, get), csv);
  assert.equal(fs.readFileSync(current, 'utf8'), sorted);
});

test('question area narrows the draft across selected platforms without changing the audit', async t => {
  const {current, marked} = mergeFiles(t);
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, restore} = await restoreFixture(t, platforms);
  window.confirm = () => true;
  const csv = marked('Follow up', 'Follow up', 'Pending', 'Pending', 'Pending', 'Pending', 'Follow up');
  fs.writeFileSync(current, csv);
  await restore(csv);
  get('#follow-up').open = true;
  const picker = get('#question-area');
  const draft = get('#follow-up-draft');
  const choose = area => {
    picker.value = area;
    picker.dispatchEvent(new window.Event('change'));
  };
  const questions = (...args) => run('questions', '--current', current, '--area', ...args);
  assert.equal(picker.selectedOptions[0].textContent, 'All areas (3)');
  choose('Billing');
  assert.equal(picker.selectedOptions[0].textContent, 'Billing (1)');
  assert.match(draft.value, /Google Analytics 4 — Who manages billing/);
  assert.doesNotMatch(draft.value, /Hosting|Unverified|administrator/);
  assert.equal(questions('billing').stdout, draft.value + '\n');
  choose('Ownership');
  assert.match(draft.value, /Google Analytics 4, Hosting — Who on your team/);
  get('#question-platforms input[value=ga4]').click();
  assert.equal(picker.selectedOptions[0].textContent, 'Ownership (1)');
  assert.match(draft.value, /Unverified guidance for Hosting/);
  assert.doesNotMatch(draft.value, /Analytics|billing/);
  assert.equal(questions('Ownership', '--platforms', 'hosting').stdout, draft.value + '\n');
  choose('Billing');
  assert.equal(draft.value, '');
  assert.ok(get('#copy-follow-up').disabled);
  assert.match(get('#question-status').textContent, /No follow-ups/);
  const empty = questions('billing', '--platforms', 'hosting');
  assert.equal(empty.status, 0);
  assert.equal(empty.stdout, '');
  assert.match(empty.stderr, /No checks marked Follow up.*Billing/);
  assert.equal(await downloadAudit(window, get), csv);
  choose('');
  assert.match(draft.value, /Hosting — Who on your team/);
  assert.doesNotMatch(draft.value, /Analytics/);
  choose('Billing');
  await restore(csv.replaceAll('Pending', 'Follow up'));
  assert.equal(picker.value, 'Billing');
  assert.match(draft.value, /Hosting — Who manages billing/);
  get('#undo-audit').click();
  assert.equal(draft.value, '');
  get('#platforms input[value=ga4]').click();
  get('#builder').requestSubmit();
  assert.equal(picker.value, '');
  assert.match(draft.value, /Hosting — Who on your team/);
  choose('Billing');
  assert.equal(draft.value, '');
});

test('questions --since skips existing follow-ups per platform and area in both drafts', async t => {
  const {base, current, marked} = mergeFiles(t);
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, restore, compare} = await restoreFixture(t, platforms);
  window.confirm = () => true;
  const before = marked('Pending', 'Follow up', 'N/A', 'Reviewed', 'Follow up', 'Pending', 'Follow up');
  const after = marked('Follow up', 'Follow up', 'Follow up', 'Follow up', 'Reviewed', 'Pending', 'Follow up', 'Follow up');
  const [header, ...rows] = before.trimEnd().split('\r\n');
  const sorted = [header, ...rows.reverse()].join('\n');
  fs.writeFileSync(base, sorted);
  fs.writeFileSync(current, after);
  const questions = (...args) => run('questions', '--current', current, '--since', base, ...args);
  await restore(after);
  get('#follow-up').open = true;
  const draft = get('#follow-up-draft');
  const all = draft.value;
  const scope = get('#question-scope');
  scope.value = 'new';
  scope.dispatchEvent(new window.Event('change'));
  assert.equal(draft.value, '');
  assert.ok(get('#copy-follow-up').disabled);
  assert.match(get('#question-status').textContent, /Compare earlier CSV/);
  await compare(sorted);
  const result = questions();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, draft.value + '\n');
  assert.match(draft.value, /Google Analytics 4 — Who on your team/);
  assert.match(draft.value, /Hosting — Who manages billing/);
  assert.match(draft.value, /Unverified guidance for Hosting/);
  assert.doesNotMatch(draft.value, /, Hosting|Demo|\.csv|Who will remove/);
  const area = get('#question-area');
  assert.equal(area.selectedOptions[0].textContent, 'All areas (4)');
  get('#question-platforms input[value=hosting]').click();
  assert.doesNotMatch(draft.value, /Hosting|Unverified/);
  area.value = 'Billing';
  area.dispatchEvent(new window.Event('change'));
  assert.equal(area.selectedOptions[0].textContent, 'Billing (0)');
  assert.ok(get('#copy-follow-up').disabled);
  const empty = questions('--platforms', 'ga4', '--area', 'billing');
  assert.equal(empty.status, 0);
  assert.equal(empty.stdout, '');
  assert.match(empty.stderr, /No checks newly marked Follow up/);
  get('#question-platforms input[value=hosting]').click();
  assert.equal(questions('--area', 'billing').stdout, draft.value + '\n');
  const billing = window.document.querySelectorAll('#audit-platforms select')[7];
  billing.value = 'Reviewed';
  billing.dispatchEvent(new window.Event('change', {bubbles: true}));
  assert.equal(draft.value, '');
  get('#undo-audit').click();
  assert.match(draft.value, /Hosting — Who manages billing/);
  get('#clear-comparison').click();
  assert.equal(scope.value, 'new');
  assert.equal(draft.value, '');
  assert.ok(get('#copy-follow-up').disabled);
  await compare(sorted);
  assert.ok(draft.value);
  await compare('invalid');
  assert.equal(draft.value, '');
  assert.ok(get('#copy-follow-up').disabled);
  scope.value = 'all';
  scope.dispatchEvent(new window.Event('change'));
  area.value = '';
  area.dispatchEvent(new window.Event('change'));
  assert.equal(draft.value, all);
  assert.equal(await downloadAudit(window, get), after);
});

test('questions --since includes added platforms and validates even excluded earlier rows', t => {
  const {base, current, marked} = mergeFiles(t);
  const earlier = audit('csv', loadPlatforms().filter(p => ['ga4', 'gtm'].includes(p.id))).replaceAll('Pending', 'Follow up');
  fs.writeFileSync(base, earlier);
  fs.writeFileSync(current, marked().replaceAll('Pending', 'Follow up'));
  const questions = (...args) => run('questions', '--current', current, '--since', base, ...args);
  const added = questions();
  assert.equal(added.status, 0, added.stderr);
  assert.equal(added.stdout.match(/^- Hosting — /gm).length, 6);
  assert.doesNotMatch(added.stdout, /Google/);
  fs.writeFileSync(base, earlier.replace('Follow up', 'invalid'));
  const invalid = questions('--platforms', 'hosting');
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, '');
  assert.match(invalid.stderr, /Invalid earlier audit/);
});

test('reminders group only repeated follow-ups and keep CLI and offline drafts in sync', async t => {
  const {base, current, marked} = mergeFiles(t);
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, restore, compare} = await restoreFixture(t, platforms);
  window.confirm = () => true;
  const before = marked('Follow up', 'Follow up', 'Pending', 'Follow up', 'Follow up', 'Follow up', 'Pending', 'Follow up');
  const after = marked('Follow up', 'Follow up', 'Follow up', 'Reviewed', 'Pending', 'N/A', 'Follow up', 'Follow up');
  const [header, ...rows] = before.trimEnd().split('\r\n');
  const sorted = [header, ...rows.reverse()].join('\n');
  fs.writeFileSync(base, sorted);
  fs.writeFileSync(current, after);
  const reminders = (...args) => run('questions', '--current', current, '--reminders', base, ...args);
  await restore(after);
  const draft = get('#follow-up-draft');
  const scope = get('#question-scope');
  const area = get('#question-area');
  scope.value = 'reminders';
  scope.dispatchEvent(new window.Event('change'));
  assert.equal(draft.value, '');
  assert.ok(get('#copy-follow-up').disabled);
  await compare(sorted);
  const result = reminders();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, draft.value + '\n');
  assert.match(draft.value, /Could you share an update/);
  assert.match(draft.value, /Google Analytics 4 — Who on your team/);
  assert.match(draft.value, /Google Analytics 4, Hosting — Who manages billing/);
  assert.equal(draft.value.match(/^- /gm).length, 2);
  assert.match(draft.value, /Unverified guidance for Hosting/);
  assert.doesNotMatch(draft.value, /Demo|\.csv|sample-/);
  assert.equal(area.selectedOptions[0].textContent, 'All areas (3)');
  get('#question-platforms input[value=hosting]').click();
  area.value = 'Billing';
  area.dispatchEvent(new window.Event('change'));
  assert.equal(reminders('--platforms', 'ga4', '--area', 'billing').stdout, draft.value + '\n');
  assert.doesNotMatch(draft.value, /Hosting|Unverified|Who on your team/);
  const billing = window.document.querySelectorAll('#audit-platforms select')[1];
  billing.value = 'Reviewed';
  billing.dispatchEvent(new window.Event('change', {bubbles: true}));
  assert.equal(draft.value, '');
  assert.ok(get('#copy-follow-up').disabled);
  get('#undo-audit').click();
  assert.match(draft.value, /Google Analytics 4 — Who manages billing/);
  await compare('invalid');
  assert.equal(draft.value, '');
  assert.ok(get('#copy-follow-up').disabled);
  assert.equal(await downloadAudit(window, get), after);
});

test('reminders exclude added platforms and reject conflicting flags or invalid earlier rows', t => {
  const {base, current, marked} = mergeFiles(t);
  const earlier = audit('csv', loadPlatforms().filter(p => p.id === 'ga4')).replaceAll('Pending', 'Follow up');
  fs.writeFileSync(base, earlier);
  fs.writeFileSync(current, marked().replaceAll('Pending', 'Follow up'));
  const reminders = (...args) => run('questions', '--current', current, '--reminders', base, ...args);
  const empty = reminders('--platforms', 'hosting');
  assert.equal(empty.status, 0);
  assert.equal(empty.stdout, '');
  assert.match(empty.stderr, /No checks marked Follow up in both reviews/);
  const conflict = reminders('--since', base);
  assert.equal(conflict.status, 2);
  assert.equal(conflict.stdout, '');
  assert.match(conflict.stderr, /either --since or --reminders/);
  fs.writeFileSync(base, earlier.replace('Follow up', 'invalid'));
  const invalid = reminders('--platforms', 'hosting');
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, '');
  assert.match(invalid.stderr, /Invalid earlier audit/);
});

test('questions rejects unknown areas and malformed rows outside the requested area', t => {
  const {current, marked} = mergeFiles(t);
  const csv = marked('Reviewed', 'Follow up');
  fs.writeFileSync(current, csv);
  const questions = area => run('questions', '--current', current, '--area', area);
  const unknown = questions('biling');
  assert.equal(unknown.status, 2);
  assert.equal(unknown.stdout, '');
  assert.match(unknown.stderr, /Ownership, Billing, Access, Security, Offboarding, Evidence/);
  fs.writeFileSync(current, csv.replace('Reviewed', 'DemoCell'));
  const invalid = questions('billing');
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, '');
  assert.doesNotMatch(invalid.stderr, /DemoCell/);
});

test('question selection survives edits, undo and restore without falling back to other platforms', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, restore} = await restoreFixture(t, platforms);
  window.confirm = () => true;
  const blank = audit('csv', platforms);
  const hostingOnly = blank.replace(/"Pending","Unverified guidance"/g, '"Follow up","Unverified guidance"');
  await restore(hostingOnly);
  get('#follow-up').open = true;
  get('#question-platforms input[value=hosting]').click();
  const draft = get('#follow-up-draft');
  assert.equal(draft.value, '');
  assert.match(get('#question-status').textContent, /No follow-ups/);
  const first = get('#audit-platforms select');
  first.value = 'Follow up';
  first.dispatchEvent(new window.Event('change'));
  assert.match(draft.value, /Google Analytics 4/);
  assert.doesNotMatch(draft.value, /Hosting/);
  get('#undo-audit').click();
  assert.equal(draft.value, '');
  assert.ok(get('#copy-follow-up').disabled);
  await restore(blank.replaceAll('Pending', 'Follow up'));
  assert.doesNotMatch(draft.value, /Hosting/);
  assert.equal(get('#copy-follow-up').disabled, false);
  get('#platforms input[value=ga4]').click();
  get('#builder').requestSubmit();
  assert.equal(get('#follow-up').open, false);
  assert.ok(get('#question-selection').hidden);
  assert.match(draft.value, /Unverified guidance for Hosting/);
});

test('questions distinguishes no follow-ups from invalid input and checks even excluded rows', t => {
  const {current, marked} = mergeFiles(t);
  const csv = marked('Reviewed', 'N/A', 'Pending', 'Reviewed', 'Pending', 'Pending', 'Follow up');
  fs.writeFileSync(current, csv);
  const questions = ids => run('questions', '--current', current, '--platforms', ids);
  const empty = questions('ga4');
  assert.equal(empty.status, 0);
  assert.equal(empty.stdout, '');
  assert.match(empty.stderr, /No checks marked Follow up/);
  for (const ids of ['hosting,gtm', 'hosting,hosting', 'unknown']) {
    const result = questions(ids);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
  }
  fs.writeFileSync(current, csv.replace('Reviewed', 'DemoCell'));
  const invalid = questions('hosting');
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, '');
  assert.doesNotMatch(invalid.stderr, /sample-|DemoCell/);
});

test('restored follow-ups cover every area, support manual copy and clear on a new guide', async t => {
  const platforms = loadPlatforms().filter(p => p.id === 'ga4');
  const {window, get, restore} = await restoreFixture(t, platforms);
  window.confirm = () => true;
  const csv = audit('csv', platforms);
  await restore(csv.replaceAll('Pending', 'Follow up'));
  const draft = get('#follow-up-draft');
  const questions = draft.value.split('\n').filter(line => line.startsWith('- '));
  assert.equal(questions.length, get('#audit-platforms').querySelectorAll('select').length);
  assert.ok(questions.every(line => /^- Google Analytics 4 — .+\?$/.test(line)));
  assert.equal(new Set(questions).size, questions.length);
  get('#follow-up').open = true;
  get('#copy-follow-up').click();
  assert.equal(window.document.activeElement, draft);
  assert.equal(draft.selectionStart, 0);
  assert.equal(draft.selectionEnd, draft.value.length);
  await restore(csv);
  assert.equal(draft.value, '');
  assert.ok(get('#follow-up').hidden);
  await restore(csv.replace('Pending', 'Follow up'));
  assert.match(draft.value, /owner or administrator/);
  get('#client').value = 'Another Bakery';
  get('#builder').requestSubmit();
  assert.ok(get('#follow-up').hidden);
  assert.equal(draft.value, '');
});

test('compare matches sorted rows without replacing marks and copies only changes with warnings', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, compare, values} = await restoreFixture(t, platforms);
  const select = get('#audit-platforms select');
  select.value = 'Reviewed';
  select.dispatchEvent(new window.Event('change'));
  const before = values();
  const counts = get('#audit-counts').textContent;
  const [header, ...rows] = audit('csv', platforms).trimEnd().split('\r\n');
  rows[0] = rows[0].replace('Pending', 'Follow up');
  rows[7] = rows[7].replace('Pending', 'N/A');
  await compare([header, ...rows.reverse()].join('\n'));
  assert.deepEqual(values(), before);
  assert.equal(get('#audit-counts').textContent, counts);
  assert.equal(get('#comparison').hidden, false);
  assert.match(get('#comparison-summary').textContent, /review\.csv · 2 of 12/);
  const expected = [
    'Audit changes (earlier CSV → current review)',
    '- Google Analytics 4 — Ownership: Follow up → Reviewed',
    '- Hosting (Unverified guidance) — Billing: N/A → Pending'
  ].join('\n');
  assert.equal(get('#changes').value, expected);
  let copied;
  Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => { copied = text; }}});
  get('#copy-changes').click();
  assert.equal(copied, expected);
  select.value = 'Follow up';
  select.dispatchEvent(new window.Event('change'));
  assert.doesNotMatch(get('#changes').value, /Analytics/);
  assert.match(get('#comparison-summary').textContent, /1 of 12/);
  get('#clear-comparison').click();
  assert.equal(get('#comparison').hidden, true);
  assert.equal(get('#changes').value, '');
  assert.equal(select.value, 'Follow up');
});

test('open in both reviews stays separate from changes and clears stale copies', async t => {
  const platforms = loadPlatforms().filter(p => p.id === 'hosting');
  const {window, get, compare, restore} = await restoreFixture(t, platforms);
  const csv = audit('csv', platforms).replace('Pending', 'Follow up').replaceAll('Pending', 'N/A');
  window.confirm = () => true;
  await restore(csv);
  await compare(csv);
  const panel = get('#still-open');
  const list = get('#still-open-list');
  assert.match(get('#comparison-summary').textContent, /0 of 6 shared checks changed · 1 open in both reviews/);
  assert.equal(get('#changes').value, '');
  assert.equal(panel.hidden, false);
  panel.open = true;
  assert.equal(list.value, [
    'Open in both reviews (earlier CSV → current review)',
    '- Hosting (Unverified guidance) — Ownership: Follow up'
  ].join('\n'));
  let copied;
  Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => { copied = text; }}});
  get('#copy-still-open').click();
  assert.equal(copied, list.value);
  const select = get('#audit-platforms select');
  function edit(mark) {
    select.value = mark;
    select.dispatchEvent(new window.Event('change'));
  }
  edit('Pending');
  assert.match(list.value, /Ownership: Follow up → Pending/);
  assert.ok(panel.open);
  edit('Reviewed');
  assert.match(get('#comparison-summary').textContent, /0 open in both reviews/);
  assert.ok(panel.hidden && !panel.open);
  assert.equal(list.value, '');
  edit('Follow up');
  assert.equal(list.value, copied);
  get('#clear-comparison').click();
  assert.ok(panel.hidden);
  assert.equal(list.value, '');
  await compare(csv);
  await compare(csv.replace('Follow up', 'Invalid'));
  assert.equal(list.value, '');
});

test('reopened checks copy separately and follow edits, undo and comparison resets', async t => {
  const platforms = loadPlatforms().filter(p => p.id === 'hosting');
  const {window, get, compare} = await restoreFixture(t, platforms);
  const earlier = audit('csv', platforms).replace('Pending', 'N/A');
  await compare(earlier);
  const panel = get('#reopened');
  const list = get('#reopened-list');
  assert.equal(panel.hidden, false);
  assert.match(get('#comparison-summary').textContent, /5 open in both reviews · 1 reopened/);
  assert.doesNotMatch(get('#still-open-list').value, /Ownership/);
  panel.open = true;
  let copied;
  Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => { copied = text; }}});
  get('#copy-reopened').click();
  assert.equal(copied, [
    'Reopened checks (earlier CSV → current review)',
    '- Hosting (Unverified guidance) — Ownership: N/A → Pending'
  ].join('\n'));
  const select = get('#audit-platforms select');
  select.value = 'Reviewed';
  select.dispatchEvent(new window.Event('change'));
  assert.ok(panel.hidden && !panel.open);
  assert.equal(list.value, '');
  get('#undo-audit').click();
  assert.equal(list.value, copied);
  get('#clear-comparison').click();
  assert.equal(list.value, '');
  await compare(earlier);
  await compare(earlier.replace('N/A', 'Invalid'));
  assert.ok(panel.hidden);
  assert.equal(list.value, '');
});

test('offline closed checks update counts and copied text after filtering, edits and undo', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, compare, restore} = await restoreFixture(t, platforms);
  window.confirm = () => true;
  const csv = audit('csv', platforms);
  await restore(csv.replace('Pending', 'Reviewed').replace('"Pending","Unverified guidance"', '"N/A","Unverified guidance"'));
  await compare(csv.replace('"Pending","Unverified guidance"', '"Follow up","Unverified guidance"'));
  const panel = get('#closed');
  const list = get('#closed-list');
  assert.equal(panel.hidden, false);
  assert.match(get('#comparison-summary').textContent, /2 closed \(1 Reviewed · 1 N\/A\)/);
  assert.match(list.value, /Google Analytics 4 — Ownership: Pending → Reviewed/);
  get('#comparison-platforms input[value=ga4]').click();
  const area = get('#comparison-area');
  area.value = 'Ownership';
  area.dispatchEvent(new window.Event('change'));
  let copied;
  Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => { copied = text; }}});
  get('#copy-closed').click();
  assert.equal(copied, [
    'Newly closed checks (earlier CSV → current review)',
    'Selected platforms only.', 'Area: Ownership', '0 Reviewed · 1 N/A',
    '- Hosting (Unverified guidance) — Ownership: Follow up → N/A'
  ].join('\n'));
  panel.open = true;
  const ownership = window.document.querySelectorAll('#audit-platforms select')[6];
  ownership.value = 'Pending';
  ownership.dispatchEvent(new window.Event('change'));
  assert.ok(panel.hidden && !panel.open);
  assert.equal(list.value, '');
  get('#undo-audit').click();
  assert.equal(list.value, copied);
  get('#comparison-platforms input[value=hosting]').click();
  assert.equal(list.value, '');
  get('#comparison-platforms input[value=hosting]').click();
  assert.equal(list.value, copied);
  get('#clear-comparison').click();
  assert.ok(panel.hidden);
  assert.equal(list.value, '');
});

test('offline comparison task sheets match CLI filters, preview completion and track undo', async t => {
  const {earlier, current, compare} = comparisonFiles(t);
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, compare: load, chooseFile, values} = await restoreFixture(t, platforms);
  const before = sortedHostingCsv('ga4', ['Reviewed', 'N/A', 'Pending', 'Pending', 'Pending', 'Pending']);
  fs.writeFileSync(earlier, before);
  fs.writeFileSync(current, audit('csv', platforms));
  await load(before);
  const change = (selector, value) => {
    get(selector).value = value;
    get(selector).dispatchEvent(new window.Event('change', {bubbles: true}));
  };
  change('#comparison-area', 'Billing');
  get('#comparison-platforms input[value=ga4]').click();
  const sheet = async id => {
    const result = compare('--' + id, '--area', 'billing', '--platforms', 'hosting', '--format', 'task-csv');
    assert.equal(result.status, 0, result.stderr);
    const csv = await downloadAudit(window, get, '#tasks-' + id, 'ownfirst-' + id + '-tasks-selected-billing.csv');
    assert.equal(csv, result.stdout);
    return csv;
  };
  const csv = await sheet('reopened');
  assert.ok(get('#tasks-still-open').disabled);
  change('#report-view', 'tasks');
  await chooseFile(get('#task-file'), csv.replace(',""\r\n', ',x\r\n'));
  assert.equal(get('#task-list input:checked').value, '7');
  assert.ok(!warnsOnExit(window));
  get('#review-tasks').click();
  assert.equal(values()[7], 'Reviewed');
  assert.ok(get('#tasks-reopened').disabled && !get('#tasks-reopened').onclick);
  get('#undo-audit').click();
  assert.equal(await sheet('reopened'), csv);
  const next = before.replace('N/A', 'Follow up');
  fs.writeFileSync(earlier, next);
  await load(next);
  change('#comparison-area', 'Billing');
  get('#comparison-platforms input[value=ga4]').click();
  await sheet('still-open');
  get('#clear-comparison').click();
  for (const id of ['reopened', 'still-open']) {
    const button = get('#tasks-' + id);
    assert.ok(button.hidden && button.disabled && !button.onclick);
  }
});

test('offline comparison CSVs match CLI filters, track edits and clear stale downloads', async t => {
  const {earlier, current, compare} = comparisonFiles(t);
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, compare: load} = await restoreFixture(t, platforms);
  const before = sortedHostingCsv('ga4', ['Pending', 'N/A', 'Pending', 'Pending', 'Pending', 'Pending']);
  fs.writeFileSync(earlier, before);
  fs.writeFileSync(current, audit('csv', platforms));
  await load(before);
  const change = (field, value) => {
    field.value = value;
    field.dispatchEvent(new window.Event('change', {bubbles: true}));
  };
  change(get('#comparison-area'), 'Billing');
  get('#comparison-platforms input[value=ga4]').click();
  const check = async id => {
    const flags = id === 'changes' ? [] : ['--' + id];
    const expected = compare('--format', 'csv', '--platforms', 'hosting', '--area', 'billing', ...flags);
    assert.equal(expected.status, 0, expected.stderr);
    const button = '#download-' + id;
    assert.ok(!get(button).hidden && !get(button).disabled);
    assert.equal(await downloadAudit(window, get, button, 'ownfirst-' + id + '-selected-billing.csv'), expected.stdout);
  };
  await check('changes');
  await check('reopened');
  const billing = window.document.querySelectorAll('#audit-platforms select')[7];
  change(billing, 'N/A');
  assert.ok(get('#download-changes').hidden && get('#download-reopened').disabled);
  get('#undo-audit').click();
  await check('reopened');
  const open = before.replace('N/A', 'Pending');
  fs.writeFileSync(earlier, open);
  await load(open);
  change(get('#comparison-area'), 'Billing');
  get('#comparison-platforms input[value=ga4]').click();
  await check('still-open');
  change(billing, 'Reviewed');
  fs.writeFileSync(current, before.replace('N/A', 'Reviewed'));
  await check('closed');
  assert.match(get('#save-status').textContent, /1 unsaved change/);
  get('#comparison-platforms input[value=hosting]').click();
  assert.ok(get('#download-closed').disabled);
  get('#comparison-platforms input[value=hosting]').click();
  await check('closed');
  await load('invalid');
  for (const id of ['changes', 'still-open', 'reopened', 'closed']) {
    const button = get('#download-' + id);
    assert.ok(button.hidden && button.disabled);
  }
});

test('offline comparison separates platform changes from live edits to shared checks', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting', 'meta'].includes(p.id));
  const {window, get, compare, values} = await restoreFixture(t, platforms);
  get('input[value="ga4"]').click();
  get('#builder').requestSubmit();
  const ownership = get('#audit-platforms select');
  ownership.value = 'Reviewed';
  ownership.dispatchEvent(new window.Event('change'));
  const original = values();
  const [header, ...rows] = audit('csv', platforms.slice(0, 2)).trimEnd().split('\r\n');
  rows[6] = rows[6].replace('Pending', 'Follow up');
  await compare([header, ...rows.reverse()].join('\n'));
  assert.deepEqual(values(), original);
  assert.match(get('#comparison-summary').textContent, /1 of 6 shared checks changed/);
  const expected = [
    'Audit changes (earlier CSV → current review)',
    '1 of 6 shared checks changed', '',
    'Added to the audit', '- Meta Business Portfolio (Unverified guidance)', '',
    'Removed from the audit', '- Google Analytics 4', '',
    'Changed checks', '- Hosting (Unverified guidance) — Ownership: Follow up → Reviewed'
  ].join('\n');
  let copied;
  Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => { copied = text; }}});
  get('#copy-changes').click();
  assert.equal(copied, expected);
  ownership.value = 'Follow up';
  ownership.dispatchEvent(new window.Event('change'));
  assert.match(get('#changes').value, /0 of 6 shared checks changed/);
  assert.doesNotMatch(get('#changes').value, /Changed checks|Ownership/);
  assert.equal(get('#copy-changes').hidden, false);
});

test('offline comparison limits all copies to selected platforms without changing the audit or draft', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'gtm', 'hosting', 'meta'].includes(p.id));
  const {window, get, compare, values} = await restoreFixture(t, platforms);
  get('#platforms input[value=gtm]').click();
  get('#builder').requestSubmit();
  const mark = get('#audit-platforms select');
  mark.value = 'Follow up';
  mark.dispatchEvent(new window.Event('change'));
  const earlier = audit('csv', platforms.filter(p => p.id !== 'meta'))
    .split('\r\n').map(row => row.includes('"Billing"') ? row.replace('Pending', 'Reviewed') : row).join('\r\n');
  await compare(earlier);
  const toggle = id => get('#comparison-platforms input[value=' + id + ']').click();
  const original = values();
  const draft = get('#follow-up-draft').value;
  assert.match(draft, /Google Analytics 4/);
  toggle('ga4');
  toggle('meta');
  assert.match(get('#changes').value, /Removed from the audit\n- Google Tag Manager/);
  toggle('gtm');
  assert.match(get('#comparison-summary').textContent, /1 of 6 shared checks changed · 5 open in both reviews · 1 reopened/);
  let copied;
  Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => { copied = text; }}});
  for (const id of ['changes', 'still-open', 'reopened']) {
    copied = '';
    get('#copy-' + id).click();
    assert.match(copied, /Selected platforms only\.\n- Hosting \(Unverified guidance\)/);
    assert.doesNotMatch(copied, /Google|Meta|review\.csv|Demo/);
  }
  get('#undo-audit').click();
  assert.doesNotMatch(get('#changes').value, /Google/);
  get('#redo-audit').click();
  toggle('hosting');
  assert.match(get('#comparison-summary').textContent, /Select a platform/);
  assert.ok(get('#copy-changes').hidden && get('#still-open').hidden && get('#reopened').hidden);
  for (const id of ['changes', 'still-open-list', 'reopened-list']) assert.equal(get('#' + id).value, '');
  assert.deepEqual(values(), original);
  assert.equal(get('#follow-up-draft').value, draft);
  await compare(earlier);
  assert.match(get('#comparison-summary').textContent, /3 of 12 shared checks changed/);
  assert.match(get('#changes').value, /Meta[\s\S]*Google Tag Manager/);
  get('#clear-comparison').click();
  assert.equal(get('#comparison-platforms').childElementCount, 0);
});

test('offline area comparison updates all copies, clears stale lists and resets on reload', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, compare, values} = await restoreFixture(t, platforms);
  const earlier = audit('csv', platforms).replace('Pending', 'Reviewed').replace('Pending', 'N/A');
  await compare(earlier);
  const original = values();
  const report = get('#report-text').value;
  const picker = get('#comparison-area');
  const choose = area => {
    picker.value = area;
    picker.dispatchEvent(new window.Event('change'));
  };
  choose('Billing');
  assert.match(get('#comparison-summary').textContent, /1 of 2 shared checks changed · 1 open in both reviews · 1 reopened/);
  let copied;
  Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => { copied = text; }}});
  for (const id of ['changes', 'still-open', 'reopened']) {
    copied = '';
    get('#copy-' + id).click();
    assert.match(copied, /Area: Billing\n- .* — Billing:/);
    assert.doesNotMatch(copied, /Ownership|Evidence|Access|Security|Offboarding|review\.csv|Demo/);
  }
  get('#comparison-platforms input[value=ga4]').click();
  assert.match(get('#still-open-list').value, /Selected platforms only\.\nArea: Billing\n- Hosting/);
  assert.equal(get('#reopened-list').value, '');
  assert.equal(get('#changes').value, '');
  assert.deepEqual(values(), original);
  assert.equal(get('#report-text').value, report);
  const billing = window.document.querySelectorAll('#audit-platforms select')[7];
  billing.value = 'Reviewed';
  billing.dispatchEvent(new window.Event('change'));
  assert.equal(get('#still-open-list').value, '');
  assert.match(get('#changes').value, /Billing: Pending → Reviewed/);
  get('#undo-audit').click();
  assert.match(get('#comparison-summary').textContent, /0 of 1 shared check changed/);
  await compare(earlier);
  assert.equal(picker.value, '');
  assert.match(get('#comparison-summary').textContent, /2 of 12 shared checks changed/);
});

test('disjoint audits can be compared but cannot replace or merge marks', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {get, compare, restore, merge, values} = await restoreFixture(t, platforms);
  get('input[value="hosting"]').click();
  get('#builder').requestSubmit();
  const original = values();
  const csv = audit('csv', [platforms[1]]).replaceAll('Pending', 'Reviewed');
  await compare(csv);
  assert.match(get('#comparison-summary').textContent, /No platforms in common/);
  assert.match(get('#changes').value, /Added to the audit\n- Google Analytics 4\n\nRemoved from the audit\n- Hosting \(Unverified guidance\)/);
  assert.doesNotMatch(get('#changes').value, /Reviewed|0 of 0|review\.csv|Demo/);
  for (const read of [restore, merge]) {
    await read(csv);
    assert.match(get('#restore-status').textContent, /same platforms/);
    assert.ok(get('#merge-preview').hidden);
    assert.deepEqual(values(), original);
  }
  for (const invalid of [csv.trimEnd().split('\r\n').slice(0, -1).join('\n'), csv.replace('Unverified guidance', '')]) {
    await compare(invalid);
    assert.match(get('#restore-status').textContent, /all six checks/);
    assert.ok(get('#comparison').hidden);
    assert.equal(get('#changes').value, '');
    assert.deepEqual(values(), original);
  }
});

test('equal marks, invalid comparisons, restores and new guides clear stale changes', async t => {
  const platforms = loadPlatforms().slice(0, 1);
  const {window, get, compare, restore, values} = await restoreFixture(t, platforms);
  const csv = audit('csv', platforms);
  const earlier = csv.replace('Pending', 'Reviewed');
  await compare(csv);
  assert.match(get('#comparison-summary').textContent, /0 of 6/);
  assert.equal(get('#copy-changes').hidden, true);
  await compare(earlier);
  assert.equal(get('#copy-changes').hidden, false);
  await compare(earlier.replace('Reviewed', 'Unknown'));
  assert.match(get('#restore-status').textContent, /No marks changed/);
  assert.equal(get('#comparison').hidden, true);
  assert.equal(get('#changes').value, '');
  assert.ok(values().every(mark => mark === 'Pending'));
  await compare(earlier);
  window.confirm = () => false;
  await restore(earlier);
  assert.match(get('#changes').value, /Reviewed → Pending/);
  window.confirm = () => true;
  await restore(earlier);
  assert.equal(get('#comparison').hidden, true);
  assert.equal(values()[0], 'Reviewed');
  await compare(csv);
  assert.match(get('#changes').value, /Pending → Reviewed/);
  get('#client').value = 'Another Bakery';
  get('#builder').requestSubmit();
  assert.equal(get('#comparison').hidden, true);
  assert.equal(get('#comparison-summary').textContent, '');
  assert.equal(get('#changes').value, '');
});

test('a newer comparison supersedes an unfinished restore and edits cancel stale reads', async t => {
  const platforms = loadPlatforms().slice(0, 1);
  const {window, get, compare, restore, values} = await restoreFixture(t, platforms);
  const earlier = audit('csv', platforms).replace('Pending', 'Reviewed');
  await Promise.all([restore(earlier), compare(earlier)]);
  assert.equal(values()[0], 'Pending');
  assert.match(get('#changes').value, /Reviewed → Pending/);
  const pending = compare(earlier);
  const select = get('#audit-platforms select');
  select.value = 'Follow up';
  select.dispatchEvent(new window.Event('change'));
  await pending;
  assert.equal(get('#comparison').hidden, true);
  assert.equal(values()[0], 'Follow up');
});

test('offline restore matches sorted spreadsheet rows to all platforms and re-exports the marks', async t => {
  const platforms = loadPlatforms();
  platforms[0].name = 'Demo, "Studio"';
  const {window, get, restore, values} = await restoreFixture(t, platforms);
  const marks = ['Reviewed', 'N/A', 'Pending', 'Follow up'];
  let index = 0;
  const original = audit('csv', platforms).replaceAll('"Pending"', () => '"' + marks[index++ % 4] + '"');
  const [header, ...rows] = original.trimEnd().split('\r\n');
  const sorted = '\uFEFF' + [header, ...rows.reverse()].join('\n').replaceAll('"Reviewed"', 'Reviewed').replaceAll(/,""$/gm, ',');
  const prompts = [];
  window.confirm = message => { prompts.push(message); return true; };
  const guide = get('#guide').value;
  await restore(sorted);
  assert.equal(prompts.length, 1);
  assert.match(prompts[0], /Demo Bakery.*no client name/);
  assert.match(prompts[0], /Pending: 13 · Reviewed: 14 · Follow up: 13 · N\/A: 14/);
  assert.equal(get('#audit-counts').textContent, 'Pending: 13 · Reviewed: 14 · Follow up: 13 · N/A: 14');
  assert.match(get('#restore-status').textContent, /Restored 54 checks/);
  assert.deepEqual(values(), Array.from({length: 54}, (_, i) => marks[i % 4]));
  assert.equal(get('#guide').value, guide);
  assert.equal(await downloadAudit(window, get), original);
});

async function downloadAudit(window, get, button = '#download-audit', expectedFilename) {
  let blob;
  let filename;
  window.URL.createObjectURL = value => { blob = value; return 'blob:example'; };
  window.URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = function () { filename = this.download; };
  get(button).click();
  if (expectedFilename) assert.equal(filename, expectedFilename);
  const reader = new window.FileReader();
  const exported = new Promise((resolve, reject) => {
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
  });
  reader.readAsText(blob);
  return exported;
}

test('invalid, mismatched and canceled imports preserve all marks and counts', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, restore, values} = await restoreFixture(t, platforms);
  const csv = audit('csv', platforms);
  const select = get('#audit-platforms select');
  select.value = 'Follow up';
  select.dispatchEvent(new window.Event('change'));
  const before = values();
  const totals = get('#audit-counts').textContent;
  let confirmations = 0;
  window.confirm = () => { confirmations++; return false; };
  const lines = csv.trimEnd().split('\r\n');
  for (const invalid of [
    '', audit('csv'), csv.replace('status', 'result'), csv.replace('Pending', 'Done'),
    csv.replace('Unverified guidance', ''), csv.replace('Google Analytics 4', 'Other'),
    csv.replace('Identify', 'Changed'), csv.replace('"Ownership"', '"Ownership'),
    lines.slice(0, -1).join('\n'), [...lines.slice(0, -1), lines[1]].join('\n'),
    csv + lines[1], csv.trimEnd() + ',extra', 'x'.repeat(128 * 1024 + 1)
  ]) {
    await restore(invalid);
    assert.match(get('#restore-status').textContent, /No marks changed|128 KB/);
    assert.equal(confirmations, 0);
    assert.deepEqual(values(), before);
    assert.equal(get('#audit-counts').textContent, totals);
  }
  await restore(csv);
  assert.equal(confirmations, 1);
  assert.match(get('#restore-status').textContent, /canceled/);
  assert.deepEqual(values(), before);
  assert.equal(get('#audit-counts').textContent, totals);
});

test('a pending CSV read cannot overwrite a newer edit or a different guide', async t => {
  const platforms = loadPlatforms().slice(0, 1);
  const {window, get, restore, values} = await restoreFixture(t, platforms);
  const csv = audit('csv', platforms).replaceAll('Pending', 'Reviewed');
  let confirmations = 0;
  window.confirm = () => { confirmations++; return true; };
  const first = restore(csv);
  const select = get('#audit-platforms select');
  select.value = 'N/A';
  select.dispatchEvent(new window.Event('change'));
  await first;
  assert.equal(values()[0], 'N/A');
  assert.equal(confirmations, 0);
  const second = restore(csv);
  get('#client').value = 'Another Bakery';
  get('#builder').requestSubmit();
  await second;
  assert.equal(confirmations, 1); // Only the existing prompt to discard the previous guide.
  assert.ok(values().every(mark => mark === 'Pending'));
  assert.match(get('#guide').value, /Another Bakery/);
});

function warnsOnExit(window) {
  const event = new window.Event('beforeunload', {cancelable: true});
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

test('unsaved edits follow the full CSV across filters, assignment exports and history', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, compare} = await restoreFixture(t, platforms);
  const panel = get('#unsaved-audit');
  const list = get('#unsaved-list');
  const mark = get('#audit-platforms select');
  const change = value => {
    mark.value = value;
    mark.dispatchEvent(new window.Event('change'));
  };
  assert.ok(panel.hidden);
  assert.equal(warnsOnExit(window), false);
  change('Reviewed');
  change('Follow up');
  get('#audit-area').value = 'Billing';
  get('#audit-area').dispatchEvent(new window.Event('change'));
  await compare(audit('csv', platforms).replace('Pending', 'Follow up'));
  get('[name=assigned][value=ga4]').click();
  await downloadAudit(window, get, '#download-assignment');
  assert.equal(warnsOnExit(window), true);
  assert.equal(panel.hidden, false);
  assert.equal(list.textContent, 'Google Analytics 4 — Ownership: Pending → Follow up');
  assert.match(get('#save-status').textContent, /^1 unsaved change\./);
  panel.open = true;
  await downloadAudit(window, get);
  assert.equal(warnsOnExit(window), false);
  assert.ok(panel.hidden && !panel.open);
  assert.equal(list.textContent, '');
  assert.match(get('#save-status').textContent, /Check that the download finished/);
  get('#undo-audit').click();
  assert.match(list.textContent, /Follow up → Reviewed/);
  assert.equal(warnsOnExit(window), true);
  get('#redo-audit').click();
  assert.equal(warnsOnExit(window), false);
  change('Pending');
  assert.equal(warnsOnExit(window), true);
  change('Follow up');
  assert.equal(warnsOnExit(window), false);
});

test('revert restores selected marks from the full CSV and keeps later edits across filters and history', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, restore, compare, values} = await restoreFixture(t, platforms);
  const {marked} = mergeFiles(t);
  window.confirm = () => true;
  await restore(marked('Follow up', 'Pending', 'Pending', 'Pending', 'Pending', 'Pending', 'N/A'));
  const controls = window.document.querySelectorAll('#audit-platforms select');
  const change = (control, value) => {
    control.value = value;
    control.dispatchEvent(new window.Event('change'));
  };
  change(controls[0], 'Reviewed');
  change(controls[6], 'Follow up');
  change(controls[1], 'Reviewed');
  const edited = values();
  change(get('#audit-area'), 'Billing');
  await compare(marked());
  const panel = get('#unsaved-audit');
  panel.open = true;
  const revert = get('#revert-marks');
  assert.ok(revert.disabled);
  get('#unsaved-list li:first-child label').click();
  get('#unsaved-list li:last-child label').click();
  assert.equal(revert.textContent, 'Revert selected marks (2)');
  assert.deepEqual(values(), edited);
  revert.click();
  const reverted = edited.slice();
  reverted[0] = 'Follow up';
  reverted[6] = 'N/A';
  assert.deepEqual(values(), reverted);
  assert.equal(get('#audit-area').value, 'Billing');
  assert.equal(get('#unsaved-list').textContent, 'Google Analytics 4 — Billing: Pending → Reviewed');
  assert.ok(revert.disabled && warnsOnExit(window));
  assert.equal(window.document.activeElement, get('#unsaved-audit summary'));
  assert.match(get('#changes').value, /Ownership: Pending → N\/A/);
  assert.match(get('#follow-up-draft').value, /Google Analytics 4/);
  assert.doesNotMatch(get('#follow-up-draft').value, /Hosting/);
  assert.equal(get('#undo-audit').textContent, 'Undo revert');
  get('#undo-audit').click();
  assert.deepEqual(values(), edited);
  get('#redo-audit').click();
  assert.deepEqual(values(), reverted);
  assert.equal(await downloadAudit(window, get), marked('Follow up', 'Reviewed', 'Pending', 'Pending', 'Pending', 'Pending', 'N/A'));
});

test('revert clears stale choices and respects a new export, platform changes and fresh marks', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, values} = await restoreFixture(t, platforms);
  const revert = get('#revert-marks');
  const changeFirst = value => {
    const control = get('#audit-platforms select');
    control.value = value;
    control.dispatchEvent(new window.Event('change'));
  };
  changeFirst('Reviewed');
  get('#unsaved-list input').click();
  changeFirst('Follow up');
  assert.ok(revert.disabled && !get('#unsaved-list input').checked);
  get('#unsaved-list input').click();
  revert.click();
  assert.equal(values()[0], 'Pending');
  assert.equal(warnsOnExit(window), false);
  assert.equal(window.document.activeElement, get('#undo-audit'));
  get('#undo-audit').click();
  get('#unsaved-list input').click();
  await downloadAudit(window, get);
  assert.ok(revert.disabled && get('#unsaved-audit').hidden);
  get('[name=platform][value=hosting]').click();
  get('#builder').requestSubmit();
  assert.ok(revert.hidden && !get('#unsaved-list input'));
  changeFirst('N/A');
  assert.equal(get('#unsaved-list input').checked, false);
  get('#unsaved-list input').click();
  revert.click();
  assert.equal(values()[0], 'Follow up');
  assert.equal(get('#unsaved-list').textContent, 'Removed Hosting from the audit');
  assert.ok(revert.hidden && warnsOnExit(window));
});

test('resume and restore set the baseline only after confirmation, including after a merge', async t => {
  const platforms = loadPlatforms().filter(p => p.id === 'ga4');
  const {window, get, resume, chooseFile} = await setupFixture(t, platforms);
  const blank = audit('csv', platforms);
  const marked = blank.replace('Pending', 'Reviewed');
  window.confirm = () => true;
  await resume(marked);
  assert.equal(warnsOnExit(window), false);
  assert.match(get('#save-status').textContent, /Matches the loaded/);
  await chooseFile(get('#merge-file'), blank.replaceAll('Pending', 'Follow up'));
  assert.equal(warnsOnExit(window), false);
  get('#fill-pending').click();
  assert.equal(warnsOnExit(window), true);
  assert.equal(get('#unsaved-list').children.length, 5);
  await chooseFile(get('#audit-file'), 'invalid');
  window.confirm = () => false;
  await chooseFile(get('#audit-file'), blank);
  assert.equal(warnsOnExit(window), true);
  assert.equal(get('#unsaved-list').children.length, 5);
  window.confirm = () => true;
  await chooseFile(get('#audit-file'), blank);
  assert.equal(warnsOnExit(window), false);
  get('#undo-audit').click();
  assert.match(get('#save-status').textContent, /^6 unsaved changes/);
  assert.equal(warnsOnExit(window), true);
  get('#redo-audit').click();
  assert.equal(warnsOnExit(window), false);
});

test('platform changes and edits back to Pending survive regrouping and canceled guide resets', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, resume} = await setupFixture(t, platforms);
  const submit = () => get('#builder').requestSubmit();
  const list = get('#unsaved-list');
  window.confirm = () => true;
  await resume(audit('csv', platforms.filter(p => p.id === 'hosting')).replace('Pending', 'Reviewed'));
  get('[name=platform][value=ga4]').click();
  submit();
  assert.equal(warnsOnExit(window), true);
  get('[name=platform][value=ga4]').click();
  submit();
  assert.equal(warnsOnExit(window), false);
  const mark = get('#audit-platforms select');
  mark.value = 'Pending';
  mark.dispatchEvent(new window.Event('change'));
  get('[name=platform][value=ga4]').click();
  submit();
  assert.match(list.textContent, /Added Google Analytics 4/);
  assert.match(list.textContent, /Hosting — Ownership: Reviewed → Pending/);
  window.confirm = () => false;
  get('[name=platform][value=hosting]').click();
  submit();
  assert.ok(get('[name=platform][value=hosting]').checked);
  assert.equal(warnsOnExit(window), true);
  window.confirm = () => true;
  get('[name=platform][value=hosting]').click();
  submit();
  assert.match(list.textContent, /Removed Hosting from the audit/);
  assert.equal(warnsOnExit(window), true);
  get('#client').value = 'Other demo';
  submit();
  assert.equal(warnsOnExit(window), false);
  assert.equal(list.textContent, '');
  assert.equal(get('#save-status').textContent, '');
});

test('undo and redo track individual marks across filters, comparisons and exports', async t => {
  const platforms = loadPlatforms().filter(p => p.id === 'ga4');
  const {window, get, compare} = await restoreFixture(t, platforms);
  const blank = audit('csv', platforms);
  const undo = get('#undo-audit');
  const redo = get('#redo-audit');
  assert.ok(undo.disabled && redo.disabled);
  await compare(blank);
  function change(selector, value) {
    const select = get(selector);
    select.value = value;
    select.dispatchEvent(new window.Event('change'));
  }
  change('#audit-platforms select', 'Follow up');
  change('#audit-status', 'Follow up');
  change('#audit-platforms select', 'Reviewed');
  assert.match(get('#status-matches').textContent, /0 of 6/);
  undo.click();
  assert.match(get('#status-matches').textContent, /1 of 6/);
  assert.match(get('#history-status').textContent, /Google Analytics 4 — Ownership is now Follow up/);
  assert.match(get('#changes').value, /Pending → Follow up/);
  assert.match(get('#follow-up-draft').value, /Who on your team/);
  assert.equal(await downloadAudit(window, get), blank.replace('Pending', 'Follow up'));
  undo.click();
  assert.ok(undo.disabled);
  assert.equal(window.document.activeElement, redo);
  assert.ok(get('#follow-up').hidden);
  assert.equal(get('#changes').value, '');
  assert.equal(await downloadAudit(window, get), blank);
  redo.click();
  redo.click();
  assert.ok(redo.disabled);
  assert.match(get('#audit-counts').textContent, /Reviewed: 1/);
  undo.click();
  change('#audit-platforms select', 'N/A');
  assert.ok(redo.disabled);
  assert.equal(await downloadAudit(window, get), blank.replace('Pending', 'N/A'));
});

test('restore and fill each undo as one step, including marks outside the current area', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, restore, merge, compare} = await restoreFixture(t, platforms);
  const blank = audit('csv', platforms);
  const mine = blank.replace('Pending', 'N/A').replace('Pending', 'Reviewed');
  const incoming = blank.replaceAll('Pending', 'Follow up');
  const undo = get('#undo-audit');
  const redo = get('#redo-audit');
  window.confirm = () => true;
  await restore(mine);
  get('#audit-area').value = 'Billing';
  get('#audit-area').dispatchEvent(new window.Event('change'));
  await merge(incoming);
  get('#fill-pending').click();
  assert.equal(await downloadAudit(window, get), mine.replaceAll('Pending', 'Follow up'));
  undo.click();
  assert.match(get('#history-status').textContent, /10 checks changed/);
  assert.match(get('#merge-summary').textContent, /Pending checks to fill: 10/);
  assert.equal(await downloadAudit(window, get), mine);
  undo.click();
  assert.ok(undo.disabled);
  assert.equal(await downloadAudit(window, get), blank);
  redo.click();
  await compare(blank);
  await restore(mine); // Identical marks clear the comparison but keep redo.
  assert.ok(get('#comparison').hidden);
  assert.equal(redo.textContent, 'Redo fill');
  redo.click();
  assert.match(get('#area-counts').textContent, /Reviewed: 1 · Follow up: 1/);
  assert.equal(await downloadAudit(window, get), mine.replaceAll('Pending', 'Follow up'));
});

test('history cancels pending reads and never transfers marks between guides', async t => {
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, restore, values} = await restoreFixture(t, platforms);
  const blank = audit('csv', platforms);
  const undo = get('#undo-audit');
  const redo = get('#redo-audit');
  window.confirm = () => true;
  await restore(blank.replaceAll('Pending', 'Follow up'));
  const pending = restore(blank.replaceAll('Pending', 'Reviewed'));
  undo.click();
  await pending;
  assert.deepEqual(values(), Array(12).fill('Pending'));
  redo.click();
  window.confirm = () => false;
  get('[value=hosting]').click();
  get('#builder').requestSubmit();
  assert.equal(undo.disabled, false);
  window.confirm = () => true;
  get('[value=hosting]').click();
  get('#builder').requestSubmit();
  assert.ok(undo.disabled && redo.disabled);
  assert.deepEqual(values(), Array(6).fill('Follow up'));
  await restore(audit('csv', [platforms[0]]));
  undo.click();
  assert.equal(redo.disabled, false);
  get('#client').value = 'Another Bakery';
  get('#builder').requestSubmit();
  assert.ok(undo.disabled && redo.disabled);
  assert.equal(get('#history-status').textContent, '');
  assert.deepEqual(values(), Array(6).fill('Pending'));
});

test('recheck previews a repeat review and saves the entire audit without closing follow-ups', t => {
  const {current, output, marked} = mergeFiles(t);
  const original = marked('Reviewed', 'N/A', 'Follow up', 'Pending', 'Reviewed', 'N/A', 'Reviewed', 'N/A');
  const [header, ...rows] = original.trimEnd().split('\r\n');
  const sorted = [header, ...rows.reverse()].join('\n');
  fs.writeFileSync(current, sorted);
  const recheck = (...args) => run('recheck', '--current', current, ...args);
  const preview = recheck();
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /Preview only[\s\S]*Checks moving to Pending: 3/);
  assert.match(preview.stdout, /Hosting \(Unverified guidance\) — Ownership: Reviewed → Pending/);
  assert.doesNotMatch(preview.stdout, /N\/A|Follow up|sample-after/);
  const result = recheck('--area', 'billing', '--include-na', '--platforms', 'hosting', '--out', output);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Checks moving to Pending: 1\n- Hosting \(Unverified guidance\) — Billing: N\/A → Pending/);
  assert.equal(fs.readFileSync(output, 'utf8'), marked('Reviewed', 'N/A', 'Follow up', 'Pending', 'Reviewed', 'N/A', 'Reviewed'));
  assert.equal(fs.readFileSync(current, 'utf8'), sorted);
  assert.equal(recheck('--out', current).status, 2);
  assert.equal(fs.readFileSync(current, 'utf8'), sorted);
  assert.match(recheck('--area', 'access', '--include-na').stdout, /Checks moving to Pending: 0/);
});

test('recheck rejects bad selections and checks the entire file before any preview or write', t => {
  const {current, output, marked} = mergeFiles(t);
  fs.writeFileSync(current, marked('Reviewed'));
  const reject = (...args) => {
    const result = run('recheck', '--current', current, '--out', output, ...args);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /sample-after|sample-merged|invalid-cell/);
    assert.equal(fs.existsSync(output), false);
  };
  reject('--area', 'unknown');
  reject('--platforms', 'gtm');
  reject('--platforms', 'ga4,ga4');
  fs.writeFileSync(current, marked('Reviewed').replace('Unverified guidance', 'invalid-cell'));
  reject('--platforms', 'ga4', '--area', 'ownership');
});

test('repeat review matches CLI output, includes filtered checks and undoes the batch in one step', async t => {
  const {current, output, marked} = mergeFiles(t);
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, restore, compare, values} = await restoreFixture(t, platforms);
  const original = marked('Reviewed', 'Follow up', 'N/A', 'Pending', 'Reviewed', 'N/A', 'Reviewed', 'N/A');
  window.confirm = () => true;
  await restore(original);
  await compare(original);
  const before = values();
  const draft = get('#follow-up-draft').value;
  const choose = (id, value) => {
    get(id).value = value;
    get(id).dispatchEvent(new window.Event('change', {bubbles: true}));
  };
  choose('#audit-status', 'Follow up');
  get('#recheck').open = true;
  const apply = get('#apply-recheck');
  const list = get('#recheck-list');
  assert.match(get('#recheck-count').textContent, /Pending: 3/);
  assert.doesNotMatch(list.value, /N\/A|Follow up/);
  get('[name=recheck][value=ga4]').click();
  choose('#recheck-area', 'Billing');
  assert.ok(apply.disabled && list.hidden);
  get('#recheck-na').click();
  assert.match(list.value, /^- Hosting \(Unverified guidance\) — Billing: N\/A → Pending$/);
  get('[name=recheck][value=hosting]').click();
  assert.ok(apply.disabled && !list.value);
  get('[name=recheck][value=hosting]').click();
  choose('#recheck-area', '');
  assert.deepEqual(values(), before);
  assert.equal(warnsOnExit(window), false);
  const preview = list.value;
  apply.click();
  assert.equal(window.document.activeElement, get('#undo-audit'));
  assert.equal(get('#unsaved-list').children.length, 2);
  assert.match(get('#comparison-summary').textContent, /2 of 12 shared checks changed/);
  assert.equal(get('#follow-up-draft').value, draft);
  assert.equal(get('#audit-status').value, 'Follow up');
  assert.ok(apply.disabled && !list.value);
  assert.equal(warnsOnExit(window), true);
  get('#undo-audit').click();
  assert.deepEqual(values(), before);
  assert.equal(list.value, preview);
  assert.equal(warnsOnExit(window), false);
  get('#redo-audit').click();
  fs.writeFileSync(current, original);
  const result = run('recheck', '--current', current, '--platforms', 'hosting', '--include-na', '--out', output);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.includes(preview));
  assert.equal(await downloadAudit(window, get), fs.readFileSync(output, 'utf8'));
  get('[name=platform][value=hosting]').click();
  get('#builder').requestSubmit();
  assert.ok(!get('#recheck').open && !get('#recheck-na').checked);
  assert.ok(get('#recheck-selection').hidden);
  assert.match(list.value, /Analytics/);
  assert.doesNotMatch(list.value, /Hosting|N\/A/);
});

test('status limits totals and exit code to the selected area after validating every check', t => {
  const {current, marked} = mergeFiles(t);
  const csv = marked('Follow up', 'Reviewed', 'Pending', 'Pending', 'Pending', 'Pending', 'Pending', 'N/A');
  fs.writeFileSync(current, csv);
  const report = area => run('status', '--current', current, '--area', area, '--fail-on-open', '--format', 'json');
  const closed = report('BILLING');
  assert.equal(closed.status, 0, closed.stderr);
  const result = JSON.parse(closed.stdout);
  assert.equal(result.area, 'Billing');
  assert.equal(result.open, 0);
  assert.deepEqual(result.totals, {followUp: 0, pending: 0, reviewed: 1, notApplicable: 1});
  assert.deepEqual(result.platforms.map(p => [p.platform, p.unverified, p.reviewed, p.notApplicable]),
    [['Google Analytics 4', false, 1, 0], ['Hosting', true, 0, 1]]);
  const open = report('ownership');
  assert.equal(open.status, 1, open.stderr);
  assert.equal(JSON.parse(open.stdout).open, 2);
  assert.equal(fs.readFileSync(current, 'utf8'), csv);
  const unknown = report('other');
  assert.equal(unknown.status, 2);
  assert.equal(unknown.stdout, '');
  fs.writeFileSync(current, csv.replace('Follow up', 'Invalid'));
  const invalid = report('billing');
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, '');
});

test('offline report matches CLI, includes hidden edits and keeps the CSV unsaved after sharing', async t => {
  const {current, marked} = mergeFiles(t);
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, restore} = await restoreFixture(t, platforms);
  const original = marked('Follow up', 'Reviewed', 'Pending', 'Pending', 'Pending', 'Pending', 'Pending', 'N/A');
  fs.writeFileSync(current, original);
  window.confirm = () => true;
  await restore(original);
  const report = get('#report-text');
  get('#report').open = true;
  assert.equal(report.value, run('status', '--current', current).stdout);
  const change = (field, value) => {
    field.value = value;
    field.dispatchEvent(new window.Event('change', {bubbles: true}));
  };
  change(get('#report-area'), 'Billing');
  const billing = report.value;
  assert.equal(billing, run('status', '--current', current, '--area', 'billing').stdout);
  assert.match(billing, /^# Audit status — Billing\n\n0 of 2 checks open\./);
  assert.match(billing, /Google Analytics 4 — Reviewed\n- Hosting \(Unverified guidance\) — N\/A/);
  assert.doesNotMatch(billing, /Demo|\.csv|Ownership|Access|Evidence/);
  change(window.document.querySelectorAll('#audit-platforms select')[1], 'Follow up');
  change(get('#audit-area'), 'Ownership');
  change(get('#audit-status'), 'Reviewed');
  assert.match(report.value, /1 of 2 checks open/);
  assert.match(report.value, /Google Analytics 4 — Follow up/);
  let copied;
  Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => { copied = text; }}});
  get('#copy-report').click();
  assert.equal(copied, report.value);
  assert.equal(await downloadAudit(window, get, '#download-report'), copied);
  assert.ok(warnsOnExit(window));
  get('#undo-audit').click();
  assert.equal(report.value, billing);
  assert.equal(warnsOnExit(window), false);
  get('[name=platform][value=hosting]').click();
  get('#builder').requestSubmit();
  assert.equal(get('#report-area').value, '');
  assert.equal(get('#report').open, false);
  assert.match(report.value, /5 of 6 checks open/);
  assert.doesNotMatch(report.value, /Hosting/);
});

test('status scopes open checks to requested platforms and validates the entire CSV first', t => {
  const {current, marked} = mergeFiles(t);
  const csv = marked('Pending', 'Reviewed', 'Pending', 'Pending', 'Pending', 'Pending', 'Reviewed', 'Follow up');
  fs.writeFileSync(current, csv);
  const report = (ids, ...args) => run('status', '--current', current, '--platforms', ids, '--fail-on-open', ...args);
  const billing = report('ga4', '--area', 'billing', '--format', 'json');
  assert.equal(billing.status, 0, billing.stderr);
  assert.deepEqual(JSON.parse(billing.stdout), {
    version: 1, area: 'Billing', selectedPlatformsOnly: true, open: 0,
    totals: {followUp: 0, pending: 0, reviewed: 1, notApplicable: 0},
    platforms: [{platform: 'Google Analytics 4', unverified: false, followUp: [], pending: [], reviewed: 1, notApplicable: 0}]
  });
  const hosting = report('hosting');
  assert.equal(hosting.status, 1, hosting.stderr);
  assert.match(hosting.stdout, /Selected platforms only\.\n\n5 of 6 checks open\./);
  assert.match(hosting.stdout, /Hosting \(Unverified guidance\)\n\n- Follow up: Billing/);
  assert.doesNotMatch(hosting.stdout, /Analytics/);
  const all = report('hosting,ga4', '--area', 'billing');
  assert.equal(all.status, 1, all.stderr);
  assert.match(all.stdout, /1 of 2 checks open\.[\s\S]*Hosting .* — Follow up\n- Google Analytics 4 — Reviewed/);
  assert.doesNotMatch(all.stdout, /Selected platforms only/);
  for (const ids of ['ga4,gtm', 'ga4,ga4', 'unknown']) {
    const bad = report(ids);
    assert.equal(bad.status, 2);
    assert.equal(bad.stdout, '');
  }
  assert.equal(fs.readFileSync(current, 'utf8'), csv);
  fs.writeFileSync(current, csv.replace('Follow up', 'Invalid'));
  const invalid = report('ga4', '--area', 'billing');
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, '');
});

test('offline status shares only selected platforms and clears stale text when none are selected', async t => {
  const {current, marked} = mergeFiles(t);
  const platforms = loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id));
  const {window, get, restore} = await restoreFixture(t, platforms);
  const csv = marked('Follow up', 'Reviewed', 'Pending', 'Pending', 'Pending', 'Pending', 'Pending', 'Follow up');
  fs.writeFileSync(current, csv);
  window.confirm = () => true;
  get('#report').open = true;
  get('#report-platforms input[value=hosting]').click();
  await restore(csv);
  const report = get('#report-text');
  assert.match(report.value, /5 of 6 checks open/);
  assert.doesNotMatch(report.value, /Hosting|Unverified/);
  assert.match(get('#follow-up-draft').value, /Hosting/);
  get('#report-area').value = 'Billing';
  get('#report-area').dispatchEvent(new window.Event('change'));
  const expected = run('status', '--current', current, '--platforms', 'ga4', '--area', 'billing');
  assert.equal(expected.status, 0, expected.stderr);
  assert.equal(report.value, expected.stdout);
  assert.match(report.value, /Selected platforms only\.\n\n0 of 1 check open\./);
  let copied;
  Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => { copied = text; }}});
  get('#copy-report').click();
  assert.equal(copied, expected.stdout);
  assert.equal(await downloadAudit(window, get, '#download-report', 'ownfirst-status-selected-billing.md'), expected.stdout);
  get('#report-platforms input[value=ga4]').click();
  assert.equal(report.value, '');
  assert.ok(report.hidden && get('#copy-report').disabled && get('#download-report').disabled);
  assert.match(get('#report-status').textContent, /Select a platform/);
  get('#report-platforms input[value=hosting]').click();
  assert.ok(!report.hidden && !get('#copy-report').disabled && !get('#download-report').disabled);
  assert.match(report.value, /Hosting \(Unverified guidance\) — Follow up/);
  assert.doesNotMatch(report.value, /Analytics/);
  assert.equal(await downloadAudit(window, get), csv);
  get('[name=platform][value=hosting]').click();
  get('#builder').requestSubmit();
  assert.ok(get('#report-selection').hidden);
  assert.match(report.value, /Google Analytics 4/);
  assert.doesNotMatch(report.value, /Hosting|Selected platforms only/);
});

test('status --tasks keeps full open instructions, warnings and requested order without closed checks', t => {
  const {current, marked} = mergeFiles(t);
  const csv = marked('Reviewed', 'Follow up', 'N/A', 'Reviewed', 'Reviewed', 'Reviewed', 'Pending', 'Pending');
  fs.writeFileSync(current, csv);
  const tasks = (...args) => run('status', '--current', current, '--tasks', '--fail-on-open', ...args);
  const billing = tasks('--area', 'billing', '--platforms', 'hosting,ga4');
  assert.equal(billing.status, 1, billing.stderr);
  assert.deepEqual(billing.stdout.trim().split('\n'), [
    '# Open audit tasks — Billing', '',
    '- [ ] **Hosting (Unverified guidance) — Billing** (Pending) Record who controls billing, payment method, renewal, and subscriptions.',
    '- [ ] **Google Analytics 4 — Billing** (Follow up) Record who controls billing, payment method, renewal, and subscriptions.'
  ]);
  const ga4 = tasks('--platforms', 'ga4');
  assert.equal(ga4.status, 1, ga4.stderr);
  assert.match(ga4.stdout, /Selected platforms only\./);
  assert.equal(ga4.stdout.match(/^- \[ \]/gm).length, 1);
  assert.doesNotMatch(ga4.stdout, /Hosting|N\/A|Reviewed|sample-after|Ownership/);
  const ownership = tasks('--area', 'ownership', '--format', 'json');
  assert.equal(ownership.status, 1, ownership.stderr);
  const hosting = loadPlatforms().find(p => p.id === 'hosting');
  const expected = JSON.parse(audit('json', [hosting])).items[0];
  assert.deepEqual(JSON.parse(ownership.stdout), {version: 1, area: 'Ownership', open: 1, tasks: [expected]});
  const done = tasks('--platforms', 'ga4', '--area', 'access', '--format', 'json');
  assert.equal(done.status, 0, done.stderr);
  assert.deepEqual(JSON.parse(done.stdout), {version: 1, area: 'Access', selectedPlatformsOnly: true, open: 0, tasks: []});
  assert.equal(fs.readFileSync(current, 'utf8'), csv);
  fs.writeFileSync(current, csv.replace('Unverified guidance', ''));
  for (const invalid of [tasks('--platforms', 'ga4'), run('audit', '--tasks')]) {
    assert.equal(invalid.status, 2);
    assert.equal(invalid.stdout, '');
  }
});

test('task status limits the list and exit code while validating the full audit', t => {
  const {current, marked} = mergeFiles(t);
  const csv = marked('Reviewed', 'Pending', 'N/A', 'Pending', 'Reviewed', 'Pending', 'Pending', 'Follow up');
  fs.writeFileSync(current, csv);
  const status = (...args) => run('status', '--current', current, '--area', 'billing', '--fail-on-open', ...args);
  const follow = status('--tasks', '--task-status', 'follow-up');
  assert.equal(follow.status, 1, follow.stderr);
  assert.match(follow.stdout, /Only checks marked \*\*Follow up\*\*\./);
  assert.match(follow.stdout, /Hosting \(Unverified guidance\) — Billing/);
  assert.doesNotMatch(follow.stdout, /Pending|Analytics/);
  const pending = status('--tasks', '--task-status', 'pending', '--format', 'json');
  assert.equal(pending.status, 1, pending.stderr);
  const report = JSON.parse(pending.stdout);
  assert.equal(report.taskStatus, 'Pending');
  assert.equal(report.open, 1);
  assert.deepEqual(report.tasks.map(row => [row.platform, row.area, row.status]), [['Google Analytics 4', 'Billing', 'Pending']]);
  const none = status('--tasks', '--task-status', 'pending', '--platforms', 'hosting', '--format', 'json');
  assert.equal(none.status, 0, none.stderr);
  assert.deepEqual(JSON.parse(none.stdout), {
    version: 1, area: 'Billing', selectedPlatformsOnly: true, taskStatus: 'Pending', open: 0, tasks: []
  });
  assert.equal(fs.readFileSync(current, 'utf8'), csv);
  for (const args of [['--tasks', '--task-status', 'reviewed'], ['--task-status', 'pending'], ['--matrix', '--task-status', 'follow-up']]) {
    const invalid = status(...args);
    assert.equal(invalid.status, 2);
    assert.match(invalid.stderr, /--task-status/);
    assert.equal(invalid.stdout, '');
  }
  fs.writeFileSync(current, csv.replace('Unverified guidance', ''));
  const invalid = status('--tasks', '--task-status', 'pending', '--platforms', 'ga4');
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, '');
});

test('offline task filters track edits and undo without narrowing the summary or full CSV', async t => {
  const {current, marked} = mergeFiles(t);
  const csv = marked('Pending', 'Follow up');
  fs.writeFileSync(current, csv);
  const {window, get, restore} = await restoreFixture(t, loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id)));
  window.confirm = () => true;
  await restore(csv);
  const change = (field, value) => {
    field.value = value;
    field.dispatchEvent(new window.Event('change', {bubbles: true}));
  };
  const view = get('#report-view');
  const mark = get('#task-status');
  const report = get('#report-text');
  assert.ok(get('#task-options').hidden);
  change(view, 'tasks');
  assert.ok(!get('#task-options').hidden);
  change(get('#report-area'), 'Billing');
  change(mark, 'Follow up');
  const expected = run('status', '--current', current, '--tasks', '--task-status', 'follow-up', '--area', 'billing');
  assert.equal(expected.status, 0, expected.stderr);
  assert.equal(report.value, expected.stdout);
  assert.equal(await downloadAudit(window, get, '#download-report', 'ownfirst-tasks-billing-follow-up.md'), expected.stdout);
  change(window.document.querySelectorAll('#audit-platforms select')[1], 'Pending');
  assert.match(get('#report-status').textContent, /No checks marked Follow up/);
  assert.equal(report.value, '');
  assert.ok(report.hidden && get('#copy-report').disabled && get('#download-report').disabled);
  get('#undo-audit').click();
  assert.equal(report.value, expected.stdout);
  change(mark, 'Pending');
  assert.match(report.value, /Hosting \(Unverified guidance\) — Billing/);
  assert.doesNotMatch(report.value, /Analytics/);
  change(view, 'summary');
  assert.ok(get('#task-options').hidden);
  assert.match(report.value, /2 of 2 checks open/);
  assert.equal(await downloadAudit(window, get), csv);
  get('[name=platform][value=hosting]').click();
  get('#builder').requestSubmit();
  assert.equal(mark.value, '');
});

test('offline tasks match the CLI, clear after the last open check and return on undo', async t => {
  const {current, marked} = mergeFiles(t);
  const csv = marked('Pending', 'Follow up', 'Pending', 'Pending', 'Pending', 'Pending', 'Pending', 'Follow up');
  fs.writeFileSync(current, csv);
  const {window, get, restore} = await restoreFixture(t, loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id)));
  window.confirm = () => true;
  await restore(csv);
  const change = (field, value) => {
    field.value = value;
    field.dispatchEvent(new window.Event('change', {bubbles: true}));
  };
  get('#report').open = true;
  const view = get('#report-view');
  const report = get('#report-text');
  change(view, 'tasks');
  change(get('#report-area'), 'Billing');
  get('#report-platforms input[value=ga4]').click();
  const expected = run('status', '--current', current, '--tasks', '--platforms', 'hosting', '--area', 'billing');
  assert.equal(expected.status, 0, expected.stderr);
  assert.equal(report.value, expected.stdout);
  assert.match(report.value, /Hosting \(Unverified guidance\) — Billing/);
  assert.doesNotMatch(report.value, /Analytics|Demo|\.csv|Ownership/);
  assert.equal(await downloadAudit(window, get, '#download-report', 'ownfirst-tasks-selected-billing.md'), expected.stdout);
  change(window.document.querySelectorAll('#audit-platforms select')[7], 'Reviewed');
  assert.equal(report.value, '');
  assert.ok(report.hidden && get('#copy-report').disabled && get('#download-report').disabled);
  assert.match(get('#report-status').textContent, /No open checks/);
  assert.ok(warnsOnExit(window));
  get('#undo-audit').click();
  assert.equal(report.value, expected.stdout);
  let copied;
  Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => { copied = text; }}});
  get('#copy-report').click();
  assert.equal(copied, expected.stdout);
  assert.equal(await downloadAudit(window, get), csv);
  get('[name=platform][value=hosting]').click();
  get('#builder').requestSubmit();
  assert.equal(view.value, 'summary');
  assert.match(report.value, /^# Audit status/);
});

test('reviewing selected tasks updates only matching audit rows and undoes mixed marks together', async t => {
  const {marked} = mergeFiles(t);
  const {window, get, values, restore} = await restoreFixture(t, loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id)));
  window.confirm = () => true;
  const csv = marked('N/A', 'Pending', 'Reviewed', 'Follow up', 'Pending', 'Pending', 'Pending', 'Follow up');
  await restore(csv);
  const before = values();
  const change = (field, value) => {
    field.value = value;
    field.dispatchEvent(new window.Event('change', {bubbles: true}));
  };
  get('#report').open = true;
  const panel = get('#task-review');
  const apply = get('#review-tasks');
  assert.ok(panel.hidden && apply.disabled);
  change(get('#audit-area'), 'Ownership');
  change(get('#report-view'), 'tasks');
  change(get('#report-area'), 'Billing');
  assert.ok(!panel.hidden);
  panel.open = true;
  const boxes = [...panel.querySelectorAll('input[type=checkbox]')];
  assert.equal(boxes.length, 2);
  assert.match(boxes[0].parentElement.textContent, /Analytics 4 — Billing \(Pending\)/);
  assert.match(boxes[1].parentElement.textContent, /Hosting \(Unverified guidance\) — Billing \(Follow up\).*Record who controls billing/);
  const report = get('#report-text').value;
  for (const box of boxes) box.click();
  assert.equal(apply.textContent, 'Mark selected as Reviewed (2)');
  assert.deepEqual(values(), before);
  assert.equal(get('#report-text').value, report);
  apply.click();
  const after = before.slice();
  after[1] = after[7] = 'Reviewed';
  assert.deepEqual(values(), after);
  assert.ok(panel.hidden && apply.disabled && get('#download-report-csv').disabled);
  assert.match(get('#report-status').textContent, /No open checks/);
  assert.match(get('#save-status').textContent, /2 unsaved changes/);
  assert.doesNotMatch(get('#follow-up-draft').value, /Hosting/);
  assert.equal(get('#undo-audit').textContent, 'Undo task review');
  assert.equal(window.document.activeElement, get('#undo-audit'));
  get('#undo-audit').click();
  assert.deepEqual(values(), before);
  assert.equal(get('#report-text').value, report);
  assert.ok(!panel.hidden && !get('#task-list input:checked') && !warnsOnExit(window));
  get('#redo-audit').click();
  assert.equal(await downloadAudit(window, get), marked(...after));
});

test('complete previews checked Markdown and saves only those changes in a new full CSV', t => {
  const {current, output, marked} = mergeFiles(t);
  const file = path.join(path.dirname(current), 'tasks.md');
  const original = marked('N/A', 'Follow up', 'Reviewed');
  fs.writeFileSync(current, original);
  const filters = ['--area', 'billing', '--platforms', 'hosting,ga4'];
  const report = run('status', '--current', current, '--tasks', ...filters);
  assert.equal(report.status, 0, report.stderr);
  const markdown = report.stdout.replace('[ ]', '[x]').replace('[ ]', '[X]').replaceAll('\n', '\r\n');
  fs.writeFileSync(file, markdown);
  const args = ['complete', '--current', current, '--from', file, ...filters];
  const preview = run(...args);
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /Preview only[\s\S]*Checks moving to Reviewed: 2/);
  assert.match(preview.stdout, /Google Analytics 4 — Billing: Follow up → Reviewed/);
  assert.match(preview.stdout, /Hosting \(Unverified guidance\) — Billing: Pending → Reviewed/);
  assert.doesNotMatch(preview.stdout, /tasks\.md|sample-after|Ownership/);
  assert.deepEqual(fs.readdirSync(path.dirname(current)).sort(), ['sample-after.csv', 'tasks.md']);
  const save = run(...args, '--out', output);
  assert.equal(save.status, 0, save.stderr);
  assert.equal(fs.readFileSync(output, 'utf8'), marked('N/A', 'Reviewed', 'Reviewed', ...Array(4).fill('Pending'), 'Reviewed'));
  assert.equal(run(...args, '--out', current).status, 2);
  assert.equal(fs.readFileSync(current, 'utf8'), original);
  assert.equal(fs.readFileSync(file, 'utf8'), markdown);
});

test('complete accepts task lines and filtered reports while rejecting stale or mixed lists in full', t => {
  const {current, output, marked} = mergeFiles(t);
  const file = path.join(path.dirname(current), 'tasks.md');
  fs.writeFileSync(current, marked('Follow up', 'Follow up'));
  const filters = ['--platforms', 'ga4', '--task-status', 'follow-up'];
  const args = ['complete', '--current', current, '--from', file, ...filters];
  const report = run('status', '--current', current, '--tasks', ...filters);
  const checked = report.stdout.replace('[ ]', '[x]');
  const [first, second] = checked.trim().split('\n').slice(-2);
  fs.writeFileSync(file, checked);
  assert.match(run(...args).stdout, /Checks moving to Reviewed: 1/);
  assert.equal(run('complete', '--current', current, '--from', file).status, 2);
  const other = run('status', '--current', current, '--tasks').stdout.trim().split('\n').at(-1);
  for (const invalid of [first, first.replace('[x]', '[ ]'), second.replace('Follow up', 'Pending'),
    other, 'unrelated note', second.slice(0, -1)]) {
    fs.writeFileSync(file, '\n' + checked + invalid);
    const result = run(...args, '--out', output);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, new RegExp('Line ' + (checked.split('\n').length + 1) + ' is repeated'));
    assert.doesNotMatch(result.stderr, /unrelated note|tasks\.md/);
    assert.ok(!fs.existsSync(output));
  }
  fs.writeFileSync(file, second);
  assert.match(run(...args).stderr, /No tasks marked/);
  fs.writeFileSync(file, ' '.repeat(128 * 1024 + 1));
  assert.match(run(...args).stderr, /128 KB/);
  fs.writeFileSync(file, [second, first].join('\n'));
  const save = run(...args, '--out', output);
  assert.equal(save.status, 0, save.stderr);
  assert.equal(fs.readFileSync(output, 'utf8'), marked('Reviewed', 'Follow up'));
});

test('complete previews and saves only matching Done rows from a sorted spreadsheet', t => {
  const {current, output, marked} = mergeFiles(t);
  const file = path.join(path.dirname(current), 'returned.csv');
  const original = marked('N/A', 'Follow up', 'Reviewed');
  fs.writeFileSync(current, original);
  const filters = ['--area', 'billing'];
  const report = run('status', '--current', current, '--tasks', '--format', 'csv', ...filters);
  assert.equal(report.status, 0, report.stderr);
  const [header, analytics, hosting] = report.stdout.trimEnd().split('\r\n');
  const csv = '\uFEFF' + [header + ',Done', hosting + ',', analytics + ',"X"'].join('\n');
  fs.writeFileSync(file, csv);
  const args = ['complete', '--current', current, '--from-csv', file, ...filters];
  const preview = run(...args);
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /Preview only[\s\S]*Checks moving to Reviewed: 1\n- Google Analytics 4 — Billing: Follow up → Reviewed/);
  assert.doesNotMatch(preview.stdout, /Hosting|returned\.csv/);
  assert.ok(!fs.existsSync(output));
  const save = run(...args, '--out', output);
  assert.equal(save.status, 0, save.stderr);
  assert.equal(fs.readFileSync(output, 'utf8'), marked('N/A', 'Reviewed', 'Reviewed'));
  assert.equal(run(...args, '--out', current).status, 2);
  assert.equal(fs.readFileSync(current, 'utf8'), original);
  assert.equal(fs.readFileSync(file, 'utf8'), csv);
});

test('complete rejects the whole task CSV for stale, duplicate, malformed or excluded rows', t => {
  const {current, output, marked} = mergeFiles(t);
  const file = path.join(path.dirname(current), 'returned.csv');
  fs.writeFileSync(current, marked('Follow up'));
  const report = run('status', '--current', current, '--tasks', '--format', 'csv');
  const [header, first, , , , , , hosting] = report.stdout.split('\r\n');
  const subset = header + ',Done\r\n' + first + ',x\r\n';
  const args = ['complete', '--current', current, '--from-csv', file];
  const reject = (csv, ...extra) => {
    fs.writeFileSync(file, csv);
    const result = run(...args, '--out', output, ...extra);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /DemoCell|returned\.csv/);
    assert.ok(!fs.existsSync(output));
    return result.stderr;
  };
  for (const row of [first, hosting.replace('Pending', 'Follow up'), hosting.replace('Unverified guidance', ''),
    hosting.replace('Hosting', 'DemoCell')]) {
    assert.match(reject(subset + row + ','), /Row 3/);
  }
  assert.match(reject(subset + hosting + ',yes'), /Row 3/);
  assert.match(reject(subset + hosting + ',', '--task-status', 'follow-up'), /Row 3/);
  assert.match(reject(subset, '--platforms', 'hosting'), /Row 2/);
  assert.match(reject(subset, '--from', file), /either/);
  assert.match(reject(subset.replace(',x', ',')), /No tasks marked/);
  for (const csv of [report.stdout, marked(), subset.replace('Done', 'Extra'), subset + hosting + ',x,extra']) {
    assert.match(reject(csv), /sixth column/);
  }
  assert.match(reject('x'.repeat(128 * 1024 + 1)), /128 KB/);
  fs.writeFileSync(file, subset);
  assert.equal(run(...args, '--task-status', 'follow-up').status, 0);
});

test('complete combines overlapping sheets once and rejects the entire batch on a later error', t => {
  const {current, base, teammate, output, marked} = mergeFiles(t);
  const original = marked('Follow up', 'Pending', 'N/A');
  fs.writeFileSync(current, original);
  const report = run('status', '--current', current, '--tasks', '--format', 'csv');
  const [header, first, second, , , , hosting] = report.stdout.split('\r\n');
  fs.writeFileSync(base, [header + ',Done', first + ',x', second + ',', hosting + ',x'].join('\n'));
  const returned = [header + ',Done', hosting + ',X', second + ',x', first + ','].join('\n');
  fs.writeFileSync(teammate, returned);
  const args = ['complete', '--current', current, '--from-csv', base, '--from-csv', teammate];
  const preview = run(...args);
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /Checks moving to Reviewed: 3/);
  assert.equal(preview.stdout.match(/Hosting/g).length, 1);
  assert.doesNotMatch(preview.stdout, /sample-/);
  assert.ok(!fs.existsSync(output));
  for (const extra of [['--from', base], ['--current', current], ['--from-csv'], ['--from-csv', output]]) {
    assert.equal(run(...args, ...extra).status, 2);
  }
  for (const invalid of [returned.replace('Follow up', 'Pending'), returned + '\n' + first + ',x',
    returned.replaceAll(/,[xX]/g, ','), 'x'.repeat(128 * 1024 + 1)]) {
    fs.writeFileSync(teammate, invalid);
    const reject = run(...args, '--out', output);
    assert.equal(reject.status, 2);
    assert.equal(reject.stdout, '');
    assert.match(reject.stderr, /File 2 of 2/);
    assert.doesNotMatch(reject.stderr, /sample-/);
    assert.ok(!fs.existsSync(output));
  }
  fs.writeFileSync(teammate, returned);
  const save = run(...args, '--out', output);
  assert.equal(save.status, 0, save.stderr);
  assert.equal(fs.readFileSync(output, 'utf8'), marked('Reviewed', 'Reviewed', 'N/A', 'Pending', 'Pending', 'Pending', 'Reviewed'));
  assert.equal(fs.readFileSync(current, 'utf8'), original);
});

test('complete --remaining-csv limits reminders to returned rows still blank across all sheets', t => {
  const {current, base, teammate, output, marked} = mergeFiles(t);
  const original = marked('Follow up');
  fs.writeFileSync(current, original);
  const csv = run('status', '--current', current, '--tasks', '--format', 'csv').stdout;
  const [header, first, second, third, , , , hosting] = csv.split('\r\n');
  const sheet = (...rows) => [header + ',"Done"', ...rows, ''].join('\r\n');
  fs.writeFileSync(base, sheet(second + ',x', first + ',', third + ',', hosting + ','));
  const other = sheet(third + ',X', second + ',', hosting + ',');
  fs.writeFileSync(teammate, other);
  const remaining = (...args) => run('complete', '--current', current, '--remaining-csv',
    '--from-csv', base, '--from-csv', teammate, ...args);
  const result = remaining();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, sheet(first + ',""', hosting + ',""'));
  assert.equal(fs.readFileSync(current, 'utf8'), original);
  for (const args of [['--out', output], ['--platforms', 'ga4'], ['--remaining-csv']]) {
    const rejected = remaining(...args);
    assert.equal(rejected.status, 2);
    assert.equal(rejected.stdout, '');
    assert.ok(!fs.existsSync(output));
  }
  fs.writeFileSync(teammate, other.replace('Hosting', 'DemoCell'));
  const invalid = remaining();
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, '');
  assert.match(invalid.stderr, /File 2 of 2: Row 4/);
  assert.doesNotMatch(invalid.stderr, /DemoCell|sample-/);
  fs.writeFileSync(teammate, sheet(first + ',x', third + ',x', hosting + ',x'));
  assert.equal(remaining().stdout, sheet());
  fs.writeFileSync(teammate, result.stdout.replace(',""\r\n', ',x\r\n'));
  const saved = run('complete', '--current', current, '--from-csv', teammate, '--out', output);
  assert.equal(saved.status, 0, saved.stderr);
  assert.equal(fs.readFileSync(output, 'utf8'), marked('Reviewed'));
});

async function taskPasteFixture(t) {
  const {window, get, values, restore, chooseFile} = await restoreFixture(t, loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id)));
  const change = (selector, value) => {
    get(selector).value = value;
    get(selector).dispatchEvent(new window.Event('change', {bubbles: true}));
  };
  const paste = text => {
    get('#task-paste').open = true;
    get('#task-markdown').value = text;
    get('#task-markdown').dispatchEvent(new window.Event('input'));
    get('#select-completed').click();
    return get('#task-paste-status').textContent;
  };
  const selected = () => Array.from(window.document.querySelectorAll('#task-list input:checked'), box => Number(box.value));
  window.confirm = () => true;
  get('#report').open = true;
  change('#report-view', 'tasks');
  get('#task-review').open = true;
  return {window, get, values, restore, change, paste, selected, chooseFile};
}

test('offline task sheets contain only chosen checks and return through completion without changing other marks', async t => {
  const {window, get, values, change, selected, chooseFile} = await taskPasteFixture(t);
  const {current, marked} = mergeFiles(t);
  change('#audit-platforms select', 'Follow up');
  const before = values();
  const button = '#download-task-sheet';
  const sheet = () => downloadAudit(window, get, button, 'ownfirst-task-sheet.csv');
  assert.ok(get(button).disabled && get('#clear-tasks').disabled);
  get('#task-list input[value="7"]').click();
  get('#task-list input[value="0"]').click();
  const csv = await sheet();
  const [header, analytics, hosting, ...rest] = csv.split('\r\n');
  assert.equal(header, '"Task","Platform","Area","Status","Warning","Done"');
  assert.match(analytics, /,"Google Analytics 4","Ownership","Follow up","",""$/);
  assert.match(hosting, /,"Hosting","Billing","Pending","Unverified guidance",""$/);
  assert.deepEqual(rest, ['']);
  assert.deepEqual(selected(), [0, 7]);
  assert.deepEqual(values(), before);
  assert.ok(warnsOnExit(window));
  get('#clear-tasks').click();
  assert.ok(get(button).disabled && get('#review-tasks').disabled);
  await chooseFile(get('#task-file'), csv.replace(',""\r\n', ',"x"\r\n'));
  assert.deepEqual(selected(), [0]);
  get('#review-tasks').click();
  assert.deepEqual(values(), ['Reviewed', ...before.slice(1)]);
  get('#undo-audit').click();
  assert.deepEqual(values(), before);
  change('#report-area', 'Billing');
  get('#select-all-tasks').click();
  assert.deepEqual(selected(), [1, 7]);
  assert.ok(get('#select-all-tasks').disabled);
  fs.writeFileSync(current, marked(...before));
  const cli = run('status', '--current', current, '--tasks', '--area', 'billing', '--format', 'task-csv');
  assert.equal(cli.status, 0, cli.stderr);
  assert.equal(await sheet(), cli.stdout);
  change('#report-area', '');
  assert.ok(get(button).disabled && !get('#select-all-tasks').disabled);
});

test('offline unfinished task sheets match Markdown and CSV imports and expire with the preview', async t => {
  const {window, get, values, selected, change, paste, chooseFile} = await taskPasteFixture(t);
  const {current, base, marked} = mergeFiles(t);
  fs.writeFileSync(current, marked());
  const before = values();
  const button = '#download-unfinished';
  const download = () => downloadAudit(window, get, button, 'ownfirst-unfinished-tasks.csv');
  assert.ok(get(button).hidden);
  const lines = get('#report-text').value.trim().split('\n').slice(2);
  const markdown = [lines[0].replace('[ ]', '[x]'), lines[7]].join('\n');
  fs.writeFileSync(base, markdown);
  const result = run('complete', '--current', current, '--from', base, '--remaining-csv');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /"Hosting","Billing","Pending","Unverified guidance",""/);
  paste(markdown);
  assert.ok(!get(button).hidden);
  assert.equal(await download(), result.stdout);
  assert.deepEqual(selected(), [0]);
  get('#task-list input').click();
  assert.ok(get(button).hidden);
  const csv = await downloadAudit(window, get, '#download-report-csv', 'ownfirst-tasks.csv');
  const [header, first, second, , , , , , hosting] = csv.split('\r\n');
  const a = [header + ',Done', first + ',x', second + ',', hosting + ','].join('\n');
  const b = [header + ',Done', second + ',X', hosting + ','].join('\n');
  const load = text => chooseFile(get('#task-file'), text);
  await load([a, b]);
  assert.ok(!get(button).hidden);
  assert.equal(await download(), result.stdout);
  assert.deepEqual(selected(), [0, 1]);
  assert.deepEqual(values(), before);
  await load([a, b.replace('Hosting', 'DemoCell')]);
  assert.ok(get(button).hidden);
  assert.equal(get(button).onclick, null);
  assert.deepEqual(selected(), [0, 1]);
  await load(a);
  change('#report-area', 'Billing');
  assert.ok(get(button).hidden);
  change('#report-area', '');
  await load(a);
  get('#review-tasks').click();
  assert.ok(get(button).hidden);
  assert.equal(values()[0], 'Reviewed');
  assert.equal(values()[7], 'Pending');
});

test('offline CSV completion previews visible tasks, ignores superseded reads and supports undo', async t => {
  const {window, get, values, change, selected, chooseFile} = await taskPasteFixture(t);
  change('#report-area', 'Billing');
  const before = values();
  const csv = await downloadAudit(window, get, '#download-report-csv', 'ownfirst-tasks-billing.csv');
  const [header, analytics, hosting] = csv.split('\r\n');
  const done = [header + ',Done', hosting + ',x', analytics + ',X'].join('\r\n');
  const load = text => chooseFile(get('#task-file'), text);
  const status = get('#task-paste-status');
  get('#task-import').open = true;
  let opened = false;
  get('#task-file').click = () => { opened = true; };
  get('#choose-task-csv').click();
  assert.ok(opened);
  get('#task-list input').click();
  for (const invalid of [csv, done.replace('Unverified guidance', ''), 'x'.repeat(128 * 1024 + 1)]) {
    await load(invalid);
    assert.match(status.textContent, /Selection unchanged/);
    assert.deepEqual(selected(), [1]);
  }
  const pending = load(done);
  get('#task-list input').click();
  await pending;
  assert.deepEqual(selected(), []);
  const outdated = load(done);
  change('#report-area', '');
  await outdated;
  assert.deepEqual(selected(), []);
  change('#report-area', 'Billing');
  await load(done);
  assert.match(status.textContent, /Selected 2 tasks/);
  assert.deepEqual(selected(), [1, 7]);
  assert.deepEqual(values(), before);
  assert.ok(!warnsOnExit(window));
  get('#review-tasks').click();
  assert.equal(values().filter(mark => mark === 'Reviewed').length, 2);
  get('#undo-audit').click();
  assert.deepEqual(values(), before);
});

test('offline batch previews the union, preserves newer choices and undoes all sheets together', async t => {
  const {window, get, values, selected, chooseFile} = await taskPasteFixture(t);
  const before = values();
  const file = get('#task-file');
  assert.ok(file.multiple);
  const csv = await downloadAudit(window, get, '#download-report-csv', 'ownfirst-tasks.csv');
  const [header, first, second, third] = csv.split('\r\n');
  const a = [header + ',Done', first + ',x', second + ',x', third + ','].join('\n');
  const b = [header + ',Done', first + ',X', third + ',x'].join('\n');
  const status = get('#task-paste-status');
  get('#task-list input').click();
  await chooseFile(file, [a, b.replace('Pending', 'Follow up')]);
  assert.match(status.textContent, /File 2 of 2: Row 2.*Selection unchanged/);
  assert.deepEqual(selected(), [0]);
  const pending = chooseFile(file, [a, b]);
  get('#task-list input').click();
  await pending;
  assert.deepEqual(selected(), []);
  assert.equal(status.textContent, '');
  await chooseFile(file, [a, b]);
  assert.match(status.textContent, /Selected 3 tasks from 2 files/);
  assert.deepEqual(selected(), [0, 1, 2]);
  assert.deepEqual(values(), before);
  get('#review-tasks').click();
  assert.deepEqual(values(), ['Reviewed', 'Reviewed', 'Reviewed', ...before.slice(3)]);
  get('#undo-audit').click();
  assert.deepEqual(values(), before);
});

test('checked Markdown from a reordered CLI report previews visible tasks before one undoable edit', async t => {
  const {window, get, values, restore, change, paste, selected} = await taskPasteFixture(t);
  const {current, marked} = mergeFiles(t);
  const csv = marked('Reviewed', 'Follow up', 'N/A');
  fs.writeFileSync(current, csv);
  await restore(csv);
  change('#report-area', 'Billing');
  const before = values();
  const report = run('status', '--current', current, '--tasks', '--area', 'billing', '--platforms', 'hosting,ga4');
  assert.equal(report.status, 0, report.stderr);
  const checked = report.stdout.replace('[ ]', '[x]').replace('[ ]', '[X]').replaceAll('\n', '\r\n');
  assert.match(paste(checked), /Selected 2 tasks/);
  assert.deepEqual(selected(), [1, 7]);
  assert.equal(get('#task-markdown').value, '');
  assert.equal(window.document.activeElement, get('#task-list input:checked'));
  assert.deepEqual(values(), before);
  assert.ok(!warnsOnExit(window));
  get('#task-list input').click();
  assert.deepEqual(selected(), [7]);
  get('#review-tasks').click();
  const after = before.slice();
  after[7] = 'Reviewed';
  assert.deepEqual(values(), after);
  assert.equal(get('#task-paste-status').textContent, '');
  get('#undo-audit').click();
  assert.deepEqual(values(), before);
  assert.deepEqual(selected(), []);
});

test('pasted task lines replace a manual selection only when the entire list matches', async t => {
  const {get, values, paste, selected, change} = await taskPasteFixture(t);
  const lines = get('#report-text').value.trim().split('\n').slice(2);
  const done = index => lines[index].replace('[ ]', '[x]');
  get('#task-list input').click();
  for (const invalid of [done(7), lines[7], done(7).replace(' (Unverified guidance)', ''),
    done(7).replace('Pending', 'Follow up'), done(6).slice(0, -1), '<b>Extra text</b>']) {
    assert.match(paste([done(1), done(7), invalid].join('\n')), /Selection unchanged/);
    assert.deepEqual(selected(), [0]);
  }
  assert.match(paste(lines[1]), /No tasks marked/);
  assert.deepEqual(selected(), [0]);
  assert.match(paste([done(7), lines[0], done(1)].join('\n')), /Selected 2 tasks/);
  assert.deepEqual(selected(), [1, 7]);
  change('#audit-platforms select', 'Follow up');
  assert.match(paste([done(1), done(0)].join('\n')), /Selection unchanged/);
  assert.deepEqual(selected(), []);
  get('#report-platforms input[value=ga4]').click();
  assert.equal(get('#task-markdown').value, '');
  assert.equal(get('#task-paste-status').textContent, '');
  assert.match(paste([done(7), done(1)].join('\n')), /Selection unchanged/);
  assert.deepEqual(selected(), []);
  change('#task-status', 'Pending');
  change('#report-area', 'Billing');
  assert.match(paste(get('#report-text').value.replace('[ ]', '[X]')), /Selected 1 task\./);
  assert.deepEqual(selected(), [7]);
  assert.deepEqual(values(), ['Follow up', ...Array(11).fill('Pending')]);
});

test('task review drops stale selections across report filters, audit edits and view changes', async t => {
  const {window, get, values} = await restoreFixture(t, loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id)));
  const change = (field, value) => {
    field.value = value;
    field.dispatchEvent(new window.Event('change', {bubbles: true}));
  };
  get('#report').open = true;
  change(get('#report-view'), 'tasks');
  const panel = get('#task-review');
  const apply = get('#review-tasks');
  panel.open = true;
  for (const edit of [
    () => get('#report-platforms input[value=ga4]').click(),
    () => change(get('#task-status'), 'Pending'),
    () => change(get('#audit-platforms select'), 'Follow up'),
    () => change(get('#report-area'), 'Billing'),
    () => change(get('#report-view'), 'summary')
  ]) {
    get('#task-list input').click();
    assert.ok(!apply.disabled);
    edit();
    assert.ok(apply.disabled && !get('#task-list input:checked'));
  }
  assert.ok(panel.hidden && !get('#task-list input'));
  change(get('#report-view'), 'tasks');
  change(get('#report-area'), '');
  panel.open = true;
  get('#task-list input').click();
  apply.click();
  assert.deepEqual(values(), ['Follow up', ...Array(5).fill('Pending'), 'Reviewed', ...Array(5).fill('Pending')]);
  assert.equal(panel.querySelectorAll('input[type=checkbox]').length, 5);
  assert.equal(window.document.activeElement, panel.querySelector('summary'));
  assert.ok(apply.disabled && !get('#download-report-csv').disabled);
  assert.doesNotMatch(get('#report-text').value, /Ownership|Analytics/);
  get('#task-list input').click();
  get('#report-platforms input[value=hosting]').click();
  assert.ok(panel.hidden && apply.disabled && !get('#task-list input'));
});

test('status --matrix aligns shuffled checks with requested columns and scopes totals', t => {
  const {current, marked} = mergeFiles(t);
  const [header, ...rows] = marked('Reviewed', 'Follow up', 'N/A', 'Pending', 'Reviewed', 'N/A',
    'Follow up', 'N/A', 'Reviewed', 'Pending', 'Pending', 'Reviewed').trimEnd().split('\r\n');
  const csv = [header, ...rows.reverse()].join('\n');
  fs.writeFileSync(current, csv);
  const matrix = (...args) => run('status', '--current', current, '--matrix', '--fail-on-open', ...args);
  const all = matrix('--platforms', 'hosting,ga4');
  assert.equal(all.status, 1, all.stderr);
  assert.match(all.stdout, /5 of 12 checks open/);
  assert.deepEqual(all.stdout.trim().split('\n').slice(-8), [
    '| Area | Hosting (Unverified guidance) | Google Analytics 4 |',
    '| --- | --- | --- |',
    '| Ownership | Follow up | Reviewed |',
    '| Billing | N/A | Follow up |',
    '| Access | Reviewed | N/A |',
    '| Security | Pending | Pending |',
    '| Offboarding | Pending | Reviewed |',
    '| Evidence | Reviewed | N/A |'
  ]);
  const selected = matrix('--platforms', 'hosting', '--area', 'billing', '--format', 'json');
  assert.equal(selected.status, 0, selected.stderr);
  assert.deepEqual(JSON.parse(selected.stdout), {
    version: 1, selectedPlatformsOnly: true, area: 'Billing', open: 0,
    totals: {pending: 0, followUp: 0, reviewed: 0, notApplicable: 1},
    areas: ['Billing'], platforms: [{platform: 'Hosting', unverified: true, marks: {Billing: 'N/A'}}]
  });
  assert.equal(fs.readFileSync(current, 'utf8'), csv);
  const conflict = matrix('--tasks');
  assert.match(conflict.stderr, /Choose either --tasks or --matrix/);
  fs.writeFileSync(current, csv.replace('Unverified guidance', ''));
  for (const invalid of [conflict, matrix('--platforms', 'ga4'), run('audit', '--matrix')]) {
    assert.equal(invalid.status, 2);
    assert.equal(invalid.stdout, '');
  }
});

test('task CSV exports matching open checks in requested order and cannot replace a saved audit', t => {
  const {current, marked} = mergeFiles(t);
  const tasks = (...args) => run('status', '--current', current, '--tasks', '--format', 'csv', '--fail-on-open', ...args);
  const header = '"Task","Platform","Area","Status","Warning"\r\n';
  const check = '"Record who controls billing, payment method, renewal, and subscriptions."';
  const hosting = check + ',"Hosting","Billing","Follow up","Unverified guidance"\r\n';
  const analytics = check + ',"Google Analytics 4","Billing","Pending",""\r\n';
  const input = marked('Reviewed', 'Pending', 'N/A', 'Pending', 'Pending', 'Pending', 'N/A', 'Follow up');
  fs.writeFileSync(current, input);
  const billing = tasks('--area', 'billing', '--platforms', 'hosting,ga4');
  assert.equal(billing.status, 1, billing.stderr);
  assert.equal(billing.stdout, header + hosting + analytics);
  assert.equal(tasks('--task-status', 'follow-up').stdout, header + hosting);
  const done = tasks('--area', 'ownership');
  assert.equal(done.status, 0, done.stderr);
  assert.equal(done.stdout, header);
  assert.equal(fs.readFileSync(current, 'utf8'), input);
  fs.writeFileSync(current, input.replace('Unverified guidance', ''));
  const invalid = tasks('--platforms', 'ga4', '--area', 'billing');
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, '');
  fs.writeFileSync(current, marked());
  const all = tasks();
  assert.equal(all.stdout.trimEnd().split('\r\n').length, 13);
  fs.writeFileSync(current, all.stdout);
  assert.equal(tasks().status, 2);
});

test('status task sheets respect filters and exit codes and work directly with complete', t => {
  const {current, teammate, output, marked} = mergeFiles(t);
  const original = marked('Reviewed', 'Follow up', 'N/A', 'Pending', 'Pending', 'Pending', 'Follow up');
  fs.writeFileSync(current, original);
  const sheet = (...args) => run('status', '--current', current, '--format', 'task-csv', '--fail-on-open', ...args);
  const header = '"Task","Platform","Area","Status","Warning","Done"\r\n';
  const result = sheet('--tasks', '--platforms', 'ga4', '--task-status', 'follow-up');
  assert.equal(result.status, 1, result.stderr);
  assert.ok(result.stdout.startsWith(header));
  assert.match(result.stdout.slice(header.length), /^"[^\r\n]+","Google Analytics 4","Billing","Follow up","",""\r\n$/);
  fs.writeFileSync(teammate, result.stdout.replace(',""\r\n', ',"X"\r\n'));
  const save = run('complete', '--current', current, '--from-csv', teammate, '--out', output);
  assert.equal(save.status, 0, save.stderr);
  assert.equal(fs.readFileSync(output, 'utf8'), original.replace('"Follow up"', '"Reviewed"'));
  assert.equal(fs.readFileSync(current, 'utf8'), original);
  const empty = sheet('--tasks', '--platforms', 'ga4', '--area', 'ownership');
  assert.equal(empty.status, 0, empty.stderr);
  assert.equal(empty.stdout, header);
  for (const invalid of [sheet(), sheet('--matrix')]) {
    assert.equal(invalid.status, 2);
    assert.equal(invalid.stdout, '');
    assert.match(invalid.stderr, /requires --tasks/);
  }
});

test('task CSV quotes spreadsheet cells and protects formula-like instructions', () => {
  const row = {platform: 'Demo "A"', unverified: false, area: 'Billing', check: '=Demo, "B"', status: 'Pending'};
  const report = statusReport([row], 'csv', '', false, 'tasks');
  assert.equal(report.text.split('\r\n')[1], `"'=Demo, ""B""","Demo ""A""","Billing","Pending",""`);
});

test('summary CSV counts each mark by platform and keeps closed rows and filter context', t => {
  const {current, marked} = mergeFiles(t);
  const input = marked('Reviewed', 'Follow up', 'N/A', 'Follow up', 'Pending', 'Pending',
    'Reviewed', 'N/A', 'Reviewed', 'Reviewed', 'Reviewed', 'Reviewed');
  fs.writeFileSync(current, input);
  const csv = (...args) => run('status', '--current', current, '--format', 'csv', '--fail-on-open', ...args);
  const header = '"Platform","Area","Open","Follow up","Pending","Reviewed","N/A","Warning","Scope"\r\n';
  const all = csv('--platforms', 'hosting,ga4');
  assert.equal(all.status, 1, all.stderr);
  assert.equal(all.stdout, header +
    '"Hosting","All areas","0","0","0","5","1","Unverified guidance","All platforms"\r\n' +
    '"Google Analytics 4","All areas","4","2","2","1","1","","All platforms"\r\n');
  const selected = () => csv('--platforms', 'hosting', '--area', 'billing');
  const billing = selected();
  assert.equal(billing.status, 0, billing.stderr);
  assert.equal(billing.stdout, header +
    '"Hosting","Billing","0","0","0","0","1","Unverified guidance","Selected platforms only"\r\n');
  assert.equal(fs.readFileSync(current, 'utf8'), input);
  for (const invalid of [input.replace('"Follow up"', '"Invalid"'), all.stdout]) {
    fs.writeFileSync(current, invalid);
    const result = selected();
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
  }
});

test('summary CSV escapes spreadsheet labels and omits instructions', () => {
  const row = {platform: '=Demo, "A"', unverified: false, area: 'Billing', check: 'Demo task', status: 'Pending'};
  const report = statusReport([row], 'csv');
  assert.equal(report.text.split('\r\n')[1], `"'=Demo, ""A""","All areas","1","0","1","0","0","","All platforms"`);
});

test('matrix CSV keeps column order and warnings, and validates excluded checks before export', t => {
  const {current, marked} = mergeFiles(t);
  const [header, ...rows] = marked('Reviewed', 'Follow up', 'Pending', 'Pending', 'Pending', 'Pending',
    'Follow up', 'N/A').trimEnd().split('\r\n');
  const input = [header, ...rows.reverse()].join('\n');
  fs.writeFileSync(current, input);
  const csv = (...args) => run('status', '--current', current, '--format', 'csv', '--fail-on-open', ...args);
  const all = csv('--matrix', '--platforms', 'hosting,ga4');
  assert.equal(all.status, 1, all.stderr);
  assert.equal(all.stdout, [
    '"Area","Hosting (Unverified guidance)","Google Analytics 4"',
    '"Ownership","Follow up","Reviewed"',
    '"Billing","N/A","Follow up"',
    '"Access","Pending","Pending"',
    '"Security","Pending","Pending"',
    '"Offboarding","Pending","Pending"',
    '"Evidence","Pending","Pending"', ''
  ].join('\r\n'));
  const selected = () => csv('--matrix', '--area', 'billing', '--platforms', 'hosting');
  const billing = selected();
  assert.equal(billing.status, 0, billing.stderr);
  assert.equal(billing.stdout, '"Area (selected platforms only)","Hosting (Unverified guidance)"\r\n"Billing","N/A"\r\n');
  assert.equal(fs.readFileSync(current, 'utf8'), input);
  fs.writeFileSync(current, input.replace('"Reviewed"', '"Invalid"'));
  const invalid = selected();
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, '');
});

test('matrix CSV quotes raw spreadsheet headers without Markdown escapes', () => {
  const row = {platform: '=Demo, "A_B"', unverified: false, area: 'Billing', check: 'Demo', status: 'Reviewed'};
  const report = statusReport([row], 'csv', '', false, 'matrix');
  assert.equal(report.text, `"Area","'=Demo, ""A_B"""\r\n"Billing","Reviewed"\r\n`);
});

test('offline summary CSV matches the CLI for unsaved marks, filters and undo', async t => {
  const {current, marked} = mergeFiles(t);
  const {window, get} = await restoreFixture(t, loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id)));
  const change = (field, value) => {
    field.value = value;
    field.dispatchEvent(new window.Event('change', {bubbles: true}));
  };
  const button = get('#download-report-csv');
  get('#report').open = true;
  assert.ok(!button.hidden && !button.disabled && !get('#report-csv-help').hidden);
  assert.equal(button.textContent, 'Download summary (.csv)');
  const csv = (...args) => run('status', '--current', current, '--format', 'csv', ...args).stdout;
  fs.writeFileSync(current, marked());
  assert.equal(await downloadAudit(window, get, '#download-report-csv', 'ownfirst-status.csv'), csv());
  change(get('#audit-platforms select'), 'Follow up');
  change(get('#report-area'), 'Ownership');
  get('#report-platforms input[value=hosting]').click();
  fs.writeFileSync(current, marked('Follow up'));
  const download = () => downloadAudit(window, get, '#download-report-csv', 'ownfirst-status-selected-ownership.csv');
  const expected = csv('--area', 'ownership', '--platforms', 'ga4');
  assert.equal(await download(), expected);
  assert.match(get('#save-status').textContent, /1 unsaved change/);
  get('#undo-audit').click();
  fs.writeFileSync(current, marked());
  assert.equal(await download(), csv('--area', 'ownership', '--platforms', 'ga4'));
  get('#report-platforms input[value=ga4]').click();
  assert.ok(button.hidden && button.disabled && get('#report-csv-help').hidden);
});

test('offline table CSV matches the CLI through edits and undo without saving the full audit', async t => {
  const {current, marked} = mergeFiles(t);
  const {window, get} = await restoreFixture(t, loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id)));
  const change = (field, value) => {
    field.value = value;
    field.dispatchEvent(new window.Event('change', {bubbles: true}));
  };
  const button = get('#download-report-csv');
  get('#report').open = true;
  change(get('#report-view'), 'matrix');
  assert.ok(!button.hidden && !button.disabled && !get('#report-csv-help').hidden);
  assert.equal(button.textContent, 'Download table (.csv)');
  fs.writeFileSync(current, marked());
  const csv = (...args) => run('status', '--current', current, '--matrix', '--format', 'csv', ...args).stdout;
  assert.equal(await downloadAudit(window, get, '#download-report-csv', 'ownfirst-matrix.csv'), csv());
  change(get('#report-area'), 'Billing');
  get('#report-platforms input[value=ga4]').click();
  get('#edit-matrix').click();
  change(get('#report-matrix select'), 'Follow up');
  fs.writeFileSync(current, marked(...Array(7).fill('Pending'), 'Follow up'));
  const download = () => downloadAudit(window, get, '#download-report-csv', 'ownfirst-matrix-selected-billing.csv');
  const expected = csv('--platforms', 'hosting', '--area', 'billing');
  assert.equal(await download(), expected);
  assert.match(get('#save-status').textContent, /1 unsaved change/);
  get('#undo-audit').click();
  assert.equal(await download(), expected.replace('Follow up', 'Pending'));
  get('#report-platforms input[value=hosting]').click();
  assert.ok(button.hidden && button.disabled && get('#report-csv-help').hidden);
  get('#report-platforms input[value=ga4]').click();
  change(get('#report-view'), 'tasks');
  assert.ok(!button.hidden && !button.disabled);
  assert.equal(button.textContent, 'Download tasks (.csv)');
  change(get('#report-view'), 'summary');
  assert.ok(!button.hidden && !button.disabled && !get('#report-csv-help').hidden);
  assert.equal(button.textContent, 'Download summary (.csv)');
});

test('offline task CSV follows report filters, live marks and undo without saving edits', async t => {
  const {current, marked} = mergeFiles(t);
  const {window, get} = await restoreFixture(t, loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id)));
  const change = (field, value) => {
    field.value = value;
    field.dispatchEvent(new window.Event('change', {bubbles: true}));
  };
  const button = get('#download-report-csv');
  change(get('#report-view'), 'tasks');
  change(get('#report-area'), 'Billing');
  change(get('#task-status'), 'Follow up');
  get('#report-platforms input[value=ga4]').click();
  assert.ok(button.hidden && button.disabled && get('#report-csv-help').hidden);
  change(window.document.querySelectorAll('#audit-platforms select')[7], 'Follow up');
  assert.ok(!button.hidden && !button.disabled && !get('#report-csv-help').hidden);
  fs.writeFileSync(current, marked(...Array(7).fill('Pending'), 'Follow up'));
  const expected = run('status', '--current', current, '--tasks', '--area', 'billing', '--platforms', 'hosting',
    '--task-status', 'follow-up', '--format', 'csv');
  assert.equal(expected.status, 0, expected.stderr);
  assert.equal(await downloadAudit(window, get, '#download-report-csv', 'ownfirst-tasks-selected-billing-follow-up.csv'), expected.stdout);
  assert.match(get('#save-status').textContent, /1 unsaved change/);
  get('#undo-audit').click();
  assert.ok(button.hidden && button.disabled);
  change(get('#task-status'), 'Pending');
  assert.ok(!button.disabled);
  get('#report-platforms input[value=hosting]').click();
  assert.ok(button.hidden && button.disabled);
});

test('offline matrix tracks edits and undo, exports just the visible selection and clears stale cells', async t => {
  const {current, marked} = mergeFiles(t);
  const csv = marked('Reviewed', 'Follow up', 'Pending', 'Pending', 'Pending', 'Pending', 'Pending', 'N/A');
  fs.writeFileSync(current, csv);
  const {window, get, restore} = await restoreFixture(t, loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id)));
  window.confirm = () => true;
  await restore(csv);
  const change = (field, value) => {
    field.value = value;
    field.dispatchEvent(new window.Event('change', {bubbles: true}));
  };
  get('#report').open = true;
  const region = get('#report-matrix');
  const report = get('#report-text');
  change(get('#report-view'), 'matrix');
  assert.ok(!region.hidden);
  assert.deepEqual([...region.querySelectorAll('th[scope=col]')].map(cell => cell.textContent),
    ['Area', 'Google Analytics 4', 'Hosting (Unverified guidance)']);
  assert.equal(region.querySelectorAll('th[scope=row]').length, 6);
  change(get('#report-area'), 'Billing');
  get('#report-platforms input[value=ga4]').click();
  assert.equal(region.querySelectorAll('td').length, 1);
  assert.equal(region.querySelector('td').textContent, 'N/A');
  assert.doesNotMatch(region.textContent + report.value, /Analytics|Demo|Ownership|\.csv/);
  const expected = run('status', '--current', current, '--matrix', '--platforms', 'hosting', '--area', 'billing');
  assert.equal(expected.status, 0, expected.stderr);
  assert.match(expected.stdout, /Selected platforms only\.\n\n0 of 1 check open/);
  assert.equal(report.value, expected.stdout);
  change(window.document.querySelectorAll('#audit-platforms select')[7], 'Follow up');
  assert.equal(region.querySelector('td').textContent, 'Follow up');
  assert.match(report.value, /\| Billing \| Follow up \|/);
  get('#undo-audit').click();
  assert.equal(region.querySelector('td').textContent, 'N/A');
  let copied;
  Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => { copied = text; }}});
  get('#copy-report').click();
  assert.equal(copied, expected.stdout);
  assert.equal(await downloadAudit(window, get, '#download-report', 'ownfirst-matrix-selected-billing.md'), expected.stdout);
  get('#report-platforms input[value=hosting]').click();
  assert.ok(region.hidden && !region.childElementCount && get('#copy-report').disabled && get('#download-report').disabled);
  assert.equal(report.value, '');
  get('#report-platforms input[value=ga4]').click();
  assert.equal(region.querySelector('td').textContent, 'Follow up');
  change(get('#report-view'), 'summary');
  assert.ok(region.hidden && !region.childElementCount);
  assert.equal(await downloadAudit(window, get), csv);
});

test('editing a filtered matrix updates the matching full audit row and keeps keyboard focus', async t => {
  const {marked} = mergeFiles(t);
  const {window, get, values} = await restoreFixture(t, loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id)));
  const change = (field, value) => {
    field.value = value;
    field.dispatchEvent(new window.Event('change', {bubbles: true}));
  };
  get('#report').open = true;
  change(get('#audit-area'), 'Ownership');
  change(get('#report-view'), 'matrix');
  change(get('#report-area'), 'Billing');
  get('#report-platforms input[value=ga4]').click();
  assert.equal(get('#report-matrix select'), null);
  assert.ok(!get('#matrix-edit-option').hidden && !get('#edit-matrix').checked);
  get('#edit-matrix').click();
  const picker = get('#report-matrix select');
  assert.equal(picker.getAttribute('aria-label'), 'Hosting — Billing status');
  picker.focus();
  assert.match(get('#matrix-check').textContent, /Hosting — Billing.*Record who controls billing/);
  change(picker, 'Reviewed');
  assert.equal(window.document.activeElement, picker);
  change(picker, 'Follow up');
  assert.equal(window.document.activeElement, picker);
  assert.equal(picker.parentElement.dataset.mark, 'Follow up');
  assert.equal(get('#audit-area').value, 'Ownership');
  assert.deepEqual(values(), [...Array(7).fill('Pending'), 'Follow up', ...Array(4).fill('Pending')]);
  assert.match(get('#save-status').textContent, /1 unsaved change/);
  assert.match(get('#follow-up-draft').value, /Hosting/);
  assert.match(get('#report-text').value, /Selected platforms only[\s\S]*\| Billing \| Follow up \|/);
  assert.doesNotMatch(get('#report-text').value, /Analytics|Demo|Record who/);
  get('#undo-audit').click();
  assert.equal(picker.value, 'Reviewed');
  assert.equal(values()[7], 'Reviewed');
  get('#redo-audit').click();
  assert.equal(picker.value, 'Follow up');
  get('#edit-matrix').click();
  assert.equal(get('#report-matrix td').textContent, 'Follow up');
  assert.ok(get('#matrix-check').hidden);
  assert.equal(await downloadAudit(window, get), marked(...Array(7).fill('Pending'), 'Follow up'));
});

test('matrix editors follow bulk restores and checklist edits and reset on empty or changed reports', async t => {
  const {marked} = mergeFiles(t);
  const {window, get, restore, values} = await restoreFixture(t, loadPlatforms().filter(p => ['ga4', 'hosting'].includes(p.id)));
  window.confirm = () => true;
  const view = get('#report-view');
  view.value = 'matrix';
  view.dispatchEvent(new window.Event('change'));
  const toggle = get('#edit-matrix');
  toggle.click();
  const cells = () => [...window.document.querySelectorAll('#report-matrix select')].map(s => s.value);
  await restore(marked('Reviewed', 'N/A', 'Pending', 'Pending', 'Pending', 'Pending', 'Follow up', 'Reviewed'));
  assert.deepEqual(cells().slice(0, 4), ['Reviewed', 'Follow up', 'N/A', 'Reviewed']);
  get('#undo-audit').click();
  assert.deepEqual(cells(), Array(12).fill('Pending'));
  const first = get('#audit-platforms select');
  first.value = 'Reviewed';
  first.dispatchEvent(new window.Event('change'));
  assert.equal(cells()[0], 'Reviewed');
  const old = get('#report-matrix select');
  get('#report-platforms input[value=ga4]').click();
  assert.equal(cells().length, 6);
  old.value = 'N/A';
  old.dispatchEvent(new window.Event('change'));
  assert.equal(values()[0], 'Reviewed');
  get('#report-platforms input[value=hosting]').click();
  assert.ok(!toggle.checked && get('#matrix-edit-option').hidden);
  assert.deepEqual(cells(), []);
  get('#report-platforms input[value=hosting]').click();
  assert.equal(get('#report-matrix td').textContent, 'Pending');
  toggle.click();
  view.value = 'tasks';
  view.dispatchEvent(new window.Event('change'));
  assert.ok(!toggle.checked && get('#matrix-edit-option').hidden);
  assert.deepEqual(cells(), []);
});
