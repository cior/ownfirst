(() => {
  const form = document.getElementById('builder');
  const platformList = document.getElementById('platforms');
  const formStatus = document.getElementById('form-status');
  const actionStatus = document.getElementById('action-status');
  const guideField = document.getElementById('guide');
  const messageField = document.getElementById('message');
  const followUp = document.getElementById('follow-up');
  const followUpDraft = document.getElementById('follow-up-draft');
  const changes = document.getElementById('changes');
  const copyChanges = document.getElementById('copy-changes');
  const restoreStatus = document.getElementById('restore-status');
  const mergePreview = document.getElementById('merge-preview');
  const fillPending = document.getElementById('fill-pending');
  const auditArea = document.getElementById('audit-area');
  const auditPlatforms = document.getElementById('audit-platforms');
  let expandedPlatforms;
  let rendered = '';
  let currentSetup;
  let auditRows = [];
  let earlierAudit;
  let teammateAudit;
  let revision = 0;
  const statuses = ['Pending', 'Reviewed', 'Follow up', 'N/A'];
  const questions = {
    Ownership: 'Who on your team holds owner or administrator access?',
    Billing: 'Who manages billing and renewals?',
    Access: 'Which people and integrations still need access, and for what work?',
    Security: 'Has your team checked sign-in protection and account recovery with a backup contact?',
    Offboarding: 'Who will remove our access and check that your team can still sign in?',
    Evidence: 'Who reviewed this, when did they review it, and who will handle any next steps?'
  };

  function counts(marks) {
    return statuses.map(status =>
      `${status}: ${marks.filter(mark => mark === status).length}`
    ).join(' · ');
  }

  function updateAudit() {
    document.getElementById('audit-counts').textContent = counts(auditRows.map(row => row.status));
    updateAreaCounts();
    updateFollowUp();
    updateComparison();
    updateMergePreview();
  }

  function updateAreaCounts() {
    const area = auditArea.value;
    const marks = auditRows.filter(row => row.area === area).map(row => row.status);
    document.getElementById('area-counts').textContent = area ? `${area} · ${counts(marks)}` : '';
  }

  for (const {area} of auditItems) auditArea.add(new Option(area, area));
  auditArea.addEventListener('change', () => {
    const area = auditArea.value;
    if (!area && !expandedPlatforms) return;
    // Remember the full checklist layout across switches between individual areas.
    if (area && !expandedPlatforms) {
      expandedPlatforms = new Set(auditPlatforms.querySelectorAll('details[open]'));
    }
    for (const group of auditPlatforms.children) {
      group.open = !!area || expandedPlatforms.has(group);
      for (const label of group.querySelectorAll('.audit-check')) {
        label.hidden = !!area && label.dataset.area !== area;
      }
    }
    if (!area) expandedPlatforms = undefined;
    updateAreaCounts();
  });

  function updateFollowUp() {
    const flagged = auditRows.filter(row => row.status === 'Follow up');
    followUp.hidden = !flagged.length;
    if (!flagged.length) {
      followUp.open = false;
      followUpDraft.value = '';
      return;
    }
    const lines = ['Could you help us confirm the following items for each platform listed?', ''];
    for (const {area} of auditItems) {
      const names = flagged.filter(row => row.area === area).map(row => row.platform);
      if (names.length) lines.push(`- ${names.join(', ')} — ${questions[area]}`);
    }
    const warnings = new Set(flagged.filter(row => row.unverified).map(row => row.platform));
    if (warnings.size) {
      lines.push('', `Unverified guidance for ${[...warnings].join(', ')}. Please check the provider’s current instructions.`);
    }
    lines.push('', 'Please leave out passwords, codes, tokens and payment details.');
    followUpDraft.value = lines.join('\n');
  }

  function updateComparison() {
    document.getElementById('comparison').hidden = !earlierAudit;
    const summary = document.getElementById('comparison-summary');
    const lines = [];
    if (earlierAudit) {
      auditRows.forEach((row, index) => {
        const previous = earlierAudit.marks[index];
        if (previous === row.status) return;
        const warning = row.unverified ? ' (Unverified guidance)' : '';
        lines.push(`- ${row.platform}${warning} — ${row.area}: ${previous} → ${row.status}`);
      });
    }
    summary.textContent = earlierAudit
      ? `Compared with ${earlierAudit.name} · ${lines.length} of ${auditRows.length} checks changed`
      : '';
    changes.value = lines.length ? ['Audit changes (earlier CSV → current review)', ...lines].join('\n') : '';
    changes.hidden = copyChanges.hidden = !lines.length;
  }

  function mergePlan() {
    const additions = [];
    const conflicts = [];
    const marks = auditRows.map((row, index) => {
      const incoming = teammateAudit.marks[index];
      if (incoming === 'Pending' || incoming === row.status) return row.status;
      const warning = row.unverified ? ' (Unverified guidance)' : '';
      const check = `${row.platform}${warning} — ${row.area}`;
      if (row.status === 'Pending') {
        additions.push(`- ${check} → ${incoming}`);
        return incoming;
      }
      conflicts.push(`- ${check} · Yours: ${row.status} · Teammate: ${incoming}`);
      return row.status;
    });
    return {marks, additions, conflicts};
  }

  function updateMergePreview() {
    const source = document.getElementById('merge-source');
    const summary = document.getElementById('merge-summary');
    const details = document.getElementById('merge-details');
    mergePreview.hidden = !teammateAudit;
    if (!teammateAudit) {
      source.textContent = summary.textContent = details.value = '';
      fillPending.disabled = true;
      return;
    }
    const {additions, conflicts} = mergePlan();
    source.textContent = `Check that ${teammateAudit.name} belongs to ${currentSetup.client}. The CSV has no client name.`;
    summary.textContent = `Pending checks to fill: ${additions.length} · Disagreements: ${conflicts.length}`;
    const sections = [];
    if (additions.length) sections.push(['Proposed updates across all areas', ...additions].join('\n'));
    if (conflicts.length) sections.push(['Keep your marks until you edit them in the checklist', ...conflicts].join('\n'));
    details.value = sections.join('\n\n');
    details.hidden = !sections.length;
    fillPending.disabled = !additions.length;
  }

  function closeMerge() {
    teammateAudit = undefined;
    updateMergePreview();
  }

  function applyMarks(marks) {
    const selects = auditPlatforms.querySelectorAll('select');
    marks.forEach((status, i) => {
      auditRows[i].status = status;
      selects[i].value = status;
    });
    updateAudit();
  }

  fillPending.addEventListener('click', () => {
    if (!teammateAudit) return;
    const {marks, additions} = mergePlan();
    if (!additions.length) return;
    applyMarks(marks);
    actionStatus.textContent = '';
    restoreStatus.textContent = `Filled pending checks: ${additions.length}. Download a new audit CSV to save your marks.`;
    document.getElementById('close-merge').focus();
  });
  document.getElementById('close-merge').addEventListener('click', () => {
    closeMerge();
    document.getElementById('merge-audit').focus();
  });

  function invalidateRead() {
    revision++;
    restoreStatus.textContent = '';
  }

  // Accept quoted and unquoted cells, including doubled quotes and commas in checks.
  function readCsv(text) {
    const csv = text.replace(/^\uFEFF/, '');
    const cell = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/y;
    const records = [];
    while (cell.lastIndex < csv.length) {
      const record = [];
      for (let i = 0; i < 5; i++) {
        const match = cell.exec(csv);
        if (!match || (match[3] === ',') !== (i < 4)) throw new Error('Invalid CSV');
        record.push(match[1] === undefined ? match[2] : match[1].replace(/""/g, '"'));
      }
      records.push(record);
    }
    return records;
  }

  function readMarks(text) {
    const [header, ...records] = readCsv(text);
    const [expectedHeader, ...expected] = readCsv(auditCsv(auditRows));
    if (JSON.stringify(header) !== JSON.stringify(expectedHeader) || records.length !== expected.length) {
      throw new Error('Unexpected audit format');
    }
    // Match the exported text, including warnings, even after a spreadsheet sort.
    const key = ([platform, area, check, , warning]) => JSON.stringify([platform, area, check, warning]);
    const byCheck = new Map();
    for (const record of records) {
      const status = record[3];
      if (!statuses.includes(status) || byCheck.has(key(record))) throw new Error('Invalid mark');
      byCheck.set(key(record), status);
    }
    return expected.map(record => {
      const status = byCheck.get(key(record));
      if (!status) throw new Error('Mismatched check');
      byCheck.delete(key(record));
      return status;
    });
  }

  for (const [mode, inputId] of [['restore', 'audit-file'], ['compare', 'compare-file'], ['merge', 'merge-file']]) {
    const input = document.getElementById(inputId);
    document.getElementById(`${mode}-audit`).addEventListener('click', () => input.click());
    input.addEventListener('change', () => readAudit(input, mode));
  }

  function readAudit(input, mode) {
    const file = input.files[0];
    if (!file) return;
    input.value = '';
    invalidateRead();
    closeMerge();
    actionStatus.textContent = '';
    if (mode === 'compare') {
      earlierAudit = undefined;
      updateComparison();
    }
    if (file.size > 128 * 1024) {
      restoreStatus.textContent = 'Choose an ownfirst audit CSV of 128 KB or less.';
      return;
    }
    const started = revision;
    const reader = new FileReader();
    reader.onerror = () => {
      if (started === revision) restoreStatus.textContent = 'Could not read this file. Your marks are unchanged.';
    };
    reader.onload = () => {
      if (started !== revision) return;
      let marks;
      try {
        marks = readMarks(reader.result);
      } catch {
        restoreStatus.textContent = 'No marks changed. Use a complete ownfirst CSV for the same platforms. Only status values may change.';
        return;
      }
      if (mode === 'merge') {
        teammateAudit = {name: file.name, marks};
        updateMergePreview();
        return;
      }
      if (mode === 'compare') {
        earlierAudit = {name: file.name, marks};
        updateComparison();
        return;
      }
      if (!window.confirm(`Replace all audit marks for ${currentSetup.client}? The CSV contains no client name. Check that it belongs to this client.\n\n${counts(marks)}`)) {
        restoreStatus.textContent = 'Restore canceled. Your marks are unchanged.';
        return;
      }
      earlierAudit = undefined;
      applyMarks(marks);
      restoreStatus.textContent = `Restored ${marks.length} checks from CSV.`;
    };
    reader.readAsText(file);
  }

  function buildAudit(platforms, previousRows) {
    auditPlatforms.replaceChildren();
    auditArea.value = '';
    expandedPlatforms = undefined;
    auditRows = [];
    earlierAudit = undefined;
    for (const platform of platforms) {
      // Adding a platform can shift every row in the checklist.
      const rows = previousRows.filter(row => row.platformId === platform.id);
      if (!rows.length) {
        for (const row of platformAudit(platform)) rows.push({...row, platformId: platform.id});
      }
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
        const select = document.createElement('select');
        select.setAttribute('aria-label', `${row.platform} — ${row.area} status`);
        for (const status of statuses) select.add(new Option(status, status));
        select.value = row.status;
        select.addEventListener('change', () => {
          invalidateRead();
          row.status = select.value;
          updateAudit();
          actionStatus.textContent = '';
        });
        label.append(description, select);
        group.append(label);
      }
      auditPlatforms.append(group);
    }
    updateAudit();
  }
  for (const platform of DATA.platforms) {
    const label = document.createElement('label');
    label.className = 'platform';
    const input = document.createElement('input');
    input.type = 'checkbox'; input.name = 'platform'; input.value = platform.id;
    const name = document.createElement('span'); name.className = 'platform-name'; name.textContent = platform.name;
    if (platform.sources.some(source => source.verification_status === 'unverified')) {
      const flag = document.createElement('span'); flag.className = 'platform-warning'; flag.textContent = 'Review guidance'; name.append(flag);
    }
    label.append(input, name); platformList.append(label);
  }
  form.addEventListener('input', () => {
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
        row.status !== 'Pending' && (!sameNames || !selected.has(row.platformId))
      );
      const affected = new Set(discarded.map(row => row.platform));
      const warning = sameNames
        ? `Discard audit marks for ${[...affected].join(', ')}?`
        : 'Start a new guide and discard all audit marks?';
      if (discarded.length && !window.confirm(`${warning} Cancel to return to the previous guide and download its CSV.`)) {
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
      currentSetup = setup;
      buildAudit(platforms, sameNames ? auditRows : []);
    }
    rendered = guide(platforms, client, agency);
    guideField.value = rendered;
    messageField.value = clientMessage(platforms, client, agency);
    document.getElementById('empty').hidden = true;
    document.getElementById('output').hidden = false;
    actionStatus.textContent = 'Your guide is ready to review.';
  });
  function download(content, type, filename) {
    const blob = new Blob([content], {type});
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; document.body.append(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    actionStatus.textContent = `Downloaded ${filename}.`;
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
  document.getElementById('copy-follow-up').addEventListener('click', () => copy(followUpDraft));
  copyChanges.addEventListener('click', () => copy(changes));
  document.getElementById('clear-comparison').addEventListener('click', () => {
    earlierAudit = undefined;
    updateComparison();
    actionStatus.textContent = '';
    document.getElementById('compare-audit').focus();
  });
  document.getElementById('download-audit').addEventListener('click', () => download(auditCsv(auditRows), 'text/csv;charset=utf-8', 'ownfirst-audit.csv'));
  document.getElementById('copy-guide').addEventListener('click', () => copy(guideField));
  document.getElementById('download-md').addEventListener('click', () => download(rendered, 'text/markdown;charset=utf-8', 'ownfirst-guide.md'));
  document.getElementById('download-html').addEventListener('click', () => download(html(rendered), 'text/html;charset=utf-8', 'ownfirst-guide.html'));
})();
