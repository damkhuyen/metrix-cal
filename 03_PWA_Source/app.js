/* ==========================================================================
   GRABB CAL PRO V10 — OFFLINE-FIRST PWA ENGINE + INTERACTIVE SIMULATOR
   4,118 Models • 121 Makers • 315 Key-by-Key SOPs • 9 Scale Panel Archetypes
   ========================================================================== */

(() => {
  'use strict';

  const STATE = {
    data: null,
    modelsFiltered: [],
    sopsList: [],
    sopsFiltered: [],
    selectedModelId: null,
    selectedSopId: null,
    pageLimit: 80,
    tierFilter: 'all',
    favorites: new Set(JSON.parse(localStorage.getItem('grabb_v10_favs') || '[]')),
    checkedSteps: JSON.parse(localStorage.getItem('grabb_v10_checks') || '{}'),
    customPhotos: JSON.parse(localStorage.getItem('grabb_v10_photos') || '{}'),
    simStepByCtx: {},
    pendingPhotoModelId: null,
    deferredPrompt: null,
  };

  const $ = (id) => document.getElementById(id);

  function normText(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'd')
      .toLowerCase();
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatKeycaps(text) {
    let safe = esc(text);
    safe = safe.replace(/\[([^\[\]]{1,24})\]/g, (_, inner) => `<kbd class="keycap">${inner}</kbd>`);
    safe = safe.replace(
      /(phím\s+)([#\*→←↑↓]|ZERO|TARE|FUNC|CAL|MODE|UNIT|UNITS|ENTER|HOLD|PRINT|ON\/OFF|RE-ZERO|REZERO|NET\/GROSS|C|CE|MR|M\+|ESC|MENU|OK|SET|SPAN|GROSS|B\/G)/gi,
      (_, prefix, key) => `${prefix}<kbd class="keycap">${key}</kbd>`
    );
    return safe;
  }

  // Expose formatter for simulator.js
  window.GRABB_FORMAT_KEYS = formatKeycaps;

  function stepText(st) {
    return typeof st === 'string' ? st : st.t;
  }

  function mapCategoryGroup(cat) {
    const c = String(cat || '').toLowerCase();
    if (c.includes('moisture')) return 'moisture';
    if (c.includes('indicator') || c.includes('terminal') || c.includes('plc') || c.includes('transmitter')) return 'indicator';
    if (c.includes('analytical') || c.includes('semi-micro') || c.includes('micro')) return 'analytical';
    if (c.includes('precision') || c.includes('laboratory') || c.includes('milligram')) return 'precision';
    if (c.includes('crane') || c.includes('hanging') || c.includes('dynamometer') || c.includes('force')) return 'crane';
    if (c.includes('medical') || c.includes('healthcare') || c.includes('body')) return 'medical';
    if (c.includes('counting')) return 'counting';
    if (c.includes('retail') || c.includes('price') || c.includes('label') || c.includes('barcode') || c.includes('pos')) return 'retail';
    if (c.includes('pocket') || c.includes('kitchen') || c.includes('compact')) return 'pocket';
    return 'industrial';
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2300);
  }

  function copyText(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(`Đã sao chép ${label || 'nội dung'}`));
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast(`Đã sao chép ${label || 'nội dung'}`);
    }
  }

  // =========================================================================
  // THEME & OFFLINE STATUS
  // =========================================================================
  function initTheme() {
    const saved = localStorage.getItem('grabb_v10_theme') || 'light';
    applyTheme(saved);
    $('themeBtn').addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      const next = cur === 'dark' ? 'light' : 'dark';
      localStorage.setItem('grabb_v10_theme', next);
      applyTheme(next);
    });
  }

  function applyTheme(mode) {
    document.documentElement.setAttribute('data-theme', mode);
    $('themeIcon').textContent = mode === 'dark' ? '☀️' : '🌙';
  }

  function updateOnlineBadge() {
    const badge = $('offlineBadge');
    const label = $('offlineLabel');
    if (!navigator.onLine) {
      badge.classList.add('offline');
      label.textContent = 'Offline Mode';
    } else {
      badge.classList.remove('offline');
      label.textContent = STATE.data ? 'Offline Ready • V10' : 'Online';
    }
  }

  // =========================================================================
  // PWA SERVICE WORKER & INSTALL PROMPT
  // =========================================================================
  function initPWA() {
    window.addEventListener('online', updateOnlineBadge);
    window.addEventListener('offline', updateOnlineBadge);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').then((reg) => {
        if (reg.active) updateOnlineBadge();
      }).catch(() => {});
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      STATE.deferredPrompt = e;
      const btn = $('installBtn');
      if (btn) btn.style.display = 'inline-flex';
    });

    $('installBtn').addEventListener('click', async () => {
      if (!STATE.deferredPrompt) return;
      STATE.deferredPrompt.prompt();
      const { outcome } = await STATE.deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        showToast('Đang cài đặt GRABB Cal Pro lên thiết bị...');
        $('installBtn').style.display = 'none';
      }
      STATE.deferredPrompt = null;
    });
  }

  // =========================================================================
  // CUSTOM MODEL PHOTO UPLOAD (COMPRESSED & STORED OFFLINE)
  // =========================================================================
  function initPhotoUploader() {
    const input = $('photoUploadInput');
    if (!input) return;
    input.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      const modelId = STATE.pendingPhotoModelId;
      input.value = '';
      if (!file || !modelId) return;

      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxW = 480;
          const scale = Math.min(1, maxW / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
          try {
            STATE.customPhotos[modelId] = dataUrl;
            localStorage.setItem('grabb_v10_photos', JSON.stringify(STATE.customPhotos));
            showToast('Đã gắn & lưu ảnh thật của thiết bị trên máy');
            if (STATE.selectedModelId === modelId) selectModel(modelId, false);
          } catch (err) {
            showToast('Bộ nhớ trình duyệt đầy, hãy xóa bớt ảnh cũ.');
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // =========================================================================
  // NAVIGATION TABS
  // =========================================================================
  function switchTab(tabName) {
    document.querySelectorAll('.tab-btn, .mobile-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    document.querySelectorAll('.view-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `view-${tabName}`);
    });
    closeMobileDetails();
  }

  function closeMobileDetails() {
    $('modelDetail').classList.remove('mobile-open');
    $('sopDetail').classList.remove('mobile-open');
  }

  function initNavigation() {
    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
  }

  // =========================================================================
  // DATA LOAD & INDEXING
  // =========================================================================
  async function loadBundle() {
    try {
      const resp = await fetch('./data/grabb_v10_bundle.json');
      const data = await resp.json();
      STATE.data = data;

      data.models.forEach((m) => {
        m._grp = mapCategoryGroup(m.ct);
        m._q = normText(`${m.md} ${m.mk} ${m.fm} ${m.an} ${m.sp} ${m.ct} ${m.cp} ${m.id}`);
      });

      STATE.sopsList = Object.values(data.sops).map((s) => ({
        ...s,
        _q: normText(`${s.id} ${s.mk} ${s.fm} ${s.ms.join(' ')} ${s.ke} ${s.st.map(stepText).join(' ')}`),
      }));

      populateFilters();
      updateFavCounter();
      filterModels(true);
      filterSops(true);
      renderPasscodes('');
      renderErrors('');
      renderChinese('');
      renderOimlTable();
      computeOiml();
      updateOnlineBadge();

      if (window.innerWidth > 860) {
        if (STATE.modelsFiltered.length) selectModel(STATE.modelsFiltered[0].id, false);
        if (STATE.sopsFiltered.length) selectSop(STATE.sopsFiltered[0].id, false);
      }
    } catch (err) {
      $('modelResultsMeta').textContent = 'Lỗi nạp dữ liệu JSON';
      $('modelList').innerHTML = `<div class="detail-empty">Không thể tải <code>data/grabb_v10_bundle.json</code>. Hãy mở ứng dụng qua HTTP server hoặc dùng file Standalone HTML.</div>`;
    }
  }

  function populateFilters() {
    const makerSel = $('makerFilter');
    const sopMakerSel = $('sopMakerFilter');
    const frag1 = document.createDocumentFragment();
    const frag2 = document.createDocumentFragment();

    STATE.data.makers.forEach(([mk, cnt]) => {
      const o1 = document.createElement('option');
      o1.value = mk;
      o1.textContent = `${mk} (${cnt})`;
      frag1.appendChild(o1);

      const o2 = document.createElement('option');
      o2.value = mk;
      o2.textContent = mk;
      frag2.appendChild(o2);
    });
    makerSel.appendChild(frag1);
    sopMakerSel.appendChild(frag2);

    $('cnt-models').textContent = STATE.data.models.length.toLocaleString('vi-VN');
    $('cnt-sops').textContent = STATE.sopsList.length;
    $('cnt-passcodes').textContent = STATE.data.passcodes.length;
    $('cnt-errors').textContent = STATE.data.errors.length;
  }

  function updateFavCounter() {
    $('favCount').textContent = STATE.favorites.size;
  }

  function toggleFavorite(modelId) {
    if (STATE.favorites.has(modelId)) {
      STATE.favorites.delete(modelId);
      showToast('Đã bỏ lưu model');
    } else {
      STATE.favorites.add(modelId);
      showToast('Đã lưu model vào danh sách ★');
    }
    localStorage.setItem('grabb_v10_favs', JSON.stringify([...STATE.favorites]));
    updateFavCounter();
    if (STATE.tierFilter === 'fav') filterModels(false);
    if (STATE.selectedModelId === modelId) selectModel(modelId, false);
  }

  // =========================================================================
  // VIEW 1: MODELS MASTER
  // =========================================================================
  function filterModels(resetLimit = true) {
    if (!STATE.data) return;
    if (resetLimit) STATE.pageLimit = 80;

    const rawQ = $('modelSearch').value.trim();
    const tokens = normText(rawQ).split(/\s+/).filter(Boolean);
    const mk = $('makerFilter').value;
    const grp = $('catFilter').value;
    const tier = STATE.tierFilter;

    $('modelSearchClear').classList.toggle('visible', rawQ.length > 0);

    STATE.modelsFiltered = STATE.data.models.filter((m) => {
      if (mk && m.mk !== mk) return false;
      if (grp && m._grp !== grp) return false;
      if (tier === '1A' && m.tr !== '1A') return false;
      if (tier === '1B' && m.tr !== '1B') return false;
      if (tier === 'fav' && !STATE.favorites.has(m.id)) return false;
      if (tokens.length) {
        for (let i = 0; i < tokens.length; i++) {
          if (!m._q.includes(tokens[i])) return false;
        }
      }
      return true;
    });

    $('modelResultsMeta').textContent = `${STATE.modelsFiltered.length.toLocaleString('vi-VN')} / ${STATE.data.models.length.toLocaleString('vi-VN')} model`;
    renderModelList();
  }

  function renderModelList() {
    const listEl = $('modelList');
    const items = STATE.modelsFiltered.slice(0, STATE.pageLimit);

    if (!items.length) {
      listEl.innerHTML = `<div class="detail-empty">Không tìm thấy model phù hợp. Thử xóa bộ lọc hoặc nhập ngắn hơn (VD: <code>A12</code>, <code>PX224</code>, <code>CL5200</code>).</div>`;
      $('modelLoadMoreWrap').style.display = 'none';
      return;
    }

    listEl.innerHTML = items
      .map((m) => {
        const isSel = m.id === STATE.selectedModelId ? ' selected' : '';
        const isFav = STATE.favorites.has(m.id) ? ' ★' : '';
        const hasPhoto = STATE.customPhotos[m.id] ? ' 📷' : '';
        const tierBadge =
          m.tr === '1A'
            ? `<span class="badge badge-pdf">PDF 1A</span>`
            : `<span class="badge badge-platform">OEM 1B</span>`;
        return `
          <button class="list-item${isSel}" data-model-id="${esc(m.id)}" type="button" role="option">
            <div class="item-top">
              <span class="item-model">${esc(m.md)}${isFav}${hasPhoto}</span>
              <span class="item-maker">${esc(m.mk)}</span>
            </div>
            <div class="item-specs">
              <span>Max: <strong>${esc(m.cp)}</strong></span>
              <span>d: <strong>${esc(m.rd)}</strong></span>
            </div>
            <div class="item-tags">
              ${tierBadge}
              <span class="badge badge-sop">${esc(m.sp)}</span>
              <span class="badge badge-muted">${esc(m.fm)}</span>
            </div>
          </button>`;
      })
      .join('');

    const rem = STATE.modelsFiltered.length - items.length;
    const moreWrap = $('modelLoadMoreWrap');
    if (rem > 0) {
      moreWrap.style.display = 'block';
      $('modelLoadMoreBtn').textContent = `Hiển thị thêm (còn ${rem.toLocaleString('vi-VN')} model)`;
    } else {
      moreWrap.style.display = 'none';
    }
  }

  function renderChecklistHtml(sop, contextKey, ptype, maker, model) {
    const doneMap = STATE.checkedSteps[contextKey] || {};
    const total = sop.st.length;
    const doneCount = sop.st.reduce((acc, _, idx) => acc + (doneMap[idx] ? 1 : 0), 0);
    const pct = total ? Math.round((doneCount / total) * 100) : 0;

    if (STATE.simStepByCtx[contextKey] === undefined) {
      STATE.simStepByCtx[contextKey] = -1; // Start at CAL Entry step
    }
    const simIdx = STATE.simStepByCtx[contextKey];

    const simHtml = window.GRABB_SIM
      ? window.GRABB_SIM.buildSimulatorHTML(contextKey, ptype, maker, model, sop, simIdx)
      : '';

    const stepsHtml = sop.st
      .map((st, idx) => {
        const checked = !!doneMap[idx];
        const isCurrent = simIdx === idx;
        const txt = stepText(st);
        const scr = typeof st === 'object' && st.scr ? st.scr : `STEP ${idx + 1}`;
        const keys = typeof st === 'object' && st.ks ? st.ks : [];
        const keyBadges = keys.map((k) => `<kbd class="keycap">${esc(k)}</kbd>`).join(' ');
        return `
          <div class="step-item${checked ? ' done' : ''}${isCurrent ? ' sim-current' : ''}">
            <input class="step-check" type="checkbox" ${checked ? 'checked' : ''} data-ctx="${esc(contextKey)}" data-idx="${idx}" aria-label="Đánh dấu hoàn tất bước ${idx + 1}" />
            <div class="step-body">
              <div class="step-meta-row">
                <span class="step-num-pill">B${idx + 1}</span>
                <span class="step-scr-mini" title="Màn hình hiển thị">${esc(scr)}</span>
                ${keyBadges}
              </div>
              <span class="step-text">${formatKeycaps(txt)}</span>
            </div>
            <button type="button" class="btn step-jump-btn" data-sim-ctx="${esc(contextKey)}" data-sim-jump="${idx}" title="Hiển thị bước này trên màn hình mô phỏng">Mô phỏng</button>
          </div>`;
      })
      .join('');

    return `
      ${simHtml}

      <div class="sop-section-head">
        <h3 class="sop-section-title">
          Checklist thực hành <span class="badge badge-sop">${esc(sop.id)}</span>
          <span class="badge badge-muted">${doneCount}/${total} bước (${pct}%)</span>
        </h3>
        <button class="btn btn-sm reset-checks-btn" data-ctx="${esc(contextKey)}" type="button">Đặt lại tick</button>
      </div>
      <div class="progress-track"><div class="progress-bar" style="width:${pct}%"></div></div>

      <div class="callout callout-warn">
        <div class="callout-title">Điều kiện chuẩn bị &amp; Khóa phần cứng (Jumper / Seal)</div>
        <div>${formatKeycaps(sop.pr)}</div>
      </div>

      <div class="callout callout-entry">
        <div class="callout-title">
          <span>Vào chế độ hiệu chuẩn (Calibration Entry)</span>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-sm step-jump-btn" data-sim-ctx="${esc(contextKey)}" data-sim-jump="-1" type="button">Mô phỏng</button>
            <button class="btn btn-sm copy-entry-btn" data-copy="${esc(sop.ke)}" type="button">Sao chép</button>
          </div>
        </div>
        <div style="font-weight:600;">${formatKeycaps(sop.ke)}</div>
      </div>

      <div class="step-list">${stepsHtml}</div>

      <div class="callout callout-ok">
        <div class="callout-title">
          <span>Lưu bộ nhớ (EEPROM), Thoát &amp; Niêm phong (Re-Seal)</span>
          <button class="btn btn-sm step-jump-btn" data-sim-ctx="${esc(contextKey)}" data-sim-jump="${total}" type="button">Mô phỏng</button>
        </div>
        <div>${formatKeycaps(sop.sv)}</div>
      </div>

      <div class="callout">
        <div class="callout-title">Kiểm tra sau hiệu chuẩn &amp; Lưu ý lỗi thường gặp</div>
        <div>${formatKeycaps(sop.vt)}</div>
      </div>
    `;
  }

  function selectModel(modelId, openMobile = true, preserveScroll = false) {
    const m = STATE.data.models.find((x) => x.id === modelId);
    if (!m) return;
    STATE.selectedModelId = modelId;

    document.querySelectorAll('#modelList .list-item').forEach((el) => {
      el.classList.toggle('selected', el.dataset.modelId === modelId);
    });

    const sop = STATE.data.sops[m.sp];
    const isFav = STATE.favorites.has(m.id);
    const customImg = STATE.customPhotos[m.id];
    const ptype = m.pt || 'indicator';
    const googleImgUrl = `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(`${m.mk} ${m.md} scale`)}`;

    const tierPill =
      m.tr === '1A'
        ? `<span class="badge badge-pdf">Tier 1A • PDF Chính Hãng</span>`
        : `<span class="badge badge-platform">Tier 1B • PDF Bo Mạch OEM Gốc</span>`;

    const hwVisualHtml = customImg
      ? `<img src="${customImg}" alt="Ảnh thực tế ${esc(m.mk)} ${esc(m.md)}" class="hw-real-img" />`
      : (window.GRABB_SIM ? window.GRABB_SIM.renderHardwareSVG(ptype, m.mk, m.md, m.cp, m.rd) : '');

    const detailEl = $('modelDetail');
    const prevScroll = detailEl.scrollTop;

    detailEl.innerHTML = `
      <div class="mobile-back-bar">
        <button class="btn btn-sm mobile-close-btn" type="button">← Quay lại danh sách</button>
        <span class="badge badge-sop">${esc(m.sp)}</span>
      </div>

      <div class="detail-header">
        <div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span class="badge badge-muted">${esc(m.id)}</span>
            ${tierPill}
            <span class="badge badge-muted">${esc(m.og)}</span>
          </div>
          <h2 class="detail-title">${esc(m.mk)} — ${esc(m.md)}</h2>
          <div class="detail-subtitle">${esc(m.fm)} • ${esc(m.ct)}${m.an ? ` • Mã đặt hàng: <code>${esc(m.an)}</code>` : ''}</div>
        </div>
        <div class="detail-actions">
          <button class="btn btn-sm fav-btn${isFav ? ' active' : ''}" data-fav="${esc(m.id)}" type="button">${isFav ? '★ Đã lưu' : '☆ Lưu'}</button>
          <a class="btn btn-sm btn-teal" href="${esc(m.ur)}" target="_blank" rel="noopener noreferrer">Mở PDF ↗</a>
          <button class="btn btn-sm print-sop-btn" type="button">In SOP</button>
        </div>
      </div>

      <div class="hw-hero">
        <div class="hw-photo-card">
          <div class="hw-photo-frame">${hwVisualHtml}</div>
          <div class="hw-photo-actions">
            <a class="btn" href="${googleImgUrl}" target="_blank" rel="noopener noreferrer" title="Mở ảnh thực tế sản phẩm trên Google Images">📷 Xem ảnh thật</a>
            <button class="btn attach-photo-btn" data-photo-id="${esc(m.id)}" type="button" title="Chụp hoặc tải ảnh thực tế thiết bị lưu vào máy">${customImg ? 'Đổi ảnh' : '📸 Gắn ảnh máy'}</button>
            ${customImg ? `<button class="btn remove-photo-btn" data-photo-id="${esc(m.id)}" type="button" title="Xóa ảnh đã gắn">✕</button>` : ''}
          </div>
        </div>

        <div class="hw-specs-col">
          <div class="spec-box">
            <div class="spec-label">Mức cân tối đa (Max)</div>
            <div class="spec-val mono">${esc(m.cp)}</div>
          </div>
          <div class="spec-box">
            <div class="spec-label">Bước nhảy / Độ đọc (d)</div>
            <div class="spec-val mono">${esc(m.rd)}</div>
          </div>
          <div class="spec-box">
            <div class="spec-label">Phân cấp (e / Class)</div>
            <div class="spec-val">${esc(m.de)}</div>
          </div>
          <div class="spec-box">
            <div class="spec-label">Kích thước bàn / đĩa cân</div>
            <div class="spec-val">${esc(m.pn)}</div>
          </div>
          <div class="spec-box">
            <div class="spec-label">Kiểu hiệu chuẩn</div>
            <div class="spec-val">${esc(m.cl)}</div>
          </div>
          <div class="spec-box">
            <div class="spec-label">Quả chuẩn khuyến nghị</div>
            <div class="spec-val">${esc(m.cw)}</div>
          </div>
        </div>
      </div>

      ${sop ? renderChecklistHtml(sop, `model:${m.id}`, ptype, m.mk, m.md) : ''}

      <div class="callout" style="font-size:12px;color:var(--text-muted);">
        <div class="callout-title" style="color:var(--text-secondary);">Nguồn PDF &amp; Bằng chứng xác minh V10</div>
        <div>${esc(m.ev)}</div>
        <div style="margin-top:5px;word-break:break-all;">
          <a href="${esc(m.ur)}" target="_blank" rel="noopener noreferrer">${esc(m.ur)}</a>
        </div>
      </div>
    `;

    detailEl.scrollTop = preserveScroll ? prevScroll : 0;
    if (openMobile && window.innerWidth <= 860) {
      detailEl.classList.add('mobile-open');
    }
  }

  // =========================================================================
  // VIEW 2: 315 SOPS LIBRARY
  // =========================================================================
  function filterSops() {
    if (!STATE.data) return;
    const rawQ = $('sopSearch').value.trim();
    const tokens = normText(rawQ).split(/\s+/).filter(Boolean);
    const mk = $('sopMakerFilter').value;

    $('sopSearchClear').classList.toggle('visible', rawQ.length > 0);

    STATE.sopsFiltered = STATE.sopsList.filter((s) => {
      if (mk && s.mk !== mk) return false;
      if (tokens.length) {
        for (let i = 0; i < tokens.length; i++) {
          if (!s._q.includes(tokens[i])) return false;
        }
      }
      return true;
    });

    $('sopResultsMeta').textContent = `${STATE.sopsFiltered.length} / ${STATE.sopsList.length} SOP`;
    renderSopList();
  }

  function renderSopList() {
    const listEl = $('sopList');
    if (!STATE.sopsFiltered.length) {
      listEl.innerHTML = `<div class="detail-empty">Không tìm thấy SOP phù hợp.</div>`;
      return;
    }

    listEl.innerHTML = STATE.sopsFiltered
      .map((s) => {
        const isSel = s.id === STATE.selectedSopId ? ' selected' : '';
        return `
          <button class="list-item${isSel}" data-sop-id="${esc(s.id)}" type="button" role="option">
            <div class="item-top">
              <span class="item-model">${esc(s.id)} • ${esc(s.mk)}</span>
              <span class="badge badge-muted">${s.st.length} bước</span>
            </div>
            <div class="item-specs"><strong>${esc(s.fm)}</strong></div>
            <div style="font-size:11.5px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              Model: ${esc(s.ms.slice(0, 6).join(', '))}${s.ms.length > 6 ? '...' : ''}
            </div>
          </button>`;
      })
      .join('');
  }

  function selectSop(sopId, openMobile = true, preserveScroll = false) {
    const s = STATE.data.sops[sopId];
    if (!s) return;
    STATE.selectedSopId = sopId;

    document.querySelectorAll('#sopList .list-item').forEach((el) => {
      el.classList.toggle('selected', el.dataset.sopId === sopId);
    });

    const detailEl = $('sopDetail');
    const prevScroll = detailEl.scrollTop;
    const sampleModel = s.ms[0] || s.fm;
    const ptype = s.pt || 'indicator';

    detailEl.innerHTML = `
      <div class="mobile-back-bar">
        <button class="btn btn-sm mobile-close-btn" type="button">← Quay lại danh sách SOP</button>
        <span class="badge badge-sop">${esc(s.id)}</span>
      </div>

      <div class="detail-header">
        <div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span class="badge badge-sop">${esc(s.id)}</span>
            <span class="badge badge-muted">${s.st.length} bước phím bấm</span>
          </div>
          <h2 class="detail-title">${esc(s.mk)} — ${esc(s.fm)}</h2>
          <div class="detail-subtitle">Quả chuẩn: <strong>${esc(s.cw)}</strong></div>
        </div>
        <div class="detail-actions">
          <button class="btn btn-sm print-sop-btn" type="button">In SOP</button>
        </div>
      </div>

      <div class="callout" style="margin-bottom:14px;">
        <div class="callout-title" style="color:var(--text-secondary);">Các Model / SKU áp dụng (${s.ms.length} mã)</div>
        <div style="font-family:var(--font-mono);font-size:12px;">${esc(s.ms.join(', '))}</div>
      </div>

      ${renderChecklistHtml(s, `sop:${s.id}`, ptype, s.mk, sampleModel)}
    `;

    detailEl.scrollTop = preserveScroll ? prevScroll : 0;
    if (openMobile && window.innerWidth <= 860) {
      detailEl.classList.add('mobile-open');
    }
  }

  // =========================================================================
  // VIEW 3: 30 PASSCODES
  // =========================================================================
  function renderPasscodes(q) {
    const tokens = normText(q).split(/\s+/).filter(Boolean);
    const items = STATE.data.passcodes.filter((p) => {
      const hay = normText(`${p.code} ${p.group} ${p.sequence} ${p.models} ${p.note}`);
      return tokens.every((t) => hay.includes(t));
    });
    $('passMeta').textContent = `${items.length} / ${STATE.data.passcodes.length} mã`;
    $('passGrid').innerHTML = items
      .map(
        (p) => `
      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <span class="passcode-code">${esc(p.code)}</span>
          <button class="btn btn-sm copy-entry-btn" data-copy="${esc(p.code)}" type="button">Copy mã</button>
        </div>
        <div class="badge badge-sop" style="align-self:flex-start;">${esc(p.group)}</div>
        <div style="font-size:13px;"><strong>Thao tác:</strong> ${formatKeycaps(p.sequence)}</div>
        <div style="font-size:12px;color:var(--text-secondary);"><strong>Áp dụng:</strong> ${esc(p.models)}</div>
        <div style="font-size:12px;color:var(--text-muted);border-top:1px solid var(--border);padding-top:6px;">${esc(p.note)}</div>
      </div>`
      )
      .join('');
  }

  // =========================================================================
  // VIEW 4: 22 ERROR CODES
  // =========================================================================
  function renderErrors(q) {
    const tokens = normText(q).split(/\s+/).filter(Boolean);
    const items = STATE.data.errors.filter((e) => {
      const hay = normText(`${e.code} ${e.brands} ${e.cause} ${e.resolution}`);
      return tokens.every((t) => hay.includes(t));
    });
    $('errMeta').textContent = `${items.length} / ${STATE.data.errors.length} mã lỗi`;
    $('errGrid').innerHTML = items
      .map(
        (e) => `
      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <span class="error-code-pill">${esc(e.code)}</span>
          <span class="badge badge-muted">${esc(e.brands)}</span>
        </div>
        <div style="font-size:13px;"><strong>Nguyên nhân:</strong> ${esc(e.cause)}</div>
        <div style="font-size:13px;color:var(--emerald);background:var(--emerald-soft);border:1px solid var(--emerald-border);padding:8px 10px;border-radius:8px;">
          <strong>Khắc phục:</strong> ${formatKeycaps(e.resolution)}
        </div>
      </div>`
      )
      .join('');
  }

  // =========================================================================
  // VIEW 5: CHINESE KEYPAD & TECHNICAL GLOSSARY
  // =========================================================================
  function renderChinese(q) {
    const tokens = normText(q).split(/\s+/).filter(Boolean);
    const keys = STATE.data.cn_keys.filter((k) => {
      const hay = normText(`${k.cn} ${k.vn} ${k.en} ${k.role}`) + ' ' + k.cn;
      return tokens.every((t) => hay.includes(t) || k.cn.includes(q.trim()));
    });
    $('cnGrid').innerHTML = keys
      .map(
        (k) => `
      <div class="cn-card">
        <div class="cn-keycap">${esc(k.cn)}</div>
        <div class="cn-body">
          <div class="cn-vn">${esc(k.vn)}</div>
          <div class="cn-en">${esc(k.en)}</div>
          <div class="cn-role">${esc(k.role)}</div>
        </div>
      </div>`
      )
      .join('');

    const gl = STATE.data.glossary.filter((g) => {
      const hay = normText(`${g.term} ${g.en} ${g.vn}`);
      return tokens.every((t) => hay.includes(t));
    });
    $('glossaryBody').innerHTML = gl
      .map(
        (g) => `
      <tr>
        <td><strong style="font-family:var(--font-mono);">${esc(g.term)}</strong></td>
        <td>${esc(g.en)}</td>
        <td>${esc(g.vn)}</td>
      </tr>`
      )
      .join('');
  }

  // =========================================================================
  // VIEW 6: OIML WEIGHT CALCULATOR (R76 / R111)
  // =========================================================================
  function renderOimlTable() {
    $('oimlTableBody').innerHTML = STATE.data.oiml
      .map(
        (o) => `
      <tr>
        <td><strong>${esc(o.type)}</strong></td>
        <td><span class="badge badge-pdf">${esc(o.cls)}</span></td>
        <td style="font-family:var(--font-mono);font-size:12.5px;">${esc(o.load)}</td>
        <td>${esc(o.note)}</td>
      </tr>`
      )
      .join('');
  }

  function fmtMass(grams) {
    if (grams >= 1e6) return `${+(grams / 1e6).toFixed(3)} tấn (${(grams / 1e3).toLocaleString('vi-VN')} kg)`;
    if (grams >= 1000) return `${+(grams / 1000).toFixed(3)} kg`;
    if (grams >= 1) return `${+grams.toFixed(4)} g`;
    return `${+(grams * 1000).toFixed(3)} mg`;
  }

  function computeOiml() {
    const maxRaw = parseFloat($('calcMax').value);
    const dRaw = parseFloat($('calcD').value);
    const maxU = $('calcMaxUnit').value;
    const dU = $('calcDUnit').value;
    const scaleType = $('calcType').value;

    const unitToG = { mg: 0.001, g: 1, kg: 1000, t: 1e6 };
    if (!maxRaw || !dRaw || maxRaw <= 0 || dRaw <= 0) {
      $('calcOutput').innerHTML = `<div class="detail-empty">Nhập giá trị Max và bước nhảy d hợp lệ (&gt; 0).</div>`;
      return;
    }

    const maxG = maxRaw * unitToG[maxU];
    const dG = dRaw * unitToG[dU];
    const nDiv = maxG / dG;

    let oimlClass = 'M1';
    let scaleLabel = 'Cân công nghiệp / thương mại (Class III)';
    let spanRatioMin = 0.5;
    let spanRatioRec = 1.0;
    let tip = 'Đặt quả chuẩn ở chính giữa bàn cân, chờ biểu tượng ổn định (STABLE) sáng mới nhấn xác nhận.';

    let detected = scaleType;
    if (detected === 'auto') {
      if (dG <= 0.0005) detected = 'class1';
      else if (dG <= 0.1 && maxG <= 35000 && nDiv >= 20000) detected = 'class2';
      else if (maxG >= 15e6) detected = 'truck';
      else detected = 'bench';
    }

    if (detected === 'class1') {
      oimlClass = dG <= 0.00005 ? 'E1 / E2' : 'E2 (hoặc F1 cho độ đọc 0.1mg nội bộ)';
      scaleLabel = 'Cân phân tích / Vi lượng (Class I)';
      spanRatioMin = 0.5;
      spanRatioRec = 1.0;
      tip = 'BẮT BUỘC ổn định nhiệt nguồn (Warm-up) 30–60 phút, đóng kín lồng kính chắn gió, dùng nhíp/găng tay gắp quả E2 để tránh truyền nhiệt và độ ẩm từ tay.';
    } else if (detected === 'class2') {
      oimlClass = dG <= 0.005 ? 'E2 / F1' : 'F1 (hoặc F2)';
      scaleLabel = 'Cân kỹ thuật phòng thí nghiệm (Class II)';
      spanRatioMin = 0.5;
      spanRatioRec = 1.0;
      tip = 'Chỉnh bọt thủy về tâm, ổn định nhiệt nguồn (Warm-up) 15–30 phút, tránh luồng gió điều hòa thổi trực tiếp vào đĩa cân.';
    } else if (detected === 'truck') {
      oimlClass = 'M1 (tối thiểu 20%–30% Max + tải phụ thay thế)';
      scaleLabel = 'Cân ô tô / Trạm cân xe tải (Class III)';
      spanRatioMin = 0.2;
      spanRatioRec = 0.35;
      tip = 'Kiểm tra gầm bàn cân không kẹt dị vật cơ khí, kiểm tra lệch góc từng cảm biến tải (Corner Test) trước khi hiệu chuẩn Span tổng.';
    } else if (detected === 'crane') {
      oimlClass = 'M1';
      scaleLabel = 'Cân treo điện tử (Class III)';
      spanRatioMin = 0.2;
      spanRatioRec = 0.5;
      tip = 'Treo tải thẳng đứng, không đung đưa; tuyệt đối không đứng dưới vùng tải khi treo quả chuẩn lớn.';
    } else {
      oimlClass = nDiv > 10000 ? 'F2 / M1' : 'M1';
      scaleLabel = 'Cân bàn / Cân sàn / Bán lẻ (Class III)';
      spanRatioMin = 0.33;
      spanRatioRec = 1.0;
      tip = 'Kiểm tra 4 ốc chặn quá tải dưới khung bàn cân không chạm kẹt cơ khí, chỉnh 4 chân đế vững chắc và cân bằng trên mặt phẳng.';
    }

    const spanRecG = maxG * spanRatioRec;
    const spanMinG = maxG * spanRatioMin;
    const cornerG = maxG / 3;
    const midG = maxG * 0.5;

    const mpe50 = nDiv <= 500 ? 0.5 * dG : nDiv <= 4000 ? 1.0 * dG : 1.5 * dG;
    const mpe100 = nDiv <= 500 ? 0.5 * dG : nDiv <= 2000 ? 1.0 * dG : 1.5 * dG;

    $('calcOutput').innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <h3 style="margin:0;font-size:15px;">Kết quả đề xuất hiệu chuẩn</h3>
        <span class="badge badge-pdf">${esc(scaleLabel)}</span>
      </div>

      <div class="kpi-strip">
        <div class="kpi-card">
          <div class="spec-label">Độ phân giải (n = Max / d)</div>
          <div class="kpi-num">${Math.round(nDiv).toLocaleString('vi-VN')} d</div>
        </div>
        <div class="kpi-card">
          <div class="spec-label">Cấp quả chuẩn OIML</div>
          <div class="kpi-num" style="color:var(--emerald);font-size:16px;">${esc(oimlClass)}</div>
        </div>
        <div class="kpi-card">
          <div class="spec-label">Quả Span khuyến nghị</div>
          <div class="kpi-num" style="color:var(--teal);font-size:16px;">${fmtMass(spanRecG)}</div>
        </div>
        <div class="kpi-card">
          <div class="spec-label">Tải kiểm tra lệch góc (1/3 Max)</div>
          <div class="kpi-num" style="font-size:16px;">${fmtMass(cornerG)}</div>
        </div>
      </div>

      <div class="callout callout-entry">
        <div class="callout-title">Điểm kiểm tra tuyến tính &amp; sai số tham khảo (OIML R76)</div>
        <div style="font-size:12.5px;display:grid;gap:4px;">
          <div>• <strong>Mức Span tối thiểu chấp nhận:</strong> ${fmtMass(spanMinG)} (${Math.round(spanRatioMin * 100)}% Max)</div>
          <div>• <strong>Điểm 0 (Zero):</strong> 0 (kiểm tra hồi về 0 chính xác sau khi nhấc tải)</div>
          <div>• <strong>Điểm 50% Max:</strong> ${fmtMass(midG)} — sai số cho phép sơ bộ ±${fmtMass(mpe50)}</div>
          <div>• <strong>Điểm 100% Max:</strong> ${fmtMass(maxG)} — sai số cho phép sơ bộ ±${fmtMass(mpe100)}</div>
        </div>
      </div>

      <div class="callout callout-warn" style="margin-bottom:0;">
        <div class="callout-title">Khuyến nghị kỹ thuật hiện trường</div>
        <div>${esc(tip)}</div>
      </div>
    `;
  }

  // =========================================================================
  // RE-RENDER SIMULATOR CONTEXT HELPER
  // =========================================================================
  function rerenderContext(ctx, scrollKeep = true) {
    if (ctx.startsWith('model:')) {
      selectModel(ctx.slice(6), false, scrollKeep);
    } else if (ctx.startsWith('sop:')) {
      selectSop(ctx.slice(4), false, scrollKeep);
    }
  }

  function getSopForContext(ctx) {
    if (ctx.startsWith('model:')) {
      const m = STATE.data.models.find((x) => x.id === ctx.slice(6));
      return m ? STATE.data.sops[m.sp] : null;
    }
    if (ctx.startsWith('sop:')) {
      return STATE.data.sops[ctx.slice(4)] || null;
    }
    return null;
  }

  // =========================================================================
  // EVENT DELEGATION & BINDINGS
  // =========================================================================
  function initEvents() {
    let searchTimer = null;
    $('modelSearch').addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => filterModels(true), 80);
    });
    $('modelSearchClear').addEventListener('click', () => {
      $('modelSearch').value = '';
      filterModels(true);
      $('modelSearch').focus();
    });
    $('makerFilter').addEventListener('change', () => filterModels(true));
    $('catFilter').addEventListener('change', () => filterModels(true));
    $('modelLoadMoreBtn').addEventListener('click', () => {
      STATE.pageLimit += 100;
      renderModelList();
    });

    document.querySelectorAll('.filter-pills [data-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.filter-pills [data-tier]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        STATE.tierFilter = btn.dataset.tier;
        filterModels(true);
      });
    });

    $('modelList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-model-id]');
      if (btn) selectModel(btn.dataset.modelId, true, false);
    });

    $('sopSearch').addEventListener('input', () => filterSops());
    $('sopSearchClear').addEventListener('click', () => {
      $('sopSearch').value = '';
      filterSops();
    });
    $('sopMakerFilter').addEventListener('change', () => filterSops());
    $('sopList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-sop-id]');
      if (btn) selectSop(btn.dataset.sopId, true, false);
    });

    $('passSearch').addEventListener('input', (e) => renderPasscodes(e.target.value));
    $('errSearch').addEventListener('input', (e) => renderErrors(e.target.value));
    $('cnSearch').addEventListener('input', (e) => renderChinese(e.target.value));

    ['calcMax', 'calcD', 'calcMaxUnit', 'calcDUnit', 'calcType'].forEach((id) => {
      $(id).addEventListener('input', computeOiml);
      $(id).addEventListener('change', computeOiml);
    });
    document.querySelectorAll('.calc-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('calcMax').value = btn.dataset.max;
        $('calcMaxUnit').value = btn.dataset.mu;
        $('calcD').value = btn.dataset.d;
        $('calcDUnit').value = btn.dataset.du;
        $('calcType').value = 'auto';
        computeOiml();
      });
    });

    document.addEventListener('click', (e) => {
      // Simulator controls: Prev / Next / Jump / Press glowing key
      const prevBtn = e.target.closest('.sim-prev-btn');
      if (prevBtn) {
        const ctx = prevBtn.dataset.simCtx;
        const cur = STATE.simStepByCtx[ctx] ?? -1;
        STATE.simStepByCtx[ctx] = Math.max(-1, cur - 1);
        rerenderContext(ctx, true);
        return;
      }

      const nextBtn = e.target.closest('.sim-next-btn');
      if (nextBtn) {
        const ctx = nextBtn.dataset.simCtx;
        const sop = getSopForContext(ctx);
        const maxIdx = sop ? sop.st.length : 0;
        const cur = STATE.simStepByCtx[ctx] ?? -1;
        STATE.simStepByCtx[ctx] = Math.min(maxIdx, cur + 1);
        rerenderContext(ctx, true);
        return;
      }

      const jumpBtn = e.target.closest('[data-sim-jump]');
      if (jumpBtn) {
        const ctx = jumpBtn.dataset.simCtx;
        STATE.simStepByCtx[ctx] = parseInt(jumpBtn.dataset.simJump, 10);
        rerenderContext(ctx, true);
        return;
      }

      const simKey = e.target.closest('.sim-key');
      if (simKey) {
        const ctx = simKey.dataset.simCtx;
        const sop = getSopForContext(ctx);
        const maxIdx = sop ? sop.st.length : 0;
        const cur = STATE.simStepByCtx[ctx] ?? -1;
        if (simKey.classList.contains('key-active')) {
          STATE.simStepByCtx[ctx] = Math.min(maxIdx, cur + 1);
          rerenderContext(ctx, true);
          showToast(`Đã nhấn phím [${simKey.dataset.simPress}] → Chuyển bước tiếp theo`);
        } else {
          showToast(`Phím [${simKey.dataset.simPress}] — Hãy nhấn phím đang sáng viền vàng ở bước này`);
        }
        return;
      }

      // Custom model photo attach / remove
      const attachBtn = e.target.closest('.attach-photo-btn');
      if (attachBtn) {
        STATE.pendingPhotoModelId = attachBtn.dataset.photoId;
        $('photoUploadInput').click();
        return;
      }

      const removePhotoBtn = e.target.closest('.remove-photo-btn');
      if (removePhotoBtn) {
        const mid = removePhotoBtn.dataset.photoId;
        delete STATE.customPhotos[mid];
        localStorage.setItem('grabb_v10_photos', JSON.stringify(STATE.customPhotos));
        showToast('Đã xóa ảnh gắn thủ công, trở về hình minh họa chuẩn');
        selectModel(mid, false, true);
        renderModelList();
        return;
      }

      const favBtn = e.target.closest('[data-fav]');
      if (favBtn) {
        toggleFavorite(favBtn.dataset.fav);
        return;
      }
      const copyBtn = e.target.closest('.copy-entry-btn');
      if (copyBtn) {
        copyText(copyBtn.dataset.copy, 'mã/thao tác vào Cal');
        return;
      }
      if (e.target.closest('.print-sop-btn')) {
        window.print();
        return;
      }
      if (e.target.closest('.mobile-close-btn')) {
        closeMobileDetails();
        return;
      }
      const resetBtn = e.target.closest('.reset-checks-btn');
      if (resetBtn) {
        const ctx = resetBtn.dataset.ctx;
        delete STATE.checkedSteps[ctx];
        STATE.simStepByCtx[ctx] = -1;
        localStorage.setItem('grabb_v10_checks', JSON.stringify(STATE.checkedSteps));
        rerenderContext(ctx, true);
        showToast('Đã đặt lại checklist & mô phỏng');
      }
    });

    document.addEventListener('change', (e) => {
      const cb = e.target.closest('.step-check');
      if (!cb) return;
      const ctx = cb.dataset.ctx;
      const idx = parseInt(cb.dataset.idx, 10);
      if (!STATE.checkedSteps[ctx]) STATE.checkedSteps[ctx] = {};
      STATE.checkedSteps[ctx][idx] = cb.checked;
      localStorage.setItem('grabb_v10_checks', JSON.stringify(STATE.checkedSteps));
      if (cb.checked) STATE.simStepByCtx[ctx] = idx;
      rerenderContext(ctx, true);
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initNavigation();
    initPhotoUploader();
    initEvents();
    initPWA();
    loadBundle();
  });
})();
