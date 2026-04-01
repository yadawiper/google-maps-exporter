// Google Maps Business Exporter — Popup v3
(function () {
  'use strict';

  // ─── State ────────────────────────────────────────────────────────────────
  let businesses  = [];
  let filtered    = [];
  let selectedIdx = -1;
  let totalItems  = 0;

  // ─── DOM ──────────────────────────────────────────────────────────────────
  const $ = id => document.getElementById(id);

  const dot            = $('dot');
  const statusText     = $('statusText');
  const countTotal     = $('countTotal');
  const countDetail    = $('countDetail');
  const countExport    = $('countExport');
  const progressBar    = $('progressBar');
  const chkDeep        = $('chkDeep');
  const deepHint       = $('deepHint');
  const btnStart       = $('btnStart');
  const btnStop        = $('btnStop');
  const btnList        = $('btnList');
  const warningBox     = $('warningBox');
  const controlSection = $('controlSection');
  const listSection    = $('listSection');
  const exportSection  = $('exportSection');
  const searchInput    = $('searchInput');
  const bizList        = $('bizList');
  const detailDrawer   = $('detailDrawer');
  const btnBack        = $('btnBack');
  const btnCloseDrawer = $('btnCloseDrawer');
  const btnExcel       = $('btnExcel');
  const btnCsv         = $('btnCsv');
  const btnJson        = $('btnJson');
  const btnClear       = $('btnClear');

  // Detail drawer fields
  const dName    = $('dName');
  const dCat     = $('dCat');
  const dStars   = $('dStars');
  const dRating  = $('dRating');
  const dReviews = $('dReviews');
  const dAddress = $('dAddress');
  const dPhone   = $('dPhone');
  const dWebsite = $('dWebsite');
  const dHours   = $('dHours');
  const dUrl     = $('dUrl');

  // ─── UI helpers ───────────────────────────────────────────────────────────

  function setStatus(state, text) {
    dot.className = 'dot ' + state;
    statusText.textContent = text;
  }

  function setProgress(pct, animate) {
    progressBar.classList.toggle('anim', !!animate);
    progressBar.style.width = animate ? '' : (pct || 0) + '%';
  }

  function updateCounts() {
    countTotal.textContent  = businesses.length;
    const withDetail = businesses.filter(b => b.address || b.phone || b.website).length;
    countDetail.textContent = withDetail;
    const full = businesses.filter(b => b.name && (b.phone || b.address || b.website)).length;
    countExport.textContent = full;
  }

  function showView(view) {
    controlSection.style.display = view === 'control' ? '' : 'none';
    listSection.style.display    = view === 'list'    ? '' : 'none';
    // exportSection lives inside controlSection; show when data exists and in control view
    if (view === 'control') {
      exportSection.style.display = businesses.length > 0 ? '' : 'none';
    }
  }

  function showExportIfNeeded() {
    exportSection.style.display = businesses.length > 0 ? '' : 'none';
  }

  // ─── List rendering ───────────────────────────────────────────────────────

  function renderList(filter) {
    const q = (filter || '').toLowerCase().trim();
    filtered = q
      ? businesses.filter(b => (b.name || '').toLowerCase().includes(q))
      : businesses.slice();

    bizList.innerHTML = '';

    if (filtered.length === 0) {
      bizList.innerHTML = '<div style="padding:20px;text-align:center;color:#bdbdbd;font-size:12px">暂无数据</div>';
      return;
    }

    filtered.forEach((b, i) => {
      const row = document.createElement('div');
      row.className = 'biz-row' + (i === selectedIdx ? ' selected' : '');
      row.dataset.idx = i;

      const hasDetail  = b.address || b.phone || b.website;
      const statusIcon = hasDetail ? '✓' : '…';
      const statusCls  = hasDetail ? 'ok' : 'wait';

      row.innerHTML = `
        <div>
          <div class="biz-name" title="${esc(b.name)}">${esc(b.name)}</div>
          <div class="biz-cat"  title="${esc(b.category)}">${esc(b.category || '—')}</div>
        </div>
        <div class="biz-rating">${b.rating ? '★ ' + b.rating : '—'}</div>
        <div class="biz-rating" style="color:#202124;font-size:11px;text-align:right">${esc(b.phone || '—')}</div>
        <div class="biz-status ${statusCls}">${statusIcon}</div>
      `;

      row.addEventListener('click', () => selectRow(i, row));
      bizList.appendChild(row);
    });
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g,'&amp;').replace(/</g,'&lt;')
      .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function selectRow(idx, rowEl) {
    bizList.querySelectorAll('.biz-row.selected').forEach(r => r.classList.remove('selected'));
    if (selectedIdx === idx) {
      selectedIdx = -1;
      detailDrawer.style.display = 'none';
      return;
    }
    selectedIdx = idx;
    rowEl.classList.add('selected');
    showDetail(filtered[idx]);
  }

  // ─── Detail drawer ────────────────────────────────────────────────────────

  function showDetail(b) {
    if (!b) return;
    detailDrawer.style.display = '';

    dName.textContent = b.name || '—';
    dCat.textContent  = b.category || '';

    const r = parseFloat(b.rating);
    if (r) {
      dStars.textContent  = '★'.repeat(Math.floor(r)) + (r % 1 >= 0.5 ? '½' : '');
      dRating.textContent = ' ' + b.rating;
    } else {
      dStars.textContent = dRating.textContent = '';
    }
    dReviews.textContent = b.reviewCount ? `(${b.reviewCount} 条评价)` : '';

    setValue(dAddress, b.address);
    setValue(dPhone,   b.phone);
    setLink(dWebsite,  b.website);
    setValue(dHours,   b.hours);
    setLink(dUrl,      b.url, b.url ? '打开 Maps ↗' : '');
  }

  function setValue(el, val) {
    el.className = 'detail-value' + (val ? '' : ' empty');
    el.textContent = val || '未获取';
  }

  function setLink(el, href, label) {
    if (href) {
      el.className = 'detail-value';
      const display = label || (href.length > 42 ? href.slice(0, 42) + '…' : href);
      el.innerHTML = `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(display)}</a>`;
    } else {
      el.className = 'detail-value empty';
      el.textContent = '未获取';
    }
  }

  // ─── Export ───────────────────────────────────────────────────────────────

  const HEADERS  = ['名称', '类型', '评分', '评价数', '地址', '电话', '网址', '营业时间', 'Google Maps 链接'];
  const KEYS     = ['name','category','rating','reviewCount','address','phone','website','hours','url'];

  // Excel 只导出这三列
  const EXCEL_HEADERS = ['公司名称', '电话', '网址'];
  const EXCEL_KEYS    = ['name', 'phone', 'website'];

  function ts() {
    const n = new Date(), p = x => String(x).padStart(2,'0');
    return `${n.getFullYear()}${p(n.getMonth()+1)}${p(n.getDate())}_${p(n.getHours())}${p(n.getMinutes())}`;
  }

  function download(content, filename, type) {
    const blob = new Blob([content], { type });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  // Excel via SheetJS (loaded from xlsx.mini.min.js)
  function exportExcel() {
    if (!businesses.length) return;
    if (typeof XLSX === 'undefined') { alert('XLSX 库未加载，请重新安装扩展'); return; }

    const rows = [EXCEL_HEADERS];
    businesses.forEach(b => rows.push(EXCEL_KEYS.map(k => b[k] || '')));

    const ws = XLSX.utils.aoa_to_sheet(rows);

    // Column widths: 公司名称, 电话, 网址
    ws['!cols'] = [{wch:32}, {wch:18}, {wch:50}];

    // Style header row bold (xlsx-mini supports limited styling)
    const range = XLSX.utils.decode_range(ws['!ref']);
    for (let C = range.s.c; C <= range.e.c; C++) {
      const cell = ws[XLSX.utils.encode_cell({r:0, c:C})];
      if (cell) cell.s = { font: { bold: true }, fill: { fgColor: { rgb: '1a73e8' } } };
    }

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '企业信息');

    const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob  = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url   = URL.createObjectURL(blob);
    const a     = document.createElement('a');
    a.href = url; a.download = `maps_export_${ts()}.xlsx`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  function exportCSV() {
    if (!businesses.length) return;
    const escCell = v => {
      const s = String(v == null ? '' : v);
      return (s.includes(',') || s.includes('"') || s.includes('\n'))
        ? '"' + s.replace(/"/g,'""') + '"' : s;
    };
    const rows = [HEADERS.join(',')];
    businesses.forEach(b => rows.push(KEYS.map(k => escCell(b[k])).join(',')));
    download('\uFEFF' + rows.join('\r\n'), `maps_export_${ts()}.csv`, 'text/csv;charset=utf-8');
  }

  function exportJSON() {
    if (!businesses.length) return;
    download(JSON.stringify(businesses, null, 2), `maps_export_${ts()}.json`, 'application/json');
  }

  // ─── Tab / messaging ──────────────────────────────────────────────────────

  function getActiveTab() {
    return new Promise(resolve =>
      chrome.tabs.query({ active: true, currentWindow: true }, tabs => resolve(tabs[0]))
    );
  }

  function sendToContent(tab, msg) {
    return new Promise((resolve, reject) => {
      chrome.tabs.sendMessage(tab.id, msg, resp => {
        if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
        else resolve(resp);
      });
    });
  }

  // ─── Init ─────────────────────────────────────────────────────────────────

  async function init() {
    const tab = await getActiveTab();
    const onMaps = tab && tab.url &&
      (tab.url.includes('google.com/maps') || tab.url.includes('maps.google.com'));

    if (!onMaps) {
      warningBox.style.display = '';
      btnStart.disabled = true;
      setStatus('idle', '请先打开 Google Maps 搜索页面');
      return;
    }

    try {
      const resp = await sendToContent(tab, { action: 'ping' });
      setStatus('idle', resp && resp.ready ? '已就绪，点击开始' : '请先搜索关键词');
    } catch {
      try {
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
        setStatus('idle', '已就绪，点击开始');
      } catch {
        warningBox.style.display = '';
        setStatus('error', '脚本注入失败，请刷新 Maps 页面');
        btnStart.disabled = true;
      }
    }
  }

  // ─── Button handlers ──────────────────────────────────────────────────────

  btnStart.addEventListener('click', async () => {
    const tab = await getActiveTab();
    if (!tab) return;

    businesses = []; filtered = []; selectedIdx = -1; totalItems = 0;
    updateCounts();
    setProgress(0, true);
    btnStart.style.display = 'none';
    btnStop.style.display  = '';
    btnList.style.display  = 'none';
    showExportIfNeeded();
    detailDrawer.style.display  = 'none';
    setStatus('running', '正在滚动搜索结果...');

    try {
      await sendToContent(tab, { action: 'start', deep: chkDeep.checked });
    } catch (e) {
      setStatus('error', '通信失败: ' + e.message);
      btnStart.style.display = ''; btnStop.style.display = 'none';
    }
  });

  btnStop.addEventListener('click', async () => {
    const tab = await getActiveTab();
    if (tab) sendToContent(tab, { action: 'stop' }).catch(() => {});
    setProgress(0, false);
    btnStart.style.display = '';
    btnStop.style.display  = 'none';
    setStatus('idle', `已停止，共 ${businesses.length} 条`);
    if (businesses.length > 0) { btnList.style.display = ''; showExportIfNeeded(); }
  });

  btnList.addEventListener('click', () => {
    showView('list');
    renderList(searchInput.value);
    detailDrawer.style.display = 'none';
  });

  btnBack.addEventListener('click', () => {
    showView('control');
    detailDrawer.style.display = 'none';
    selectedIdx = -1;
  });

  btnCloseDrawer.addEventListener('click', () => {
    detailDrawer.style.display = 'none';
    bizList.querySelectorAll('.biz-row.selected').forEach(r => r.classList.remove('selected'));
    selectedIdx = -1;
  });

  searchInput.addEventListener('input', () => {
    selectedIdx = -1;
    detailDrawer.style.display = 'none';
    renderList(searchInput.value);
  });

  chkDeep.addEventListener('change', () => {
    deepHint.textContent = chkDeep.checked ? '推荐（较慢，含完整电话/地址/网址）' : '快速模式（仅基本信息）';
  });

  btnExcel.addEventListener('click', exportExcel);
  btnCsv.addEventListener('click',   exportCSV);
  btnJson.addEventListener('click',  exportJSON);

  btnClear.addEventListener('click', () => {
    businesses = []; filtered = []; selectedIdx = -1;
    updateCounts();
    detailDrawer.style.display = 'none';
    bizList.innerHTML = '';
    showExportIfNeeded();
    btnList.style.display = 'none';
    showView('control');
    setStatus('idle', '已清空');
    setProgress(0, false);
  });

  // ─── Messages from background (forwarded from content script) ─────────────

  chrome.runtime.onMessage.addListener(msg => {

    // Phase 1: new card found
    if (msg.action === 'progress') {
      if (msg.item) businesses.push(msg.item);
      updateCounts();
      setStatus('running', `正在滚动... 已找到 ${msg.count} 条 · ${msg.lastName}`);
      if (listSection.style.display !== 'none') renderList(searchInput.value);
      return;
    }

    // Transition to phase 2
    if (msg.action === 'phase2') {
      totalItems = msg.total;
      setProgress(0, false);
      dot.className = 'dot enrich';
      setStatus('enrich', `获取详情中... (0/${totalItems})`);
      return;
    }

    // Phase 2: one item enriched
    if (msg.action === 'enrichProgress') {
      if (msg.item) {
        // Update existing entry or push new
        const idx = businesses.findIndex(b =>
          b.url === msg.item.url || b.name === msg.item.name
        );
        if (idx !== -1) businesses[idx] = msg.item;
        else businesses.push(msg.item);
      }
      updateCounts();
      const pct = totalItems > 0 ? Math.round((msg.done / totalItems) * 100) : 0;
      setProgress(pct, false);
      setStatus('enrich', `获取详情 ${msg.done}/${totalItems} · ${msg.lastName}`);
      if (listSection.style.display !== 'none') renderList(searchInput.value);
      return;
    }

    // Done
    if (msg.action === 'done') {
      if (Array.isArray(msg.businesses) && msg.businesses.length > 0) {
        businesses = msg.businesses;
      }
      updateCounts();
      setProgress(100, false);
      setStatus('done', `完成！共 ${businesses.length} 条企业数据`);
      btnStart.style.display = '';
      btnStop.style.display  = 'none';
      if (businesses.length > 0) {
        btnList.style.display = '';
        showExportIfNeeded();
      }
      if (listSection.style.display !== 'none') renderList(searchInput.value);
      return;
    }

    // Error
    if (msg.action === 'error') {
      setStatus('error', msg.message || '未知错误');
      btnStart.style.display = ''; btnStop.style.display = 'none';
    }
  });

  // ─── Boot ─────────────────────────────────────────────────────────────────
  init();

})();
