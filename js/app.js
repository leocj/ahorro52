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

const pairsData = computePairs(weeksData);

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
      low: { week: i + 1, amount: data[i] },
      high: { week: data.length - i, amount: data[data.length - 1 - i] },
      sum: data[i] + data[data.length - 1 - i],
      contributedLow: false,
      contributedHigh: false
    });
  }
  return pairs;
}

function renderMathWarning() {
  const setup = document.getElementById('setup');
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
    document.getElementById('close-warning').addEventListener('click', () => warning.remove());
  }
}

function renderWeeks() {
  const container = document.getElementById('weeks-list');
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
      const idx = parseInt(e.target.dataset.index);
      weeksData[idx].contributed = e.target.checked;
      updateProgress();
      renderWeeks();
      renderPairs();
    });
  });
}

function renderPairs() {
  const container = document.getElementById('pairs-grid');
  container.innerHTML = '';
  pairsData.forEach((p, i) => {
    const contributed = weeksData[p.low.week - 1].contributed && weeksData[p.high.week - 1].contributed;
    const el = document.createElement('div');
    el.className = `pair-badge ${contributed ? 'completed' : ''}`;
    el.innerHTML = `
      <span> ${p.low.week}+${p.high.week} </span>
      <span>$${p.sum.toLocaleString()}</span>
    `;
    container.appendChild(el);
  });
}

function updateProgress() {
  const completed = weeksData.filter(w => w.contributed).length;
  const totalAmount = weeksData.filter(w => w.contributed).reduce((sum, w) => sum + w.amount, 0);
  const percent = (completed / 52) * 100;

  document.getElementById('weeks-completed').textContent = completed;
  document.querySelector('.progress-fill').style.width = `${percent}%`;
  document.querySelector('.progress-text').textContent = `${Math.round(percent)}%`;
}

function loadFromLocalStorage() {
  const stored = localStorage.getItem('ahorro-gauss-52-v1');
  if (stored) {
    const parsed = JSON.parse(stored);
    state = { ...state, ...parsed.state };
    weeksData = parsed.weeksData || weeksData;
    pairsData = parsed.pairsData || pairsData;
    document.body.setAttribute('data-theme', state.theme);
    document.getElementById('theme-toggle').textContent = state.theme === 'dark' ? '☀️' : '🌙';
  }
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
  if (confirm('¿Reiniciar el reto? Se perderán los progreso guardado.')) {
    weeksData.forEach(w => { w.contributed = false; });
    saveToLocalStorage();
    updateProgress();
    renderWeeks();
    renderPairs();
  }
}

function toggleTheme() {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  document.body.setAttribute('data-theme', state.theme);
  document.getElementById('theme-toggle').textContent = state.theme === 'dark' ? '☀️' : '🌙';
  saveToLocalStorage();
}

function initEventListeners() {
  renderMathWarning();

  document.getElementById('start-challenge').addEventListener('click', () => {
    const currency = document.getElementById('currency').value;
    const baseAmount = parseInt(document.getElementById('base-amount').value) || 1;
    const startDate = document.getElementById('start-date').value;

    state = {
      progression: 'classic',
      baseAmount,
      currency,
      startDate: startDate || null,
      completedWeeks: new Set(),
      theme: 'dark',
      dataVersion: 'v1'
    };

    weeksData = weeksForProgression('classic', baseAmount).map((amount, i) => ({
      week: i + 1,
      contributed: false,
      amount
    }));

    pairsData = computePairs(weeksData);
    saveToLocalStorage();

    document.getElementById('setup').classList.add('hidden');
    document.getElementById('challenge').classList.remove('hidden');
    updateProgress();
    renderWeeks();
    renderPairs();
  });

  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(`tab-${tab.dataset.tab}`).classList.add('active');
    });
  });

  document.getElementById('export-csv').addEventListener('click', exportCSV);
  document.getElementById('export-ics').addEventListener('click', exportICS);
  document.getElementById('reset-btn').addEventListener('click', resetChallenge);
  document.getElementById('theme-toggle').addEventListener('click', toggleTheme);
}

function exportCSV() {
  const rows = weeksData.map(w => ({
    semana: w.week,
    monto: w.amount,
    contribuido: w.contributed ? 'Sí' : 'No',
    fecha: ''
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
  initEventListeners();
});