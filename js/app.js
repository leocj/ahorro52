const CURRENCY_LABELS = { CLP: 'CLP', USD: 'USD', VES: 'VES' };

const PROGRESSIONS = {
  classic: { name: 'Gauss clásico', weeks: Array.from({ length: 52 }, (_, i) => i + 1), total: 1378 },
  shortCycles: { name: 'Duplicación por ciclos cortos', weeks: createShortCycles(), total: 1545 },
  quarterly: { name: 'Gauss trimestral', weeks: createQuarterly(), total: 364 }
};

const MATH_WARNING = 'Cuidado: Duplicar cada semana en progresión geométrica pura (1, 2, 4, 8...) resulta en un total de 2^53 - 1 ≈ 9×10^15, imposible de alcanzar en 52 semanas. Las alternativas del app usan progresiones manejables con montos base editables.';

let state = {
  progression: 'classic',
  baseAmount: 1,
  currency: 'CLP',
  startDate: null,
  completedWeeks: new Set(),
  theme: 'dark',
  dataVersion: 'v1'
};

function weeksForProgression(progression, baseAmount) {
  return PROGRESSIONS[progression].weeks.map(w => w * baseAmount);
}

const initialWeeks = weeksForProgression('classic', 1);
let weeksData = initialWeeks.map((amount, i) => ({
  week: i + 1,
  contributed: false,
  amount
}));

let pairsData = computePairs(weeksData);

function createShortCycles() {
  const weeks = [];
  let weekNum = 1;
  const cycleLength = 128;
  const weeksPerCycle = 8;
  let cycleCount = 0;
  while (weeks.length < 52) {
    const cycleWeeks = Math.min(cycleLength, 52 - weeks.length);
    for (let i = 0; i < cycleWeeks; i++) {
      if (weeks.length >= 52) break;
      weeks.push(weekNum + i);
    }
    weekNum += cycleWeeks;
    cycleCount++;
    if (cycleCount >= weeksPerCycle) {
      weekNum = 1;
      cycleCount = 0;
    }
  }
  return weeks;
}

function createQuarterly() {
  const weeks = [];
  for (let cycle = 0; cycle < 4; cycle++) {
    for (let i = 1; i <= 13; i++) {
      weeks.push(i + cycle * 13);
    }
  }
  return weeks;
}

function computePairs(data) {
  const pairs = [];
  for (let i = 0; i < data.length / 2; i++) {
    pairs.push({
      low: { week: i + 1, amount: data[i].amount },
      high: { week: data.length - i, amount: data[data.length - 1 - i].amount },
      sum: data[i].amount + data[data.length - 1 - i].amount,
      contributedLow: false,
      contributedHigh: false
    });
  }
  return pairs;
}

function renderMathWarning() {
  const setup = document.getElementById('setup');
  if (!setup) return;

  let warning = document.getElementById('math-warning');
  if (!warning) {
    warning = document.createElement('div');
    warning.id = 'math-warning';
    warning.className = 'math-warning';
    warning.innerHTML = `
      <div style="background: rgba(245, 196, 12, 0.15); border: 1px solid #f59e0b; border-radius: 8px; padding: 12px; margin-bottom: 16px;">
        <strong>⚠️ Aviso matemático:</strong> ${MATH_WARNING}
        <button id="close-warning" style="margin-left: 12px; background: transparent; border: none; color: #f59e0b; font-size: 0.875rem; cursor: pointer;">×</button>
      </div>
    `;
    setup.insertBefore(warning, setup.firstChild);
    const closeBtn = document.getElementById('close-warning');
    if (closeBtn) closeBtn.addEventListener('click', () => warning.remove());
  }
}

function renderWeeks() {
  const container = document.getElementById('weeks-list');
  if (!container) return;

  container.innerHTML = '';
  weeksData.forEach((w, i) => {
    const el = document.createElement('div');
    el.className = `week-item ${w.contributed ? 'completed' : ''}`;
    el.innerHTML = `
      <label class="week-label">
        <span class="week-number">${w.week}</span>
        <input type="checkbox" class="week-checkbox" ${w.contributed ? 'checked' : ''} data-index="${i}" />
        <span class="week-amount">$${w.amount.toLocaleString()}</span>
      </label>
    `;
    container.appendChild(el);
  });
  attachWeekCheckboxes();
}

function attachWeekCheckboxes() {
  const checkboxes = document.querySelectorAll('.week-checkbox');
  checkboxes.forEach(cb => {
    cb.addEventListener('change', (e) => {
      const idx = parseInt(e.target.dataset.index, 10);
      if (Number.isNaN(idx) || !weeksData[idx]) return;
      weeksData[idx].contributed = e.target.checked;
      saveToLocalStorage();
      updateProgress();
      renderWeeks();
      renderPairs();
    });
  });
}

function renderPairs() {
  const container = document.getElementById('pairs-grid');
  if (!container) return;

  container.innerHTML = '';

  if (!pairsData || pairsData.length === 0) {
    container.innerHTML = '<div style="padding: 20px; color: var(--color-text-secondary);">No hay datos de pares disponibles</div>';
    return;
  }

  pairsData.forEach((p, i) => {
    const lowWeek = p.low && p.low.week ? p.low.week : i + 1;
    const highWeek = p.high && p.high.week ? p.high.week : (pairsData.length - i);
    const lowContributed = p.low && weeksData[p.low.week - 1] ? weeksData[p.low.week - 1].contributed : false;
    const highContributed = p.high && weeksData[p.high.week - 1] ? weeksData[p.high.week - 1].contributed : false;
    const contributed = lowContributed && highContributed;
    const pairSum = p.sum !== undefined && p.sum !== null ? p.sum : (lowWeek + highWeek);

    const el = document.createElement('div');
    el.className = `pair-badge ${contributed ? 'completed' : ''}`;
    el.innerHTML = `
      <span> ${lowWeek}+${highWeek} </span>
      <span>$${Number(pairSum).toLocaleString()}</span>
    `;
    container.appendChild(el);
  });
}

function updateProgress() {
  const completed = weeksData.filter(w => w.contributed).length;
  const totalAmount = weeksData.filter(w => w.contributed).reduce((sum, w) => sum + w.amount, 0);
  const percent = (completed / 52) * 100;

  const weeksEl = document.getElementById('weeks-completed');
  if (weeksEl) weeksEl.textContent = completed;

  const fillEl = document.querySelector('.progress-fill');
  if (fillEl) fillEl.style.width = `${percent}%`;

  const textEl = document.querySelector('.progress-text');
  if (textEl) textEl.textContent = `${Math.round(percent)}%`;

  const totalEl = document.getElementById('total-amount');
  if (totalEl) totalEl.textContent = totalAmount.toLocaleString();

  const currencyEl = document.getElementById('currency-label');
  if (currencyEl) {
    currencyEl.textContent = CURRENCY_LABELS[state.currency] || 'CLP';
  }
}

function loadFromLocalStorage() {
  const stored = localStorage.getItem('ahorro-gauss-52-v1');
  if (!stored) return;

  try {
    const parsed = JSON.parse(stored);
    state = { ...state, ...(parsed.state || {}) };
    weeksData = parsed.weeksData || weeksData;
    pairsData = parsed.pairsData || pairsData;
  } catch (err) {
    console.warn('No se pudo leer localStorage, usando estado por defecto:', err);
  }

  document.body.setAttribute('data-theme', state.theme);
  const themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) themeBtn.textContent = state.theme === 'dark' ? '☀️' : '🌙';
}

function saveToLocalStorage() {
  const data = {
    state,
    weeksData: weeksData.map(w => ({ ...w })),
    pairsData: pairsData.map(p => ({ ...p }))
  };
  localStorage.setItem('ahorro-gauss-52-v1', JSON.stringify(data));
}

function exportICS() {
  const now = new Date();
  const start = new Date(state.startDate || now.getFullYear(), now.getMonth(), now.getDate());
  const lines = [];
  weeksData.forEach((w, i) => {
    if (w.contributed) {
      const weekDate = new Date(start);
      weekDate.setDate(start.getDate() + i);
      const dt = weekDate.toISOString();
      lines.push(`BEGIN:VEVENT\nDTSTART:${dt.substring(0, 8)}T090000\nDTEND:${dt.substring(0, 8)}T210000\nSUMMARY:Ahorro Gauss 52 - Semana ${w.week}\nDESCRIPTION:Semana ${w.week} - $${w.amount.toLocaleString()}${CURRENCY_LABELS[state.currency]}\nEND:VEVENT`);
    }
  });
  lines.unshift('BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//AhorroGauss52//ES\n');
  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\n')], { type: 'text/calendar;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `ahorro-gauss-52-semanas.ics`;
  link.click();
}

function resetChallenge() {
  if (!confirm('¿Reiniciar el reto? Se borrarán todos los datos y volverás a la configuración.')) return;
  localStorage.removeItem('ahorro-gauss-52-v1');
  location.reload();
}

function toggleTheme() {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  document.body.setAttribute('data-theme', state.theme);
  const themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) themeBtn.textContent = state.theme === 'dark' ? '☀️' : '🌙';
  saveToLocalStorage();
}

function initSetupListeners() {
  renderMathWarning();

  const startBtn = document.getElementById('start-challenge');
  if (!startBtn) {
    console.error('❌ No se encontró el botón start-challenge');
    return;
  }

  startBtn.addEventListener('click', () => {
    try {
      const currencyEl = document.getElementById('currency');
      const baseAmountEl = document.getElementById('base-amount');
      const startDateEl = document.getElementById('start-date');

      if (!currencyEl || !baseAmountEl) {
        console.error('❌ Elementos de formulario no encontrados');
        return;
      }

      const currency = currencyEl.value;
      const baseAmount = parseInt(baseAmountEl.value, 10) || 1;
      const startDate = startDateEl ? startDateEl.value : '';

      state = {
        progression: 'classic',
        baseAmount,
        currency,
        startDate: startDate || null,
        completedWeeks: new Set(),
        theme: state.theme || 'dark',
        dataVersion: 'v1'
      };

      weeksData = weeksForProgression('classic', baseAmount).map((amount, i) => ({
        week: i + 1,
        contributed: false,
        amount
      }));

      pairsData = computePairs(weeksData);
      saveToLocalStorage();

      const setupScreen = document.getElementById('setup');
      const challengeScreen = document.getElementById('challenge');

      if (setupScreen) setupScreen.classList.add('hidden');
      if (challengeScreen) challengeScreen.classList.remove('hidden');

      renderWeeks();
      updateProgress();
      renderPairs();

      setTimeout(initChallengeListeners, 10);
    } catch (error) {
      console.error('❌ Error al iniciar el reto:', error);
    }
  });
}

function initChallengeListeners() {
  const tabs = document.querySelectorAll('.tab');
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      tab.classList.add('active');
      const target = document.getElementById(`tab-${tab.dataset.tab}`);
      if (target) target.classList.add('active');
    });
  });

  const exportBtn = document.getElementById('export-csv');
  if (exportBtn) exportBtn.addEventListener('click', exportCSV);

  const icsBtn = document.getElementById('export-ics');
  if (icsBtn) icsBtn.addEventListener('click', exportICS);

  const resetBtn = document.getElementById('reset-btn');
  if (resetBtn) resetBtn.addEventListener('click', resetChallenge);

  const themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) themeBtn.addEventListener('click', toggleTheme);
}

function exportCSV() {
  const rows = weeksData.map(w => ({
    semana: w.week,
    monto: w.amount,
    contribuido: w.contributed ? 'Sí' : 'No'
  }));

  const csv = [
    ['Semana', 'Monto', 'Contribuido'],
    ...rows.map(row => [row.semana, row.monto, row.contribuido])
  ].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `ahorro-gauss-52-${Date.now()}.csv`;
  link.click();
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  loadFromLocalStorage();
  initSetupListeners();
});
