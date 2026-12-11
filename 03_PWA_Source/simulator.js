/* ==========================================================================
   GRABB CAL PRO V10 — INTERACTIVE HARDWARE ILLUSTRATION & PANEL SIMULATOR
   Supports all 121 Makers / 315 SOPs across 9 Authentic Scale Archetypes
   ========================================================================== */

window.GRABB_SIM = (() => {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Standard button definitions with bilingual icons/labels for visual clarity
  const KEY_CATALOG = {
    'ON/OFF':  { label: 'ON/OFF', sub: 'Nguồn', cls: 'k-pwr' },
    'ZERO':    { label: 'ZERO', sub: '→0←', cls: 'k-std' },
    'RE-ZERO': { label: 'RE-ZERO', sub: '→0←', cls: 'k-std' },
    'REZERO':  { label: 'REZERO', sub: '→0←', cls: 'k-std' },
    'TARE':    { label: 'TARE', sub: '→T← / 去皮', cls: 'k-std' },
    'FUNC':    { label: 'FUNC', sub: 'Chức năng', cls: 'k-fn' },
    'MODE':    { label: 'MODE', sub: 'Chế độ', cls: 'k-fn' },
    'MENU':    { label: 'MENU', sub: 'Cài đặt', cls: 'k-fn' },
    'CAL':     { label: 'CAL', sub: 'Hiệu chuẩn', cls: 'k-cal' },
    'UNIT':    { label: 'UNIT', sub: 'Đơn vị', cls: 'k-std' },
    'UNITS':   { label: 'UNITS', sub: 'Đơn vị', cls: 'k-std' },
    'PRINT':   { label: 'PRINT', sub: 'In / Lưu', cls: 'k-ok' },
    'ENTER':   { label: 'ENTER', sub: 'Xác nhận', cls: 'k-ok' },
    'OK':      { label: 'OK', sub: 'Xác nhận', cls: 'k-ok' },
    '#':       { label: '#', sub: 'Xác nhận', cls: 'k-ok' },
    '*':       { label: '*', sub: 'Lưu / In', cls: 'k-ok' },
    'HOLD':    { label: 'HOLD', sub: 'Giữ số', cls: 'k-std' },
    'PCS':     { label: 'PCS', sub: 'Đếm', cls: 'k-std' },
    'M+':      { label: 'M+', sub: 'Cộng dồn', cls: 'k-std' },
    'C':       { label: 'C / ESC', sub: 'Xóa / Thoát', cls: 'k-warn' },
    'ESC':     { label: 'ESC', sub: 'Thoát', cls: 'k-warn' },
    'SET':     { label: 'SET', sub: 'Cài đặt', cls: 'k-fn' },
    'SAVE':    { label: 'SAVE', sub: 'Lưu', cls: 'k-ok' },
    'S1-1':    { label: 'SW CAL', sub: 'Công tắc khóa', cls: 'k-cal' },
  };

  // Authentic physical keypad sets per archetype
  const ARCHETYPE_KEYS = {
    indicator: ['FUNC', 'M+', 'TARE', 'ZERO', '#', 'ON/OFF'],
    lab:       ['ON/OFF', 'ZERO', 'TARE', 'CAL', 'PRINT', 'MENU'],
    bench:     ['ON/OFF', 'ZERO', 'TARE', 'UNIT', 'PRINT', 'FUNC'],
    retail:    ['ZERO', 'TARE', 'MODE', 'PRINT', '*', 'C'],
    terminal:  ['MENU', 'ZERO', 'TARE', 'ENTER', 'ESC', 'S1-1'],
    moisture:  ['ON/OFF', 'TARE', 'CAL', 'MENU', 'PRINT', 'ENTER'],
    crane:     ['ON/OFF', 'ZERO', 'TARE', 'HOLD', 'FUNC', '#'],
    medical:   ['ON/OFF', 'ZERO', 'TARE', 'HOLD', 'UNIT', 'MENU'],
    pocket:    ['ON/OFF', 'MODE', 'TARE', 'PCS'],
  };

  const ARCHETYPE_META = {
    indicator: { name: 'Đầu cân công nghiệp (LED 7 thanh)', lcdTheme: 'led-red', unit: 'kg' },
    lab:       { name: 'Cân phân tích / Kỹ thuật phòng Lab', lcdTheme: 'lcd-lab', unit: 'g' },
    bench:     { name: 'Cân bàn / Cân sàn công nghiệp', lcdTheme: 'led-green', unit: 'kg' },
    retail:    { name: 'Cân siêu thị / Tính giá / In tem', lcdTheme: 'led-retail', unit: 'kg' },
    terminal:  { name: 'Terminal cảm ứng / Bộ điều khiển PLC', lcdTheme: 'tft-blue', unit: 'kg' },
    moisture:  { name: 'Cân phân tích độ ẩm (Halogen)', lcdTheme: 'lcd-lab', unit: '% / g' },
    crane:     { name: 'Cân treo điện tử công nghiệp', lcdTheme: 'led-red', unit: 'kg' },
    medical:   { name: 'Cân y tế / Đo chiều cao & BMI', lcdTheme: 'lcd-med', unit: 'kg' },
    pocket:    { name: 'Cân tiểu ly / Nhà bếp kỹ thuật số', lcdTheme: 'lcd-blue', unit: 'g' },
  };

  function normalizeKeyToken(raw) {
    const u = String(raw || '').trim().toUpperCase();
    if (!u) return '';
    if (u.includes('TARE') || u.includes('去皮')) return 'TARE';
    if (u.includes('RE-ZERO') || u.includes('REZERO')) return 'RE-ZERO';
    if (u.includes('ZERO') || u.includes('置零') || u.includes('归零')) return 'ZERO';
    if (u === '#' || u.includes('#')) return '#';
    if (u === '*' || u.includes('*')) return '*';
    if (u.includes('CAL') || u.includes('标定') || u.includes('校准') || u.includes('ISOCAL')) return 'CAL';
    if (u.includes('PRINT') || u.includes('打印')) return 'PRINT';
    if (u.includes('ENTER') || u.includes('确认') || u.includes('OK')) return 'ENTER';
    if (u.includes('FUNC') || u.includes('功能')) return 'FUNC';
    if (u.includes('MENU') || u.includes('SETUP')) return 'MENU';
    if (u.includes('MODE')) return 'MODE';
    if (u.includes('UNIT')) return 'UNIT';
    if (u.includes('HOLD')) return 'HOLD';
    if (u.includes('SAVE')) return 'SAVE';
    if (u.includes('ESC') || u === 'C' || u === 'CE') return 'C';
    if (u.includes('S1') || u.includes('SWITCH') || u.includes('JUMPER')) return 'S1-1';
    if (u.includes('M+') || u.includes('ACC')) return 'M+';
    if (u.includes('PCS')) return 'PCS';
    if (u.includes('ON/OFF') || u.includes('POWER')) return 'ON/OFF';
    return u.slice(0, 8);
  }

  function extractEntryKeys(entryText) {
    const keys = [];
    const brackets = String(entryText || '').match(/\[([^\[\]]{1,20})\]/g) || [];
    brackets.forEach((b) => {
      const k = normalizeKeyToken(b.slice(1, -1));
      if (k && !keys.includes(k)) keys.push(k);
    });
    const m2 = String(entryText || '').match(/(?:bấm|nhấn|giữ|chạm)\s+(?:phím\s+|nút\s+)?([#\*]|ZERO|TARE|FUNC|CAL|MODE|UNIT|ENTER|PRINT|MENU|RE-ZERO|REZERO|HOLD)/gi) || [];
    m2.forEach((hit) => {
      const k = normalizeKeyToken(hit.split(/\s+/).pop());
      if (k && !keys.includes(k)) keys.push(k);
    });
    return keys.slice(0, 3);
  }

  // Render crisp model-specific SVG hardware blueprint illustration (100% offline, never broken)
  function renderHardwareSVG(ptype, maker, model, cap, read) {
    const mkShort = esc(String(maker || '').slice(0, 22));
    const mdShort = esc(String(model || '').slice(0, 20));
    const specShort = esc(`${cap || ''}  •  d = ${read || ''}`.slice(0, 34));

    let bodySvg = '';
    if (ptype === 'lab') {
      // Analytical / Precision balance with glass draft shield chamber
      bodySvg = `
        <rect x="64" y="20" width="172" height="92" rx="6" fill="#E0F2FE" fill-opacity="0.45" stroke="#64748B" stroke-width="2.5"/>
        <line x1="64" y1="42" x2="236" y2="42" stroke="#94A3B8" stroke-width="1.5" stroke-dasharray="4 3"/>
        <rect x="92" y="96" width="116" height="8" rx="3" fill="#CBD5E1" stroke="#64748B" stroke-width="1.5"/>
        <rect x="138" y="104" width="24" height="10" fill="#94A3B8"/>
        <path d="M52 114 L248 114 L262 158 C264 164 259 170 252 170 L48 170 C41 170 36 164 38 158 Z" fill="#F8FAFC" stroke="#334155" stroke-width="2.5"/>
        <rect x="74" y="124" width="152" height="24" rx="4" fill="#0F2942"/>
        <text x="150" y="140" font-family="monospace" font-weight="700" font-size="13" fill="#34D399" text-anchor="middle">0.0000 g</text>
        <circle cx="242" cy="136" r="5" fill="#0E7490"/>
        <rect x="86" y="153" width="26" height="9" rx="2" fill="#0F2942"/>
        <rect x="118" y="153" width="26" height="9" rx="2" fill="#0E7490"/>
        <rect x="150" y="153" width="26" height="9" rx="2" fill="#059669"/>
        <rect x="182" y="153" width="26" height="9" rx="2" fill="#475569"/>
      `;
    } else if (ptype === 'crane') {
      // Crane / Hanging Scale with top ring and safety hook
      bodySvg = `
        <circle cx="150" cy="26" r="14" fill="none" stroke="#475569" stroke-width="6"/>
        <rect x="142" y="38" width="16" height="14" fill="#475569"/>
        <rect x="76" y="50" width="148" height="78" rx="14" fill="#EA580C" stroke="#9A3412" stroke-width="2.5"/>
        <rect x="92" y="64" width="116" height="32" rx="5" fill="#111827"/>
        <text x="150" y="86" font-family="monospace" font-weight="700" font-size="18" fill="#F87171" text-anchor="middle">0000 kg</text>
        <circle cx="114" cy="112" r="7" fill="#1E293B" stroke="#FED7AA" stroke-width="1.5"/>
        <circle cx="138" cy="112" r="7" fill="#1E293B" stroke="#FED7AA" stroke-width="1.5"/>
        <circle cx="162" cy="112" r="7" fill="#1E293B" stroke="#FED7AA" stroke-width="1.5"/>
        <circle cx="186" cy="112" r="7" fill="#1E293B" stroke="#FED7AA" stroke-width="1.5"/>
        <rect x="143" y="128" width="14" height="14" fill="#475569"/>
        <path d="M150 142 C164 142 168 164 150 168 C136 171 132 158 140 153" fill="none" stroke="#334155" stroke-width="6" stroke-linecap="round"/>
      `;
    } else if (ptype === 'retail') {
      // Retail 3-window barcode label / price-computing scale with pole
      bodySvg = `
        <rect x="196" y="30" width="12" height="80" fill="#64748B"/>
        <rect x="142" y="20" width="110" height="34" rx="5" fill="#0F2942" stroke="#334155" stroke-width="2"/>
        <rect x="150" y="27" width="30" height="18" rx="2" fill="#052E16"/><rect x="184" y="27" width="30" height="18" rx="2" fill="#052E16"/><rect x="218" y="27" width="26" height="18" rx="2" fill="#052E16"/>
        <rect x="48" y="86" width="136" height="10" rx="3" fill="#CBD5E1" stroke="#475569" stroke-width="2"/>
        <rect x="44" y="98" width="212" height="68" rx="8" fill="#F8FAFC" stroke="#334155" stroke-width="2.5"/>
        <rect x="56" y="110" width="54" height="20" rx="3" fill="#071A2B"/>
        <rect x="116" y="110" width="54" height="20" rx="3" fill="#071A2B"/>
        <rect x="176" y="110" width="68" height="20" rx="3" fill="#071A2B"/>
        <text x="83" y="124" font-family="monospace" font-size="10" fill="#34D399" text-anchor="middle">0.000</text>
        <text x="143" y="124" font-family="monospace" font-size="10" fill="#34D399" text-anchor="middle">0.00</text>
        <text x="210" y="124" font-family="monospace" font-size="10" fill="#FBBF24" text-anchor="middle">0.00</text>
        <rect x="56" y="138" width="188" height="18" rx="3" fill="#E2E8F0"/>
        <rect x="62" y="142" width="18" height="10" rx="2" fill="#0F2942"/><rect x="84" y="142" width="18" height="10" rx="2" fill="#0F2942"/><rect x="106" y="142" width="18" height="10" rx="2" fill="#0F2942"/><rect x="128" y="142" width="26" height="10" rx="2" fill="#0E7490"/><rect x="158" y="142" width="26" height="10" rx="2" fill="#059669"/><rect x="188" y="142" width="50" height="10" rx="2" fill="#475569"/>
      `;
    } else if (ptype === 'bench') {
      // Industrial Platform Bench Scale with pillar & stainless head
      bodySvg = `
        <rect x="182" y="34" width="12" height="106" fill="#64748B"/>
        <rect x="136" y="20" width="104" height="48" rx="7" fill="#1E293B" stroke="#0F172A" stroke-width="2.5"/>
        <rect x="146" y="30" width="84" height="20" rx="3" fill="#052E16"/>
        <text x="188" y="45" font-family="monospace" font-weight="700" font-size="13" fill="#4ADE80" text-anchor="middle">0.00 kg</text>
        <rect x="150" y="55" width="14" height="6" rx="1.5" fill="#94A3B8"/><rect x="168" y="55" width="14" height="6" rx="1.5" fill="#94A3B8"/><rect x="186" y="55" width="14" height="6" rx="1.5" fill="#38BDF8"/><rect x="204" y="55" width="18" height="6" rx="1.5" fill="#34D399"/>
        <polygon points="48,136 244,136 258,154 34,154" fill="#CBD5E1" stroke="#334155" stroke-width="2.5"/>
        <rect x="34" y="154" width="224" height="10" rx="2" fill="#475569"/>
        <rect x="46" y="164" width="16" height="7" rx="2" fill="#1E293B"/><rect x="230" y="164" width="16" height="7" rx="2" fill="#1E293B"/>
      `;
    } else if (ptype === 'medical') {
      // Medical column scale with stadiometer
      bodySvg = `
        <rect x="142" y="22" width="14" height="118" fill="#CBD5E1" stroke="#64748B" stroke-width="2"/>
        <rect x="116" y="20" width="66" height="36" rx="6" fill="#FFFFFF" stroke="#0E7490" stroke-width="2.5"/>
        <rect x="124" y="28" width="50" height="16" rx="3" fill="#E0F2FE"/>
        <text x="149" y="40" font-family="monospace" font-weight="700" font-size="11" fill="#0F2942" text-anchor="middle">65.4 kg</text>
        <rect x="64" y="138" width="172" height="24" rx="6" fill="#F8FAFC" stroke="#334155" stroke-width="2.5"/>
        <rect x="80" y="144" width="140" height="12" rx="3" fill="#94A3B8"/>
      `;
    } else if (ptype === 'moisture') {
      // Halogen Moisture Analyzer
      bodySvg = `
        <path d="M74 34 C74 24 84 20 96 20 L204 20 C216 20 226 24 226 34 L234 94 L66 94 Z" fill="#E2E8F0" stroke="#334155" stroke-width="2.5"/>
        <circle cx="150" cy="56" r="20" fill="#FEF3C7" stroke="#D97706" stroke-width="2.5"/>
        <circle cx="150" cy="56" r="9" fill="#F59E0B"/>
        <rect x="54" y="94" width="192" height="74" rx="8" fill="#F8FAFC" stroke="#334155" stroke-width="2.5"/>
        <rect x="70" y="106" width="160" height="28" rx="4" fill="#0F2942"/>
        <text x="150" y="124" font-family="monospace" font-weight="700" font-size="13" fill="#38BDF8" text-anchor="middle">105°C | 12.45%</text>
        <rect x="82" y="142" width="32" height="14" rx="3" fill="#059669"/><rect x="122" y="142" width="32" height="14" rx="3" fill="#0E7490"/><rect x="162" y="142" width="32" height="14" rx="3" fill="#0F2942"/>
      `;
    } else if (ptype === 'pocket') {
      // Compact pocket / kitchen digital scale
      bodySvg = `
        <rect x="76" y="34" width="148" height="126" rx="14" fill="#E2E8F0" stroke="#334155" stroke-width="2.5"/>
        <rect x="92" y="46" width="116" height="62" rx="6" fill="#CBD5E1" stroke="#64748B" stroke-width="2"/>
        <rect x="92" y="116" width="116" height="20" rx="4" fill="#1E3A5F"/>
        <text x="150" y="130" font-family="monospace" font-weight="700" font-size="12" fill="#93C5FD" text-anchor="middle">0.00 g</text>
        <circle cx="108" cy="148" r="5" fill="#0F2942"/><circle cx="136" cy="148" r="5" fill="#0E7490"/><circle cx="164" cy="148" r="5" fill="#059669"/><circle cx="192" cy="148" r="5" fill="#475569"/>
      `;
    } else if (ptype === 'terminal') {
      // Industrial Touchscreen / PLC Terminal
      bodySvg = `
        <rect x="46" y="24" width="208" height="142" rx="12" fill="#CBD5E1" stroke="#334155" stroke-width="2.5"/>
        <rect x="58" y="36" width="128" height="84" rx="6" fill="#0B2545" stroke="#38BDF8" stroke-width="2"/>
        <text x="122" y="72" font-family="monospace" font-weight="700" font-size="18" fill="#38BDF8" text-anchor="middle">0.00 kg</text>
        <text x="122" y="96" font-family="sans-serif" font-size="9.5" fill="#94A3B8" text-anchor="middle">SETUP • SCALE • CAL</text>
        <rect x="196" y="38" width="46" height="22" rx="4" fill="#0F2942"/>
        <rect x="196" y="66" width="46" height="22" rx="4" fill="#0E7490"/>
        <rect x="196" y="94" width="46" height="22" rx="4" fill="#059669"/>
        <rect x="58" y="130" width="184" height="24" rx="5" fill="#475569"/>
        <text x="150" y="146" font-family="monospace" font-size="10" fill="#F8FAFC" text-anchor="middle">F1   F2   F3   F4   ENTER</text>
      `;
    } else {
      // Classic Industrial LED Weighing Indicator (Yaohua, Keli, CAS, Jadever...)
      bodySvg = `
        <rect x="40" y="30" width="220" height="132" rx="12" fill="#1E293B" stroke="#0F172A" stroke-width="2.5"/>
        <rect x="56" y="46" width="188" height="48" rx="6" fill="#090D16" stroke="#334155" stroke-width="2"/>
        <text x="150" y="79" font-family="monospace" font-weight="800" font-size="24" fill="#EF4444" text-anchor="middle" letter-spacing="2">0.000</text>
        <rect x="56" y="108" width="32" height="36" rx="5" fill="#334155"/><rect x="94" y="108" width="32" height="36" rx="5" fill="#334155"/>
        <rect x="132" y="108" width="32" height="36" rx="5" fill="#0E7490"/><rect x="170" y="108" width="32" height="36" rx="5" fill="#0E7490"/>
        <rect x="208" y="108" width="36" height="36" rx="5" fill="#059669"/>
        <text x="72" y="130" font-family="sans-serif" font-weight="700" font-size="8.5" fill="#F8FAFC" text-anchor="middle">FUNC</text>
        <text x="110" y="130" font-family="sans-serif" font-weight="700" font-size="8.5" fill="#F8FAFC" text-anchor="middle">M+</text>
        <text x="148" y="130" font-family="sans-serif" font-weight="700" font-size="8.5" fill="#F8FAFC" text-anchor="middle">TARE</text>
        <text x="186" y="130" font-family="sans-serif" font-weight="700" font-size="8.5" fill="#F8FAFC" text-anchor="middle">ZERO</text>
        <text x="226" y="130" font-family="sans-serif" font-weight="700" font-size="11" fill="#F8FAFC" text-anchor="middle">#</text>
      `;
    }

    return `
      <svg viewBox="0 0 300 208" xmlns="http://www.w3.org/2000/svg" class="hw-svg" role="img" aria-label="Minh họa thiết bị ${mkShort} ${mdShort}">
        <rect width="300" height="208" rx="10" fill="var(--surface-alt)"/>
        ${bodySvg}
        <rect x="12" y="176" width="276" height="24" rx="5" fill="#0F2942"/>
        <text x="22" y="191.5" font-family="sans-serif" font-weight="700" font-size="10" fill="#38BDF8">${mkShort}</text>
        <text x="278" y="191.5" font-family="monospace" font-weight="700" font-size="10" fill="#F8FAFC" text-anchor="end">${mdShort}</text>
      </svg>`;
  }

  // Build interactive front-panel simulator HTML for any SOP + active step index (-1 = Entry step, 0..N-1 = SOP steps, N = Save/Done)
  function buildSimulatorHTML(ctxKey, ptype, maker, model, sop, activeIdx) {
    const meta = ARCHETYPE_META[ptype] || ARCHETYPE_META.indicator;
    const totalSteps = sop.st.length;
    // Clamp step index: -1 (Vào CAL), 0..totalSteps-1 (Các bước), totalSteps (Lưu & Hoàn tất)
    const idx = Math.max(-1, Math.min(totalSteps, activeIdx));

    let screenText = '0.000';
    let stepTitle = '';
    let stepAction = '';
    let targetKeys = [];
    let isCalLit = true;
    let isZeroLit = false;
    let isStableLit = true;

    if (idx === -1) {
      screenText = 'CAL IN';
      stepTitle = 'BƯỚC VÀO CHẾ ĐỘ HIỆU CHUẨN (CAL ENTRY)';
      stepAction = sop.ke;
      targetKeys = extractEntryKeys(sop.ke);
      isCalLit = false;
      isZeroLit = true;
    } else if (idx === totalSteps) {
      screenText = 'PASS / End';
      stepTitle = 'HOÀN TẤT — LƯU BỘ NHỚ & NIÊM PHONG';
      stepAction = sop.sv;
      targetKeys = extractEntryKeys(sop.sv);
      isCalLit = true;
      isStableLit = true;
    } else {
      const st = sop.st[idx];
      screenText = st.scr || `STEP ${idx + 1}`;
      stepTitle = `BƯỚC ${idx + 1} / ${totalSteps}`;
      stepAction = st.t;
      targetKeys = (st.ks || []).map(normalizeKeyToken).filter(Boolean);
      if (screenText.toLowerCase().includes('0') || screenText.toLowerCase().includes('noload')) isZeroLit = true;
    }

    // Build authentic keypad ensuring all targetKeys for this step are present on the panel!
    const baseKeys = [...(ARCHETYPE_KEYS[ptype] || ARCHETYPE_KEYS.indicator)];
    targetKeys.forEach((tk) => {
      if (tk && !baseKeys.includes(tk)) {
        if (baseKeys.length >= 6) baseKeys[baseKeys.length - 2] = tk;
        else baseKeys.push(tk);
      }
    });

    const targetSet = new Set(targetKeys);
    const keypadHtml = baseKeys
      .map((k) => {
        const info = KEY_CATALOG[k] || { label: k, sub: 'Phím', cls: 'k-std' };
        const isPulse = targetSet.has(k);
        return `
          <button type="button" class="sim-key ${info.cls}${isPulse ? ' key-active' : ''}" data-sim-ctx="${esc(ctxKey)}" data-sim-press="${esc(k)}" title="Bấm thử phím ${esc(info.label)} để chuyển bước">
            <span class="sim-key-main">${esc(info.label)}</span>
            <span class="sim-key-sub">${esc(info.sub)}</span>
          </button>`;
      })
      .join('');

    const keysGuideHtml = targetKeys.length
      ? targetKeys.map((k) => {
          const info = KEY_CATALOG[k] || { label: k, sub: '' };
          return `<span class="sim-key-pill">${esc(info.label)}${info.sub ? ` <small>(${esc(info.sub)})</small>` : ''}</span>`;
        }).join(' ')
      : '<span class="sim-key-pill">Theo dõi màn hình / Thao tác tải chuẩn</span>';

    const retailExtra =
      ptype === 'retail'
        ? `<div class="sim-retail-sub">
             <span>ĐƠN GIÁ: <strong>${idx >= 0 ? 'CAL-' + (idx + 1) : '----'}</strong></span>
             <span>THÀNH TIỀN: <strong>${idx === totalSteps ? 'SAVE' : '0.00'}</strong></span>
           </div>`
        : '';

    return `
      <div class="sim-shell" data-sim-shell="${esc(ctxKey)}">
        <div class="sim-topbar">
          <div>
            <span class="sim-badge">MÔ PHỎNG TƯƠNG TÁC</span>
            <strong class="sim-panel-name">${esc(meta.name)}</strong>
          </div>
          <div class="sim-nav-btns">
            <button type="button" class="btn btn-sm sim-prev-btn" data-sim-ctx="${esc(ctxKey)}" ${idx <= -1 ? 'disabled' : ''}>◀ Trước</button>
            <button type="button" class="btn btn-sm btn-teal sim-next-btn" data-sim-ctx="${esc(ctxKey)}" ${idx >= totalSteps ? 'disabled' : ''}>Bước tiếp ▶</button>
          </div>
        </div>

        <div class="sim-device">
          <div class="sim-bezel">
            <div class="sim-brand-strip">
              <span>${esc(maker)}</span>
              <span class="sim-model-code">${esc(model)}</span>
            </div>
            <div class="sim-screen ${meta.lcdTheme}">
              <div class="sim-indicators">
                <span class="sim-led${isStableLit ? ' on' : ''}">● STABLE</span>
                <span class="sim-led${isZeroLit ? ' on' : ''}">● ZERO</span>
                <span class="sim-led${isCalLit ? ' on' : ''}">● CAL</span>
              </div>
              <div class="sim-digits">${esc(screenText)}</div>
              ${retailExtra}
            </div>
            <div class="sim-keypad">${keypadHtml}</div>
          </div>

          <div class="sim-guide">
            <div class="sim-step-label">${esc(stepTitle)}</div>
            <div class="sim-prompt-row">
              <span class="sim-lbl">Màn hình hiện:</span>
              <code class="sim-scr-chip">${esc(screenText)}</code>
            </div>
            <div class="sim-prompt-row">
              <span class="sim-lbl">Phím thao tác:</span>
              <div class="sim-key-pills">${keysGuideHtml}</div>
            </div>
            <div class="sim-action-text">${window.GRABB_FORMAT_KEYS ? window.GRABB_FORMAT_KEYS(stepAction) : esc(stepAction)}</div>
            <div class="sim-hint">Mẹo: Bấm trực tiếp lên <strong>phím đang sáng viền</strong> trên bảng mô phỏng hoặc nút <strong>Bước tiếp ▶</strong> để diễn tập quy trình.</div>
          </div>
        </div>
      </div>`;
  }

  return {
    renderHardwareSVG,
    buildSimulatorHTML,
    ARCHETYPE_META,
  };
})();
