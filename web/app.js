(() => {
  const form = document.getElementById('builder');
  const platformList = document.getElementById('platforms');
  const formStatus = document.getElementById('form-status');
  const actionStatus = document.getElementById('action-status');
  const guideField = document.getElementById('guide');
  const messageField = document.getElementById('message');
  const followUp = document.getElementById('follow-up');
  const followUpDraft = document.getElementById('follow-up-draft');
  const questionPlatforms = document.getElementById('question-platforms');
  const questionScope = document.getElementById('question-scope');
  const questionArea = document.getElementById('question-area');
  const copyQuestions = document.getElementById('copy-follow-up');
  const changes = document.getElementById('changes');
  const comparisonArea = document.getElementById('comparison-area');
  const comparisonPlatforms = document.getElementById('comparison-platforms');
  const copyChanges = document.getElementById('copy-changes');
  const restoreStatus = document.getElementById('restore-status');
  const mergePreview = document.getElementById('merge-preview');
  const fillPending = document.getElementById('fill-pending');
  const loadBase = document.getElementById('base-audit');
  const loadSent = document.getElementById('sent-audit');
  const applyMerge = document.getElementById('apply-merge');
  const mergeArea = document.getElementById('merge-area');
  const mergeSelection = document.getElementById('merge-selection');
  const mergeUpdates = document.getElementById('merge-updates');
  const mergeChoices = document.getElementById('merge-choices');
  const mergeQuestions = document.getElementById('merge-questions');
  const mergeDraft = document.getElementById('merge-draft');
  const copyDisagreements = document.getElementById('copy-disagreements');
  const auditArea = document.getElementById('audit-area');
  const auditStatus = document.getElementById('audit-status');
  const auditPlatforms = document.getElementById('audit-platforms');
  const unsavedPanel = document.getElementById('unsaved-audit');
  const unsavedList = document.getElementById('unsaved-list');
  const revertMarks = document.getElementById('revert-marks');
  const undo = document.getElementById('undo-audit');
  const redo = document.getElementById('redo-audit');
  const historyStatus = document.getElementById('history-status');
  const reportPlatforms = document.getElementById('report-platforms');
  const reportArea = document.getElementById('report-area');
  const reportView = document.getElementById('report-view');
  const taskStatus = document.getElementById('task-status');
  const taskReview = document.getElementById('task-review');
  const taskPaste = document.getElementById('task-paste');
  const taskImport = document.getElementById('task-import');
  const taskFile = document.getElementById('task-file');
  const taskMarkdown = document.getElementById('task-markdown');
  const taskPasteStatus = document.getElementById('task-paste-status');
  const downloadUnfinished = document.getElementById('download-unfinished');
  const taskList = document.getElementById('task-list');
  const selectAllTasks = document.getElementById('select-all-tasks');
  const clearTasks = document.getElementById('clear-tasks');
  const downloadTaskSheet = document.getElementById('download-task-sheet');
  const reviewTasks = document.getElementById('review-tasks');
  const editMatrix = document.getElementById('edit-matrix');
  const matrixCheck = document.getElementById('matrix-check');
  const copyReport = document.getElementById('copy-report');
  const downloadReport = document.getElementById('download-report');
  const downloadReportCsv = document.getElementById('download-report-csv');
  const reportText = document.getElementById('report-text');
  const recheck = document.getElementById('recheck');
  const recheckPlatforms = document.getElementById('recheck-platforms');
  const recheckArea = document.getElementById('recheck-area');
  const recheckNA = document.getElementById('recheck-na');
  const applyRecheck = document.getElementById('apply-recheck');
  const markHistory = [];
  let historyIndex = 0;
  const assignment = document.getElementById('assignment');
  const assignmentPlatforms = document.getElementById('assignment-platforms');
  const downloadAssignment = document.getElementById('download-assignment');
  const previewAssignment = document.getElementById('assignment-audit');
  let expandedPlatforms;
  let rendered = '';
  let currentSetup;
  let auditRows = [];
  let lastFullCsv;
  let earlierAudit;
  let teammateAudit;
  let revision = 0;

  function counts(marks) {
    return statuses.map(status =>
      `${status}: ${marks.filter(mark => mark === status).length}`
    ).join(' · ');
  }

  // Keep values independent of mutable rows and of the optional earlier-CSV comparison.
  function rememberCsv(rows, exported = false) {
    const platforms = new Map();
    for (const row of rows) {
      if (!platforms.has(row.platformId)) {
        platforms.set(row.platformId, {name: row.platform, marks: new Map()});
      }
      platforms.get(row.platformId).marks.set(row.area, row.status);
    }
    lastFullCsv = {platforms, exported};
  }

  function previousMark(row) {
    return lastFullCsv?.platforms.get(row.platformId)?.marks.get(row.area) ?? 'Pending';
  }

  function warnBeforeLeaving(event) {
    event.preventDefault();
    event.returnValue = true;
  }

  function unsavedChanges() {
    const edits = [];
    if (lastFullCsv) {
      const current = new Map(auditRows.map(row => [row.platformId, row.platform]));
      for (const [id, name] of current) {
        if (!lastFullCsv.platforms.has(id)) edits.push({text: `Added ${name} to the audit`});
      }
      for (const [id, {name}] of lastFullCsv.platforms) {
        if (!current.has(id)) edits.push({text: `Removed ${name} from the audit`});
      }
    }
    for (const [index, row] of auditRows.entries()) {
      const before = previousMark(row);
      if (before !== row.status) edits.push({index, text: `${row.platform} — ${row.area}: ${before} → ${row.status}`});
    }
    return edits;
  }

  function updateRevertSelection() {
    const count = unsavedList.querySelectorAll('input:checked').length;
    revertMarks.disabled = !count;
    revertMarks.textContent = 'Revert selected marks' + (count ? ` (${count})` : '');
  }

  unsavedList.addEventListener('change', updateRevertSelection);
  revertMarks.addEventListener('click', () => {
    const selected = new Set(Array.from(unsavedList.querySelectorAll('input:checked'), box => Number(box.value)));
    if (!selected.size) return;
    const marks = auditRows.map((row, index) => selected.has(index) ? previousMark(row) : row.status);
    const count = applyMarks(marks, 'revert');
    historyStatus.textContent = `Reverted ${count} ${count === 1 ? 'mark' : 'marks'}.`;
    (unsavedPanel.hidden ? undo : unsavedPanel.querySelector('summary')).focus();
  });

  function updateSaveStatus() {
    const edits = unsavedChanges();
    const status = document.getElementById('save-status');
    // A new set of marks or a new CSV baseline requires a fresh selection.
    unsavedList.replaceChildren(...edits.map(({text, index}) => {
      const item = document.createElement('li');
      if (index === undefined) {
        item.textContent = text;
      } else {
        const label = document.createElement('label');
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.value = String(index);
        label.append(box, text);
        item.append(label);
      }
      return item;
    }));
    revertMarks.hidden = document.getElementById('revert-help').hidden = !unsavedList.querySelector('input');
    updateRevertSelection();
    unsavedPanel.hidden = !edits.length;
    if (edits.length) {
      status.textContent = `${edits.length} unsaved ${edits.length === 1 ? 'change' : 'changes'}. Download the full audit CSV before leaving.`;
      window.addEventListener('beforeunload', warnBeforeLeaving);
    } else {
      unsavedPanel.open = false;
      status.textContent = !lastFullCsv ? '' : lastFullCsv.exported
        ? 'Matches the last export. Check that the download finished before closing.'
        : 'Matches the loaded audit CSV.';
      window.removeEventListener('beforeunload', warnBeforeLeaving);
    }
  }

  function markPicker(row) {
    const select = document.createElement('select');
    select.setAttribute('aria-label', `${row.platform} — ${row.area} status`);
    for (const status of statuses) select.add(new Option(status, status));
    select.value = row.status;
    select.addEventListener('change', () => {
      const index = auditRows.indexOf(row);
      if (select.isConnected && index !== -1 && row.status !== select.value) {
        editMarks('mark', [{index, before: row.status, after: select.value}]);
      }
    });
    return select;
  }

  function showReportTable(matrix, markChanges) {
    const region = document.getElementById('report-matrix');
    // Updating existing controls preserves keyboard focus and horizontal scroll.
    if (markChanges && editMatrix.checked) {
      for (const {index} of markChanges) {
        const select = region.querySelector(`select[data-index="${index}"]`);
        if (!select) continue;
        select.value = auditRows[index].status;
        select.parentElement.dataset.mark = select.value;
      }
      return;
    }
    document.getElementById('matrix-edit-option').hidden = !matrix;
    if (!matrix) editMatrix.checked = false;
    matrixCheck.hidden = !editMatrix.checked;
    matrixCheck.textContent = 'Changes update the full audit immediately. Use Undo above to reverse an edit.';
    region.hidden = !matrix;
    region.replaceChildren();
    if (!matrix) return;
    const table = document.createElement('table');
    const header = table.createTHead().insertRow();
    function addHeading(row, scope, text) {
      const cell = document.createElement('th');
      cell.scope = scope;
      cell.textContent = text;
      row.append(cell);
    }
    addHeading(header, 'col', 'Area');
    for (const {platform, unverified} of matrix.platforms) {
      addHeading(header, 'col', platform + (unverified ? ' (Unverified guidance)' : ''));
    }
    const body = table.createTBody();
    for (const area of matrix.areas) {
      const row = body.insertRow();
      addHeading(row, 'row', area);
      for (const {platform, marks} of matrix.platforms) {
        const cell = row.insertCell();
        cell.dataset.mark = marks[area];
        if (editMatrix.checked) {
          const index = auditRows.findIndex(item => item.platform === platform && item.area === area);
          const item = auditRows[index];
          const select = markPicker(item);
          select.dataset.index = String(index);
          select.title = item.check;
          select.addEventListener('focus', () => {
            matrixCheck.textContent = `${platform} — ${area}: ${item.check}`;
          });
          cell.append(select);
        } else {
          cell.textContent = marks[area];
        }
      }
    }
    region.append(table);
  }

  // A pending file must never overwrite a newer selection, paste or report.
  let taskBatch;
  function clearTaskPreview() {
    taskBatch = undefined;
    downloadUnfinished.hidden = true;
    downloadUnfinished.onclick = null;
    taskPasteStatus.textContent = '';
  }
  function updateTaskSelection() {
    clearTaskPreview();
    const count = taskList.querySelectorAll('input:checked').length;
    selectAllTasks.disabled = count === taskList.childElementCount;
    clearTasks.disabled = downloadTaskSheet.disabled = reviewTasks.disabled = !count;
    const suffix = count ? ` (${count})` : '';
    downloadTaskSheet.textContent = 'Download selected tasks (.csv)' + suffix;
    reviewTasks.textContent = 'Mark selected as Reviewed' + suffix;
  }

  function showTaskReview(tasks = []) {
    taskMarkdown.value = '';
    taskPaste.open = false;
    taskImport.open = false;
    taskReview.hidden = !tasks.length;
    if (taskReview.hidden) taskReview.open = false;
    // Rebuild the choices when the report or audit changes so hidden checks cannot stay selected.
    taskList.replaceChildren(...tasks.map(row => {
      const label = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.value = String(auditRows.indexOf(row));
      const description = document.createElement('span');
      const heading = document.createElement('strong');
      const warning = row.unverified ? ' (Unverified guidance)' : '';
      heading.textContent = `${row.platform}${warning} — ${row.area} (${row.status})`;
      description.append(heading, document.createElement('br'), row.check);
      label.append(box, description);
      return label;
    }));
    updateTaskSelection();
  }

  function setAllTasks(checked) {
    taskList.querySelectorAll('input').forEach(box => { box.checked = checked; });
    updateTaskSelection();
  }
  selectAllTasks.addEventListener('click', () => setAllTasks(true));
  clearTasks.addEventListener('click', () => setAllTasks(false));
  taskList.addEventListener('change', updateTaskSelection);
  taskMarkdown.addEventListener('input', updateTaskSelection);
  function readTaskFile(file) {
    if (file.size > 128 * 1024) throw new Error('Choose a task CSV of 128 KB or less.');
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read this file.'));
      reader.onload = () => resolve(reader.result);
      reader.readAsText(file);
    });
  }
  async function previewTasks(format, input) {
    clearTaskPreview();
    const report = selectedReport(format);
    if (!report?.tasks) return;
    let result;
    try {
      if (format === 'csv') {
        taskBatch = input;
        taskPasteStatus.textContent = 'Reading task CSV files…';
        result = await checkedCsvBatch(report, input, file => {
          if (taskBatch !== input) throw new Error('Import canceled.');
          return readTaskFile(file);
        });
        if (taskBatch !== input) return;
      } else {
        result = checkedTasks(report, input);
      }
    } catch (error) {
      if (format === 'csv' && taskBatch !== input) return;
      taskBatch = undefined;
      taskPasteStatus.textContent = error.message + ' Selection unchanged.';
      return;
    }
    const {checked, unfinished} = result;
    taskList.querySelectorAll('input').forEach((box, index) => { box.checked = checked.has(report.tasks[index]); });
    updateTaskSelection();
    const source = format === 'csv' && input.length > 1 ? ` from ${input.length} files` : '';
    taskPasteStatus.textContent = `Selected ${checked.size} ${checked.size === 1 ? 'task' : 'tasks'}${source}. Review the selection before applying it.`;
    if (unfinished.size) {
      taskPasteStatus.textContent += ' Download the unfinished tasks from this import before changing the selection.';
      downloadUnfinished.textContent = `Download unfinished tasks (.csv) (${unfinished.size})`;
      downloadUnfinished.hidden = false;
      downloadUnfinished.onclick = () => download(taskCsv([...unfinished], true), 'text/csv;charset=utf-8', 'ownfirst-unfinished-tasks.csv');
    }
    if (format === 'md') {
      taskMarkdown.value = '';
      taskPaste.open = false;
    } else {
      taskImport.open = false;
    }
    taskList.querySelector('input:checked').focus();
  }
  document.getElementById('select-completed').addEventListener('click', () => {
    previewTasks('md', taskMarkdown.value);
  });
  document.getElementById('choose-task-csv').addEventListener('click', () => taskFile.click());
  taskFile.addEventListener('change', () => {
    const files = Array.from(taskFile.files);
    if (!files.length) return;
    taskFile.value = '';
    previewTasks('csv', files);
  });
  function selectedTaskRows() {
    return Array.from(taskList.querySelectorAll('input:checked'), box => auditRows[Number(box.value)]);
  }
  downloadTaskSheet.addEventListener('click', () => {
    const rows = selectedTaskRows();
    if (rows.length) download(taskCsv(rows, true), 'text/csv;charset=utf-8', 'ownfirst-task-sheet.csv');
  });
  reviewTasks.addEventListener('click', () => {
    const selected = new Set(selectedTaskRows());
    if (!selected.size) return;
    const count = applyMarks(auditRows.map(row => selected.has(row) ? 'Reviewed' : row.status), 'task review');
    historyStatus.textContent = `Marked ${count} ${count === 1 ? 'check' : 'checks'} as Reviewed.`;
    (taskReview.hidden ? undo : taskReview.querySelector('summary')).focus();
  });

  function selectedReport(format) {
    const rows = selectedRows(reportPlatforms);
    return rows.length ? statusReport(rows, format, reportArea.value, rows.length < auditRows.length, reportView.value, taskStatus.value) : null;
  }

  function updateReport(markChanges) {
    document.getElementById('task-options').hidden = reportView.value !== 'tasks';
    const report = selectedReport('md');
    const message = report ? report.emptyMessage || '' : 'Select a platform to share a report.';
    reportText.hidden = copyReport.disabled = downloadReport.disabled = Boolean(message);
    const label = {summary: 'summary', tasks: 'tasks', matrix: 'table'}[reportView.value];
    downloadReportCsv.textContent = `Download ${label} (.csv)`;
    downloadReportCsv.hidden = downloadReportCsv.disabled = Boolean(message);
    document.getElementById('report-csv-help').hidden = downloadReportCsv.hidden;
    document.getElementById('report-status').textContent = message;
    showTaskReview(report?.tasks);
    showReportTable(report?.matrix, markChanges);
    reportText.value = message ? '' : report.text;
  }

  for (const picker of [reportPlatforms, reportArea, reportView, taskStatus, editMatrix]) {
    picker.addEventListener('change', () => {
      actionStatus.textContent = '';
      updateReport();
    });
  }

  function updateAudit(markChanges) {
    updateSaveStatus();
    document.getElementById('audit-counts').textContent = counts(auditRows.map(row => row.status));
    updateChecklist();
    updateReport(markChanges);
    updateRecheck();
    updateComparison();
    updateMergePreview();
  }

  function updateChecklist(filtersChanged = false) {
    const area = auditArea.value;
    const status = auditStatus.value;
    const filtered = !!(area || status);
    const marks = auditRows.filter(row => row.area === area).map(row => row.status);
    document.getElementById('area-counts').textContent = area ? `${area} · ${counts(marks)}` : '';
    const summary = document.getElementById('status-matches');
    summary.textContent = '';
    if (!filtered && !expandedPlatforms) return;
    // Keep the original layout until both filters are clear.
    if (!expandedPlatforms) {
      expandedPlatforms = new Set(auditPlatforms.querySelectorAll('details[open]'));
    }
    let matches = 0;
    let editing = false;
    for (const group of auditPlatforms.children) {
      let visible = false;
      for (const label of group.querySelectorAll('.audit-check')) {
        const select = label.querySelector('select');
        const mark = select.value;
        const matchesStatus = status === 'open' ? mark === 'Pending' || mark === 'Follow up' : !status || mark === status;
        const match = (!area || label.dataset.area === area) && matchesStatus;
        if (match) matches++;
        // Arrow keys can change a native select several times before the user tabs away.
        const keepFocus = !filtersChanged && select === document.activeElement;
        label.hidden = !match && !keepFocus;
        if (!match && keepFocus) editing = true;
        if (!label.hidden) visible = true;
      }
      if (!filtered) group.open = expandedPlatforms.has(group);
      else if (filtersChanged || group.hidden) group.open = visible;
      group.hidden = !visible;
    }
    if (!filtered) expandedPlatforms = undefined;
    if (status) {
      const total = area ? marks.length : auditRows.length;
      summary.textContent = `${matches} of ${total} checks match.`;
      if (editing) summary.textContent += ' The edited check will hide when you leave it.';
      else if (!matches) summary.textContent += ' Choose All statuses to see every mark in this view.';
    }
  }

  for (const {area} of auditItems) {
    auditArea.add(new Option(area, area));
    mergeArea.add(new Option(area, area));
    comparisonArea.add(new Option(area, area));
    reportArea.add(new Option(area, area));
    questionArea.add(new Option(area, area));
    recheckArea.add(new Option(area, area));
  }
  for (const status of statuses) auditStatus.add(new Option(status, status));
  for (const picker of [auditArea, auditStatus]) {
    picker.addEventListener('change', () => updateChecklist(true));
  }
  auditPlatforms.addEventListener('focusout', () => {
    if (auditStatus.value) updateChecklist();
  });

  function updateFollowUp() {
    followUp.hidden = !auditRows.some(row => row.status === 'Follow up');
    if (followUp.hidden) followUp.open = false;
    const selected = selectedRows(questionPlatforms);
    const scope = questionScope.value;
    const rows = selectFollowUps(selected, scope, earlierAudit?.rows);
    for (const option of questionArea.options) {
      const count = option.value ? rows.filter(row => row.area === option.value).length : rows.length;
      option.textContent = `${option.value || 'All areas'} (${count})`;
    }
    const draft = followUpQuestions(rows, questionArea.value, scope === 'reminders');
    followUpDraft.value = draft;
    followUpDraft.hidden = copyQuestions.disabled = !draft;
    const status = document.getElementById('question-status');
    if (scope !== 'all' && !earlierAudit) status.textContent = 'Choose Compare earlier CSV above or select All current follow-ups.';
    else if (!selected.length) status.textContent = 'Select a platform to draft questions.';
    else if (scope === 'reminders') status.textContent = draft
      ? 'Marked Follow up in both reviews. Check which questions you already sent.'
      : 'No checks marked Follow up in both reviews match this selection.';
    else if (scope === 'new') status.textContent = draft
      ? 'Checks on added platforms count as new. Earlier follow-ups are omitted.'
      : 'No new follow-ups match this selection.';
    else status.textContent = draft ? '' : 'No follow-ups match this selection.';
  }
  for (const picker of [questionPlatforms, questionArea, questionScope]) {
    picker.addEventListener('change', () => {
      actionStatus.textContent = '';
      updateFollowUp();
    });
  }

  const comparisonLabel = item => item.platform + (item.unverified ? ' (Unverified guidance)' : '');
  function comparisonList(id) {
    const panel = document.getElementById(id);
    const title = panel.querySelector('summary').textContent;
    const list = document.getElementById(id + '-list');
    document.getElementById('copy-' + id).addEventListener('click', () => copy(list));
    return function update(checks = [], scope = []) {
      panel.hidden = !checks.length;
      if (!checks.length) panel.open = false;
      list.value = checks.length
        ? [title + ' (earlier CSV → current review)', ...scope, ...comparisonLines(checks, comparisonLabel)].join('\n')
        : '';
    };
  }
  const updateStillOpen = comparisonList('still-open');
  const updateReopened = comparisonList('reopened');
  const updateClosed = comparisonList('closed');

  function updateComparisonDownloads(result) {
    const filters = {changes: undefined, 'still-open': 'stillOpen', reopened: 'reopened', closed: 'closed'};
    for (const [id, filter] of Object.entries(filters)) {
      const button = document.getElementById('download-' + id);
      const sheet = document.getElementById('tasks-' + id);
      const count = result && (filter ? result[filter].length
        : result.added.length + result.removed.length + result.changes.length);
      button.hidden = button.disabled = !count;
      button.onclick = null;
      if (sheet) {
        sheet.hidden = sheet.disabled = !count;
        sheet.onclick = null;
      }
      if (!count) continue;
      const suffix = (result.selectedPlatformsOnly ? '-selected' : '') +
        (comparisonArea.value ? '-' + comparisonArea.value.toLowerCase() : '');
      button.onclick = () => download(comparisonCsv(result, filter), 'text/csv;charset=utf-8', `ownfirst-${id}${suffix}.csv`);
      if (sheet) sheet.onclick = () => download(taskCsv(result.tasks[filter], true), 'text/csv;charset=utf-8', `ownfirst-${id}-tasks${suffix}.csv`);
    }
  }

  function startComparison(name, rows) {
    const ids = new Set([...auditRows, ...rows].map(row => row.platformId));
    const platforms = DATA.platforms.filter(platform => ids.has(platform.id));
    earlierAudit = {name, rows};
    document.getElementById('comparison-selection').hidden = platforms.length < 2;
    comparisonPlatforms.replaceChildren(...platforms.map(platform => {
      const option = platformOption(platform, 'comparison');
      option.querySelector('input').checked = true;
      return option;
    }));
    updateComparison();
  }
  for (const picker of [comparisonPlatforms, comparisonArea]) {
    picker.addEventListener('change', () => {
      actionStatus.textContent = '';
      updateComparison();
    });
  }

  function updateComparison() {
    updateFollowUp();
    document.getElementById('comparison').hidden = !earlierAudit;
    const summary = document.getElementById('comparison-summary');
    if (!earlierAudit) {
      comparisonPlatforms.replaceChildren();
      comparisonArea.value = '';
    }
    const ids = selectedIds(comparisonPlatforms);
    if (!earlierAudit || !ids.size) {
      summary.textContent = earlierAudit ? 'Select a platform to compare.' : '';
      changes.value = '';
      changes.hidden = copyChanges.hidden = true;
      updateComparisonDownloads();
      updateStillOpen();
      updateReopened();
      updateClosed();
      return;
    }
    const names = DATA.platforms.filter(p => ids.has(p.id)).map(p => p.name);
    const result = compareAuditRows(earlierAudit.rows, auditRows, names, comparisonArea.value);
    updateComparisonDownloads(result);
    const {comparedChecks, selectedPlatformsOnly, added, removed, changes: edits, stillOpen, reopened, closed, closedTotals} = result;
    const scope = selectedPlatformsOnly ? ['Selected platforms only.'] : [];
    if (comparisonArea.value) scope.push(`Area: ${comparisonArea.value}`);
    const count = comparedChecks
      ? `${edits.length} of ${comparedChecks} shared ${comparedChecks === 1 ? 'check' : 'checks'} changed`
      : 'No platforms in common';
    summary.textContent = [`Compared with ${earlierAudit.name}`, ...scope, count].join(' · ');
    if (comparedChecks) summary.textContent += ` · ${stillOpen.length} open in both reviews · ${reopened.length} reopened`;
    updateStillOpen(stillOpen, scope);
    updateReopened(reopened, scope);
    const outcomes = `${closedTotals.reviewed} Reviewed · ${closedTotals.notApplicable} N/A`;
    if (closed.length) summary.textContent += ` · ${closed.length} closed (${outcomes})`;
    updateClosed(closed, [...scope, outcomes]);
    const lines = [];
    if (added.length || removed.length) {
      lines.push(count);
      if (added.length) lines.push('', 'Added to the audit', ...added.map(item => `- ${comparisonLabel(item)}`));
      if (removed.length) lines.push('', 'Removed from the audit', ...removed.map(item => `- ${comparisonLabel(item)}`));
      if (edits.length) lines.push('', 'Changed checks');
    }
    for (const edit of edits) {
      lines.push(`- ${comparisonLabel(edit)} — ${edit.area}: ${edit.from} → ${edit.to}`);
    }
    changes.value = lines.length ? ['Audit changes (earlier CSV → current review)', ...scope, ...lines].join('\n') : '';
    changes.hidden = copyChanges.hidden = !lines.length;
  }

  function selectedIds(container) {
    return new Set(Array.from(container.querySelectorAll('input:checked'), box => box.value));
  }

  function selectedRows(container) {
    const ids = selectedIds(container);
    return auditRows.filter(row => ids.has(row.platformId));
  }

  function updateRecheck() {
    const selected = selectedRows(recheckPlatforms);
    const plan = planRecheck(auditRows, selected, recheckArea.value, recheckNA.checked);
    const list = document.getElementById('recheck-list');
    list.value = plan.changes.join('\n');
    list.hidden = applyRecheck.disabled = !plan.changes.length;
    document.getElementById('recheck-count').textContent = selected.length
      ? `Checks moving to Pending: ${plan.changes.length}`
      : 'Select at least one platform.';
    return plan;
  }
  recheck.addEventListener('change', updateRecheck);
  applyRecheck.addEventListener('click', () => {
    const {marks, changes} = updateRecheck();
    if (!changes.length) return;
    applyMarks(marks, 'repeat review');
    historyStatus.textContent = `Moved to Pending: ${changes.length}. Download the full audit CSV to keep this review.`;
    undo.focus();
  });

  function assignedRows() {
    return selectedRows(assignmentPlatforms);
  }

  function updateAssignment() {
    const rows = assignedRows();
    downloadAssignment.disabled = previewAssignment.disabled = !rows.length;
    document.getElementById('assignment-count').textContent = rows.length
      ? `${rows.length} of ${auditRows.length} checks selected.`
      : 'Select at least one platform.';
  }

  assignmentPlatforms.addEventListener('change', () => {
    invalidateRead();
    closeMerge();
    actionStatus.textContent = '';
    updateAssignment();
  });
  downloadAssignment.addEventListener('click', () => {
    const rows = assignedRows();
    if (rows.length) download(auditCsv(rows), 'text/csv;charset=utf-8', 'ownfirst-assignment.csv');
  });

  mergeArea.addEventListener('change', () => {
    if (!teammateAudit) return;
    teammateAudit.area = mergeArea.value;
    updateMergePreview();
  });

  function mergePlan() {
    const additions = [];
    const conflicts = [];
    let deferred = 0;
    const {base, choices, area} = teammateAudit;
    const marks = auditRows.map((row, index) => {
      const incoming = teammateAudit.marks.get(row);
      if (incoming === undefined) return row.status;
      // Without a shared original, only a pending check can take an incoming mark.
      const original = base ? base.marks.get(row) : 'Pending';
      const decision = mergeDecision(original, row, incoming, area);
      if (decision === 'defer') {
        deferred++;
        return row.status;
      }
      if (decision === 'keep') return row.status;
      const warning = row.unverified ? ' (Unverified guidance)' : '';
      const check = `${row.platform}${warning} — ${row.area}`;
      if (decision === 'take') {
        additions.push({index, text: `${check}${base ? ': ' + original : ''} → ${incoming}`});
        return teammateAudit.skipped.has(index) ? row.status : incoming;
      }
      conflicts.push({index, check, original, current: row.status, incoming});
      return choices.get(index) ?? row.status;
    });
    return {marks, additions, conflicts, deferred};
  }

  function showUpdates(additions) {
    mergeSelection.hidden = !additions.length;
    for (const {index, text} of additions) {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = String(index);
      input.checked = !teammateAudit.skipped.has(index);
      label.append(input, text);
      mergeUpdates.append(label);
    }
  }

  function updateMergeSelection() {
    if (!teammateAudit) return;
    for (const input of mergeUpdates.querySelectorAll('input')) {
      const index = Number(input.value);
      if (input.checked) teammateAudit.skipped.delete(index);
      else teammateAudit.skipped.add(index);
    }
    updateMergeSummary();
  }
  mergeUpdates.addEventListener('change', updateMergeSelection);
  for (const id of ['select-updates', 'clear-updates']) {
    document.getElementById(id).addEventListener('click', () => {
      for (const input of mergeUpdates.querySelectorAll('input')) input.checked = id === 'select-updates';
      updateMergeSelection();
    });
  }

  function showResolutions(conflicts) {
    const {choices} = teammateAudit;
    for (const {index, check, original, current, incoming} of conflicts) {
      const label = document.createElement('label');
      label.className = 'audit-check';
      const title = document.createElement('span');
      title.textContent = `${check} · Original: ${original} · Yours: ${current} · Teammate: ${incoming}`;
      const select = document.createElement('select');
      select.add(new Option('Choose a mark', ''));
      select.add(new Option(`Yours: ${current}`, current));
      select.add(new Option(`Teammate: ${incoming}`, incoming));
      select.value = choices.get(index) ?? '';
      select.addEventListener('change', () => {
        if (select.value) choices.set(index, select.value);
        else choices.delete(index);
        updateMergeSummary();
      });
      label.append(title, select);
      mergeChoices.append(label);
    }
  }

  function updateMergeQuestions(unresolved) {
    mergeQuestions.hidden = copyDisagreements.disabled = !unresolved.length;
    if (!unresolved.length) {
      mergeDraft.value = '';
      mergeQuestions.open = false;
      return;
    }
    const lines = unresolved.map(({check, original, current, incoming}) => {
      // Without a shared file, Pending is a comparison default, not a known original.
      const start = teammateAudit.base ? `Original: ${original} · ` : '';
      return `- ${check}\n  ${start}My mark: ${current} · Your mark: ${incoming}`;
    });
    mergeDraft.value = ['Which mark should we keep for each of these checks?', ...lines].join('\n\n');
  }

  function updateMergeSummary({additions, conflicts, deferred} = mergePlan()) {
    const summary = document.getElementById('merge-summary');
    const details = document.getElementById('merge-details');
    const {base, choices, skipped, area} = teammateAudit;
    const unresolved = conflicts.filter(({index}) => !choices.has(index));
    updateMergeQuestions(unresolved);
    const selected = additions.filter(({index}) => !skipped.has(index));
    const count = selected.length;
    const omitted = additions.length - count;
    const sections = [];
    const heading = area ? `Proposed updates for ${area}` : 'Proposed updates across all areas';
    if (count) sections.push([heading, ...selected.map(({text}) => '- ' + text)].join('\n'));
    if (base) {
      const remaining = unresolved.length;
      summary.textContent = `Uncontested updates: ${count} · Disagreements left to resolve: ${remaining} of ${conflicts.length}`;
      applyMerge.disabled = remaining > 0 || !(count || conflicts.length);
    } else {
      summary.textContent = `Pending checks to fill: ${count} · Disagreements: ${conflicts.length}`;
      if (conflicts.length) sections.push(['Keep your marks until you edit them in the checklist',
        ...conflicts.map(({check, current, incoming}) => `- ${check} · Yours: ${current} · Teammate: ${incoming}`)
      ].join('\n'));
      fillPending.disabled = !count;
    }
    if (omitted) summary.textContent += ` · Skipped: ${omitted}`;
    if (area) summary.textContent += ` · Edits outside this area: ${deferred}`;
    details.value = sections.join('\n\n');
    details.hidden = !sections.length;
  }

  function updateMergePreview() {
    const source = document.getElementById('merge-source');
    mergePreview.hidden = !teammateAudit;
    mergeArea.value = teammateAudit?.area ?? '';
    mergeChoices.replaceChildren();
    mergeUpdates.replaceChildren();
    const base = teammateAudit?.base;
    fillPending.hidden = loadBase.hidden = !!base;
    loadBase.textContent = teammateAudit?.assignment ? 'Load full original' : 'Load shared original';
    loadSent.hidden = !!base || !teammateAudit?.assignment;
    applyMerge.hidden = !base;
    applyMerge.disabled = fillPending.disabled = true;
    if (!teammateAudit) {
      updateMergeQuestions([]);
      mergeSelection.open = false;
      mergeSelection.hidden = true;
      source.textContent = document.getElementById('merge-summary').textContent = '';
      document.getElementById('merge-details').value = '';
      return;
    }
    const plan = mergePlan();
    showUpdates(plan.additions);
    if (base) {
      source.textContent = `Original: ${base.name} · Teammate: ${teammateAudit.name}. Confirm both files belong to ${currentSetup.client} and you started from this original. CSVs omit client names. Edits back to Pending count too.`;
      showResolutions(plan.conflicts);
    } else {
      source.textContent = `Check that ${teammateAudit.name} belongs to ${currentSetup.client}. The CSV has no client name.`;
    }
    if (teammateAudit.assignment) {
      source.textContent += ` Assigned platforms only: ${teammateAudit.assignment}. Other platforms keep your marks.`;
    }
    updateMergeSummary(plan);
  }

  function closeMerge() {
    teammateAudit = undefined;
    updateMergePreview();
  }

  function updateHistory() {
    const previous = markHistory[historyIndex - 1];
    const next = markHistory[historyIndex];
    undo.disabled = !previous;
    redo.disabled = !next;
    undo.textContent = previous ? 'Undo ' + previous.label : 'Undo';
    redo.textContent = next ? 'Redo ' + next.label : 'Redo';
  }

  function setMarks(changes, direction) {
    invalidateRead();
    actionStatus.textContent = '';
    const selects = auditPlatforms.querySelectorAll('select');
    for (const change of changes) {
      const {index} = change;
      teammateAudit?.choices.delete(index);
      auditRows[index].status = change[direction];
      selects[index].value = change[direction];
    }
    updateHistory();
    updateAudit(changes);
  }

  function editMarks(label, changes) {
    if (changes.length) {
      markHistory.splice(historyIndex);
      markHistory.push({label, changes});
      historyIndex = markHistory.length;
    }
    setMarks(changes, 'after');
  }

  function applyMarks(marks, label) {
    const changes = [];
    marks.forEach((after, index) => {
      const before = auditRows[index].status;
      if (before !== after) changes.push({index, before, after});
    });
    editMarks(label, changes);
    return changes.length;
  }

  function moveHistory(back) {
    const edit = markHistory[back ? historyIndex - 1 : historyIndex];
    if (!edit) return;
    historyIndex += back ? -1 : 1;
    setMarks(edit.changes, back ? 'before' : 'after');
    const row = auditRows[edit.changes[0].index];
    const detail = edit.changes.length === 1
      ? `${row.platform} — ${row.area} is now ${row.status}.`
      : `${edit.changes.length} checks changed.`;
    historyStatus.textContent = `${back ? 'Undid' : 'Redid'} ${edit.label}. ${detail}`;
    if (back && undo.disabled) redo.focus();
    if (!back && redo.disabled) undo.focus();
  }
  undo.addEventListener('click', () => moveHistory(true));
  redo.addEventListener('click', () => moveHistory(false));

  fillPending.addEventListener('click', () => {
    if (!teammateAudit || teammateAudit.base) return;
    const {marks} = mergePlan();
    const changed = applyMarks(marks, 'fill');
    restoreStatus.textContent = `Filled pending checks: ${changed}.`;
    document.getElementById('close-merge').focus();
  });
  applyMerge.addEventListener('click', () => {
    if (!teammateAudit?.base) return;
    const {marks, conflicts} = mergePlan();
    if (conflicts.some(({index}) => !teammateAudit.choices.has(index))) return;
    closeMerge();
    const changed = applyMarks(marks, 'merge');
    restoreStatus.textContent = `Merge complete. Checks changed: ${changed}.`;
    document.getElementById('download-audit').focus();
  });
  document.getElementById('close-merge').addEventListener('click', () => {
    const assigned = teammateAudit?.assignment;
    closeMerge();
    if (assigned) assignment.open = true;
    (assigned ? previewAssignment : document.getElementById('merge-audit')).focus();
  });

  function invalidateRead() {
    revision++;
    restoreStatus.textContent = '';
    historyStatus.textContent = '';
  }

  const resumeFile = document.getElementById('resume-file');
  document.getElementById('resume-audit').addEventListener('click', () => {
    if (currentSetup) return;
    for (const id of ['client', 'agency']) {
      const field = document.getElementById(id);
      if (!field.value.trim()) {
        formStatus.textContent = 'Enter both names before choosing an audit CSV.';
        field.focus();
        return;
      }
    }
    resumeFile.click();
  });
  resumeFile.addEventListener('change', () => {
    if (!currentSetup) readAudit(resumeFile, 'resume');
  });

  for (const mode of ['restore', 'compare', 'merge', 'assignment', 'base', 'sent']) {
    const input = document.getElementById(mode === 'restore' ? 'audit-file' : `${mode}-file`);
    document.getElementById(`${mode}-audit`).addEventListener('click', () => input.click());
    input.addEventListener('change', () => readAudit(input, mode));
  }

  function readAudit(input, mode) {
    const file = input.files[0];
    if (!file) return;
    input.value = '';
    const loadingOriginal = mode === 'base' || mode === 'sent';
    const teammate = loadingOriginal ? teammateAudit : undefined;
    if (loadingOriginal && (!teammate || teammate.base)) return;
    if (mode === 'sent' && !teammate.assignment) return;
    invalidateRead();
    const status = mode === 'resume' ? formStatus : restoreStatus;
    status.textContent = '';
    closeMerge();
    actionStatus.textContent = '';
    if (mode === 'compare') {
      earlierAudit = undefined;
      updateComparison();
    }
    if (file.size > 128 * 1024) {
      status.textContent = 'Choose an ownfirst audit CSV of 128 KB or less.';
      return;
    }
    const started = revision;
    const reader = new FileReader();
    reader.onerror = () => {
      if (started === revision) status.textContent = 'Could not read this file. Your marks are unchanged.';
    };
    reader.onload = () => {
      if (started !== revision) return;
      const inferPlatforms = mode === 'compare' || mode === 'resume';
      const expected = inferPlatforms ? DATA.platforms.flatMap(checksForPlatform)
        : mode === 'sent' ? [...teammate.marks.keys()]
        : mode === 'assignment' ? assignedRows() : auditRows;
      let rows;
      try {
        rows = readAuditCsv(reader.result, expected, inferPlatforms);
      } catch {
        if (mode === 'assignment' || mode === 'sent') {
          status.textContent = 'No marks changed. Use a complete CSV for exactly the assigned platforms. Only status values may change.';
          return;
        }
        status.textContent = inferPlatforms
          ? 'No marks changed. Use a complete ownfirst CSV with all six checks for each listed platform. Only status values may change.'
          : 'No marks changed. Use a complete ownfirst CSV for the same platforms. Only status values may change.';
        return;
      }
      if (mode === 'compare') {
        startComparison(file.name, rows);
        return;
      }
      const marks = rows.map(row => row.status);
      if (mode === 'resume') return resumeAudit(rows);
      if (mode === 'merge' || mode === 'assignment' || loadingOriginal) {
        // The parser returns marks in template order. Keep each tied to its full checklist row.
        const snapshot = {name: file.name, marks: new Map(expected.map((row, index) => [row, marks[index]]))};
        teammateAudit = teammate ? {...teammate, base: snapshot} : {
          ...snapshot,
          assignment: mode === 'assignment' ? [...new Set(rows.map(row => row.platform))].join(', ') : '',
          area: '',
          skipped: new Set(),
          choices: new Map()
        };
        updateMergePreview();
        document.getElementById('merge-source').focus();
        return;
      }
      if (!window.confirm(`Replace all audit marks for ${currentSetup.client}? The CSV contains no client name. Check that it belongs to this client.\n\n${counts(marks)}`)) {
        restoreStatus.textContent = 'Restore canceled. Your marks are unchanged.';
        return;
      }
      earlierAudit = undefined;
      rememberCsv(rows);
      applyMarks(marks, 'CSV restore');
      restoreStatus.textContent = `Restored ${marks.length} checks from CSV.`;
    };
    reader.readAsText(file);
  }

  function resumeAudit(rows) {
    const client = document.getElementById('client').value.trim();
    const agency = document.getElementById('agency').value.trim();
    if (!client || !agency || currentSetup) return;
    const ids = new Set(rows.map(row => row.platformId));
    const platforms = DATA.platforms.filter(platform => ids.has(platform.id));
    const names = platforms.map(platform => platform.name).join(', ');
    if (!window.confirm(`Resume this audit for ${client}? The CSV contains no client name. Check that it belongs to this client.\n\nUse these platforms from the CSV: ${names}\n${counts(rows.map(row => row.status))}`)) {
      formStatus.textContent = 'Resume canceled. Your platform selection is unchanged.';
      return;
    }
    for (const box of platformList.querySelectorAll('input')) box.checked = ids.has(box.value);
    rememberCsv(rows);
    buildAudit(platforms, rows);
    showGuide(platforms, {client, agency, ids: [...ids]});
    restoreStatus.textContent = `Resumed ${rows.length} checks from CSV.`;
    document.getElementById('download-audit').focus();
  }

  function checksForPlatform(platform) {
    return platformAudit(platform).map(row => ({...row, platformId: platform.id}));
  }

  function buildAudit(platforms, previousRows) {
    // Row indexes belong only to this guide and platform selection.
    markHistory.length = historyIndex = 0;
    updateHistory();
    auditPlatforms.replaceChildren();
    document.getElementById('report').open = false;
    reportPlatforms.replaceChildren();
    reportArea.value = '';
    reportView.value = 'summary';
    taskStatus.value = '';
    followUp.open = false;
    questionPlatforms.replaceChildren();
    questionArea.value = '';
    questionScope.value = 'all';
    recheck.open = false;
    recheckPlatforms.replaceChildren();
    recheckArea.value = '';
    recheckNA.checked = false;
    document.getElementById('recheck-selection').hidden = platforms.length < 2;
    document.getElementById('report-selection').hidden = platforms.length < 2;
    document.getElementById('question-selection').hidden = platforms.length < 2;
    assignment.hidden = platforms.length < 2;
    assignment.open = false;
    assignmentPlatforms.replaceChildren();
    auditArea.value = '';
    auditStatus.value = '';
    expandedPlatforms = undefined;
    auditRows = [];
    earlierAudit = undefined;
    for (const platform of platforms) {
      for (const [container, field] of [[questionPlatforms, 'question'], [recheckPlatforms, 'recheck'], [reportPlatforms, 'report']]) {
        const option = platformOption(platform, field);
        option.querySelector('input').checked = true;
        container.append(option);
      }
      if (!assignment.hidden) assignmentPlatforms.append(platformOption(platform, 'assigned'));
      // Adding a platform can shift every row in the checklist.
      const rows = previousRows.filter(row => row.platformId === platform.id);
      if (!rows.length) rows.push(...checksForPlatform(platform));
      auditRows.push(...rows);
      const group = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = platform.name;
      if (rows[0]?.unverified) {
        const warning = document.createElement('span');
        warning.className = 'platform-warning';
        warning.textContent = 'Unverified guidance. Confirm current provider instructions.';
        summary.append(warning);
      }
      group.append(summary);
      for (const row of rows) {
        const label = document.createElement('label');
        label.className = 'audit-check';
        label.dataset.area = row.area;
        const description = document.createElement('span');
        const area = document.createElement('strong');
        area.textContent = row.area;
        description.append(area, ' — ', row.check);
        label.append(description, markPicker(row));
        group.append(label);
      }
      auditPlatforms.append(group);
    }
    updateAssignment();
    updateAudit();
  }

  function platformOption(platform, field) {
    const label = document.createElement('label');
    label.className = 'platform';
    const input = document.createElement('input');
    input.type = 'checkbox'; input.name = field; input.value = platform.id;
    const name = document.createElement('span'); name.className = 'platform-name'; name.textContent = platform.name;
    if (platform.sources.some(source => source.verification_status === 'unverified')) {
      const flag = document.createElement('span'); flag.className = 'platform-warning'; flag.textContent = 'Review guidance'; name.append(flag);
    }
    label.append(input, name);
    return label;
  }
  for (const platform of DATA.platforms) {
    platformList.append(platformOption(platform, 'platform'));
  }
  form.addEventListener('input', event => {
    if (event.target === resumeFile) return;
    invalidateRead();
    closeMerge();
    document.getElementById('empty').hidden = false; document.getElementById('output').hidden = true;
    formStatus.textContent = ''; actionStatus.textContent = '';
  });
  form.addEventListener('submit', event => {
    invalidateRead();
    closeMerge();
    event.preventDefault(); formStatus.textContent = '';
    const client = document.getElementById('client').value.trim();
    const agency = document.getElementById('agency').value.trim();
    const selected = new Set(Array.from(form.querySelectorAll('input[name="platform"]:checked'), input => input.value));
    if (!client || !agency || !selected.size) { formStatus.textContent = 'Add both names and choose at least one platform.'; return; }
    const platforms = DATA.platforms.filter(platform => selected.has(platform.id));
    const setup = {client, agency, ids: [...selected]};
    if (JSON.stringify(setup) !== JSON.stringify(currentSetup)) {
      const sameNames = currentSetup && currentSetup.client === client && currentSetup.agency === agency;
      const discarded = auditRows.filter(row =>
        (row.status !== 'Pending' || previousMark(row) !== 'Pending') && (!sameNames || !selected.has(row.platformId))
      );
      const affected = new Set(discarded.map(row => row.platform));
      const warning = sameNames
        ? `Discard audit marks for ${[...affected].join(', ')}?`
        : 'Start a new guide and discard all audit marks?';
      if ((discarded.length || (!sameNames && unsavedChanges().length)) &&
          !window.confirm(`${warning} Cancel to return to the previous guide and download its CSV.`)) {
        document.getElementById('client').value = currentSetup.client;
        document.getElementById('agency').value = currentSetup.agency;
        for (const input of form.querySelectorAll('input[name="platform"]')) {
          input.checked = currentSetup.ids.includes(input.value);
        }
        document.getElementById('empty').hidden = true;
        document.getElementById('output').hidden = false;
        actionStatus.textContent = 'Previous guide and audit marks restored.';
        return;
      }
      if (sameNames) {
        formStatus.textContent = 'Kept marks for platforms still selected. New platforms start at Pending.';
        if (earlierAudit) formStatus.textContent += ' Cleared the previous CSV comparison.';
      }
      if (!sameNames) lastFullCsv = undefined;
      buildAudit(platforms, sameNames ? auditRows : []);
    }
    showGuide(platforms, setup);
  });

  function showGuide(platforms, setup) {
    currentSetup = setup;
    const {client, agency} = setup;
    document.getElementById('resume-setup').hidden = true;
    rendered = guide(platforms, client, agency);
    guideField.value = rendered;
    messageField.value = clientMessage(platforms, client, agency);
    document.getElementById('empty').hidden = true;
    document.getElementById('output').hidden = false;
    actionStatus.textContent = 'Your guide is ready to review.';
  }
  function download(content, type, filename) {
    const blob = new Blob([content], {type});
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; document.body.append(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    actionStatus.textContent = `Requested download of ${filename}.`;
  }
  async function copy(field) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(field.value);
      actionStatus.textContent = 'Copied to your clipboard.';
    } catch {
      field.focus(); field.select();
      actionStatus.textContent = 'Select the text and copy it with your keyboard.';
    }
  }
  document.getElementById('copy-message').addEventListener('click', () => copy(messageField));
  copyReport.addEventListener('click', () => copy(reportText));
  function reportFilename(extension) {
    const partial = reportPlatforms.querySelector('input:not(:checked)');
    const suffix = (partial ? '-selected' : '') + (reportArea.value ? '-' + reportArea.value.toLowerCase() : '');
    const name = {tasks: 'ownfirst-tasks', summary: 'ownfirst-status', matrix: 'ownfirst-matrix'}[reportView.value];
    const mark = reportView.value === 'tasks' && taskStatus.value ? '-' + taskStatus.value.toLowerCase().replace(' ', '-') : '';
    return `${name}${suffix}${mark}.${extension}`;
  }
  downloadReport.addEventListener('click', () => {
    download(reportText.value, 'text/markdown;charset=utf-8', reportFilename('md'));
  });
  downloadReportCsv.addEventListener('click', () => {
    const report = selectedReport('csv');
    if (report) download(report.text, 'text/csv;charset=utf-8', reportFilename('csv'));
  });
  copyQuestions.addEventListener('click', () => copy(followUpDraft));
  copyDisagreements.addEventListener('click', () => copy(mergeDraft));
  copyChanges.addEventListener('click', () => copy(changes));
  document.getElementById('clear-comparison').addEventListener('click', () => {
    earlierAudit = undefined;
    updateComparison();
    actionStatus.textContent = '';
    document.getElementById('compare-audit').focus();
  });
  document.getElementById('download-audit').addEventListener('click', () => {
    download(auditCsv(auditRows), 'text/csv;charset=utf-8', 'ownfirst-audit.csv');
    rememberCsv(auditRows, true);
    updateSaveStatus();
  });
  document.getElementById('copy-guide').addEventListener('click', () => copy(guideField));
  document.getElementById('download-md').addEventListener('click', () => download(rendered, 'text/markdown;charset=utf-8', 'ownfirst-guide.md'));
  document.getElementById('download-html').addEventListener('click', () => download(html(rendered), 'text/html;charset=utf-8', 'ownfirst-guide.html'));
})();
