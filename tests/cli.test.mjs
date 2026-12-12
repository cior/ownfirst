import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {audit,checkLinks,guide,html,loadPlatforms} from '../dist/core.js';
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
  assert.match(csv, /"Google Analytics 4","Ownership",.*,"Reviewed",""/);
  assert.match(csv, /"Hosting","Ownership",.*,"Follow up","Unverified guidance"/);
  assert.doesNotMatch(csv, /Demo Bakery|Demo Studio/);

  window.confirm = () => false;
  get('[value=ga4]').click();
  submit();
  assert.equal(get('#output').hidden, false);
  assert.equal(get('[value=ga4]').checked, true);
  assert.equal(await exportCsv(), csv);
  window.confirm = () => true;
  get('#client').value = 'New Bakery';
  get('#client').dispatchEvent(new window.Event('input', {bubbles: true}));
  submit();
  assert.equal(await exportCsv(), audit('csv', platforms));
  assert.match(get('#guide').value, /New Bakery/);
});
