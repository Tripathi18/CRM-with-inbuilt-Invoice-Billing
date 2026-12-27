const apiInput = document.getElementById('apiUrl');
const keyInput = document.getElementById('extKey');
const btn = document.getElementById('captureBtn');
const statusEl = document.getElementById('status');

chrome.storage.sync.get(['pathixoApiUrl', 'pathixoExtKey'], (cfg) => {
  apiInput.value = cfg.pathixoApiUrl || 'http://127.0.0.1:8787';
  keyInput.value = cfg.pathixoExtKey || '';
});

btn.addEventListener('click', async () => {
  const apiUrl = (apiInput.value || 'http://127.0.0.1:8787').replace(/\/$/, '');
  const extKey = (keyInput.value || '').trim();
  chrome.storage.sync.set({ pathixoApiUrl: apiUrl, pathixoExtKey: extKey });

  btn.disabled = true;
  statusEl.textContent = 'Reading visible results on this tab...';

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('No active tab found.');

    const extracted = await chrome.tabs.sendMessage(tab.id, { type: 'PATHIXO_CAPTURE_PAGE' });
    const leads = extracted?.leads || [];
    if (leads.length === 0) {
      statusEl.textContent = 'No listings detected on this page. Scroll the results list and try again.';
      btn.disabled = false;
      return;
    }

    statusEl.textContent = `Sending ${leads.length} lead(s) to Pathixo...`;
    const res = await fetch(`${apiUrl}/api/webhooks/gmb-extension`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Pathixo-Ext-Key': extKey },
      body: JSON.stringify({ leads, pageUrl: extracted.pageUrl, enrichWeb: true }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    statusEl.textContent = `Sent ${data.ingested} lead(s)! They are streaming live into Pathixo CRM.`;
  } catch (err) {
    statusEl.textContent = `Error: ${err.message}`;
  } finally {
    btn.disabled = false;
  }
});
