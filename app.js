/* ==========================================================================
   SakuKost — Aplikasi Catatan Keuangan Harian (Vanilla JS, Offline-First PWA)
   Semua tanggal & batas harian menggunakan zona waktu WIB (Asia/Jakarta).
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_KEY = 'sakukost_data_v1';
  const WIB_TIMEZONE = 'Asia/Jakarta';
  const WISHLIST_WAIT_MS = 7 * 24 * 60 * 60 * 1000;

  const CATEGORIES = [
    {
      id: 'makan',
      label: 'Makan & Minum',
      shortLabel: 'Makan',
      icon: 'utensils',
      color: '#10b981',
      keywords: [
        'nasi', 'makan', 'minum', 'kopi', 'teh', 'es', 'bakso', 'mie', 'ayam',
        'warteg', 'geprek', 'soto', 'goreng', 'sarapan', 'snack', 'roti',
        'air', 'galon', 'susu', 'boba', 'jus', 'cafe', 'kantin', 'lauk'
      ]
    },
    {
      id: 'transport',
      label: 'Transportasi',
      shortLabel: 'Transport',
      icon: 'bike',
      color: '#3b82f6',
      keywords: [
        'parkir', 'bensin', 'pertalite', 'pertamax', 'ojek', 'gojek', 'grab',
        'maxim', 'bus', 'kereta', 'krl', 'mrt', 'tj', 'transjakarta', 'tol',
        'servis', 'tambal', 'ban', 'ongkos', 'angkot', 'travel'
      ]
    },
    {
      id: 'kost',
      label: 'Kebutuhan Kost',
      shortLabel: 'Kost',
      icon: 'home',
      color: '#f59e0b',
      keywords: [
        'kost', 'listrik', 'token', 'laundry', 'cuci', 'sabun', 'shampoo',
        'odol', 'detergen', 'tisu', 'sapu', 'pel', 'obat', 'vitamin', 'gas',
        'isi ulang', 'kamar', 'sewa', 'pln', 'pdam'
      ]
    },
    {
      id: 'internet',
      label: 'Internet',
      shortLabel: 'Internet',
      icon: 'wifi',
      color: '#8b5cf6',
      keywords: [
        'kuota', 'pulsa', 'paket', 'internet', 'wifi', 'indihome', 'biznet',
        'telkomsel', 'xl', 'axis', 'indosat', 'tri', 'by.u', 'data', 'roaming'
      ]
    },
    {
      id: 'hiburan',
      label: 'Hiburan/Jajan',
      shortLabel: 'Jajan',
      icon: 'gamepad-2',
      color: '#ec4899',
      keywords: [
        'jajan', 'bioskop', 'nonton', 'netflix', 'spotify', 'game', 'topup',
        'diamond', 'steam', 'billiard', 'nongkrong', 'mall', 'cemilan',
        'martabak', 'seblak', 'chitato', 'eskrim', 'es krim', 'kado'
      ]
    }
  ];

  const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

  // ========================================================================
  // WIB Date & Number Formatting Utilities
  // ========================================================================

  function getWIBParts(date = new Date()) {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: WIB_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
    const parts = {};
    for (const part of formatter.formatToParts(date)) {
      if (part.type !== 'literal') {
        parts[part.type] = part.value;
      }
    }
    const hour = parts.hour === '24' ? '00' : parts.hour;
    return {
      year: Number(parts.year),
      month: Number(parts.month),
      day: Number(parts.day),
      dateStr: `${parts.year}-${parts.month}-${parts.day}`,
      monthStr: `${parts.year}-${parts.month}`,
      timeStr: `${hour}:${parts.minute}`
    };
  }

  function getTodayWIB() {
    return getWIBParts(new Date()).dateStr;
  }

  function getCurrentMonthWIB() {
    return getWIBParts(new Date()).monthStr;
  }

  function getWIBTimeString(timestamp) {
    return getWIBParts(new Date(timestamp)).timeStr;
  }

  function getDaysInMonth(year, month) {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
  }

  function addDaysToDateStr(dateStr, deltaDays) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
    const yy = utc.getUTCFullYear();
    const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(utc.getUTCDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  }

  function getDayOfWeekFromDateStr(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Minggu .. 6=Sabtu
  }

  function formatDateIndo(dateStr, includeWeekday = true) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    const options = {
      timeZone: WIB_TIMEZONE,
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    };
    if (includeWeekday) {
      options.weekday = 'long';
    }
    return new Intl.DateTimeFormat('id-ID', options).format(utcDate);
  }

  function formatRelativeDayLabel(dateStr) {
    const today = getTodayWIB();
    if (dateStr === today) return `Hari Ini • ${formatDateIndo(dateStr, false)}`;
    if (dateStr === addDaysToDateStr(today, -1)) {
      return `Kemarin • ${formatDateIndo(dateStr, false)}`;
    }
    return formatDateIndo(dateStr, true);
  }

  function formatRupiah(amount) {
    const num = Math.round(Number(amount) || 0);
    const sign = num < 0 ? '-' : '';
    const abs = Math.abs(num);
    return `${sign}Rp${abs.toLocaleString('id-ID')}`;
  }

  function formatCompactRupiah(amount) {
    const abs = Math.abs(Number(amount) || 0);
    if (abs >= 1000000) {
      const jt = (abs / 1000000).toFixed(1).replace(/\.0$/, '').replace('.', ',');
      return `Rp${jt}jt`;
    }
    if (abs >= 1000) {
      const rb = (abs / 1000).toFixed(1).replace(/\.0$/, '').replace('.', ',');
      return `Rp${rb}rb`;
    }
    return formatRupiah(amount);
  }

  function generateId(prefix = 'id') {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
    }
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ========================================================================
  // State Management & Persistence (localStorage)
  // ========================================================================

  function createDefaultState() {
    const today = getTodayWIB();
    return {
      version: 1,
      appStartDate: today,
      settings: {
        monthlyBudget: 1400000,
        savingAllocation: 120000,
        investAllocation: 80000,
        fixedBills: 0,
        mealPriceRef: 15000,
        bocorHalusLimit: 20000,
        theme: 'light',
        pinEnabled: false,
        pinHash: ''
      },
      transactions: [],
      goals: [
        {
          id: 'goal_default_1',
          name: 'Dana Darurat Tambahan',
          targetAmount: 500000,
          manualSaved: 0,
          isPrimary: true,
          completed: false,
          createdAt: Date.now()
        }
      ],
      wishlist: [],
      cookingLogs: []
    };
  }

  function sanitizeState(raw) {
    const def = createDefaultState();
    if (!raw || typeof raw !== 'object') return def;

    const s = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    const cleanSettings = {
      monthlyBudget: Math.max(100000, Number(s.monthlyBudget) || def.settings.monthlyBudget),
      savingAllocation: Math.max(0, Number.isFinite(Number(s.savingAllocation)) ? Number(s.savingAllocation) : def.settings.savingAllocation),
      investAllocation: Math.max(0, Number.isFinite(Number(s.investAllocation)) ? Number(s.investAllocation) : def.settings.investAllocation),
      fixedBills: Math.max(0, Number(s.fixedBills) || 0),
      mealPriceRef: Math.max(5000, Number(s.mealPriceRef) || def.settings.mealPriceRef),
      bocorHalusLimit: Math.max(5000, Number(s.bocorHalusLimit) || def.settings.bocorHalusLimit),
      theme: s.theme === 'dark' ? 'dark' : 'light',
      pinEnabled: Boolean(s.pinEnabled && s.pinHash),
      pinHash: typeof s.pinHash === 'string' ? s.pinHash : ''
    };

    const transactions = Array.isArray(raw.transactions)
      ? raw.transactions
          .filter((t) => t && typeof t.name === 'string' && Number(t.amount) > 0)
          .map((t) => ({
            id: String(t.id || generateId('tx')),
            name: String(t.name).trim(),
            amount: Math.round(Number(t.amount)),
            category: CATEGORY_MAP[t.category] ? t.category : 'makan',
            dateWIB: /^\d{4}-\d{2}-\d{2}$/.test(t.dateWIB) ? t.dateWIB : getTodayWIB(),
            timestamp: Number(t.timestamp) || Date.now()
          }))
      : [];

    const goals = Array.isArray(raw.goals)
      ? raw.goals
          .filter((g) => g && typeof g.name === 'string' && Number(g.targetAmount) > 0)
          .map((g) => ({
            id: String(g.id || generateId('goal')),
            name: String(g.name).trim(),
            targetAmount: Math.round(Number(g.targetAmount)),
            manualSaved: Math.max(0, Math.round(Number(g.manualSaved) || 0)),
            isPrimary: Boolean(g.isPrimary),
            completed: Boolean(g.completed),
            createdAt: Number(g.createdAt) || Date.now()
          }))
      : def.goals;

    const wishlist = Array.isArray(raw.wishlist)
      ? raw.wishlist
          .filter((w) => w && typeof w.name === 'string' && Number(w.price) > 0)
          .map((w) => ({
            id: String(w.id || generateId('wish')),
            name: String(w.name).trim(),
            price: Math.round(Number(w.price)),
            createdAt: Number(w.createdAt) || Date.now(),
            status: ['waiting', 'cancelled', 'bought'].includes(w.status) ? w.status : 'waiting',
            resolvedAt: w.resolvedAt ? Number(w.resolvedAt) : null
          }))
      : [];

    const cookingLogs = Array.isArray(raw.cookingLogs)
      ? raw.cookingLogs
          .filter((c) => c && typeof c.items === 'string' && Number(c.totalCost) > 0 && Number(c.portions) > 0)
          .map((c) => ({
            id: String(c.id || generateId('cook')),
            items: String(c.items).trim(),
            totalCost: Math.round(Number(c.totalCost)),
            portions: Math.max(1, Math.round(Number(c.portions))),
            dateWIB: /^\d{4}-\d{2}-\d{2}$/.test(c.dateWIB) ? c.dateWIB : getTodayWIB(),
            linkedTxId: c.linkedTxId ? String(c.linkedTxId) : null,
            createdAt: Number(c.createdAt) || Date.now()
          }))
      : [];

    return {
      version: 1,
      appStartDate: /^\d{4}-\d{2}-\d{2}$/.test(raw.appStartDate) ? raw.appStartDate : getTodayWIB(),
      settings: cleanSettings,
      transactions,
      goals,
      wishlist,
      cookingLogs
    };
  }

  function loadState() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) {
        const def = createDefaultState();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(def));
        return def;
      }
      return sanitizeState(JSON.parse(stored));
    } catch (err) {
      console.error('Gagal membaca localStorage:', err);
      return createDefaultState();
    }
  }

  let state = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.error('Gagal menyimpan ke localStorage:', err);
      showToast('Penyimpanan penuh atau tidak tersedia.', 'error');
    }
  }

  // Runtime UI state
  let activeView = 'home';
  let activeSavingTab = 'wishlist';
  let selectedQuickCategory = 'makan';
  let userLockedCategory = false;
  let historyFilterCategory = 'all';
  let categoryChartInstance = null;
  let deferredInstallPrompt = null;

  // ========================================================================
  // SHA-256 PIN Hashing (Web Crypto with pure-JS fallback for non-HTTPS)
  // ========================================================================

  function sha256Fallback(str) {
    const utf8 = unescape(encodeURIComponent(str));
    const bytes = new Array(utf8.length);
    for (let i = 0; i < utf8.length; i++) bytes[i] = utf8.charCodeAt(i);

    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    const H = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    ];

    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) bytes.push(0);
    for (let i = 7; i >= 0; i--) {
      bytes.push((i >= 4) ? 0 : (bitLen >>> (i * 8)) & 0xff);
    }

    const rrot = (v, n) => (v >>> n) | (v << (32 - n));

    for (let offset = 0; offset < bytes.length; offset += 64) {
      const W = new Array(64);
      for (let i = 0; i < 16; i++) {
        W[i] =
          (bytes[offset + i * 4] << 24) |
          (bytes[offset + i * 4 + 1] << 16) |
          (bytes[offset + i * 4 + 2] << 8) |
          bytes[offset + i * 4 + 3];
      }
      for (let i = 16; i < 64; i++) {
        const s0 = rrot(W[i - 15], 7) ^ rrot(W[i - 15], 18) ^ (W[i - 15] >>> 3);
        const s1 = rrot(W[i - 2], 17) ^ rrot(W[i - 2], 19) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
      }

      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = rrot(e, 6) ^ rrot(e, 11) ^ rrot(e, 25);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[i] + W[i]) | 0;
        const S0 = rrot(a, 2) ^ rrot(a, 13) ^ rrot(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) | 0;

        h = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }

      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }

    return H.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }

  async function hashPin(pin) {
    const salted = `sakukost_pin_${pin}_v1`;
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
      try {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salted));
        return Array.from(new Uint8Array(buf))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
      } catch (_) {
        return sha256Fallback(salted);
      }
    }
    return sha256Fallback(salted);
  }

  // ========================================================================
  // Quick-Log 5-Second Parser
  // ========================================================================

  function suggestCategoryFromText(text) {
    const lower = text.toLowerCase();
    for (const cat of CATEGORIES) {
      for (const kw of cat.keywords) {
        const regex = new RegExp(`(^|\\s)${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
        if (regex.test(lower)) {
          return cat.id;
        }
      }
    }
    return null;
  }

  function parseAmountToken(numPart, suffixPart) {
    let cleaned = numPart.trim();
    const suffix = (suffixPart || '').toLowerCase();

    if (suffix) {
      // With suffix like "15k", "5,5rb", "1.5jt": treat comma/dot as decimal unless 3 digits after dot like "15.000rb"
      if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
        cleaned = cleaned.replace(/\./g, '');
      } else {
        cleaned = cleaned.replace(',', '.');
      }
      const val = parseFloat(cleaned);
      if (!Number.isFinite(val) || val <= 0) return null;
      if (suffix === 'jt' || suffix === 'juta') return Math.round(val * 1000000);
      return Math.round(val * 1000);
    }

    // Without suffix: "15.000", "15,000", "2000"
    if (/^\d{1,3}([.,]\d{3})+$/.test(cleaned)) {
      cleaned = cleaned.replace(/[.,]/g, '');
    } else {
      cleaned = cleaned.replace(/,/g, '.');
    }
    const val = parseFloat(cleaned);
    if (!Number.isFinite(val) || val <= 0) return null;
    return Math.round(val);
  }

  function toTitleCase(str) {
    return str
      .trim()
      .replace(/\s+/g, ' ')
      .split(' ')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }

  function parseQuickLog(rawText) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) return null;

    // Match currency expressions at end or beginning or anywhere as standalone token
    const amountRegex = /(?:^|\s)(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(juta|jt|ribu|rb|k)?(?=\s|$)/gi;
    const matches = [];
    let m;
    while ((m = amountRegex.exec(trimmed)) !== null) {
      const amount = parseAmountToken(m[1], m[2]);
      if (amount && amount >= 100) {
        matches.push({
          full: m[0],
          index: m.index,
          length: m[0].length,
          amount,
          hasSuffix: Boolean(m[2])
        });
      }
    }

    if (matches.length === 0) return null;

    // Prefer the last token (standard "nasi goreng 15k"), or one with explicit suffix
    const chosen = matches[matches.length - 1];
    const before = trimmed.slice(0, chosen.index);
    const after = trimmed.slice(chosen.index + chosen.length);
    let itemName = `${before} ${after}`
      .replace(/\b(rp|idr)\b\.?/gi, '')
      .replace(/^[\s\-–:,]+|[\s\-–:,]+$/g, '')
      .trim();

    const suggestedCategory = suggestCategoryFromText(itemName || trimmed);
    if (!itemName) {
      const fallbackCat = CATEGORY_MAP[suggestedCategory || selectedQuickCategory];
      itemName = fallbackCat ? fallbackCat.label : 'Pengeluaran';
    } else {
      itemName = toTitleCase(itemName);
    }

    return {
      name: itemName,
      amount: chosen.amount,
      suggestedCategory
    };
  }

  // ========================================================================
  // Core Financial Calculations (WIB-Aware)
  // ========================================================================

  function getSpendableBudget(settingsObj = state.settings) {
    return Math.max(
      0,
      settingsObj.monthlyBudget -
        settingsObj.savingAllocation -
        settingsObj.investAllocation -
        settingsObj.fixedBills
    );
  }

  function getDailyLimitForDate(dateStr, settingsObj = state.settings) {
    const [y, m] = dateStr.split('-').map(Number);
    const days = getDaysInMonth(y, m);
    return Math.max(1000, Math.round(getSpendableBudget(settingsObj) / days));
  }

  function getSpentByDateMap() {
    const map = {};
    for (const tx of state.transactions) {
      map[tx.dateWIB] = (map[tx.dateWIB] || 0) + tx.amount;
    }
    return map;
  }

  function getEffectiveStartDate(todayWIB) {
    let start = state.appStartDate || todayWIB;
    for (const tx of state.transactions) {
      if (tx.dateWIB < start) start = tx.dateWIB;
    }
    return start > todayWIB ? todayWIB : start;
  }

  function computeSavingMetrics() {
    const today = getTodayWIB();
    const currentMonth = getCurrentMonthWIB();
    const dailyLimit = getDailyLimitForDate(today);
    const spentMap = getSpentByDateMap();

    const todaySpent = spentMap[today] || 0;
    const todayRemaining = dailyLimit - todaySpent;
    const todayBonus = Math.max(0, todayRemaining);
    const usedRatio = dailyLimit > 0 ? todaySpent / dailyLimit : 1;

    let status = 'safe';
    let statusLabel = 'Aman';
    if (usedRatio > 1) {
      status = 'danger';
      statusLabel = 'Melebihi Batas';
    } else if (usedRatio > 0.7) {
      status = 'warning';
      statusLabel = 'Hampir Habis';
    }

    // Streak Hemat & Accumulated Daily Bonus
    const startDate = getEffectiveStartDate(today);
    let streak = 0;
    let streakOpen = true;
    let accumulatedBonus = 0;
    let cursor = today;
    let guard = 0;

    while (cursor >= startDate && guard < 730) {
      const dayLimit = getDailyLimitForDate(cursor);
      const daySpent = spentMap[cursor] || 0;

      if (daySpent <= dayLimit) {
        accumulatedBonus += dayLimit - daySpent;
        if (streakOpen) streak += 1;
      } else {
        streakOpen = false;
      }

      cursor = addDaysToDateStr(cursor, -1);
      guard += 1;
    }

    // Monthly totals & Bocor Halus
    const bocorLimit = state.settings.bocorHalusLimit;
    let monthSpent = 0;
    let bocorTotal = 0;
    let bocorCount = 0;
    const categoryTotals = {};
    for (const cat of CATEGORIES) categoryTotals[cat.id] = 0;

    for (const tx of state.transactions) {
      if (tx.dateWIB.startsWith(currentMonth)) {
        monthSpent += tx.amount;
        categoryTotals[tx.category] = (categoryTotals[tx.category] || 0) + tx.amount;
        if (tx.amount < bocorLimit) {
          bocorTotal += tx.amount;
          bocorCount += 1;
        }
      }
    }

    const bocorShare = monthSpent > 0 ? Math.round((bocorTotal / monthSpent) * 100) : 0;

    return {
      today,
      currentMonth,
      spendableBudget: getSpendableBudget(),
      dailyLimit,
      todaySpent,
      todayRemaining,
      todayBonus,
      usedRatio,
      status,
      statusLabel,
      streak,
      accumulatedBonus,
      monthSpent,
      bocorTotal,
      bocorCount,
      bocorShare,
      categoryTotals
    };
  }

  function getPrimaryGoalId() {
    const uncompleted = state.goals.filter((g) => !g.completed);
    if (uncompleted.length === 0) return null;
    const explicit = uncompleted.find((g) => g.isPrimary);
    return explicit ? explicit.id : uncompleted[0].id;
  }

  function getGoalProgress(goal, accumulatedBonus, primaryGoalId) {
    const bonusPart = goal.id === primaryGoalId ? accumulatedBonus : 0;
    const totalSaved = goal.manualSaved + bonusPart;
    const pct = goal.targetAmount > 0 ? Math.min(100, Math.round((totalSaved / goal.targetAmount) * 100)) : 0;
    return {
      bonusPart,
      totalSaved,
      pct,
      remaining: Math.max(0, goal.targetAmount - totalSaved)
    };
  }

  // ========================================================================
  // Smart Spending Review (Asisten Evaluasi Mingguan)
  // ========================================================================

  function generateSmartInsights(metrics) {
    const today = metrics.today;
    const last7Dates = [];
    for (let i = 6; i >= 0; i--) {
      last7Dates.push(addDaysToDateStr(today, -i));
    }
    const last7Set = new Set(last7Dates);
    const weekTxs = state.transactions.filter((tx) => last7Set.has(tx.dateWIB));

    if (weekTxs.length === 0) {
      return [
        {
          icon: 'sparkles',
          tone: 'emerald',
          title: 'Siap Memantau Minggu Pertamamu!',
          desc: 'Belum ada transaksi di 7 hari terakhir. Mulai catat pengeluaran pakai Quick-Log 5 detik di Beranda supaya asisten bisa menganalisis pola jajanmu.'
        }
      ];
    }

    const insights = [];

    // 1. Akhir pekan vs Hari biasa
    let weekdayTotal = 0;
    let weekendTotal = 0;
    let weekdayDays = 0;
    let weekendDays = 0;

    for (const d of last7Dates) {
      const dow = getDayOfWeekFromDateStr(d);
      const daySum = weekTxs.filter((t) => t.dateWIB === d).reduce((s, t) => s + t.amount, 0);
      if (dow === 0 || dow === 6) {
        weekendTotal += daySum;
        weekendDays += 1;
      } else {
        weekdayTotal += daySum;
        weekdayDays += 1;
      }
    }

    const avgWeekday = weekdayDays > 0 ? Math.round(weekdayTotal / weekdayDays) : 0;
    const avgWeekend = weekendDays > 0 ? Math.round(weekendTotal / weekendDays) : 0;

    if (avgWeekend > 0 && avgWeekday > 0) {
      const diffPct = Math.round(((avgWeekend - avgWeekday) / avgWeekday) * 100);
      if (diffPct > 15) {
        insights.push({
          icon: 'calendar-clock',
          tone: 'warning',
          title: 'Akhir Pekan Lebih Boros',
          desc: `Rata-rata pengeluaranmu di akhir pekan (${formatRupiah(avgWeekend)}/hari) lebih tinggi ${diffPct}% dibanding hari biasa (${formatRupiah(avgWeekday)}/hari). Coba pasang batas jajan khusus Sabtu-Minggu ya!`
        });
      } else if (diffPct < -10) {
        insights.push({
          icon: 'calendar-check',
          tone: 'emerald',
          title: 'Akhir Pekan Terkendali Rapi',
          desc: `Keren! Rata-rata belanja akhir pekanmu (${formatRupiah(avgWeekend)}/hari) justru ${Math.abs(diffPct)}% lebih hemat daripada hari biasa (${formatRupiah(avgWeekday)}/hari).`
        });
      } else {
        insights.push({
          icon: 'activity',
          tone: 'info',
          title: 'Ritme Belanja Stabil',
          desc: `Pengeluaran hari biasa (${formatRupiah(avgWeekday)}/hari) dan akhir pekan (${formatRupiah(avgWeekend)}/hari) cukup seimbang minggu ini.`
        });
      }
    } else {
      insights.push({
        icon: 'calendar',
        tone: 'info',
        title: 'Ringkasan 7 Hari Terakhir',
        desc: `Total pengeluaranmu dalam 7 hari terakhir mencapai ${formatRupiah(weekdayTotal + weekendTotal)} dari ${weekTxs.length} transaksi.`
      });
    }

    // 2. Kategori paling boros minggu ini
    const weekCatTotals = {};
    let weekSum = 0;
    for (const tx of weekTxs) {
      weekCatTotals[tx.category] = (weekCatTotals[tx.category] || 0) + tx.amount;
      weekSum += tx.amount;
    }
    const sortedCats = Object.entries(weekCatTotals).sort((a, b) => b[1] - a[1]);
    if (sortedCats.length > 0 && weekSum > 0) {
      const [topCatId, topVal] = sortedCats[0];
      const topCat = CATEGORY_MAP[topCatId];
      const share = Math.round((topVal / weekSum) * 100);
      let tip = 'Pastikan porsinya tetap sesuai kebutuhan utama.';
      if (topCatId === 'makan') tip = 'Coba selingi masak sendiri 2-3 kali minggu depan biar makin hemat.';
      if (topCatId === 'hiburan') tip = 'Gunakan fitur Wishlist 7 Hari sebelum beli barang atau jajan impulsif.';
      if (topCatId === 'transport') tip = 'Cek apakah ada rute atau langganan transportasi yang lebih efisien.';
      insights.push({
        icon: 'flame',
        tone: share >= 50 ? 'warning' : 'info',
        title: `Pos Terbesar: ${topCat.label} (${share}%)`,
        desc: `Minggu ini ${formatRupiah(topVal)} habis di kategori ${topCat.label}. ${tip}`
      });
    }

    // 3. Estimasi Percepatan Target Impian jika jajan / bocor halus dikurangi
    const primaryId = getPrimaryGoalId();
    const primaryGoal = state.goals.find((g) => g.id === primaryId);
    const jajanAndBocorWeek = weekTxs
      .filter((tx) => tx.category === 'hiburan' || tx.amount < state.settings.bocorHalusLimit)
      .reduce((sum, tx) => sum + tx.amount, 0);

    if (primaryGoal) {
      const gp = getGoalProgress(primaryGoal, metrics.accumulatedBonus, primaryId);
      if (gp.remaining > 0 && jajanAndBocorWeek > 0) {
        const weeklyExtraSave = Math.round(jajanAndBocorWeek * 0.4);
        const dailyExtraSave = Math.max(1000, Math.round(weeklyExtraSave / 7));
        const daysNeededWithCut = Math.max(1, Math.ceil(gp.remaining / (dailyExtraSave + Math.max(2000, metrics.todayBonus))));
        insights.push({
          icon: 'rocket',
          tone: 'emerald',
          title: `Percepat "${primaryGoal.name}"`,
          desc: `Jajan & bocor halusmu minggu ini tercatat ${formatRupiah(jajanAndBocorWeek)}. Kalau dikurangi 40% saja (+${formatRupiah(weeklyExtraSave)}/minggu), sisa target ${formatRupiah(gp.remaining)} bisa tembus sekitar ${daysNeededWithCut} hari lagi!`
        });
      } else if (gp.remaining === 0) {
        insights.push({
          icon: 'trophy',
          tone: 'emerald',
          title: `Target "${primaryGoal.name}" Tercapai!`,
          desc: 'Selamat! Target impian utamamu sudah penuh. Kamu bisa buat target baru di bawah untuk menjaga motivasi menabung.'
        });
      }
    }

    // 4. Evaluasi Kebiasaan Hemat (Streak, Wishlist, Masak)
    const cancelledSaved = state.wishlist
      .filter((w) => w.status === 'cancelled')
      .reduce((sum, w) => sum + w.price, 0);
    const weekCookSaved = getCookingWeekSummary().saved;

    if (metrics.streak >= 3 || cancelledSaved > 0 || weekCookSaved > 0) {
      const parts = [];
      if (metrics.streak >= 2) parts.push(`Streak Hemat ${metrics.streak} hari beruntun`);
      if (cancelledSaved > 0) parts.push(`${formatRupiah(cancelledSaved)} selamat dari batal beli impulsif`);
      if (weekCookSaved > 0) parts.push(`hemat ${formatRupiah(weekCookSaved)} dari masak sendiri minggu ini`);
      insights.push({
        icon: 'award',
        tone: 'emerald',
        title: 'Kebiasaan Positif Terjaga',
        desc: `Mantap! Kamu punya ${parts.join(', ')}. Pertahankan ritme ini sampai akhir bulan.`
      });
    }

    return insights;
  }

  function getCookingWeekSummary() {
    const today = getTodayWIB();
    const minDate = addDaysToDateStr(today, -6);
    const mealRef = state.settings.mealPriceRef;
    let totalCost = 0;
    let totalPortions = 0;
    let count = 0;

    for (const log of state.cookingLogs) {
      if (log.dateWIB >= minDate && log.dateWIB <= today) {
        totalCost += log.totalCost;
        totalPortions += log.portions;
        count += 1;
      }
    }

    const buyOutCost = totalPortions * mealRef;
    const saved = buyOutCost - totalCost;
    const avgPerPortion = totalPortions > 0 ? Math.round(totalCost / totalPortions) : 0;

    return { totalCost, totalPortions, count, buyOutCost, saved, avgPerPortion };
  }

  // ========================================================================
  // UI Helpers (Toast, Modals, Theme, Icons)
  // ========================================================================

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    const iconName = type === 'error' ? 'alert-circle' : type === 'warning' ? 'alert-triangle' : 'check-circle-2';
    el.innerHTML = `<i data-lucide="${iconName}"></i><span>${escapeHTML(message)}</span>`;
    container.appendChild(el);
    refreshIcons();
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-6px)';
      el.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 2600);
  }

  function openModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.remove('hidden');
  }

  function closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.add('hidden');
  }

  function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    const metaTheme = document.getElementById('meta-theme-color');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#0b1120' : '#059669');
    }
    const darkToggle = document.getElementById('setting-dark-toggle');
    if (darkToggle) darkToggle.checked = isDark;

    const themeIcon = document.getElementById('theme-icon');
    if (themeIcon) {
      themeIcon.setAttribute('data-lucide', isDark ? 'sun' : 'moon');
    }
    refreshIcons();
  }

  // ========================================================================
  // Render Functions
  // ========================================================================

  function renderCategoryChips() {
    const container = document.getElementById('quick-category-chips');
    if (!container) return;
    container.innerHTML = CATEGORIES.map((cat) => {
      const isActive = cat.id === selectedQuickCategory;
      return `
        <button
          type="button"
          class="cat-chip ${isActive ? 'active' : ''}"
          data-cat-id="${cat.id}"
          role="radio"
          aria-checked="${isActive}"
        >
          <i data-lucide="${cat.icon}"></i>
          <span>${escapeHTML(cat.label)}</span>
        </button>
      `;
    }).join('');
  }

  function renderTransactionRow(tx) {
    const cat = CATEGORY_MAP[tx.category] || CATEGORIES[0];
    const isBocor = tx.amount < state.settings.bocorHalusLimit;
    const timeStr = getWIBTimeString(tx.timestamp);

    return `
      <div class="tx-item" data-tx-id="${escapeHTML(tx.id)}">
        <div class="tx-icon" style="background-color: ${cat.color}">
          <i data-lucide="${cat.icon}"></i>
        </div>
        <div class="tx-info">
          <div class="tx-name">${escapeHTML(tx.name)}</div>
          <div class="tx-sub">
            <span>${escapeHTML(cat.shortLabel)}</span>
            <span>•</span>
            <span>${timeStr} WIB</span>
            ${isBocor ? '<span class="tx-bocor-tag">• Bocor Halus</span>' : ''}
          </div>
        </div>
        <div class="tx-right">
          <span class="tx-amount tabular-nums">${formatRupiah(tx.amount)}</span>
          <div class="tx-actions">
            <button type="button" class="tx-action-btn" data-edit-tx="${escapeHTML(tx.id)}" title="Edit" aria-label="Edit transaksi">
              <i data-lucide="pencil"></i>
            </button>
            <button type="button" class="tx-action-btn delete" data-delete-tx="${escapeHTML(tx.id)}" title="Hapus" aria-label="Hapus transaksi">
              <i data-lucide="trash-2"></i>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function renderHome(metrics) {
    // Hero card
    const heroCard = document.getElementById('daily-hero-card');
    heroCard.classList.remove('status-safe', 'status-warning', 'status-danger');
    heroCard.classList.add(`status-${metrics.status}`);

    document.getElementById('hero-remaining').textContent = formatRupiah(metrics.todayRemaining);
    document.getElementById('hero-status-pill').textContent = metrics.statusLabel;
    document.getElementById('hero-spent').textContent = formatRupiah(metrics.todaySpent);
    document.getElementById('hero-limit').textContent = formatRupiah(metrics.dailyLimit);
    document.getElementById('hero-streak').textContent = `${metrics.streak} hari`;
    document.getElementById('hero-bonus').textContent = formatRupiah(metrics.todayBonus);

    const pctWidth = Math.min(100, Math.round(metrics.usedRatio * 100));
    document.getElementById('hero-progress-fill').style.width = `${pctWidth}%`;

    // Bocor Halus card
    document.getElementById('bocor-threshold-badge').textContent = `< ${formatCompactRupiah(state.settings.bocorHalusLimit)}`;
    document.getElementById('bocor-total').textContent = formatRupiah(metrics.bocorTotal);
    document.getElementById('bocor-count').textContent = `${metrics.bocorCount}x`;
    document.getElementById('bocor-share').textContent = `${metrics.bocorShare}%`;
    document.getElementById('bocor-note').textContent = `Pengeluaran kecil di bawah ${formatRupiah(state.settings.bocorHalusLimit)} dalam bulan ini.`;

    // Primary Target Impian on Home
    const goalBox = document.getElementById('home-goal-content');
    const primaryId = getPrimaryGoalId();
    const primaryGoal = state.goals.find((g) => g.id === primaryId) || state.goals[0];

    if (!primaryGoal) {
      goalBox.innerHTML = `
        <div class="empty-state" style="padding: 10px 0;">
          <p>Belum ada Target Impian aktif.</p>
          <button type="button" class="btn-small-primary" id="btn-inline-add-goal">
            <i data-lucide="plus"></i><span>Buat Target</span>
          </button>
        </div>
      `;
    } else {
      const gp = getGoalProgress(primaryGoal, metrics.accumulatedBonus, primaryId);
      goalBox.innerHTML = `
        <div class="goal-preview-title">
          <strong>${escapeHTML(primaryGoal.name)}</strong>
          <span class="goal-pct tabular-nums">${gp.pct}%</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width: ${gp.pct}%"></div>
        </div>
        <div class="goal-meta-row">
          <span class="tabular-nums">Terkumpul: <strong>${formatRupiah(gp.totalSaved)}</strong></span>
          <span class="tabular-nums">Target: ${formatRupiah(primaryGoal.targetAmount)}</span>
        </div>
        <p class="card-footnote">Termasuk ${formatRupiah(gp.bonusPart)} dari akumulasi Bonus Hemat harian.</p>
      `;
    }

    // Today's transactions
    const todayList = document.getElementById('home-today-list');
    const todayTxs = state.transactions
      .filter((tx) => tx.dateWIB === metrics.today)
      .sort((a, b) => b.timestamp - a.timestamp);

    if (todayTxs.length === 0) {
      todayList.innerHTML = `
        <div class="empty-state">
          <i data-lucide="receipt"></i>
          <p>Belum ada pengeluaran hari ini. Hemat terus ya!</p>
        </div>
      `;
    } else {
      todayList.innerHTML = todayTxs.map(renderTransactionRow).join('');
    }
  }

  function renderHistory() {
    const monthInput = document.getElementById('history-month');
    if (!monthInput.value) {
      monthInput.value = getCurrentMonthWIB();
    }
    const selectedMonth = monthInput.value;
    const query = document.getElementById('history-search').value.trim().toLowerCase();

    // Filter chips
    const filterWrap = document.getElementById('history-category-filters');
    const allChip = `<button type="button" class="filter-chip ${historyFilterCategory === 'all' ? 'active' : ''}" data-filter-cat="all">Semua</button>`;
    const catChips = CATEGORIES.map((c) => `
      <button type="button" class="filter-chip ${historyFilterCategory === c.id ? 'active' : ''}" data-filter-cat="${c.id}">
        ${escapeHTML(c.shortLabel)}
      </button>
    `).join('');
    filterWrap.innerHTML = allChip + catChips;

    const filtered = state.transactions
      .filter((tx) => {
        if (selectedMonth && !tx.dateWIB.startsWith(selectedMonth)) return false;
        if (historyFilterCategory !== 'all' && tx.category !== historyFilterCategory) return false;
        if (query && !tx.name.toLowerCase().includes(query)) return false;
        return true;
      })
      .sort((a, b) => (a.dateWIB !== b.dateWIB ? b.dateWIB.localeCompare(a.dateWIB) : b.timestamp - a.timestamp));

    const totalFiltered = filtered.reduce((sum, tx) => sum + tx.amount, 0);
    document.getElementById('history-count').textContent = filtered.length;
    document.getElementById('history-total').textContent = formatRupiah(totalFiltered);

    const groupContainer = document.getElementById('history-grouped-list');
    if (filtered.length === 0) {
      groupContainer.innerHTML = `
        <article class="card">
          <div class="empty-state">
            <i data-lucide="search-x"></i>
            <p>Tidak ada transaksi yang cocok dengan filter ini.</p>
          </div>
        </article>
      `;
      return;
    }

    const groups = {};
    for (const tx of filtered) {
      if (!groups[tx.dateWIB]) groups[tx.dateWIB] = [];
      groups[tx.dateWIB].push(tx);
    }

    const sortedDates = Object.keys(groups).sort((a, b) => b.localeCompare(a));
    groupContainer.innerHTML = sortedDates
      .map((dateStr) => {
        const items = groups[dateStr];
        const daySum = items.reduce((s, t) => s + t.amount, 0);
        return `
          <article class="card">
            <div class="history-group-header">
              <span>${escapeHTML(formatRelativeDayLabel(dateStr))}</span>
              <span class="tabular-nums">${formatRupiah(daySum)}</span>
            </div>
            <div class="tx-list">
              ${items.map(renderTransactionRow).join('')}
            </div>
          </article>
        `;
      })
      .join('');
  }

  function formatCountdownText(createdAt) {
    const remainingMs = createdAt + WISHLIST_WAIT_MS - Date.now();
    if (remainingMs <= 0) {
      return { ready: true, text: 'Masa tunggu 7 hari selesai! Masih butuh?', pct: 100 };
    }
    const totalHours = Math.ceil(remainingMs / (1000 * 60 * 60));
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;
    const elapsedPct = Math.min(99, Math.max(2, Math.round(((WISHLIST_WAIT_MS - remainingMs) / WISHLIST_WAIT_MS) * 100)));
    return {
      ready: false,
      text: `Tunggu ${days} hari ${hours} jam lagi`,
      pct: elapsedPct
    };
  }

  function renderWishlist() {
    const mealRef = state.settings.mealPriceRef;
    const cancelledItems = state.wishlist.filter((w) => w.status === 'cancelled');
    const savedTotal = cancelledItems.reduce((sum, w) => sum + w.price, 0);

    document.getElementById('wishlist-saved-total').textContent = formatRupiah(savedTotal);
    document.getElementById('wishlist-saved-sub').textContent = `Dari ${cancelledItems.length} barang impulsif yang dibatalkan`;

    const activeItems = state.wishlist
      .filter((w) => w.status === 'waiting')
      .sort((a, b) => b.createdAt - a.createdAt);

    document.getElementById('wishlist-active-count').textContent = `${activeItems.length} item`;

    const activeContainer = document.getElementById('wishlist-active-list');
    if (activeItems.length === 0) {
      activeContainer.innerHTML = `
        <div class="empty-state">
          <i data-lucide="hourglass"></i>
          <p>Belum ada barang di daftar tunggu. Tahan keinginan belanjamu 7 hari di sini!</p>
        </div>
      `;
    } else {
      activeContainer.innerHTML = activeItems
        .map((w) => {
          const portions = (w.price / mealRef).toFixed(1).replace(/\.0$/, '');
          const cd = formatCountdownText(w.createdAt);
          const createdWIB = getWIBParts(new Date(w.createdAt)).dateStr;
          return `
            <div class="wish-card">
              <div class="wish-top">
                <div>
                  <div class="wish-name">${escapeHTML(w.name)}</div>
                  <div class="wish-meta">
                    <span>Masuk: ${formatDateIndo(createdWIB, false)}</span>
                    <span>•</span>
                    <span>Setara <strong>${portions} porsi</strong> makan</span>
                  </div>
                </div>
                <span class="wish-price tabular-nums">${formatRupiah(w.price)}</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width: ${cd.pct}%"></div>
              </div>
              <div class="wish-meta">
                <span class="pill-soft ${cd.ready ? '' : 'pill-amber'}">${escapeHTML(cd.text)}</span>
              </div>
              <div class="wish-actions">
                <button type="button" class="btn-chip-success" data-wish-cancel="${escapeHTML(w.id)}">
                  <i data-lucide="shield-check"></i>
                  <span>Batal Beli</span>
                </button>
                <button type="button" class="btn-chip-neutral" data-wish-buy="${escapeHTML(w.id)}">
                  <i data-lucide="shopping-bag"></i>
                  <span>Jadi Beli</span>
                </button>
                <button type="button" class="btn-chip-danger" data-wish-delete="${escapeHTML(w.id)}" aria-label="Hapus wishlist">
                  <i data-lucide="trash-2"></i>
                </button>
              </div>
            </div>
          `;
        })
        .join('');
    }

    const resolvedItems = state.wishlist
      .filter((w) => w.status !== 'waiting')
      .sort((a, b) => (b.resolvedAt || b.createdAt) - (a.resolvedAt || a.createdAt))
      .slice(0, 10);

    const resolvedCard = document.getElementById('wishlist-resolved-card');
    const resolvedList = document.getElementById('wishlist-resolved-list');

    if (resolvedItems.length === 0) {
      resolvedCard.classList.add('hidden');
    } else {
      resolvedCard.classList.remove('hidden');
      resolvedList.innerHTML = resolvedItems
        .map((w) => {
          const isCancelled = w.status === 'cancelled';
          return `
            <div class="wish-card">
              <div class="wish-top">
                <div>
                  <div class="wish-name">${escapeHTML(w.name)}</div>
                  <div class="wish-meta">
                    <span class="pill-soft ${isCancelled ? '' : 'pill-neutral'}">
                      ${isCancelled ? 'Diselamatkan (Batal Beli)' : 'Dibeli'}
                    </span>
                  </div>
                </div>
                <span class="wish-price tabular-nums">${formatRupiah(w.price)}</span>
              </div>
            </div>
          `;
        })
        .join('');
    }
  }

  function renderCooking() {
    const cookDateInput = document.getElementById('cook-date');
    if (cookDateInput && !cookDateInput.value) {
      cookDateInput.value = getTodayWIB();
    }

    const mealRef = state.settings.mealPriceRef;
    const week = getCookingWeekSummary();

    document.getElementById('cook-week-saved').textContent = formatRupiah(week.saved);
    document.getElementById('cook-week-sub').textContent =
      `${week.totalPortions} porsi dimasak sendiri minggu ini (vs ${formatRupiah(mealRef)}/porsi)`;

    const listEl = document.getElementById('cooking-history-list');
    const logs = [...state.cookingLogs].sort((a, b) =>
      a.dateWIB !== b.dateWIB ? b.dateWIB.localeCompare(a.dateWIB) : b.createdAt - a.createdAt
    );

    if (logs.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <i data-lucide="chef-hat"></i>
          <p>Belum ada catatan masak sendiri. Catat belanja bahan masakmu untuk lihat selisih hematnya!</p>
        </div>
      `;
      return;
    }

    listEl.innerHTML = logs
      .map((log) => {
        const perPortion = Math.round(log.totalCost / log.portions);
        const buyOut = log.portions * mealRef;
        const saved = buyOut - log.totalCost;
        const badgeClass = saved >= 0 ? '' : 'pill-danger';
        const badgeText = saved >= 0 ? `Hemat ${formatRupiah(saved)}` : `Selisih ${formatRupiah(saved)}`;

        return `
          <div class="cook-card">
            <div class="cook-top">
              <div>
                <div class="cook-name">${escapeHTML(log.items)}</div>
                <div class="cook-meta">
                  <span>${formatDateIndo(log.dateWIB, false)}</span>
                  <span>•</span>
                  <span>${log.portions} porsi</span>
                  <span>•</span>
                  <span class="tabular-nums">${formatRupiah(perPortion)}/porsi</span>
                </div>
              </div>
              <span class="cook-cost tabular-nums">${formatRupiah(log.totalCost)}</span>
            </div>
            <div class="wish-actions" style="justify-content: space-between; align-items: center;">
              <span class="pill-soft ${badgeClass}">${badgeText} vs beli jadi</span>
              <button type="button" class="btn-chip-danger" data-cook-delete="${escapeHTML(log.id)}" aria-label="Hapus catatan masak">
                <i data-lucide="trash-2"></i>
              </button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderAnalytics(metrics) {
    // 1. Smart Spending Review
    const reviewList = document.getElementById('smart-review-list');
    const insights = generateSmartInsights(metrics);
    reviewList.innerHTML = insights
      .map(
        (ins) => `
      <div class="insight-card tone-${ins.tone}">
        <div class="insight-icon">
          <i data-lucide="${ins.icon}"></i>
        </div>
        <div>
          <div class="insight-title">${escapeHTML(ins.title)}</div>
          <p class="insight-desc">${escapeHTML(ins.desc)}</p>
        </div>
      </div>
    `
      )
      .join('');

    // 2. Doughnut Chart
    document.getElementById('chart-month-total').textContent = formatRupiah(metrics.monthSpent);
    const chartCanvas = document.getElementById('category-chart');
    const chartEmpty = document.getElementById('chart-empty');
    const legendList = document.getElementById('chart-legend-list');

    const activeCats = CATEGORIES.map((cat) => ({
      ...cat,
      total: metrics.categoryTotals[cat.id] || 0
    }));

    if (metrics.monthSpent <= 0) {
      chartCanvas.classList.add('hidden');
      chartEmpty.classList.remove('hidden');
      if (categoryChartInstance) {
        categoryChartInstance.destroy();
        categoryChartInstance = null;
      }
    } else {
      chartCanvas.classList.remove('hidden');
      chartEmpty.classList.add('hidden');

      const labels = activeCats.map((c) => c.label);
      const data = activeCats.map((c) => c.total);
      const colors = activeCats.map((c) => c.color);
      const borderColor = state.settings.theme === 'dark' ? '#111827' : '#ffffff';

      if (window.Chart) {
        if (categoryChartInstance) {
          categoryChartInstance.data.labels = labels;
          categoryChartInstance.data.datasets[0].data = data;
          categoryChartInstance.data.datasets[0].backgroundColor = colors;
          categoryChartInstance.data.datasets[0].borderColor = borderColor;
          categoryChartInstance.update();
        } else {
          categoryChartInstance = new window.Chart(chartCanvas.getContext('2d'), {
            type: 'doughnut',
            data: {
              labels,
              datasets: [
                {
                  data,
                  backgroundColor: colors,
                  borderColor,
                  borderWidth: 3,
                  hoverOffset: 6
                }
              ]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              cutout: '66%',
              plugins: {
                legend: { display: false },
                tooltip: {
                  callbacks: {
                    label: (ctx) => ` ${ctx.label}: ${formatRupiah(ctx.parsed)}`
                  }
                }
              }
            }
          });
        }
      }
    }

    legendList.innerHTML = activeCats
      .map((cat) => {
        const pct = metrics.monthSpent > 0 ? Math.round((cat.total / metrics.monthSpent) * 100) : 0;
        return `
          <div class="legend-row">
            <div class="legend-left">
              <span class="legend-dot" style="background-color: ${cat.color}"></span>
              <span>${escapeHTML(cat.label)}</span>
            </div>
            <div class="legend-right tabular-nums">
              <span>${formatRupiah(cat.total)}</span>
              <span class="legend-pct">${pct}%</span>
            </div>
          </div>
        `;
      })
      .join('');

    // 3. Pay Yourself First Breakdown
    const s = state.settings;
    const allocEl = document.getElementById('allocation-breakdown');
    allocEl.innerHTML = `
      <div class="alloc-row">
        <span>Anggaran Bulanan</span>
        <strong class="tabular-nums">${formatRupiah(s.monthlyBudget)}</strong>
      </div>
      <div class="alloc-row">
        <span>(-) Tabungan / Dana Darurat</span>
        <strong class="tabular-nums">-${formatRupiah(s.savingAllocation)}</strong>
      </div>
      <div class="alloc-row">
        <span>(-) Investasi</span>
        <strong class="tabular-nums">-${formatRupiah(s.investAllocation)}</strong>
      </div>
      ${
        s.fixedBills > 0
          ? `<div class="alloc-row"><span>(-) Pos Tetap / Kost</span><strong class="tabular-nums">-${formatRupiah(s.fixedBills)}</strong></div>`
          : ''
      }
      <div class="alloc-row total">
        <span>Sisa Dana Belanja Harian</span>
        <span class="tabular-nums">${formatRupiah(metrics.spendableBudget)} (${formatRupiah(metrics.dailyLimit)}/hari)</span>
      </div>
      <div class="alloc-row">
        <span>Realisasi Pengeluaran Bulan Ini</span>
        <strong class="tabular-nums">${formatRupiah(metrics.monthSpent)}</strong>
      </div>
    `;

    // 4. All Target Impian
    const goalsList = document.getElementById('analytics-goals-list');
    const primaryId = getPrimaryGoalId();

    if (state.goals.length === 0) {
      goalsList.innerHTML = `
        <div class="empty-state">
          <i data-lucide="target"></i>
          <p>Belum ada Target Impian. Klik Tambah untuk membuat target pertamamu.</p>
        </div>
      `;
    } else {
      goalsList.innerHTML = state.goals
        .map((goal) => {
          const gp = getGoalProgress(goal, metrics.accumulatedBonus, primaryId);
          const isPrimary = goal.id === primaryId;
          return `
            <div class="goal-card">
              <div class="goal-top">
                <div>
                  <div class="goal-name">${escapeHTML(goal.name)}</div>
                  <div class="wish-meta">
                    ${isPrimary ? '<span class="pill-soft">Prioritas Bonus Hemat</span>' : ''}
                    ${goal.completed ? '<span class="pill-soft">Selesai</span>' : ''}
                  </div>
                </div>
                <strong class="goal-pct tabular-nums">${gp.pct}%</strong>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width: ${gp.pct}%"></div>
              </div>
              <div class="goal-meta-row tabular-nums">
                <span>Terkumpul: <strong>${formatRupiah(gp.totalSaved)}</strong></span>
                <span>Target: ${formatRupiah(goal.targetAmount)}</span>
              </div>
              <div class="goal-actions">
                <button type="button" class="btn-chip-success" data-goal-deposit="${escapeHTML(goal.id)}">
                  <i data-lucide="plus"></i><span>Setor Dana</span>
                </button>
                ${
                  !isPrimary && !goal.completed
                    ? `<button type="button" class="btn-chip-neutral" data-goal-primary="${escapeHTML(goal.id)}">Jadikan Prioritas</button>`
                    : ''
                }
                <button type="button" class="btn-chip-neutral" data-goal-edit="${escapeHTML(goal.id)}">
                  <i data-lucide="pencil"></i><span>Edit</span>
                </button>
                <button type="button" class="btn-chip-danger" data-goal-delete="${escapeHTML(goal.id)}" aria-label="Hapus target">
                  <i data-lucide="trash-2"></i>
                </button>
              </div>
            </div>
          `;
        })
        .join('');
    }
  }

  function renderSettings() {
    const s = state.settings;
    document.getElementById('set-monthly-budget').value = s.monthlyBudget;
    document.getElementById('set-saving-alloc').value = s.savingAllocation;
    document.getElementById('set-invest-alloc').value = s.investAllocation;
    document.getElementById('set-fixed-bills').value = s.fixedBills;
    document.getElementById('set-meal-ref').value = s.mealPriceRef;
    document.getElementById('set-bocor-limit').value = s.bocorHalusLimit;
    updateSettingsDailyPreview();

    const pinBadge = document.getElementById('pin-status-badge');
    const pinSetupLabel = document.getElementById('btn-pin-setup-label');
    const pinDisableBtn = document.getElementById('btn-pin-disable');
    const lockHeaderBtn = document.getElementById('btn-lock-app');

    if (s.pinEnabled) {
      pinBadge.textContent = 'Aktif';
      pinBadge.className = 'pill-soft';
      pinSetupLabel.textContent = 'Ubah PIN';
      pinDisableBtn.classList.remove('hidden');
      lockHeaderBtn.classList.remove('hidden');
    } else {
      pinBadge.textContent = 'Nonaktif';
      pinBadge.className = 'pill-soft pill-neutral';
      pinSetupLabel.textContent = 'Aktifkan PIN';
      pinDisableBtn.classList.add('hidden');
      lockHeaderBtn.classList.add('hidden');
    }
  }

  function updateSettingsDailyPreview() {
    const draft = {
      monthlyBudget: Number(document.getElementById('set-monthly-budget').value) || 0,
      savingAllocation: Number(document.getElementById('set-saving-alloc').value) || 0,
      investAllocation: Number(document.getElementById('set-invest-alloc').value) || 0,
      fixedBills: Number(document.getElementById('set-fixed-bills').value) || 0
    };
    const daily = getDailyLimitForDate(getTodayWIB(), draft);
    document.getElementById('set-daily-preview').textContent = formatRupiah(daily);
  }

  function renderAll() {
    const todayWIB = getTodayWIB();
    document.getElementById('header-wib-date').textContent = `${formatDateIndo(todayWIB, true)} • WIB`;

    const metrics = computeSavingMetrics();
    renderCategoryChips();
    renderHome(metrics);
    renderHistory();
    renderWishlist();
    renderCooking();
    renderAnalytics(metrics);
    renderSettings();
    applyTheme(state.settings.theme);
    refreshIcons();
  }

  // ========================================================================
  // Navigation & View Switching
  // ========================================================================

  function switchView(viewName) {
    activeView = viewName;
    document.querySelectorAll('.view').forEach((v) => {
      v.classList.toggle('active', v.id === `view-${viewName}`);
    });
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });
    if (viewName === 'analytics') {
      renderAnalytics(computeSavingMetrics());
      refreshIcons();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function switchSavingSubtab(tabName) {
    activeSavingTab = tabName;
    document.querySelectorAll('.segment-btn').forEach((btn) => {
      const isActive = btn.dataset.savingTab === tabName;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });
    document.getElementById('subtab-wishlist').classList.toggle('active', tabName === 'wishlist');
    document.getElementById('subtab-cooking').classList.toggle('active', tabName === 'cooking');
  }

  // ========================================================================
  // PIN Keypad Controller (Unlock, Setup, Change, Disable)
  // ========================================================================

  const pinController = {
    mode: null, // 'unlock' | 'setup-new' | 'setup-confirm' | 'change-old' | 'disable-verify'
    buffer: '',
    tempPin: '',
    isOpen: false
  };

  function openPinOverlay(mode) {
    pinController.mode = mode;
    pinController.buffer = '';
    pinController.tempPin = '';
    pinController.isOpen = true;

    const overlay = document.getElementById('pin-overlay');
    const title = document.getElementById('pin-title');
    const subtitle = document.getElementById('pin-subtitle');
    const cancelBtn = document.getElementById('pin-cancel-btn');
    const errorEl = document.getElementById('pin-error');

    errorEl.classList.add('hidden');
    errorEl.textContent = '';

    if (mode === 'unlock') {
      title.textContent = 'Masukkan PIN';
      subtitle.textContent = 'Masukkan 4 digit PIN untuk membuka SakuKost';
      cancelBtn.classList.add('hidden');
    } else if (mode === 'setup-new') {
      title.textContent = 'Buat PIN 4 Digit';
      subtitle.textContent = 'Pilih 4 angka yang mudah kamu ingat';
      cancelBtn.classList.remove('hidden');
    } else if (mode === 'change-old') {
      title.textContent = 'Verifikasi PIN Lama';
      subtitle.textContent = 'Masukkan PIN saat ini sebelum mengubah';
      cancelBtn.classList.remove('hidden');
    } else if (mode === 'disable-verify') {
      title.textContent = 'Matikan Kunci PIN';
      subtitle.textContent = 'Masukkan PIN saat ini untuk konfirmasi';
      cancelBtn.classList.remove('hidden');
    }

    updatePinDots();
    overlay.classList.remove('hidden');
    refreshIcons();
  }

  function closePinOverlay() {
    pinController.isOpen = false;
    pinController.buffer = '';
    pinController.tempPin = '';
    document.getElementById('pin-overlay').classList.add('hidden');
  }

  function updatePinDots() {
    const dots = document.querySelectorAll('#pin-dots .pin-dot');
    dots.forEach((dot, idx) => {
      dot.classList.toggle('filled', idx < pinController.buffer.length);
    });
  }

  function triggerPinError(msg) {
    const dotsWrap = document.getElementById('pin-dots');
    const errorEl = document.getElementById('pin-error');
    errorEl.textContent = msg;
    errorEl.classList.remove('hidden');
    dotsWrap.classList.remove('shake');
    void dotsWrap.offsetWidth;
    dotsWrap.classList.add('shake');
    pinController.buffer = '';
    updatePinDots();
  }

  async function handlePinDigit(digit) {
    if (!pinController.isOpen || pinController.buffer.length >= 4) return;
    pinController.buffer += digit;
    updatePinDots();

    if (pinController.buffer.length < 4) return;

    const entered = pinController.buffer;

    if (pinController.mode === 'unlock') {
      const hashed = await hashPin(entered);
      if (hashed === state.settings.pinHash) {
        closePinOverlay();
      } else {
        triggerPinError('PIN salah. Coba lagi.');
      }
      return;
    }

    if (pinController.mode === 'change-old') {
      const hashed = await hashPin(entered);
      if (hashed === state.settings.pinHash) {
        pinController.mode = 'setup-new';
        pinController.buffer = '';
        document.getElementById('pin-title').textContent = 'Buat PIN Baru';
        document.getElementById('pin-subtitle').textContent = 'Masukkan 4 digit PIN baru';
        document.getElementById('pin-error').classList.add('hidden');
        updatePinDots();
      } else {
        triggerPinError('PIN lama tidak cocok.');
      }
      return;
    }

    if (pinController.mode === 'disable-verify') {
      const hashed = await hashPin(entered);
      if (hashed === state.settings.pinHash) {
        state.settings.pinEnabled = false;
        state.settings.pinHash = '';
        saveState();
        closePinOverlay();
        renderSettings();
        showToast('Kunci PIN dinonaktifkan.', 'success');
      } else {
        triggerPinError('PIN tidak cocok.');
      }
      return;
    }

    if (pinController.mode === 'setup-new') {
      pinController.tempPin = entered;
      pinController.mode = 'setup-confirm';
      pinController.buffer = '';
      document.getElementById('pin-title').textContent = 'Konfirmasi PIN';
      document.getElementById('pin-subtitle').textContent = 'Masukkan ulang 4 digit PIN baru';
      document.getElementById('pin-error').classList.add('hidden');
      updatePinDots();
      return;
    }

    if (pinController.mode === 'setup-confirm') {
      if (entered !== pinController.tempPin) {
        pinController.mode = 'setup-new';
        pinController.tempPin = '';
        triggerPinError('Konfirmasi PIN tidak cocok. Ulangi dari awal.');
        document.getElementById('pin-title').textContent = 'Buat PIN 4 Digit';
        document.getElementById('pin-subtitle').textContent = 'Masukkan 4 digit PIN baru';
        return;
      }
      state.settings.pinHash = await hashPin(entered);
      state.settings.pinEnabled = true;
      saveState();
      closePinOverlay();
      renderSettings();
      showToast('Kunci PIN 4 digit aktif!', 'success');
    }
  }

  // ========================================================================
  // Backup & Restore (Export JSON, Export CSV, Import JSON)
  // ========================================================================

  function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportJSON() {
    const today = getTodayWIB();
    const payload = JSON.stringify(state, null, 2);
    downloadFile(payload, `sakukost-backup-${today}.json`, 'application/json');
    showToast('Backup JSON berhasil diunduh.', 'success');
  }

  function escapeCSVCell(val) {
    const str = String(val == null ? '' : val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function exportCSV() {
    const today = getTodayWIB();
    const headers = ['ID', 'Tanggal_WIB', 'Waktu_WIB', 'Kategori', 'Item', 'Nominal_Rp', 'Bocor_Halus'];
    const sorted = [...state.transactions].sort((a, b) => b.timestamp - a.timestamp);

    const rows = sorted.map((tx) => {
      const cat = CATEGORY_MAP[tx.category]?.label || tx.category;
      const isBocor = tx.amount < state.settings.bocorHalusLimit ? 'Ya' : 'Tidak';
      return [
        tx.id,
        tx.dateWIB,
        getWIBTimeString(tx.timestamp),
        cat,
        tx.name,
        tx.amount,
        isBocor
      ]
        .map(escapeCSVCell)
        .join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    downloadFile(csvContent, `sakukost-transaksi-${today}.csv`, 'text/csv;charset=utf-8;');
    showToast('File CSV transaksi berhasil diunduh.', 'success');
  }

  function handleImportJSON(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(String(e.target.result || ''));
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.transactions)) {
          throw new Error('Format file backup SakuKost tidak valid.');
        }
        state = sanitizeState(parsed);
        saveState();
        renderAll();
        showToast(`Restore berhasil! ${state.transactions.length} transaksi dipulihkan.`, 'success');
      } catch (err) {
        console.error(err);
        showToast('Gagal import JSON: pastikan file backup valid.', 'error');
      }
    };
    reader.readAsText(file);
  }

  // ========================================================================
  // Event Handlers Setup
  // ========================================================================

  function initEvents() {
    // Bottom navigation
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    // Quick links from Beranda
    document.getElementById('btn-see-all-history').addEventListener('click', () => switchView('history'));
    document.getElementById('btn-home-manage-goals').addEventListener('click', () => switchView('analytics'));

    // Saving sub-tabs
    document.querySelectorAll('.segment-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchSavingSubtab(btn.dataset.savingTab));
    });

    // Theme toggle (header + settings)
    const toggleTheme = () => {
      state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
      saveState();
      applyTheme(state.settings.theme);
      renderAnalytics(computeSavingMetrics());
    };
    document.getElementById('btn-theme-toggle').addEventListener('click', toggleTheme);
    document.getElementById('setting-dark-toggle').addEventListener('change', (e) => {
      state.settings.theme = e.target.checked ? 'dark' : 'light';
      saveState();
      applyTheme(state.settings.theme);
      renderAnalytics(computeSavingMetrics());
    });

    // Quick-Log input live preview & submit
    const quickInput = document.getElementById('quick-input');
    const quickPreview = document.getElementById('quick-preview');

    quickInput.addEventListener('input', () => {
      const parsed = parseQuickLog(quickInput.value);
      if (!parsed) {
        quickPreview.classList.add('hidden');
        return;
      }
      document.getElementById('preview-name').textContent = parsed.name;
      document.getElementById('preview-amount').textContent = formatRupiah(parsed.amount);
      quickPreview.classList.remove('hidden');

      if (!userLockedCategory && parsed.suggestedCategory) {
        selectedQuickCategory = parsed.suggestedCategory;
        renderCategoryChips();
        refreshIcons();
      }
    });

    document.getElementById('quick-category-chips').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cat-id]');
      if (!btn) return;
      selectedQuickCategory = btn.dataset.catId;
      userLockedCategory = true;
      renderCategoryChips();
      refreshIcons();
    });

    document.getElementById('quick-log-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const parsed = parseQuickLog(quickInput.value);
      if (!parsed) {
        showToast('Tulis nama & nominal, contoh: "nasi goreng 15k"', 'warning');
        return;
      }

      const newTx = {
        id: generateId('tx'),
        name: parsed.name,
        amount: parsed.amount,
        category: selectedQuickCategory,
        dateWIB: getTodayWIB(),
        timestamp: Date.now()
      };

      state.transactions.push(newTx);
      saveState();

      quickInput.value = '';
      quickPreview.classList.add('hidden');
      userLockedCategory = false;

      renderAll();
      showToast(`Tercatat: ${newTx.name} (${formatRupiah(newTx.amount)})`, 'success');
    });

    // Edit & Delete Transactions (delegated on Beranda & Riwayat)
    document.body.addEventListener('click', (e) => {
      const editBtn = e.target.closest('[data-edit-tx]');
      if (editBtn) {
        const tx = state.transactions.find((t) => t.id === editBtn.dataset.editTx);
        if (!tx) return;
        document.getElementById('edit-tx-id').value = tx.id;
        document.getElementById('edit-tx-name').value = tx.name;
        document.getElementById('edit-tx-amount').value = tx.amount;
        document.getElementById('edit-tx-date').value = tx.dateWIB;
        const select = document.getElementById('edit-tx-category');
        select.innerHTML = CATEGORIES.map(
          (c) => `<option value="${c.id}">${escapeHTML(c.label)}</option>`
        ).join('');
        select.value = tx.category;
        openModal('modal-edit-tx');
        return;
      }

      const delBtn = e.target.closest('[data-delete-tx]');
      if (delBtn) {
        const txId = delBtn.dataset.deleteTx;
        const tx = state.transactions.find((t) => t.id === txId);
        if (!tx) return;
        if (!window.confirm(`Hapus transaksi "${tx.name}" (${formatRupiah(tx.amount)})?`)) return;
        state.transactions = state.transactions.filter((t) => t.id !== txId);
        saveState();
        renderAll();
        showToast('Transaksi dihapus.', 'success');
      }
    });

    document.getElementById('edit-tx-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('edit-tx-id').value;
      const tx = state.transactions.find((t) => t.id === id);
      if (!tx) return;

      const name = document.getElementById('edit-tx-name').value.trim();
      const amount = Math.round(Number(document.getElementById('edit-tx-amount').value));
      const dateWIB = document.getElementById('edit-tx-date').value;
      const category = document.getElementById('edit-tx-category').value;

      if (!name || amount < 100 || !dateWIB) {
        showToast('Lengkapi data transaksi dengan benar.', 'warning');
        return;
      }

      tx.name = name;
      tx.amount = amount;
      tx.dateWIB = dateWIB;
      tx.category = CATEGORY_MAP[category] ? category : tx.category;

      saveState();
      closeModal('modal-edit-tx');
      renderAll();
      showToast('Perubahan transaksi disimpan.', 'success');
    });

    // History filters
    document.getElementById('history-search').addEventListener('input', () => {
      renderHistory();
      refreshIcons();
    });
    document.getElementById('history-month').addEventListener('change', () => {
      renderHistory();
      refreshIcons();
    });
    document.getElementById('history-category-filters').addEventListener('click', (e) => {
      const chip = e.target.closest('[data-filter-cat]');
      if (!chip) return;
      historyFilterCategory = chip.dataset.filterCat;
      renderHistory();
      refreshIcons();
    });

    // Wishlist 7 Hari
    const wishPriceInput = document.getElementById('wish-price');
    wishPriceInput.addEventListener('input', () => {
      const val = Number(wishPriceInput.value);
      const preview = document.getElementById('wish-meal-preview');
      if (!val || val < 1000) {
        preview.classList.add('hidden');
        return;
      }
      const portions = (val / state.settings.mealPriceRef).toFixed(1).replace(/\.0$/, '');
      document.getElementById('wish-meal-preview-text').textContent =
        `Harga ini setara dengan ${portions} porsi makan (patokan ${formatRupiah(state.settings.mealPriceRef)}/porsi).`;
      preview.classList.remove('hidden');
    });

    document.getElementById('wishlist-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('wish-name').value.trim();
      const price = Math.round(Number(wishPriceInput.value));
      if (!name || price < 1000) {
        showToast('Isi nama barang & harga minimal Rp1.000.', 'warning');
        return;
      }

      state.wishlist.push({
        id: generateId('wish'),
        name,
        price,
        createdAt: Date.now(),
        status: 'waiting',
        resolvedAt: null
      });
      saveState();

      document.getElementById('wish-name').value = '';
      wishPriceInput.value = '';
      document.getElementById('wish-meal-preview').classList.add('hidden');
      renderAll();
      showToast(`"${name}" masuk masa tunggu 7 hari!`, 'success');
    });

    document.getElementById('wishlist-active-list').addEventListener('click', (e) => {
      const cancelBtn = e.target.closest('[data-wish-cancel]');
      if (cancelBtn) {
        const w = state.wishlist.find((x) => x.id === cancelBtn.dataset.wishCancel);
        if (!w) return;
        w.status = 'cancelled';
        w.resolvedAt = Date.now();
        saveState();
        renderAll();
        showToast(`Selamat! ${formatRupiah(w.price)} berhasil diselamatkan!`, 'success');
        return;
      }

      const buyBtn = e.target.closest('[data-wish-buy]');
      if (buyBtn) {
        const w = state.wishlist.find((x) => x.id === buyBtn.dataset.wishBuy);
        if (!w) return;
        const cd = formatCountdownText(w.createdAt);
        if (!cd.ready) {
          const ok = window.confirm(
            `Barang "${w.name}" belum selesai masa tunggu 7 hari (${cd.text}). Yakin tetap jadi beli sekarang?`
          );
          if (!ok) return;
        }
        w.status = 'bought';
        w.resolvedAt = Date.now();

        if (window.confirm(`Sekalian catat pembelian "${w.name}" (${formatRupiah(w.price)}) ke pengeluaran hari ini?`)) {
          state.transactions.push({
            id: generateId('tx'),
            name: w.name,
            amount: w.price,
            category: 'hiburan',
            dateWIB: getTodayWIB(),
            timestamp: Date.now()
          });
        }
        saveState();
        renderAll();
        showToast(`Status "${w.name}" diperbarui menjadi dibeli.`, 'warning');
        return;
      }

      const delBtn = e.target.closest('[data-wish-delete]');
      if (delBtn) {
        state.wishlist = state.wishlist.filter((x) => x.id !== delBtn.dataset.wishDelete);
        saveState();
        renderAll();
        showToast('Item wishlist dihapus.', 'success');
      }
    });

    // Masak Sendiri vs Beli Jadi
    const updateCookPreview = () => {
      const cost = Number(document.getElementById('cook-cost').value);
      const portions = Number(document.getElementById('cook-portions').value);
      const banner = document.getElementById('cook-preview-banner');
      if (!cost || !portions || portions < 1) {
        banner.classList.add('hidden');
        return;
      }
      const perPortion = Math.round(cost / portions);
      const buyOut = portions * state.settings.mealPriceRef;
      const saved = buyOut - cost;
      const label = saved >= 0 ? `hemat ${formatRupiah(saved)}` : `lebih mahal ${formatRupiah(Math.abs(saved))}`;
      document.getElementById('cook-preview-text').textContent =
        `Biaya ${formatRupiah(perPortion)}/porsi — ${label} dibanding beli jadi (${formatRupiah(buyOut)}).`;
      banner.classList.remove('hidden');
    };

    document.getElementById('cook-cost').addEventListener('input', updateCookPreview);
    document.getElementById('cook-portions').addEventListener('input', updateCookPreview);

    document.getElementById('cooking-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const items = document.getElementById('cook-items').value.trim();
      const totalCost = Math.round(Number(document.getElementById('cook-cost').value));
      const portions = Math.max(1, Math.round(Number(document.getElementById('cook-portions').value)));
      const dateWIB = document.getElementById('cook-date').value || getTodayWIB();
      const linkTx = document.getElementById('cook-link-tx').checked;

      if (!items || totalCost < 500) {
        showToast('Isi daftar bahan & total belanja dengan benar.', 'warning');
        return;
      }

      let linkedTxId = null;
      if (linkTx) {
        linkedTxId = generateId('tx');
        state.transactions.push({
          id: linkedTxId,
          name: `Bahan Masak: ${items}`,
          amount: totalCost,
          category: 'makan',
          dateWIB,
          timestamp: Date.now()
        });
      }

      state.cookingLogs.push({
        id: generateId('cook'),
        items,
        totalCost,
        portions,
        dateWIB,
        linkedTxId,
        createdAt: Date.now()
      });

      saveState();
      document.getElementById('cook-items').value = '';
      document.getElementById('cook-cost').value = '';
      document.getElementById('cook-portions').value = '4';
      document.getElementById('cook-preview-banner').classList.add('hidden');

      renderAll();
      const saved = portions * state.settings.mealPriceRef - totalCost;
      showToast(
        saved >= 0 ? `Catatan masak disimpan! Kamu hemat ${formatRupiah(saved)}.` : 'Catatan masak disimpan.',
        'success'
      );
    });

    document.getElementById('cooking-history-list').addEventListener('click', (e) => {
      const delBtn = e.target.closest('[data-cook-delete]');
      if (!delBtn) return;
      const cookId = delBtn.dataset.cookDelete;
      state.cookingLogs = state.cookingLogs.filter((c) => c.id !== cookId);
      saveState();
      renderAll();
      showToast('Catatan masak dihapus.', 'success');
    });

    // Target Impian Management
    const openNewGoalModal = () => {
      document.getElementById('modal-goal-title').textContent = 'Tambah Target Impian';
      document.getElementById('goal-id').value = '';
      document.getElementById('goal-name').value = '';
      document.getElementById('goal-target-amount').value = '';
      document.getElementById('goal-manual-saved').value = '0';
      document.getElementById('goal-make-primary').checked = true;
      openModal('modal-goal');
    };

    document.getElementById('btn-add-goal').addEventListener('click', openNewGoalModal);
    document.body.addEventListener('click', (e) => {
      if (e.target.closest('#btn-inline-add-goal')) {
        openNewGoalModal();
      }
    });

    document.getElementById('analytics-goals-list').addEventListener('click', (e) => {
      const depositBtn = e.target.closest('[data-goal-deposit]');
      if (depositBtn) {
        const g = state.goals.find((x) => x.id === depositBtn.dataset.goalDeposit);
        if (!g) return;
        document.getElementById('deposit-goal-id').value = g.id;
        document.getElementById('deposit-goal-label').textContent = `Target: ${g.name}`;
        document.getElementById('deposit-amount').value = '';
        openModal('modal-goal-deposit');
        return;
      }

      const primaryBtn = e.target.closest('[data-goal-primary]');
      if (primaryBtn) {
        const gId = primaryBtn.dataset.goalPrimary;
        state.goals.forEach((x) => {
          x.isPrimary = x.id === gId;
        });
        saveState();
        renderAll();
        showToast('Target prioritas diperbarui.', 'success');
        return;
      }

      const editBtn = e.target.closest('[data-goal-edit]');
      if (editBtn) {
        const g = state.goals.find((x) => x.id === editBtn.dataset.goalEdit);
        if (!g) return;
        document.getElementById('modal-goal-title').textContent = 'Edit Target Impian';
        document.getElementById('goal-id').value = g.id;
        document.getElementById('goal-name').value = g.name;
        document.getElementById('goal-target-amount').value = g.targetAmount;
        document.getElementById('goal-manual-saved').value = g.manualSaved;
        document.getElementById('goal-make-primary').checked = g.isPrimary;
        openModal('modal-goal');
        return;
      }

      const delBtn = e.target.closest('[data-goal-delete]');
      if (delBtn) {
        const gId = delBtn.dataset.goalDelete;
        const g = state.goals.find((x) => x.id === gId);
        if (!g || !window.confirm(`Hapus target "${g.name}"?`)) return;
        state.goals = state.goals.filter((x) => x.id !== gId);
        saveState();
        renderAll();
        showToast('Target impian dihapus.', 'success');
      }
    });

    document.getElementById('goal-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('goal-id').value;
      const name = document.getElementById('goal-name').value.trim();
      const targetAmount = Math.round(Number(document.getElementById('goal-target-amount').value));
      const manualSaved = Math.max(0, Math.round(Number(document.getElementById('goal-manual-saved').value) || 0));
      const makePrimary = document.getElementById('goal-make-primary').checked;

      if (!name || targetAmount < 10000) {
        showToast('Isi nama target & minimal Rp10.000.', 'warning');
        return;
      }

      if (makePrimary) {
        state.goals.forEach((g) => {
          g.isPrimary = false;
        });
      }

      if (id) {
        const existing = state.goals.find((g) => g.id === id);
        if (existing) {
          existing.name = name;
          existing.targetAmount = targetAmount;
          existing.manualSaved = manualSaved;
          existing.isPrimary = makePrimary;
        }
      } else {
        state.goals.push({
          id: generateId('goal'),
          name,
          targetAmount,
          manualSaved,
          isPrimary: makePrimary || state.goals.length === 0,
          completed: false,
          createdAt: Date.now()
        });
      }

      saveState();
      closeModal('modal-goal');
      renderAll();
      showToast('Target Impian disimpan.', 'success');
    });

    document.getElementById('goal-deposit-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('deposit-goal-id').value;
      const amount = Math.round(Number(document.getElementById('deposit-amount').value));
      const goal = state.goals.find((g) => g.id === id);
      if (!goal || amount < 1000) {
        showToast('Masukkan nominal minimal Rp1.000.', 'warning');
        return;
      }
      goal.manualSaved += amount;
      saveState();
      closeModal('modal-goal-deposit');
      renderAll();
      showToast(`+${formatRupiah(amount)} ditambahkan ke "${goal.name}".`, 'success');
    });

    // Settings Form
    ['set-monthly-budget', 'set-saving-alloc', 'set-invest-alloc', 'set-fixed-bills'].forEach((id) => {
      document.getElementById(id).addEventListener('input', updateSettingsDailyPreview);
    });

    document.getElementById('settings-budget-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const monthlyBudget = Math.max(100000, Math.round(Number(document.getElementById('set-monthly-budget').value)));
      const savingAllocation = Math.max(0, Math.round(Number(document.getElementById('set-saving-alloc').value)));
      const investAllocation = Math.max(0, Math.round(Number(document.getElementById('set-invest-alloc').value)));
      const fixedBills = Math.max(0, Math.round(Number(document.getElementById('set-fixed-bills').value)));
      const mealPriceRef = Math.max(5000, Math.round(Number(document.getElementById('set-meal-ref').value)));
      const bocorHalusLimit = Math.max(5000, Math.round(Number(document.getElementById('set-bocor-limit').value)));

      if (savingAllocation + investAllocation + fixedBills >= monthlyBudget) {
        showToast('Total alokasi & pos tetap melebihi anggaran bulanan.', 'error');
        return;
      }

      state.settings.monthlyBudget = monthlyBudget;
      state.settings.savingAllocation = savingAllocation;
      state.settings.investAllocation = investAllocation;
      state.settings.fixedBills = fixedBills;
      state.settings.mealPriceRef = mealPriceRef;
      state.settings.bocorHalusLimit = bocorHalusLimit;

      saveState();
      renderAll();
      showToast('Pengaturan anggaran disimpan.', 'success');
    });

    // PIN Events
    document.getElementById('btn-pin-setup').addEventListener('click', () => {
      openPinOverlay(state.settings.pinEnabled ? 'change-old' : 'setup-new');
    });
    document.getElementById('btn-pin-disable').addEventListener('click', () => {
      if (state.settings.pinEnabled) openPinOverlay('disable-verify');
    });
    document.getElementById('btn-lock-app').addEventListener('click', () => {
      if (state.settings.pinEnabled) openPinOverlay('unlock');
    });
    document.getElementById('pin-cancel-btn').addEventListener('click', closePinOverlay);
    document.getElementById('pin-backspace-btn').addEventListener('click', () => {
      if (pinController.buffer.length > 0) {
        pinController.buffer = pinController.buffer.slice(0, -1);
        updatePinDots();
      }
    });
    document.querySelectorAll('[data-pin-digit]').forEach((btn) => {
      btn.addEventListener('click', () => handlePinDigit(btn.dataset.pinDigit));
    });
    document.addEventListener('keydown', (e) => {
      if (!pinController.isOpen) return;
      if (/^[0-9]$/.test(e.key)) handlePinDigit(e.key);
      if (e.key === 'Backspace') {
        pinController.buffer = pinController.buffer.slice(0, -1);
        updatePinDots();
      }
    });

    // Backup & Restore Events
    document.getElementById('btn-export-json').addEventListener('click', exportJSON);
    document.getElementById('btn-export-csv').addEventListener('click', exportCSV);
    document.getElementById('btn-import-json').addEventListener('click', () => {
      document.getElementById('import-file-input').click();
    });
    document.getElementById('import-file-input').addEventListener('change', (e) => {
      const file = e.target.files[0];
      handleImportJSON(file);
      e.target.value = '';
    });
    document.getElementById('btn-reset-data').addEventListener('click', () => {
      if (!window.confirm('Yakin hapus SEMUA data SakuKost? Tindakan ini tidak bisa dibatalkan.')) return;
      if (!window.confirm('Konfirmasi terakhir: sebaiknya Export JSON dulu sebelum reset. Lanjut reset?')) return;
      localStorage.removeItem(STORAGE_KEY);
      state = createDefaultState();
      saveState();
      renderAll();
      showToast('Semua data berhasil direset.', 'success');
    });

    // Modal close triggers
    document.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', () => closeModal(el.dataset.closeModal));
    });

    // PWA Install Prompt
    const installBtn = document.getElementById('btn-install-pwa');
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      installBtn.classList.remove('hidden');
    });

    installBtn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        showToast('SakuKost dipasang ke layar utama!', 'success');
      }
      deferredInstallPrompt = null;
      installBtn.classList.add('hidden');
    });

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      installBtn.classList.add('hidden');
    });
  }

  // ========================================================================
  // Service Worker Registration (Relative path for GitHub Pages subfolder)
  // ========================================================================

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker
          .register('./sw.js', { scope: './' })
          .catch((err) => console.warn('Service Worker gagal didaftarkan:', err));
      });
    }
  }

  // ========================================================================
  // Bootstrap Application
  // ========================================================================

  function init() {
    initEvents();
    renderAll();
    registerServiceWorker();

    if (state.settings.pinEnabled && state.settings.pinHash) {
      openPinOverlay('unlock');
    }

    // Refresh wishlist countdown & WIB date every 60 seconds
    setInterval(() => {
      if (activeView === 'saving' && activeSavingTab === 'wishlist') {
        renderWishlist();
        refreshIcons();
      }
      const today = getTodayWIB();
      document.getElementById('header-wib-date').textContent = `${formatDateIndo(today, true)} • WIB`;
    }, 60000);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
