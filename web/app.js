(() => {
  const form = document.getElementById('builder');
  const platformList = document.getElementById('platforms');
  const formStatus = document.getElementById('form-status');
  const actionStatus = document.getElementById('action-status');
  const guideField = document.getElementById('guide');
  const messageField = document.getElementById('message');
  let rendered = '';
  let currentSetup;
  let auditRows = [];
  const statuses = ['Pending', 'Reviewed', 'Follow up', 'N/A'];

  function updateCounts() {
    document.getElementById('audit-counts').textContent = statuses.map(status =>
      `${status}: ${auditRows.filter(row => row.status === status).length}`
    ).join(' · ');
  }

  function buildAudit(platforms) {
    const container = document.getElementById('audit-platforms');
    container.replaceChildren();
    auditRows = [];
    for (const platform of platforms) {
      const rows = platformAudit(platform);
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
        const description = document.createElement('span');
        const area = document.createElement('strong');
        area.textContent = row.area;
        description.append(area, ' — ', row.check);
        const select = document.createElement('select');
        select.setAttribute('aria-label', `${row.platform} — ${row.area} status`);
        for (const status of statuses) select.add(new Option(status, status));
        select.value = row.status;
        select.addEventListener('change', () => {
          row.status = select.value;
          updateCounts();
          actionStatus.textContent = '';
        });
        label.append(description, select);
        group.append(label);
      }
      container.append(group);
    }
    updateCounts();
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
    document.getElementById('empty').hidden = false; document.getElementById('output').hidden = true;
    formStatus.textContent = ''; actionStatus.textContent = '';
  });
  form.addEventListener('submit', event => {
    event.preventDefault(); formStatus.textContent = '';
    const client = document.getElementById('client').value.trim();
    const agency = document.getElementById('agency').value.trim();
    const selected = new Set(Array.from(form.querySelectorAll('input[name="platform"]:checked'), input => input.value));
    if (!client || !agency || !selected.size) { formStatus.textContent = 'Add both names and choose at least one platform.'; return; }
    const platforms = DATA.platforms.filter(platform => selected.has(platform.id));
    const setup = {client, agency, ids: [...selected]};
    if (JSON.stringify(setup) !== JSON.stringify(currentSetup)) {
      if (currentSetup && auditRows.some(row => row.status !== 'Pending') &&
          !window.confirm('Start a new guide and discard your audit marks? Cancel to return to the previous guide and download its CSV.')) {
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
      currentSetup = setup;
      buildAudit(platforms);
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
  document.getElementById('download-audit').addEventListener('click', () => download(auditCsv(auditRows), 'text/csv;charset=utf-8', 'ownfirst-audit.csv'));
  document.getElementById('copy-guide').addEventListener('click', () => copy(guideField));
  document.getElementById('download-md').addEventListener('click', () => download(rendered, 'text/markdown;charset=utf-8', 'ownfirst-guide.md'));
  document.getElementById('download-html').addEventListener('click', () => download(html(rendered), 'text/html;charset=utf-8', 'ownfirst-guide.html'));
})();
