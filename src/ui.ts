import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareAuditRows, comparisonCsv, comparisonLines } from './compare.js';
import { platformLabel } from './snapshot.js';
import { checkedCsvBatch, checkedCsvTasks, checkedTasks, spreadsheet, statusReport, taskCsv } from './status.js';
import { mergeDecision } from './merge.js';
import { type Platform, safeText, markdownEscape, guide, auditItems, platformAudit, csvCell, auditCsv, readCsv, readAuditCsv, statuses, clientMessage, selectFollowUps, followUpQuestions, planRecheck, html } from './core.js';

const assets = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../web');
/** Produce a fully offline document. Data is encoded for safe embedding in a script element. */
export function buildUi(platforms: Platform[]): string {
  const payload = JSON.stringify({platforms, auditItems}).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const css = fs.readFileSync(path.join(assets, 'style.css'), 'utf8');
  const js = fs.readFileSync(path.join(assets, 'app.js'), 'utf8');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'"><title>ownfirst — client access guide</title><style>${css}</style></head>
<body><main class="shell">
<header class="masthead"><div class="wordmark"><span class="mark" aria-hidden="true">↗</span> ownfirst<span class="period">.</span></div><div class="badge"><span aria-hidden="true">●</span> WORKS OFFLINE</div></header>
<section class="intro"><p class="eyebrow">A BETTER HANDOFF STARTS HERE</p><h1>Good access.<br><em>Better ownership.</em></h1><p class="lede">Create a clear, client-first access guide. Give your team what it needs and keep your client in control.</p></section>
<div class="layout"><form id="builder" class="card" novalidate><div class="card-head"><div><p class="step">01 / SET UP</p><h2>Build your guide</h2></div><span class="card-icon" aria-hidden="true">✳</span></div><p class="muted">Add the basics and choose the accounts involved.</p>
<div class="inputs"><label for="client">Client name<input id="client" name="client" placeholder="e.g. Acme Bakery" maxlength="120" required></label><label for="agency">Your name or agency<input id="agency" name="agency" placeholder="e.g. Northwind Studio" maxlength="120" required></label></div>
<div id="resume-setup">
<p class="audit-note" id="resume-help">Returning to a review? Enter both names above, then load your platforms and marks from a saved CSV. Check the client first. The CSV omits both names.</p>
<button type="button" class="secondary" id="resume-audit" aria-describedby="resume-help">Resume from audit CSV</button>
<input type="file" id="resume-file" accept=".csv,text/csv" aria-label="Saved audit CSV" hidden>
</div>
<fieldset><legend>Platforms <span>Choose one or more</span></legend><div id="platforms" class="platforms"></div></fieldset><button class="primary" type="submit">Create access guide <span aria-hidden="true">↗</span></button><p id="form-status" role="status" aria-live="polite"></p><div class="privacy"><span aria-hidden="true">◈</span><div><strong>Your details stay with you.</strong><br>Everything runs in this browser. Nothing is sent or saved automatically.</div></div></form>
<section id="results" class="card results" aria-labelledby="results-title"><div class="card-head"><div><p class="step">02 / YOUR HANDOFF</p><h2 id="results-title">Ready to share</h2></div><span class="card-icon" aria-hidden="true">↗</span></div><div id="empty" class="empty"><span class="empty-icon" aria-hidden="true">✺</span><h3>A clearer start, together.</h3><p>Your access guide and client message will appear here.</p></div><div id="output" hidden><p class="result-note">Review the recommendations against the work and each provider’s current permissions before sharing.</p><div class="result-section"><div class="section-head"><h3>Client message</h3><button type="button" class="text-button" id="copy-message">Copy message</button></div><textarea id="message" readonly aria-label="Copy-ready client message"></textarea></div><div class="result-section"><div class="section-head"><h3>Access guide</h3><button type="button" class="text-button" id="copy-guide">Copy guide</button></div><textarea id="guide" readonly aria-label="Generated access guide"></textarea></div><div class="actions"><button type="button" class="secondary" id="download-md">Download Markdown</button><button type="button" class="secondary" id="download-html">Download HTML</button></div>
<section class="result-section" aria-labelledby="audit-title">
<h3 id="audit-title">Day-one ownership audit</h3>
<p class="audit-note" id="audit-help">Download your marks before closing this page. On a fresh page, use Resume from audit CSV. Here, Restore audit CSV requires the same platforms. It omits both names, so check that the file belongs to this client.</p>
<details id="unsaved-audit" hidden>
<summary>Review unsaved changes</summary>
<p id="revert-help">Select marks to return to the value before the arrow. Platform changes stay in place. You can undo the group in one step.</p>
<ul id="unsaved-list"></ul>
<button type="button" class="secondary" id="revert-marks" aria-describedby="revert-help" disabled>Revert selected marks</button>
</details>
<p class="audit-note" id="save-status" role="status"></p>
<div class="actions">
<button type="button" class="secondary" id="download-audit" aria-describedby="save-status">Download audit CSV</button>
<button type="button" class="secondary" id="restore-audit" aria-describedby="audit-help">Restore audit CSV</button>
<input type="file" id="audit-file" accept=".csv,text/csv" aria-label="Audit CSV" hidden>
<button type="button" class="secondary" id="compare-audit" aria-describedby="compare-help">Compare earlier CSV</button>
<input type="file" id="compare-file" accept=".csv,text/csv" aria-label="Earlier audit CSV" hidden>
<button type="button" class="secondary" id="merge-audit" aria-describedby="merge-help">Preview teammate CSV</button>
<input type="file" id="merge-file" accept=".csv,text/csv" aria-label="Teammate audit CSV" hidden>
</div>
<p class="audit-note" id="compare-help">Compare an earlier CSV for this client, even if the platform list changed. Only shared platforms count toward changed checks. Your marks stay unchanged.</p>
<p class="audit-note" id="merge-help">Preview a teammate’s CSV for the same platforms. Fill pending checks, or load the original CSV you both started from to review edits together.</p>
<details id="assignment" hidden>
<summary>Assign selected platforms</summary>
<p class="audit-note" id="assignment-help">Keep an unchanged copy of the assignment you send. Each selected platform includes all six checks, current marks and warnings. Both names stay out of the file.</p>
<fieldset aria-describedby="assignment-help">
<legend>Platforms for your teammate</legend>
<div id="assignment-platforms" class="platforms"></div>
</fieldset>
<p class="audit-note" id="assignment-count" role="status"></p>
<div class="actions">
<button type="button" class="secondary" id="download-assignment" disabled>Download assignment CSV</button>
<button type="button" class="secondary" id="assignment-audit" aria-describedby="return-help" disabled>Preview returned CSV</button>
<input type="file" id="assignment-file" accept=".csv,text/csv" aria-label="Returned assignment CSV" hidden>
</div>
<p class="audit-note" id="return-help">Select exactly the platforms you assigned and preview the returned file. To compare edits, load the assignment you sent or the full audit from the time you sent it.</p>
</details>
<p id="restore-status" role="status"></p>
<div id="merge-preview" hidden>
<p class="audit-note" id="merge-source" tabindex="-1"></p>
<div class="area-picker">
<label for="merge-area">Area to merge</label>
<select id="merge-area" aria-describedby="merge-area-help"><option value="">All areas</option></select>
</div>
<p class="audit-note" id="merge-area-help">Only the selected area can change. Other areas keep your marks, even when you disagree.</p>
<p class="audit-note" id="merge-summary" role="status"></p>
<details id="merge-selection" hidden>
<summary>Choose updates</summary>
<p class="audit-note">Clear a check to keep your mark. Resolve disagreements separately.</p>
<div class="actions">
<button type="button" class="secondary" id="select-updates">Select all updates</button>
<button type="button" class="secondary" id="clear-updates">Clear all updates</button>
</div>
<div id="merge-updates"></div>
</details>
<textarea id="merge-details" readonly aria-label="Proposed updates and disagreements"></textarea>
<details id="merge-questions" hidden>
<summary>Ask your teammate about unresolved marks</summary>
<textarea id="merge-draft" readonly aria-label="Questions for your teammate"></textarea>
<button type="button" class="text-button" id="copy-disagreements" disabled>Copy unresolved questions</button>
</details>
<div id="merge-choices"></div>
<div class="actions">
<button type="button" class="secondary" id="fill-pending" aria-describedby="merge-source merge-summary" disabled>Fill pending checks</button>
<button type="button" class="secondary" id="base-audit" aria-describedby="merge-help">Load shared original</button>
<input type="file" id="base-file" accept=".csv,text/csv" aria-label="Original shared audit CSV" hidden>
<button type="button" class="secondary" id="sent-audit" aria-describedby="return-help" hidden>Load sent assignment</button>
<input type="file" id="sent-file" accept=".csv,text/csv" aria-label="Original sent assignment CSV" hidden>
<button type="button" class="secondary" id="apply-merge" aria-describedby="merge-source merge-summary" hidden disabled>Apply merged marks</button>
<button type="button" class="text-button" id="close-merge">Close preview</button>
</div>
</div>
<p id="audit-counts" role="status"></p>
<div class="actions" id="audit-history" role="group" aria-label="Audit mark history">
<button type="button" class="secondary" id="undo-audit" disabled>Undo</button>
<button type="button" class="secondary" id="redo-audit" disabled>Redo</button>
</div>
<p class="audit-note" id="history-status" role="status"></p>
<details id="report">
<summary>Share audit status</summary>
<p class="audit-note" id="report-help">The report includes unsaved marks and omits both names. Checklist filters don’t affect it.</p>
<fieldset id="report-selection">
<legend>Include in this report</legend>
<div id="report-platforms" class="platforms"></div>
</fieldset>
<div class="area-picker">
<label for="report-area">Report on</label>
<select id="report-area" aria-controls="report-text"><option value="">All areas</option></select>
</div>
<div class="area-picker">
<label for="report-view">Report type</label>
<select id="report-view" aria-controls="task-options report-matrix report-text">
<option value="summary">Status summary</option>
<option value="matrix">Side-by-side table</option>
<option value="tasks">Open tasks only</option>
</select>
</div>
<div class="area-picker" id="task-options" hidden>
<label for="task-status">Include tasks marked</label>
<select id="task-status" aria-controls="report-text report-status task-review">
<option value="">Pending or Follow up</option>
<option>Pending</option>
<option>Follow up</option>
</select>
</div>
<p class="audit-note" id="report-status" role="status"></p>
<details id="task-review" hidden>
<summary>Review open tasks</summary>
<p class="audit-note" id="task-help">Select tasks to share or mark as Reviewed. A task sheet includes only your selection and a blank Done column. Downloading it leaves the audit unchanged. Mark tasks as Reviewed only after completing them.</p>
<details id="task-paste">
<summary>Paste completed tasks from Markdown</summary>
<p class="audit-note" id="task-paste-help">Check the client first. Reports omit names. Paste the matching Ownfirst report or just its task lines. Use [x] for completed tasks. This replaces your selection below.</p>
<label for="task-markdown">Markdown task list</label>
<textarea id="task-markdown" aria-describedby="task-paste-help" spellcheck="false" autocomplete="off"></textarea>
<button type="button" class="text-button" id="select-completed">Select checked tasks</button>
</details>
<details id="task-import">
<summary>Import completed tasks from CSV</summary>
<p class="audit-note" id="task-csv-help">Check the client first. Task files omit names. If the sixth column <strong>Done</strong> is missing, add it. Enter <strong>x</strong> for completed tasks and leave the rest blank. Keep the original five columns unchanged. Importing replaces the selection below for your review.</p>
<p class="audit-note" id="task-batch-help">Choose one or more sheets for the same audit. An x in any sheet selects the task once. If any sheet fails validation, your selection stays unchanged.</p>
<button type="button" class="text-button" id="choose-task-csv" aria-describedby="task-csv-help task-batch-help">Choose task CSV files</button>
<input type="file" id="task-file" accept=".csv,text/csv" aria-label="Completed task CSV files" multiple hidden>
</details>
<p class="audit-note" id="task-paste-status" role="status"></p>
<button type="button" class="text-button" id="download-unfinished" aria-describedby="task-paste-status" hidden>Download unfinished tasks (.csv)</button>
<div class="actions">
<button type="button" class="text-button" id="select-all-tasks">Select all listed tasks</button>
<button type="button" class="text-button" id="clear-tasks" disabled>Clear selection</button>
</div>
<div id="task-list"></div>
<div class="actions" id="task-actions">
<button type="button" class="secondary" id="download-task-sheet" aria-describedby="task-help" disabled>Download selected tasks (.csv)</button>
<button type="button" class="secondary" id="review-tasks" aria-describedby="task-help" disabled>Mark selected as Reviewed</button>
</div>
</details>
<label id="matrix-edit-option" class="audit-note" hidden><input id="edit-matrix" type="checkbox" aria-controls="report-matrix"> Edit marks in this table</label>
<div id="report-matrix" role="region" aria-label="Audit marks by area and platform" tabindex="0" hidden></div>
<p class="audit-note" id="matrix-check" hidden></p>
<textarea id="report-text" readonly aria-label="Audit status in Markdown" aria-describedby="report-help"></textarea>
<div class="actions">
<button type="button" class="text-button" id="copy-report">Copy report</button>
<button type="button" class="text-button" id="download-report">Download report (.md)</button>
<button type="button" class="text-button" id="download-report-csv" aria-describedby="report-csv-help" hidden disabled>Download summary (.csv)</button>
</div>
<p class="audit-note" id="report-csv-help" hidden>The summary CSV gives counts by platform. Each CSV uses the current report filters. To resume later, use Download audit CSV above.</p>
</details>
<details id="recheck">
<summary>Start a repeat review</summary>
<p class="audit-note">Save a full CSV first to keep the previous review. Move Reviewed checks back to Pending for the selection below. Follow up stays open. Checklist filters don’t limit this selection.</p>
<fieldset id="recheck-selection">
<legend>Platforms to review again</legend>
<div id="recheck-platforms" class="platforms"></div>
</fieldset>
<div class="area-picker">
<label for="recheck-area">Area to review again</label>
<select id="recheck-area"><option value="">All areas</option></select>
</div>
<label class="audit-note"><input type="checkbox" id="recheck-na"> Also reopen N/A checks</label>
<p class="audit-note" id="recheck-count" role="status"></p>
<textarea id="recheck-list" readonly aria-label="Checks that will move to Pending" hidden></textarea>
<button type="button" class="secondary" id="apply-recheck" aria-describedby="recheck-count" disabled>Move to Pending</button>
</details>
<p class="audit-note">Mark a check <strong>Follow up</strong> to draft questions for your client.</p>
<details id="follow-up" hidden>
<summary>Client follow-up questions</summary>
<fieldset id="question-selection">
<legend>Include in this draft</legend>
<div id="question-platforms" class="platforms"></div>
</fieldset>
<div class="area-picker">
<label for="question-area">Questions about</label>
<select id="question-area"><option value="">All areas</option></select>
</div>
<div class="area-picker">
<label for="question-scope">Include follow-ups</label>
<select id="question-scope">
<option value="all">All current follow-ups</option>
<option value="new">New since earlier CSV</option>
<option value="reminders">In both reviews (reminders)</option>
</select>
</div>
<p class="audit-note" id="question-status" role="status"></p>
<textarea id="follow-up-draft" readonly aria-label="Client follow-up draft"></textarea>
<button type="button" class="text-button" id="copy-follow-up">Copy questions</button>
</details>
<div id="comparison" hidden>
<fieldset id="comparison-selection">
<legend>Include in this comparison</legend>
<div id="comparison-platforms" class="platforms"></div>
<p class="audit-note">Choose which platforms to include in every comparison list. Your checklist and client questions stay unchanged.</p>
</fieldset>
<div class="area-picker">
<label for="comparison-area">Area to compare</label>
<select id="comparison-area" aria-describedby="comparison-help"><option value="">All areas</option></select>
</div>
<p class="audit-note" id="comparison-help">This limits the checks in every comparison list. Added and removed platforms still appear in the change list.</p>
<p class="audit-note" id="comparison-summary" role="status"></p>
<textarea id="changes" readonly aria-label="Platform and check changes since the earlier CSV"></textarea>
<div class="actions">
<button type="button" class="text-button" id="copy-changes">Copy changes</button>
<button type="button" class="text-button" id="download-changes" hidden disabled>Download changes (.csv)</button>
<button type="button" class="text-button" id="clear-comparison">Clear comparison</button>
</div>
<p class="audit-note">Each CSV contains just its comparison list. To save all your marks, use Download audit CSV.</p>
<details id="still-open" hidden>
<summary>Open in both reviews</summary>
<p class="audit-note">These checks were Pending or Follow up in both reviews. Arrows show how the mark changed.</p>
<textarea id="still-open-list" readonly aria-label="Checks open in both reviews"></textarea>
<div class="actions">
<button type="button" class="text-button" id="copy-still-open">Copy open checks</button>
<button type="button" class="text-button" id="download-still-open" hidden disabled>Download open checks (.csv)</button>
<button type="button" class="text-button" id="tasks-still-open" hidden disabled>Download task sheet (.csv)</button>
</div>
<p class="audit-note">Mark completed tasks with an x in Done, then import the sheet under Open tasks only.</p>
</details>
<details id="reopened" hidden>
<summary>Reopened checks</summary>
<p class="audit-note">These checks moved from Reviewed or N/A to Pending or Follow up. A planned repeat review can reopen checks.</p>
<textarea id="reopened-list" readonly aria-label="Checks reopened since the earlier CSV"></textarea>
<div class="actions">
<button type="button" class="text-button" id="copy-reopened">Copy reopened checks</button>
<button type="button" class="text-button" id="download-reopened" hidden disabled>Download reopened checks (.csv)</button>
<button type="button" class="text-button" id="tasks-reopened" hidden disabled>Download task sheet (.csv)</button>
</div>
<p class="audit-note">Mark completed tasks with an x in Done, then import the sheet under Open tasks only.</p>
</details>
<details id="closed" hidden>
<summary>Newly closed checks</summary>
<p class="audit-note">These checks moved from Pending or Follow up to Reviewed or N/A. The totals count each outcome separately.</p>
<textarea id="closed-list" readonly aria-label="Checks closed since the earlier CSV"></textarea>
<div class="actions">
<button type="button" class="text-button" id="copy-closed">Copy closed checks</button>
<button type="button" class="text-button" id="download-closed" hidden disabled>Download closed checks (.csv)</button>
</div>
</details>
</div>
<div class="area-picker">
<label for="audit-area">Review by area</label>
<select id="audit-area" aria-controls="audit-platforms" aria-describedby="area-help">
<option value="">All areas</option>
</select>
</div>
<div class="area-picker">
<label for="audit-status">Filter by status</label>
<select id="audit-status" aria-controls="audit-platforms" aria-describedby="area-help">
<option value="">All statuses</option>
<option value="open">Open checks</option>
</select>
</div>
<p class="audit-note" id="area-help">Open checks include Pending and Follow up. Filters only change the checklist view. Totals, CSV files, comparisons, merges and client questions include hidden checks.</p>
<p class="audit-note" id="area-counts" role="status"></p>
<p class="audit-note" id="status-matches" role="status"></p>
<div id="audit-platforms"></div>
</section>
<p id="action-status" role="status" aria-live="polite"></p></div></section></div>
<footer><span>MADE FOR BETTER CLIENT HANDOFFS</span><span>Built for trust, not shared passwords.</span></footer></main>
<script>const DATA = ${payload}; const auditItems = DATA.auditItems; const safeText = ${safeText.toString()}; const markdownEscape = ${markdownEscape.toString()}; const platformAudit = ${platformAudit.toString()}; const csvCell = ${csvCell.toString()}; const auditCsv = ${auditCsv.toString()};
const statuses = ${JSON.stringify(statuses)}; const readCsv = ${readCsv.toString()}; const readAuditCsv = ${readAuditCsv.toString()};
const platformLabel = ${platformLabel.toString()};
const spreadsheet = ${spreadsheet.toString()};
const taskCsv = ${taskCsv.toString()};
const statusReport = ${statusReport.toString()};
const checkedTasks = ${checkedTasks.toString()};
const checkedCsvTasks = ${checkedCsvTasks.toString()};
const checkedCsvBatch = ${checkedCsvBatch.toString()};
const compareAuditRows = ${compareAuditRows.toString()};
const comparisonCsv = ${comparisonCsv.toString()};
const comparisonLines = ${comparisonLines.toString()};
const mergeDecision = ${mergeDecision.toString()};
const selectFollowUps = ${selectFollowUps.toString()};
const followUpQuestions = ${followUpQuestions.toString()};
const planRecheck = ${planRecheck.toString()};
const guide = ${guide.toString()}; const clientMessage = ${clientMessage.toString()}; const html = ${html.toString()};\n${js}</script></body></html>`;
}
