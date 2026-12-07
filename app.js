'use strict';
window.APP_STAGE = 'inicio';

if (typeof globalThis.structuredClone !== 'function') globalThis.structuredClone = value => JSON.parse(JSON.stringify(value));
if (typeof crypto.randomUUID !== 'function') crypto.randomUUID = () => `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const STORAGE_KEY = 'devil_precifica_v2';
const businesses = {
  oficina: { label: 'OFICINA DIVA REBEL', short: 'Oficina' },
  diva: { label: 'DIVA REBEL', short: 'Diva Rebel' },
  aline: { label: 'ALINE LIMA · PESSOAL', short: 'Aline Lima' }
};

const offerSeeds = {
  oficina: [
    { id: crypto.randomUUID(), name: 'Plano de Ação', deliverables: 'Diagnóstico, plano estratégico e direcionamento prático.', hours: 8, directCost: 0, risk: 10, premium: 20, mix: 0 },
    { id: crypto.randomUUID(), name: 'Plano de Negócios', deliverables: 'Acompanhamento recorrente, reuniões, plano e análise.', hours: 14, directCost: 0, risk: 15, premium: 25, mix: 0 },
    { id: crypto.randomUUID(), name: 'Consultoria Avulsa', deliverables: 'Sessão estratégica com análise e próximos passos.', hours: 3, directCost: 0, risk: 10, premium: 30, mix: 0 }
  ],
  diva: [
    { id: crypto.randomUUID(), name: 'Reunião Garantida', deliverables: 'Produto digital e suporte previsto na oferta.', hours: 1, directCost: 0, risk: 5, premium: 30, mix: 0 },
    { id: crypto.randomUUID(), name: 'Sistema Fecha Cliente', deliverables: 'Implementação, acompanhamento e suporte.', hours: 10, directCost: 0, risk: 15, premium: 30, mix: 0 },
    { id: crypto.randomUUID(), name: 'Consultoria para Social Media', deliverables: 'Diagnóstico e direcionamento comercial.', hours: 3, directCost: 0, risk: 10, premium: 25, mix: 0 }
  ],
  aline: []
};

function profileDefaults(type) {
  return {
    config: {
      prolabore: 0, replacementSalary: 0, includeReplacement: false,
      tools: 0, accounting: 0, infrastructure: 0, otherFixed: 0,
      currentTeam: 0, futureTeam: 0, taxRate: 0, profitMargin: 15,
      safetyReserve: 10, riskBuffer: 10, hoursDay: 8, daysWeek: 5,
      productivity: 70, adminShare: 25
    },
    time: { atendimento: 0, reunioes: 0, conteudo: 0, administrativo: 0 },
    splits: { invest: 30, prolabore: 30, cash: 40 },
    offers: structuredClone(offerSeeds[type] || []), clients: [], receipts: [], payments: [],
    ...(type === 'aline' ? { personal: { transactions: [], importedAt: '', sourceFiles: [] } } : {})
  };
}

function freshState() {
  return { activeBusiness: 'oficina', activeView: 'dashboard', profiles: { oficina: profileDefaults('oficina'), diva: profileDefaults('diva') } };
}

function loadState() {
  return freshState();
}

let state = loadState();
window.APP_STAGE = 'estado';
let saveTimer;
let cloudSaveTimer;
let googleCredential = '';
let financeRefreshTimer = 0;
const pendingCloudRequests = new Map();
const CLOUD_ENDPOINT = 'https://script.google.com/macros/s/AKfycbwwIzg_N2tu2sqRwfAdMW6g2hV_bE-c5xEVK-vZNOPyLTVl-hfBsySI5J2mpqs6AECQ/exec';
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const num = value => Math.max(0, Number(value) || 0);
const money = value => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 2 }).format(Number(value) || 0);
const wholeMoney = money;
const pct = value => `${(Number(value) || 0).toFixed(1).replace('.', ',')}%`;
const THEME_STORAGE_KEY = 'devil_precifica_theme';

function setTheme(theme, persist = true) {
  const selected = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = selected;
  document.documentElement.style.colorScheme = selected;
  const themeColor = $('meta[name="theme-color"]');
  if (themeColor) themeColor.content = selected === 'light' ? '#f3f4f5' : '#0b0b0e';
  $$('[data-theme-choice]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.themeChoice === selected));
  });
  if (persist) {
    try { localStorage.setItem(THEME_STORAGE_KEY, selected); } catch (_) {}
  }
}

try { setTheme(localStorage.getItem(THEME_STORAGE_KEY) || 'dark', false); } catch (_) { setTheme('dark', false); }
window.addEventListener('storage', event => {
  if (event.key === THEME_STORAGE_KEY) setTheme(event.newValue || 'dark', false);
});

function profile() { return state.profiles[state.activeBusiness]; }

function save() {
  const el = $('#saveState');
  if (!googleCredential) return;
  el.style.opacity = '1'; el.textContent = 'Salvando...';
  clearTimeout(cloudSaveTimer);
  cloudSaveTimer = setTimeout(() => { cloudSaveTimer = 0; cloudRequest('save', JSON.stringify(state)); }, 500);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { el.style.opacity = '.55'; }, 1800);
}

function cloudRequest(action, data = '') {
  const requestId = crypto.randomUUID();
  pendingCloudRequests.set(requestId, action);
  const form = document.createElement('form');
  form.method = 'POST'; form.action = CLOUD_ENDPOINT; form.target = 'cloudTransport'; form.style.display = 'none';
  Object.entries({ action, credential: googleCredential, requestId, data }).forEach(([name, value]) => {
    const input = document.createElement('input'); input.type = 'hidden'; input.name = name; input.value = value; form.appendChild(input);
  });
  document.body.appendChild(form); form.submit(); form.remove();
  return requestId;
}

window.handleCredentialResponse = function(response) {
  window.APP_STAGE = 'login-pronto';
  googleCredential = response && response.credential || '';
  $('#loginError').textContent = '';
  cloudRequest('get');
};

window.addEventListener('message', event => {
  const result = event.data || {};
  const pendingAction = result.requestId && pendingCloudRequests.get(result.requestId);
  if (!pendingAction) return;
  const transport = $('#cloudTransport');
  const fromTransport = event.source === transport?.contentWindow;
  const trustedOrigin = String(event.origin).endsWith('.googleusercontent.com') || event.origin === 'https://script.google.com';
  const opaqueOrigin = event.origin === 'null';
  if (!fromTransport && !trustedOrigin && !opaqueOrigin) return;
  if (result.action && result.action !== pendingAction) return;
  pendingCloudRequests.delete(result.requestId);
  if (window.DEVILPaymentCalendar?.handleCloudResult(result)) return;
  if (!result.ok) {
    $('#loginError').textContent = result.error || 'Não foi possível acessar seus dados.';
    return;
  }
  if (result.action === 'get') {
    try {
      const loaded = result.data ? JSON.parse(result.data) : freshState();
      if (!loaded?.profiles?.oficina || !loaded?.profiles?.diva) throw new Error('Dados inválidos');
      state = loaded;
      if (!state.profiles.aline) state.profiles.aline = profileDefaults('aline');
      ['oficina', 'diva', 'aline'].forEach(key => {
        if (!state.profiles[key]) state.profiles[key] = profileDefaults(key);
        if (!Array.isArray(state.profiles[key].payments)) state.profiles[key].payments = [];
      });
      if (!state.profiles.aline.personal) state.profiles.aline.personal = { transactions: [], importedAt: '', sourceFiles: [] };
      document.body.classList.add('authenticated');
      const sync = loaded.externalSync;
      if (sync) {
        const labels = [`Planilha ${sync.sheet ? 'ok' : 'falhou'}`, `ClickUp ${sync.clickup ? 'ok' : 'falhou'}`];
        $('#cloudStatus').textContent = `Google · ${labels.join(' · ')}`;
        if (sync.warnings?.length) toast(`Falha na sincronização: ${sync.warnings.join(' | ')}`);
      } else {
        $('#cloudStatus').textContent = 'Sincronizado com Google';
      }
      hydrateInputs(); setBusiness(state.activeBusiness || 'oficina'); setView(state.activeView || 'dashboard'); renderAll();
      startFinanceAutoRefresh();
    } catch {
      $('#loginError').textContent = 'Os dados salvos não puderam ser carregados.';
    }
  } else if (result.action === 'save') {
    const el = $('#saveState'); el.textContent = 'Salvo'; el.style.opacity = '.55';
    $('#cloudStatus').textContent = 'Sincronizado com Google';
  } else if (result.action === 'refreshFinance') {
    try {
      const loaded = result.data ? JSON.parse(result.data) : null;
      if (!loaded?.profiles?.oficina) throw new Error('Snapshot financeiro inválido');
      ['oficina', 'diva'].forEach(key => {
        const current = state.profiles[key], incoming = loaded.profiles[key];
        if (!current || !incoming) return;
        const isSynced = item => item.auto && /^(sheet:|asaas:)/.test(String(item.externalId || item.id || ''));
        const serverAuto = (incoming.receipts || []).filter(isSynced);
        const preserved = (current.receipts || []).filter(item => !isSynced(item));
        current.receipts = preserved.concat(serverAuto);
      });
      state.externalSync = loaded.externalSync || state.externalSync;
      if (state.activeView === 'dashboard' || state.activeView === 'financeiro') renderAll();
      $('#cloudStatus').textContent = `Planilha atualizada ${new Date(result.updatedAt || Date.now()).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
    } catch {
      $('#cloudStatus').textContent = 'Falha ao atualizar os dados financeiros';
    }
  }
});

function startFinanceAutoRefresh() {
  if (financeRefreshTimer) clearInterval(financeRefreshTimer);
  const refresh = () => {
    if (!googleCredential || document.hidden || !['dashboard', 'financeiro'].includes(state.activeView) || cloudSaveTimer || pendingCloudRequests.size) return;
    cloudRequest('refreshFinance');
  };
  refresh();
  financeRefreshTimer = setInterval(refresh, 120000);
}

function calculate(p = profile()) {
  const c = p.config;
  const fixed = num(c.prolabore) + num(c.tools) + num(c.accounting) + num(c.infrastructure) + num(c.otherFixed) + num(c.currentTeam) + num(c.futureTeam) + (c.includeReplacement ? num(c.replacementSalary) : 0);
  const productive = num(c.hoursDay) * num(c.daysWeek) * 4.33 * (num(c.productivity) / 100);
  const adminHours = productive * (Math.min(num(c.adminShare), 95) / 100);
  const deliveryHours = Math.max(0, productive - adminHours);
  const obligations = (num(c.taxRate) + num(c.profitMargin) + num(c.safetyReserve) + num(c.riskBuffer)) / 100;
  const divisor = Math.max(.05, 1 - obligations);
  const revenue = fixed > 0 ? fixed / divisor : 0;
  const costHour = deliveryHours > 0 ? fixed / deliveryHours : 0;
  const healthyHour = deliveryHours > 0 ? revenue / deliveryHours : 0;
  const clientRevenue = p.clients.reduce((sum, item) => sum + num(item.price), 0);
  const clientHours = p.clients.reduce((sum, item) => sum + num(item.hours), 0);
  const clientDirect = p.clients.reduce((sum, item) => sum + num(item.directCost), 0);
  const clientTax = clientRevenue * num(c.taxRate) / 100;
  const portfolioProfit = clientRevenue - clientTax - clientDirect - (clientHours * costHour);
  const portfolioMargin = clientRevenue > 0 ? portfolioProfit / clientRevenue * 100 : null;
  return { fixed, productive, adminHours, deliveryHours, obligations, revenue, costHour, healthyHour, clientRevenue, clientHours, portfolioProfit, portfolioMargin };
}

function offerPrices(offer, metrics = calculate()) {
  const tax = Math.min(num(profile().config.taxRate) / 100, .9);
  const base = num(offer.hours) * metrics.costHour + num(offer.directCost);
  const floor = base > 0 ? base / Math.max(.1, 1 - tax) : 0;
  const healthy = (num(offer.hours) * metrics.healthyHour + num(offer.directCost)) * (1 + num(offer.risk) / 100);
  const strategic = healthy * (1 + num(offer.premium) / 100);
  return { floor, healthy, strategic };
}

function setView(view) {
  if (state.activeBusiness === 'aline' && !['financeiro', 'pagamentos'].includes(view)) view = 'financeiro';
  state.activeView = view;
  $$('.view').forEach(el => el.classList.toggle('active', el.id === `view-${view}`));
  $$('.nav-item').forEach(el => el.classList.toggle('active', el.dataset.view === view));
  const active = $(`.nav-item[data-view="${view}"]`);
  $('#pageTitle').textContent = active ? active.textContent.trim().replace(/^[^\p{L}\p{N}_]+/u, '') : 'Visão geral';
  $('#sidebar').classList.remove('open');
  save();
}

function setBusiness(type) {
  if (!businesses[type]) return;
  state.activeBusiness = type;
  if (type === 'aline') setView('financeiro');
  $$('.business-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.business === type));
  document.querySelector('.app-shell').classList.toggle('is-personal', type === 'aline');
  $('#businessLabel').textContent = businesses[type].label;
  applyBusinessCopy();
  hydrateInputs();
  renderAll();
  save();
}

function applyBusinessCopy() {
  const diva = state.activeBusiness === 'diva';
  const personal = state.activeBusiness === 'aline';
  const values = {
    navClients: personal ? 'Finanças pessoais' : diva ? 'Alunas e vendas' : 'Clientes',
    portfolioTitle: diva ? 'Vendas e alunas' : 'Carteira atual',
    activeClientsLabel: diva ? 'Alunas / vendas' : 'Clientes ativos',
    addClientTitle: diva ? 'Adicionar aluna ou venda' : 'Adicionar cliente',
    clientNameLabel: diva ? 'Aluna / venda' : 'Cliente',
    emptyClientsTitle: diva ? 'Nenhuma aluna ou venda cadastrada' : 'Nenhum cliente cadastrado'
  };
  Object.entries(values).forEach(([id, value]) => {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  });
  const input = document.getElementById('clientNameInput');
  if (input) input.placeholder = diva ? 'Nome da aluna ou venda' : 'Nome do cliente';
}

function hydrateInputs() {
  const p = profile();
  $$('[data-field]').forEach(input => {
    const value = p.config[input.dataset.field];
    if (input.type === 'checkbox') input.checked = Boolean(value);
    else input.value = value ?? '';
  });
  $$('[data-time]').forEach(input => input.value = p.time[input.dataset.time] ?? '');
  $$('[data-split]').forEach(input => input.value = p.splits[input.dataset.split] ?? 0);
}

function renderDashboard() {
  const p = profile(), m = calculate(p), s = p.splits;
  $('#dashPriceHour').textContent = money(m.healthyHour);
  $('#dashRevenue').textContent = wholeMoney(m.revenue);
  $('#dashCapacity').textContent = `${m.deliveryHours.toFixed(1).replace('.', ',')}h`;
  $('#dashPortfolioMargin').textContent = m.portfolioMargin === null ? '—' : pct(m.portfolioMargin);
  $('#summaryClients').textContent = p.clients.length;
  $('#summaryClientRevenue').textContent = wholeMoney(m.clientRevenue);
  $('#summaryClientHours').textContent = `${m.clientHours.toFixed(1).replace('.', ',')}h`;
  $('#summaryFreeCapacity').textContent = `${Math.max(0, m.deliveryHours - m.clientHours).toFixed(1).replace('.', ',')}h`;
  $('#legendInvest').textContent = `${num(s.invest)}%`; $('#legendProlabore').textContent = `${num(s.prolabore)}%`; $('#legendCash').textContent = `${num(s.cash)}%`;
  $('#barInvest').style.width = `${num(s.invest)}%`; $('#barProlabore').style.width = `${num(s.prolabore)}%`; $('#barCash').style.width = `${num(s.cash)}%`;

  const required = ['prolabore','tools','taxRate','hoursDay','daysWeek','productivity'];
  let score = 0;
  if (m.fixed > 0) {
    score = required.filter(k => num(p.config[k]) > 0).length * 9;
    score += Math.min(16, p.offers.filter(o => num(o.hours) > 0).length * 6);
    score += Math.min(15, p.clients.length * 5);
    score += Math.min(15, p.receipts.length * 5);
  }
  score = Math.min(100, score);
  $('#healthScore').textContent = score;
  const health = score < 50 ? '#ff5964' : score < 80 ? '#ffd166' : '#54e3c2';
  $('#healthRing').dataset.health = score < 50 ? 'critical' : score < 80 ? 'attention' : 'healthy';
  $('#healthRing').style.background = `conic-gradient(${health} ${score * 3.6}deg,#303034 0)`;

  const decision = $('#decisionContent');
  if (m.fixed === 0) decision.innerHTML = `<span class="status-pill neutral">Comece pela estrutura</span><h4>Preencha seus custos para descobrir o preço mínimo sustentável.</h4><button class="text-btn" data-go="estrutura">Configurar estrutura →</button>`;
  else if (m.deliveryHours === 0) decision.innerHTML = `<span class="status-pill warn">Capacidade incompleta</span><h4>Defina sua rotina para calcular o valor real da sua hora.</h4><button class="text-btn" data-go="tempo">Configurar tempo →</button>`;
  else if (!p.clients.length) decision.innerHTML = `<span class="status-pill neutral">Preço calculado</span><h4>Sua hora saudável é ${money(m.healthyHour)}. Cadastre os clientes para avaliar a carteira.</h4><button class="text-btn" data-go="clientes">Cadastrar clientes →</button>`;
  else if (m.portfolioMargin < 0) decision.innerHTML = `<span class="status-pill bad">Carteira no prejuízo</span><h4>As horas e os custos cadastrados estão consumindo mais do que a carteira gera.</h4><button class="text-btn" data-go="clientes">Ver diagnóstico →</button>`;
  else if (m.clientHours > m.deliveryHours) decision.innerHTML = `<span class="status-pill warn">Capacidade excedida</span><h4>Sua carteira usa ${m.clientHours.toFixed(1)}h, acima das ${m.deliveryHours.toFixed(1)}h disponíveis.</h4><button class="text-btn" data-go="clientes">Revisar carteira →</button>`;
  else decision.innerHTML = `<span class="status-pill good">Estrutura saudável</span><h4>Sua carteira deixa ${pct(m.portfolioMargin)} de margem estimada e ainda possui ${Math.max(0,m.deliveryHours-m.clientHours).toFixed(1)}h livres.</h4><button class="text-btn" data-go="ofertas">Simular crescimento →</button>`;
}

const financeSnapshot2026 = {
  updatedAt: '06/12/2026',
  monthlyRevenue: [530, 320, 380, 400, 2953.11, 1220, 1770, 3263, 3155.20, 3341.89, 2607.94, 660],
  monthlyExpenses: [null, null, null, null, null, null, 82.70, 85.95, 325.60, null, null, 143.48],
  monthlyUnidentifiedExpenses: [null, null, null, null, null, null, 58.52, 220.19, 51.65, null, null, 161.02],
  monthlyNetResult: [null, null, null, null, null, null, 1687.30, 3177.05, 2829.60, null, null, 516.52],
  monthlyBreakdown: [
    null, null, null, null, null, null,
    { operatingExpenses: 82.70, unidentified: 58.52, tax: 151.90, investmentTransfer: 737.20, profitDistribution: 229, proLabore: 87.06, personal: 560, totalExpenses: 82.70 },
    { operatingExpenses: 85.95, unidentified: 220.19, tax: 31.72, investmentTransfer: 602.75, profitDistribution: 1101.41, proLabore: 86.36, personal: 554.87, totalExpenses: 85.95 },
    { operatingExpenses: 325.60, unidentified: 51.65, tax: 59.25, investmentTransfer: 1125.70, profitDistribution: 2667.25, proLabore: 0, personal: 115, totalExpenses: 325.60 },
    null, null,
    { operatingExpenses: 143.48, unidentified: 161.02, tax: 16.67, investmentTransfer: 316.63, proLabore: 333.30, personal: 0, totalExpenses: 143.48 }
  ],
  expenseDetails: [
    { month: 'Jul', name: 'Facebook Ads — Oficina', value: 10.00, detail: 'Débito confirmado no Asaas' },
    { month: 'Jul', name: 'Taxas Asaas', value: 12.70, detail: 'Tarifas de SMS, pagamento e notificação' },
    { month: 'Jul', name: 'Karina — colaboradora', value: 60.00, detail: 'Transferência identificada como pagamento de colaboradora' },
    { month: 'Jul', name: 'Não identificadas: EXPAY + Uber', value: 58.52, detail: 'EXPAY R$32,00 e Uber R$26,52; finalidade empresarial não confirmada' },
    { month: 'Ago', name: 'Taxas Asaas', value: 25.95, detail: 'Tarifas de SMS, pagamento e notificação' },
    { month: 'Ago', name: 'Karina — colaboradora', value: 60.00, detail: 'Transferência identificada como pagamento de colaboradora' },
    { month: 'Ago', name: 'Não identificadas: EXPAY, Aline, Nomad e Uber', value: 220.19, detail: 'Finalidade empresarial não confirmada; detalhamento no consolidado' },
    { month: 'Set', name: 'ChatGPT (EBANX) — Oficina', value: 103.40, detail: 'Assinatura confirmada pela Diva' },
    { month: 'Set', name: 'Fernanda — colaboradora', value: 115.00, detail: 'Pagamento identificado' },
    { month: 'Set', name: 'Scalefy Checkout', value: 11.22, detail: 'Serviço de checkout' },
    { month: 'Set', name: 'Taxas Asaas', value: 35.98, detail: 'Tarifas de SMS, pagamento e notificação' },
    { month: 'Set', name: 'Karina — colaboradora', value: 60.00, detail: 'Transferência identificada como pagamento de colaboradora' },
    { month: 'Set', name: 'Não identificadas: EXPAY + compra no cartão', value: 51.65, detail: 'EXPAY R$10,00 e compra no cartão R$41,65 sem estabelecimento identificado' },
    { month: 'Dez', name: 'Facebook Ads — Oficina', value: 35.00, detail: 'Conta de anúncios da Oficina — até 06/12' },
    { month: 'Dez', name: 'ChatGPT (EBANX) — Oficina', value: 103.40, detail: 'Assinatura do ChatGPT paga via EBANX' },
    { month: 'Dez', name: 'Taxas Asaas', value: 5.08, detail: 'SMS, pagamento e notificação' },
    { month: 'Dez', name: 'Não identificadas: faturas cartão Asaas', value: 161.02, detail: 'Dois pagamentos de fatura; API não discrimina lojas ou itens' }
  ],
  december: { revenue: 660, operatingExpenses: 143.48, unidentified: 161.02, operatingResult: 516.52, tax: 16.67, investmentTransfer: 316.63, proLabore: 333.30, currentBalance: 231.02 }
};

const divaFinanceSnapshot2026 = {
  sales: { paidStudents: 3, nominalRevenue: 143.70, pixReceived: 95.80, cardConfirmed: 49.88, asaasProcessed: 145.68, difference: 1.98, currentPrice: 58.90 },
  ads: [
    { month: 'Jul', spend: 32.30, sales: 0, revenue: 0 },
    { month: 'Out', spend: 226.09, sales: 1, revenue: 47.90 },
    { month: 'Nov', spend: 258.26, sales: 2, revenue: 95.80 },
    { month: 'Dez', spend: 34.08, sales: 0, revenue: 0 }
  ]
};

function renderFinanceDashboardLegacy() {
  const isDiva = state.activeBusiness === 'diva';
  $('#financeOfficeDashboard').hidden = isDiva;
  $('#financeDivaDashboard').hidden = !isDiva;
  if (isDiva) {
    const { sales, ads } = divaFinanceSnapshot2026;
    $('#divaCourseRevenue').textContent = money(sales.nominalRevenue);
    $('#divaAsaasGross').textContent = money(sales.asaasProcessed);
    $('#divaPaymentDifference').textContent = money(sales.difference);
    $('#divaAdSpend').textContent = money(ads.reduce((sum, item) => sum + item.spend, 0));
    $('#divaCurrentPrice').textContent = money(sales.currentPrice);
    const maxSpend = Math.max(...ads.map(item => item.spend));
    $('#divaAdsChart').innerHTML = ads.map(item => {
      const width = item.spend ? Math.max(3, item.spend / maxSpend * 100) : 0;
      return `<div class="finance-bar-row ${item.month === 'Dez' ? 'is-current' : ''}" aria-label="${item.month}: ${money(item.spend)} investidos"><span class="finance-month">${item.month}</span><div class="finance-bar-track"><i style="width:${width}%"></i></div><strong>${money(item.spend)}</strong></div>`;
    }).join('');
    $('#divaAdsTableBody').innerHTML = ads.map(item => {
      const roas = item.spend ? `${(item.revenue / item.spend).toFixed(2).replace('.', ',')}x` : '—';
      return `<tr><th scope="row">${item.month}/2026</th><td>${money(item.spend)}</td><td>${item.sales}</td><td>${money(item.revenue)}</td><td>${roas}</td></tr>`;
    }).join('');
    return;
  }
  const data = financeSnapshot2026;
  const d = data.december;
  const months = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
  $('#financeRevenue').textContent = money(d.revenue);
  $('#financeExpenses').textContent = money(d.operatingExpenses);
  $('#financeResult').textContent = money(d.operatingResult);
  $('#financeProLabore').textContent = money(d.proLabore);
  $('#financeSetAside').textContent = money(d.tax + d.investmentTransfer);
  $('#financeSetAsideDetail').textContent = `${money(d.tax)} em impostos · ${money(d.investmentTransfer)} transferidos para investimento`;
  $('#financeCashBalance').textContent = money(d.currentBalance);

  const maxRevenue = Math.max(...data.monthlyRevenue.filter(Number.isFinite));
  $('#financeChart').innerHTML = data.monthlyRevenue.map((value, index) => {
    const known = Number.isFinite(value);
    const width = known ? Math.max(3, value / maxRevenue * 100) : 0;
    const label = known ? money(value) : 'Sem dado conciliado';
    return `<div class="finance-bar-row ${known ? '' : 'is-empty'} ${index === 11 ? 'is-current' : ''}" aria-label="${months[index]}: ${label}"><span class="finance-month">${months[index]}</span><div class="finance-bar-track"><i style="width:${width}%"></i></div><strong>${known ? money(value) : '—'}</strong></div>`;
  }).join('');

  const dOutflowTotal = d.operatingExpenses + d.tax + d.investmentTransfer + d.proLabore;
  const m = dOutflowTotal || 1;
  const parts = [
    { label: 'Despesas operacionais', value: d.operatingExpenses, color: 'expense' },
    { label: 'Impostos separados', value: d.tax, color: 'tax' },
    { label: 'Investimento · Mercado Pago', value: d.investmentTransfer, color: 'invest' },
    { label: 'Pró-labore · Nubank', value: d.proLabore, color: 'prolabore' }
  ];
  const p1 = d.operatingExpenses / m * 100, p2 = (d.operatingExpenses + d.tax) / m * 100, p3 = (d.operatingExpenses + d.tax + d.investmentTransfer) / m * 100;
  $('#financeDonut').style.background = `conic-gradient(var(--danger) 0 ${p1}%, var(--gold) ${p1}% ${p2}%, var(--accent) ${p2}% ${p3}%, var(--cyan) ${p3}% 100%)`;
  $('#financeBreakdown').innerHTML = parts.map(part => `<div><i class="${part.color}"></i><span>${part.label}</span><strong>${money(part.value)}</strong></div>`).join('');

  $('#financeTableBody').innerHTML = data.monthlyRevenue.map((revenue, index) => {
    const current = index === 11;
    const reconciled = Number.isFinite(revenue);
    const breakdown = data.monthlyBreakdown[index];
    const expenses = breakdown?.operatingExpenses;
    const result = expenses == null ? null : revenue - expenses;
    const status = current ? 'Parcial · até 06/12' : index >= 9 ? 'Asaas conciliado' : reconciled ? 'Planilha' : 'Pendente';
    return `<tr class="${current ? 'current-month' : ''}"><th scope="row">${months[index]}${current ? ' · atual' : ''}</th><td>${reconciled ? money(revenue) : '—'}</td><td>${expenses == null ? '—' : money(expenses)}</td><td>${breakdown ? money(breakdown.tax) : '—'}</td><td>${breakdown ? money(breakdown.investmentTransfer) : '—'}</td><td>${breakdown ? money(breakdown.proLabore) : '—'}</td><td class="${result !== null && result < 0 ? 'negative' : ''}">${result === null ? '—' : money(result)}</td><td><span class="finance-status ${current ? 'partial' : index >= 9 ? 'confirmed' : reconciled ? 'confirmed' : 'pending'}">${status}</span></td></tr>`;
  }).join('');
  $('#financeExpenseDetailBody').innerHTML = data.expenseDetails.map(item => `<tr><th scope="row">${item.month}/2026</th><td>${item.name}</td><td>${money(item.value)}</td><td>${item.detail}</td></tr>`).join('');
}

const financeMonthsPt = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
const financePeriods = { oficina: '2026', diva: '2026', aline: 'all' };
function ensurePeriodOptions(select, selected) {
  if (!select) return selected;
  for (let index = 0; index < 12; index++) {
    const value = `2026-${String(index + 1).padStart(2, '0')}`;
    if (![...select.options].some(option => option.value === value)) select.add(new Option(`${financeMonthsPt[index]} / 2026`, value));
  }
  select.value = [...select.options].some(option => option.value === selected) ? selected : '2026';
  return select.value;
}
function selectedFinanceMonth(profileType) {
  const id = profileType === 'oficina' ? '#officeFinancePeriod' : '#divaFinancePeriod';
  financePeriods[profileType] = ensurePeriodOptions($(id), financePeriods[profileType] || '2026');
  return financePeriods[profileType];
}
function renderFinanceDashboard() {
  const active = state.activeBusiness;
  const liveFinance = state.financeDashboard || {};
  const isDiva = active === 'diva', isPersonal = active === 'aline';
  $('#financeOfficeDashboard').hidden = isDiva || isPersonal;
  $('#financeDivaDashboard').hidden = !isDiva;
  $('#financeAlineDashboard').hidden = !isPersonal;
  if (isPersonal) { renderAlineFinanceDashboard(); return; }
  const period = selectedFinanceMonth(active);
  const onlyMonth = period !== '2026';
  const monthIndex = onlyMonth ? Number(period.slice(5, 7)) - 1 : -1;
  const indices = onlyMonth ? [monthIndex] : Array.from({ length: 12 }, (_, index) => index);
  if (isDiva) {
    const { sales, ads } = liveFinance.diva || divaFinanceSnapshot2026;
    const selectedAds = ads.filter(item => !onlyMonth || financeMonthsPt[monthIndex] === item.month);
    const monthlySales = onlyMonth ? (sales.monthlySales?.[monthIndex] ?? selectedAds.reduce((sum, item) => sum + item.sales, 0)) : sales.paidStudents;
    const nominalRevenue = onlyMonth ? (sales.monthlyRevenue?.[monthIndex] ?? selectedAds.reduce((sum, item) => sum + item.revenue, 0)) : sales.nominalRevenue;
    const spend = selectedAds.reduce((sum, item) => sum + item.spend, 0);
    $('#divaCourseRevenue').textContent = money(nominalRevenue);
    const asaasValue=onlyMonth?(sales.monthlyAsaasGross?.[monthIndex]||null):sales.asaasProcessed;
    const differenceValue=onlyMonth?(sales.monthlyDifference?.[monthIndex]??null):sales.difference;
    $('#divaAsaasGross').textContent = asaasValue==null?'—':money(asaasValue);
    $('#divaPaymentDifference').textContent = differenceValue==null?'—':money(differenceValue);
    $('#divaAdSpend').textContent = money(spend);
    $('#divaCurrentPrice').textContent = money(sales.currentPrice);
    const attributionNote=$('#financeDivaDashboard .finance-source-note p');
    if(attributionNote)attributionNote.textContent=onlyMonth&&monthIndex!==11?'Painel separado da Oficina. Vendas e anúncios deste período são apresentados a partir das abas da planilha.':'Painel separado da Oficina. A aba DIVA REBEL registra R$ 34,08 em anúncios em dezembro; o detalhamento por campanha no consolidado soma R$ 31,51. A diferença de R$ 2,57 permanece identificada para conciliação.';
    const attributionSpans=$$('#financeDivaDashboard .finance-attribution span');
    if(attributionSpans.length>=2){const attributions=(sales.attributions||[]).filter(item=>!onlyMonth||item.month===financeMonthsPt[monthIndex]);const tracked=attributions.length;attributionSpans[0].textContent=tracked?`${tracked} compra(s) com UTM salva(s) em Alunas Pagas`:'Nenhuma UTM encontrada nas vendas elegíveis deste período';const utms=attributions.map(item=>item.utm).filter(Boolean);attributionSpans[1].textContent=utms.length?[...new Set(utms)].slice(0,3).join(' · '):'As UTMs aparecerão conforme forem registradas nas novas compras.';}
    const maxSpend = Math.max(1, ...selectedAds.map(item => item.spend));
    $('#divaAdsChart').innerHTML = selectedAds.map(item => `<div class="finance-bar-row ${item.month === 'Dez' ? 'is-current' : ''}" aria-label="${item.month}: ${money(item.spend)} investidos"><span class="finance-month">${item.month}</span><div class="finance-bar-track"><i style="width:${item.spend ? Math.max(3, item.spend / maxSpend * 100) : 0}%"></i></div><strong>${money(item.spend)}</strong></div>`).join('') || '<p class="small-note">Sem dados neste mês.</p>';
    $('#divaAdsTableBody').innerHTML = selectedAds.map(item => `<tr><th scope="row">${item.month}/2026</th><td>${money(item.spend)}</td><td>${item.sales}</td><td>${money(item.revenue)}</td><td>${item.spend ? `${(item.revenue / item.spend).toFixed(2).replace('.', ',')}x` : '—'}</td></tr>`).join('') || '<tr><td colspan="5">Sem dados para o período.</td></tr>';
    renderCompanyStatementPanel('diva');
    const salesNote = $('#divaCourseRevenue')?.parentElement?.querySelector('small');
    if (salesNote) salesNote.textContent = `${onlyMonth ? monthlySales : sales.paidStudents} vendas identificadas${onlyMonth ? ' neste mês' : ' no histórico'}`;
    return;
  }
  const liveOffice = liveFinance.oficina || {};
  const data = { ...liveOffice, ...financeSnapshot2026, monthlyRevenue: liveOffice.monthlyRevenue || financeSnapshot2026.monthlyRevenue };
  const selectedBreakdown = data.monthlyBreakdown[monthIndex];
  const auditedMonths = [6, 7, 8, 11];
  const aggregateIndices = onlyMonth ? indices : auditedMonths;
  const selectedReconciled = onlyMonth && auditedMonths.includes(monthIndex);
  const selectedRevenue = onlyMonth ? data.monthlyRevenue[monthIndex] : aggregateIndices.reduce((sum, index) => sum + (Number(data.monthlyRevenue[index]) || 0), 0);
  const knownExpenses = aggregateIndices.reduce((sum, index) => sum + (data.monthlyExpenses[index] || 0), 0);
  const totalTax = aggregateIndices.reduce((sum, index) => sum + (data.monthlyBreakdown[index]?.tax || 0), 0);
  const totalInvestment = aggregateIndices.reduce((sum, index) => sum + (data.monthlyBreakdown[index]?.investmentTransfer || 0), 0);
  const totalProlabore = aggregateIndices.reduce((sum, index) => sum + (data.monthlyBreakdown[index]?.proLabore || 0), 0);
  const totalProfitDistribution = aggregateIndices.reduce((sum, index) => sum + (data.monthlyBreakdown[index]?.profitDistribution || 0), 0);
  const totalUnidentified = aggregateIndices.reduce((sum, index) => sum + (data.monthlyUnidentifiedExpenses[index] || 0), 0);
  $('#financeRevenue').textContent = Number.isFinite(selectedRevenue) ? money(selectedRevenue) : '—';
  $('#financeExpenses').textContent = onlyMonth ? (selectedReconciled ? money(data.monthlyExpenses[monthIndex]) : '—') : money(knownExpenses);
  $('#financeResult').textContent = onlyMonth ? (selectedReconciled ? money(data.monthlyNetResult[monthIndex]) : '—') : money(aggregateIndices.reduce((sum,index)=>sum+(data.monthlyNetResult[index]||0),0));
  const officeMetricLabels=$$('#financeOfficeDashboard .finance-metrics .metric-card > span');
  if(officeMetricLabels.length>=6){const suffix=onlyMonth?` · ${financeMonthsPt[monthIndex]}`:' · meses conciliados';officeMetricLabels[0].textContent=`Receitas${suffix}`;officeMetricLabels[1].textContent=`Despesas confirmadas${suffix}`;officeMetricLabels[2].textContent=`Resultado antes de não identificadas${suffix}`;officeMetricLabels[3].textContent=`Pró-labore${suffix}`;officeMetricLabels[4].textContent=`Impostos + investimento${suffix}`;officeMetricLabels[5].textContent=`Não identificadas${suffix}`;}
  $('#financeOfficeDashboard .finance-intro > p').textContent=onlyMonth?`Oficina · ${financeMonthsPt[monthIndex]} de 2026. Valores do consolidado financeiro.`:'Oficina · histórico mensal de janeiro a dezembro de 2026.';
  $('#financeOfficeDashboard .finance-cash-panel .panel-title h3').textContent=onlyMonth?`Composição · ${financeMonthsPt[monthIndex]}`:'Composição dos períodos conciliados';
  const detailNote=$('#financeOfficeDashboard .finance-cash-panel .small-note');if(detailNote)detailNote.textContent='Julho, agosto, setembro e dezembro foram conciliados com o extrato Asaas. Os demais meses mantêm o histórico anterior e não entram nesta revisão.';
  const expenseNote=$('#financeExpenses').parentElement.querySelector('small');if(expenseNote)expenseNote.textContent='Somente despesas operacionais confirmadas; itens sem identificação ficam separados.';
  const prolaboreNote=$('#financeProLabore').parentElement.querySelector('small');if(prolaboreNote)prolaboreNote.textContent='Nubank = pró-labore; Santander nos meses revisados = distribuição de lucro.';
  const tableHeaders=$$('#financeTableBody').length?$('#financeTableBody').closest('table').querySelectorAll('thead th'):[];if(tableHeaders[2])tableHeaders[2].textContent='Despesas operacionais confirmadas';if(tableHeaders[3])tableHeaders[3].textContent='Não identificadas';
  $('#financeProLabore').textContent = onlyMonth ? (selectedReconciled ? money(selectedBreakdown.proLabore) : '—') : money(totalProlabore);
  $('#financeSetAside').textContent = onlyMonth ? (selectedReconciled ? money(selectedBreakdown.tax + selectedBreakdown.investmentTransfer) : '—') : money(totalTax + totalInvestment);
  const unidentifiedMetric = $('#financeUnidentified'); if (unidentifiedMetric) unidentifiedMetric.textContent = onlyMonth ? (data.monthlyUnidentifiedExpenses[monthIndex] == null ? '—' : money(data.monthlyUnidentifiedExpenses[monthIndex])) : money(totalUnidentified);
  $('#financeSetAsideDetail').textContent = onlyMonth ? (selectedBreakdown ? `${money(selectedBreakdown.tax)} em impostos · ${money(selectedBreakdown.investmentTransfer)} para investimento` : 'Detalhamento não disponível neste mês') : 'Soma dos valores detalhados disponíveis';
  const currentBalance=data.december?.currentBalance;
  $('#financeCashBalance').textContent = Number.isFinite(currentBalance)&&(!onlyMonth||monthIndex===11) ? money(currentBalance) : '—';
  const chartIndices = onlyMonth ? [monthIndex] : indices;
  const maxRevenue = Math.max(1, ...chartIndices.map(index => data.monthlyRevenue[index] || 0));
  $('#financeChart').innerHTML = chartIndices.map(index => { const value=data.monthlyRevenue[index]; return `<div class="finance-bar-row ${index===11?'is-current':''}" aria-label="${financeMonthsPt[index]}: ${money(value)}"><span class="finance-month">${financeMonthsPt[index]}</span><div class="finance-bar-track"><i style="width:${Math.max(3,value/maxRevenue*100)}%"></i></div><strong>${money(value)}</strong></div>`; }).join('');
  const sourceRows = onlyMonth ? data.expenseDetails.filter(row => row.month === financeMonthsPt[monthIndex]) : data.expenseDetails;
  const expensesForDonut = onlyMonth ? selectedBreakdown : null;
  const distribution = expensesForDonut ? [
    { label:'Despesas operacionais confirmadas',value:expensesForDonut.operatingExpenses,color:'expense' },{label:'Não identificadas',value:expensesForDonut.unidentified||0,color:'unknown'},{label:'Impostos',value:expensesForDonut.tax,color:'tax'},{label:'Investimentos',value:expensesForDonut.investmentTransfer,color:'invest'},{label:'Pró-labore',value:expensesForDonut.proLabore,color:'prolabore'},{label:'Distribuição de lucro · Santander',value:expensesForDonut.profitDistribution||0,color:'cyan'}
  ] : [{label:'Despesas operacionais confirmadas',value:knownExpenses,color:'expense'},{label:'Não identificadas nos meses conciliados',value:totalUnidentified,color:'unknown'},{label:'Impostos · meses conciliados',value:totalTax,color:'tax'},{label:'Investimentos · meses conciliados',value:totalInvestment,color:'invest'},{label:'Pró-labore · meses conciliados',value:totalProlabore,color:'prolabore'},{label:'Distribuição de lucro · Santander',value:totalProfitDistribution,color:'cyan'}];
  const denominator = Math.max(1, distribution.reduce((sum,item)=>sum+item.value,0));
  let accum=0; const stops=distribution.map(item=>{const start=accum;accum+=item.value/denominator*100;const color=item.color==='expense'?'#ff6674':item.color==='tax'?'#ffd166':item.color==='invest'?'#8174e8':item.color==='unknown'?'#8796a5':item.color==='prolabore'?'#35d8c1':'#55b9ec';return `${color} ${start}% ${accum}%`;}).join(',');
  $('#financeDonut').style.background = `conic-gradient(${stops})`;
  $('#financeBreakdown').innerHTML = distribution.map(item=>`<div><i class="${item.color}"></i><span>${item.label}</span><strong>${money(item.value)}</strong></div>`).join('');
  $('#financeTableBody').innerHTML = indices.map(index=>{const b=data.monthlyBreakdown[index], revenue=data.monthlyRevenue[index], result=data.monthlyNetResult[index];const reconciled=auditedMonths.includes(index);return `<tr class="${index===monthIndex?'current-month':''}"><th scope="row">${financeMonthsPt[index]}${index===11?' · parcial':''}</th><td>${money(revenue)}</td><td>${reconciled?money(data.monthlyExpenses[index]):'—'}</td><td>${data.monthlyUnidentifiedExpenses[index]==null?'—':money(data.monthlyUnidentifiedExpenses[index])}</td><td>${b?money(b.tax):'—'}</td><td>${b?money(b.investmentTransfer):'—'}</td><td>${b?money(b.proLabore):'—'}</td><td>${reconciled?money(result):'—'}</td><td><span class="finance-status ${index===11?'partial':reconciled?'confirmed':'pending'}">${index===11?'Parcial · 06/12':reconciled?'Asaas conciliado':'Pendente de conciliação'}</span></td></tr>`;}).join('');
  $('#financeExpenseDetailBody').innerHTML = sourceRows.map(item=>`<tr><th scope="row">${item.month}/2026</th><td>${item.name.replace('Ferramenta digital via EBANX — Oficina','ChatGPT (EBANX) — Oficina')}</td><td>${money(item.value)}</td><td>${item.detail}</td></tr>`).join('') || '<tr><td colspan="4">Nenhuma despesa detalhada para este período.</td></tr>';
  renderCompanyStatementPanel('oficina');
}

function renderAlineFinanceDashboard() {
  const personal = profile().personal || (profile().personal = { transactions: [], importedAt: '', sourceFiles: [] });
  const transactions = Array.isArray(personal.transactions) ? personal.transactions : [];
  const years = [...new Set(transactions.map(item => String(item.date || '').slice(0,4)).filter(year => /^\d{4}$/.test(year)))].sort().reverse();
  const select = $('#alineFinancePeriod');
  const prior = financePeriods.aline || select.value || 'all';
  for (const year of years) if (![...select.options].some(option=>option.value===year)) select.add(new Option(`Ano de ${year}`,year));
  for (const item of transactions) { const month=String(item.date||'').slice(0,7); if(/^\d{4}-\d{2}$/.test(month)&&![...select.options].some(option=>option.value===month)) select.add(new Option(`${financeMonthsPt[Number(month.slice(5))-1]} / ${month.slice(0,4)}`,month)); }
  select.value=[...select.options].some(option=>option.value===prior)?prior:'all'; financePeriods.aline=select.value;
  const period=select.value;
  const rows=transactions.filter(item=>period==='all'||(period.length===4?String(item.date).startsWith(period):String(item.date).startsWith(period))).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const incomes=rows.filter(row=>row.kind==='income').reduce((sum,row)=>sum+row.amount,0);
  const expenses=rows.filter(row=>row.kind==='expense').reduce((sum,row)=>sum+Math.abs(row.amount),0);
  const byCategory={}; rows.filter(row=>row.kind==='expense').forEach(row=>byCategory[row.category]=(byCategory[row.category]||0)+Math.abs(row.amount));
  const top=Object.entries(byCategory).sort((a,b)=>b[1]-a[1])[0];
  $('#alineIncome').textContent=money(incomes); $('#alineExpenses').textContent=money(expenses); $('#alineNet').textContent=money(incomes-expenses);
  $('#alineNet').classList.toggle('negative',incomes<expenses); $('#alineTopCategory').textContent=top?.[0]||'—'; $('#alineTopCategoryValue').textContent=top?money(top[1]):'Sem lançamentos';
  const balanceRow=rows.find(row=>Number.isFinite(row.balance));$('#alineStatementBalance').textContent=balanceRow?money(balanceRow.balance):'—';$('#alineBalanceDate').textContent=balanceRow?`Saldo informado em ${formatDate(balanceRow.balanceDate||balanceRow.date)}`:'Não veio no arquivo importado';
  const monthTotals={}; rows.forEach(row=>{const month=String(row.date).slice(0,7);if(!/^\d{4}-\d{2}$/.test(month))return;monthTotals[month] ||= {income:0,expense:0};if(row.kind==='income')monthTotals[month].income+=row.amount;if(row.kind==='expense')monthTotals[month].expense+=Math.abs(row.amount);});
  const chartMonths=period==='all'?Object.keys(monthTotals).sort().slice(-12):Object.keys(monthTotals).filter(month=>period.length===4?month.startsWith(period):month===period).sort();
  const max=Math.max(1,...chartMonths.flatMap(month=>[monthTotals[month].income,monthTotals[month].expense]));
  $('#alineMonthlyChart').innerHTML=chartMonths.map(month=>`<div class="personal-month-row"><span class="finance-month">${financeMonthsPt[Number(month.slice(5))-1]} ${month.slice(2,4)}</span><div class="personal-month-bars"><i class="income" style="width:${monthTotals[month].income/max*100}%"></i><i class="expense" style="width:${monthTotals[month].expense/max*100}%"></i></div><strong>${money(monthTotals[month].income-monthTotals[month].expense)}</strong></div>`).join('')||'<p class="small-note">Importe um extrato para ver a movimentação mensal.</p>';
  const categories=Object.entries(byCategory).sort((a,b)=>b[1]-a[1]).slice(0,8), categoryMax=Math.max(1,...categories.map(item=>item[1]));
  $('#alineCategoryChart').innerHTML=categories.map(([name,value])=>`<div class="finance-bar-row"><span class="finance-month">${escapeHtml(name)}</span><div class="finance-bar-track"><i style="width:${value/categoryMax*100}%"></i></div><strong>${money(value)}</strong></div>`).join('')||'<p class="small-note">As categorias aparecerão após importar o extrato.</p>';
  $('#alineTransactionTable').innerHTML=rows.slice(0,1500).map(row=>`<tr><td>${formatDate(row.date)}</td><td>${escapeHtml(row.description)}</td><td>${escapeHtml(row.category)}</td><td>${row.kind==='income'?'Entrada':row.kind==='expense'?'Despesa':'Transferência'}</td><td class="${row.kind==='expense'?'negative':''}">${money(row.amount)}</td></tr>`).join('');
  $('#alineTransactionCount').textContent=`${rows.length} lançamento${rows.length===1?'':'s'}`; $('#alineEmptyState').hidden=rows.length>0;
}

function parseMoneyText(value) {
  let text=String(value||'').trim().replace(/[R$\s]/g,''); if(!text)return 0;
  if(text.includes(',')) text=text.replace(/\./g,'').replace(',','.');
  const number=Number(text.replace(/[^\d.-]/g,'')); return Number.isFinite(number)?number:0;
}
function normalizeStatementDate(value) {
  const text=String(value||'').trim();
  let compact=text.match(/^(\d{4})(\d{2})(\d{2})/); if(compact)return `${compact[1]}-${compact[2]}-${compact[3]}`;
  let match=text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/); if(match)return `${match[1]}-${match[2].padStart(2,'0')}-${match[3].padStart(2,'0')}`;
  match=text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/); if(match){const year=match[3].length===2?`20${match[3]}`:match[3];return `${year}-${match[2].padStart(2,'0')}-${match[1].padStart(2,'0')}`;}
  return '';
}
function categorizePersonalTransaction(description, kind) {
  const text=String(description||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if(/transferencia entre|transferencia propria|aplicacao|resgate|investimento|aporte|movimentacao interna/.test(text)) return {kind:'transfer',category:'Transferência entre contas'};
  if(kind==='income') return {kind,category:/pro.?labore|salario|remuneracao/.test(text)?'Pró-labore e salário':'Outras entradas'};
  const categories=[
    [/ifood|rappi|delivery|restaurante|lanchonete|padaria|ubereats/,'Delivery e alimentação'],
    [/mercado livre|mercadolivre|amazon|shopee|shein|magalu|aliexpress/,'Compras online'],
    [/supermercado|mercado|hortifruti|atacadao|carrefour|assai/,'Mercado e casa'],
    [/uber|99app|combustivel|posto|estacionamento|metro|onibus|passagem/,'Transporte'],
    [/farmacia|drogaria|hospital|clinica|medico|laboratorio/,'Saúde'],
    [/netflix|spotify|google|openai|chatgpt|adobe|software|assinatura|icloud/,'Assinaturas e ferramentas'],
    [/energia|enel|cemig|sabesp|saneamento|internet|telefone/,'Contas da casa'],
    [/tarifa|iof|juros|anuidade/,'Tarifas e juros']
  ];
  return {kind:'expense',category:categories.find(([pattern])=>pattern.test(text))?.[1]||'Outras despesas'};
}
function parseCsvStatement(text) {
  const lines=String(text).replace(/^\uFEFF/,'').split(/\r?\n/).filter(line=>line.trim()); if(lines.length<2) throw new Error('O CSV não tem linhas de movimentação.');
  const delimiter=[';',',','\t'].reduce((best,candidate)=>lines[0].split(candidate).length>lines[0].split(best).length?candidate:best,';');
  const parseLine=line=>{const cells=[];let cell='',quoted=false;for(let i=0;i<line.length;i++){const char=line[i];if(char==='"'&&line[i+1]==='"'&&quoted){cell+='"';i++;}else if(char==='"')quoted=!quoted;else if(char===delimiter&&!quoted){cells.push(cell.trim());cell='';}else cell+=char;}cells.push(cell.trim());return cells;};
  const header=parseLine(lines[0]).map(value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase());
  const findIndex=patterns=>header.findIndex(value=>patterns.some(pattern=>pattern.test(value)));
  const dateIndex=findIndex([/^data/,/date/]), descIndex=findIndex([/descricao/,/description/,/historico/,/detalhe/,/memo/,/name/,/lancamento/]);
  const amountIndex=findIndex([/^valor(?:$|[^a-z])/, /^amount(?:$|[^a-z])/, /montante/]), creditIndex=findIndex([/credito/,/credit/,/entrada/]), debitIndex=findIndex([/debito/,/debit/,/saida/]);
  const typeIndex=findIndex([/^tipo$/, /natureza/, /operacao/]);
  const balanceIndex=findIndex([/saldo/,/balance/]);
  if(dateIndex<0||descIndex<0||(amountIndex<0&&creditIndex<0&&debitIndex<0)) throw new Error('Não identifiquei colunas de data, descrição e valor no CSV.');
  return lines.slice(1).map((line,index)=>{const cells=parseLine(line),date=normalizeStatementDate(cells[dateIndex]),description=cells[descIndex]||'Lançamento bancário';let amount=amountIndex>=0?parseMoneyText(cells[amountIndex]):0;if(amountIndex<0){const credit=parseMoneyText(cells[creditIndex]),debit=parseMoneyText(cells[debitIndex]);amount=credit?Math.abs(credit):-Math.abs(debit);}else if(/debito|debit|saida/i.test(header[amountIndex]))amount=-Math.abs(amount);if(typeIndex>=0&&/debito|debit|saida|pagamento|compra/i.test(cells[typeIndex]||''))amount=-Math.abs(amount);if(!date||!amount)return null;const kind=amount>0?'income':'expense',classification=categorizePersonalTransaction(description,kind),rawBalance=balanceIndex>=0?String(cells[balanceIndex]||'').trim():'';return {id:`csv:${date}:${description}:${amount}:${index}`.toLowerCase(),date,description,amount,kind:classification.kind,category:classification.category,source:'CSV',balance:rawBalance?parseMoneyText(rawBalance):null};}).filter(Boolean);
}
function parseOfxStatement(text) {
  const transactions=[...String(text).matchAll(/<STMTTRN>([\s\S]*?)(?=<STMTTRN>|<\/BANKTRANLIST>|<\/STMTRS>|$)/gi)];
  const parsed=transactions.map((match,index)=>{const block=match[1],read=tag=>((block.match(new RegExp(`<${tag}>([^\\r\\n<]+)`,'i'))||[])[1]||'').trim();const rawDate=read('DTPOSTED'),date=normalizeStatementDate(rawDate.slice(0,8)),amount=parseMoneyText(read('TRNAMT')),description=[read('NAME'),read('MEMO')].filter(Boolean).join(' · ')||read('FITID')||'Lançamento bancário';if(!date||!amount)return null;const classification=categorizePersonalTransaction(description,amount>0?'income':'expense');return {id:`ofx:${read('FITID')||`${date}:${amount}:${index}`}`,date,description,amount,kind:classification.kind,category:classification.category,source:'OFX',balance:null};}).filter(Boolean);
  const balanceMatch=String(text).match(/<LEDGERBAL>[\s\S]*?<BALAMT>([^\r\n<]+)/i),dateMatch=String(text).match(/<LEDGERBAL>[\s\S]*?<DTASOF>([^\r\n<]+)/i);
  if(parsed.length&&balanceMatch){parsed[parsed.length-1].balance=parseMoneyText(balanceMatch[1]);parsed[parsed.length-1].balanceDate=normalizeStatementDate(String(dateMatch?.[1]||'').slice(0,8))||parsed[parsed.length-1].date;}
  return parsed;
}
async function importAlineStatement(file) {
  const status=$('#alineImportStatus');
  if(!file)return;
  if(file.size>5*1024*1024){status.textContent='O arquivo excede o limite de 5 MB.';return;}
  try {
    const text=await file.text();
    const parsed=/\.ofx$/i.test(file.name)||/<OFX/i.test(text)?parseOfxStatement(text):parseCsvStatement(text);
    if(!parsed.length)throw new Error('Não encontrei lançamentos válidos neste extrato.');
    if(parsed.length>5000)throw new Error('Este extrato tem mais de 5.000 lançamentos. Divida o arquivo por período.');
    const personal=profile().personal||(profile().personal={transactions:[],importedAt:'',sourceFiles:[]});
    const existing=new Set(personal.transactions.map(row=>row.id)); let added=0;
    parsed.forEach(row=>{if(!existing.has(row.id)){personal.transactions.push(row);existing.add(row.id);added++;}});
    personal.importedAt=new Date().toISOString();personal.sourceFiles=Array.isArray(personal.sourceFiles)?personal.sourceFiles:[];
    personal.sourceFiles.push({name:file.name,importedAt:personal.importedAt,rows:parsed.length,added});
    save();renderFinanceDashboard();status.textContent=`${added} lançamento${added===1?' importado':'s importados'} de ${file.name}.`;
    $('#alineStatementFile').value='';
  } catch(error) { status.textContent=error.message||'Não foi possível ler este extrato.'; }
}

const companyStatementKinds = {
  pending: 'Revisar identificação', revenue: 'Receita da empresa', operating: 'Despesa operacional',
  ad_pending: 'Anúncio · conta a confirmar', ad_this_business: 'Anúncio · este negócio',
  ad_other_business: 'Anúncio · outro negócio', tax: 'Imposto', investment: 'Investimento / reserva',
  owner_draw: 'Pró-labore / retirada', internal: 'Transferência interna', non_business: 'Pessoal / não empresarial'
};
function normalizedFinanceText(value='') { return String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(); }
function classifyCompanyTransaction(description, amount, business) {
  const text=normalizedFinanceText(description);
  if (/meta|facebook|instagram ads|facebook ads/.test(text)) return 'ad_pending';
  if (/ant[oô]nio bastos|antonio bastos|presente familiar|ajuda familiar/.test(text)) return 'non_business';
  if (/transferencia entre|transferencia propria|pagamento de fatura|pagamento cartao|carga cartao|recarga cartao|asaas card/.test(text)) return 'internal';
  if (/das|darf|imposto|tributo|gps/.test(text)) return 'tax';
  if (/mercado pago|investimento|aplicacao|reserva|aporte/.test(text)) return 'investment';
  if (/pro.?labore|salario|nubank/.test(text)) return 'owner_draw';
  if (/santander/.test(text)) return 'owner_draw';
  if (amount>0) {
    if (business==='diva' && /reuniao garantida|curso|venda|asaas/.test(text)) return 'revenue';
    const matches=(profile().clients||[]).filter(client=>{const name=normalizedFinanceText(client.name).trim();return name.length>2&&text.includes(name);});
    return matches.length===1?'revenue':'pending';
  }
  if (/openai|chatgpt|claude|clickup|adobe|canva|google workspace|ebanx|fernanda|karina|contabilidade|software|assinatura/.test(text)) return 'operating';
  return 'pending';
}
function companyTransactions(business) {
  const p=state.profiles[business];
  if (!p.statementImport || typeof p.statementImport!=='object') p.statementImport={transactions:[],importedAt:'',sourceFiles:[]};
  if (!Array.isArray(p.statementImport.transactions)) p.statementImport.transactions=[];
  if (!Array.isArray(p.statementImport.sourceFiles)) p.statementImport.sourceFiles=[];
  return p.statementImport.transactions;
}
async function readCompanyStatementFile(file) {
  const bytes=await file.arrayBuffer();
  try { return new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
  catch { return new TextDecoder('windows-1252').decode(bytes); }
}
function companyAdsLedger(business) {
  const ledger=state.externalSync?.adSpend?.[business];
  return Array.isArray(ledger)?ledger:[];
}
function renderCompanyStatementPanel(business) {
  const prefix=business==='oficina'?'oficina':'diva', profileData=state.profiles[business];
  const input=$(`#${prefix}StatementFile`), status=$(`#${prefix}StatementStatus`), ref=$(`#${prefix}AdsReference`), summary=$(`#${prefix}StatementSummary`), body=$(`#${prefix}StatementRows`);
  if(!input||!status||!ref||!summary||!body)return;
  const transactions=companyTransactions(business), ledger=companyAdsLedger(business);
  const sheetName=business==='oficina'?'OFICINA Financeiro':'DIVA REBEL';
  const adTx=transactions.filter(row=>String(row.category).startsWith('ad_'));
  const byMonth=new Map(); adTx.forEach(row=>{const month=String(row.date||'').slice(0,7);if(!/^\d{4}-\d{2}$/.test(month))return;const item=byMonth.get(month)||{pending:0,assigned:0,other:0};const amount=Math.abs(Number(row.amount)||0);if(row.category==='ad_pending')item.pending+=amount;if(row.category==='ad_this_business')item.assigned+=amount;if(row.category==='ad_other_business')item.other+=amount;byMonth.set(month,item);});
  const sheetByMonth=new Map(ledger.map(row=>[row.month,row]));
  const comparedMonths=[...new Set([...sheetByMonth.keys(),...byMonth.keys()])].sort();
  const ledgerRows=comparedMonths.map(month=>{const sheet=sheetByMonth.get(month),local=byMonth.get(month)||{pending:0,assigned:0,other:0};return `<div><strong>${escapeHtml(month)}</strong>: planilha ${sheet?money(sheet.amount):'sem linha deste m&ecirc;s'} (${escapeHtml(sheet?.source||sheetName)}); extrato marcado para este neg&oacute;cio ${money(local.assigned)}; an&uacute;ncio do cart&atilde;o aguardando atribui&ccedil;&atilde;o ${money(local.pending)}${local.other?`; marcado para o outro painel ${money(local.other)}`:''}.</div>`;});
  ref.innerHTML=`<strong>Conferência de tráfego · fonte: ${escapeHtml(sheetName)}</strong><div>O cartão é compartilhado. Compras Meta/Facebook do extrato ficam sem atribuição até você classificá-las; os valores da aba desta empresa são exibidos por mês e não são inferidos pelo cartão.</div>${ledgerRows.join('')||'<div>Não há referência mensal de anúncios sincronizada desta aba.</div>'}${state.externalSync?.adSpendUpdatedAt?`<small>Sincronizado ${escapeHtml(new Date(state.externalSync.adSpendUpdatedAt).toLocaleString('pt-BR'))}.</small>`:''}`;
  const selectedMonth=business==='oficina'?($('#officeFinancePeriod')?.value||'2026'):($('#divaFinancePeriod')?.value||'2026');
  const rows=transactions.filter(row=>selectedMonth==='2026'||String(row.date||'').startsWith(selectedMonth)).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const total=category=>rows.filter(row=>row.category===category).reduce((sum,row)=>sum+Math.abs(Number(row.amount)||0),0);
  const revenue=rows.filter(row=>row.category==='revenue').reduce((sum,row)=>sum+Number(row.amount||0),0), expenses=total('operating'), adSpend=total('ad_this_business'), open=rows.filter(row=>['pending','ad_pending'].includes(row.category)).reduce((sum,row)=>sum+Math.abs(Number(row.amount)||0),0);
  const taxes=total('tax');
  summary.innerHTML=[['Receitas identificadas',money(revenue)],['Despesas operacionais',money(expenses)],['Anúncios deste negócio',money(adSpend)],['Resultado estimado · pré-impostos',money(revenue-expenses-adSpend)],['Impostos separados',money(taxes)],['A revisar',money(open)]].map(([label,value])=>`<div><span>${label}</span><strong>${value}</strong></div>`).join('');
  const selectedName=business==='oficina'?'Oficina':'Diva Rebel';
  status.textContent=profileData.statementImport.importedAt?`Último arquivo processado ${new Date(profileData.statementImport.importedAt).toLocaleString('pt-BR')}. Dados separados do painel ${selectedName}.`:`CSV ou OFX · até 5 MB por arquivo; até 5.000 lançamentos.`;
  body.innerHTML=rows.slice(0,300).map(row=>`<tr><td>${formatDate(row.date)}</td><td>${escapeHtml(row.description)}</td><td><select data-company-statement-class data-business="${business}" data-row-id="${escapeHtml(row.id)}" aria-label="Classificação do lançamento"><option value="pending">${companyStatementKinds.pending}</option>${Object.entries(companyStatementKinds).filter(([key])=>key!=='pending').map(([key,label])=>`<option value="${key}" ${row.category===key?'selected':''}>${label}</option>`).join('')}</select></td><td class="${row.amount<0?'negative':''}">${money(row.amount)}</td></tr>`).join('')||'<tr class="statement-empty"><td colspan="4">Carregue um extrato CSV ou OFX para revisar os lançamentos deste painel.</td></tr>';
  if(input.dataset.bound!=='true'){input.dataset.bound='true';input.addEventListener('change',event=>importCompanyStatement(business,event.currentTarget.files?.[0]));}
}
async function importCompanyStatement(business,file) {
  if(!file)return;
  const prefix=business==='oficina'?'oficina':'diva',status=$(`#${prefix}StatementStatus`),input=$(`#${prefix}StatementFile`);
  if(file.size>5*1024*1024){status.textContent='O arquivo excede o limite de 5 MB.';input.value='';return;}
  try {
    const text=await readCompanyStatementFile(file),parsed=/\.ofx$/i.test(file.name)||/<OFX/i.test(text)?parseOfxStatement(text):parseCsvStatement(text);
    if(!parsed.length)throw new Error('Não encontrei lançamentos válidos neste extrato.');
    if(parsed.length>5000)throw new Error('Este extrato excede 5.000 lançamentos. Divida-o por período.');
    const p=state.profiles[business],store=p.statementImport||(p.statementImport={transactions:[],importedAt:'',sourceFiles:[]}),existing=new Set(store.transactions.map(row=>row.id));let added=0;
    const next=parsed.map(row=>({...row,id:`${business}:${row.id}`,category:classifyCompanyTransaction(row.description,row.amount,business)})).filter(row=>!existing.has(row.id));
    next.forEach(row=>{store.transactions.push(row);existing.add(row.id);added++;});
    const priorImportedAt=store.importedAt,importedAt=new Date().toISOString();store.importedAt=importedAt;store.sourceFiles.push({name:String(file.name).slice(0,180),importedAt,rows:parsed.length,added});
    if(JSON.stringify(state).length>1400000){store.transactions=store.transactions.filter(row=>!next.some(item=>item.id===row.id));store.sourceFiles.pop();store.importedAt=priorImportedAt;throw new Error('O armazenamento está próximo do limite seguro. Remova lançamentos duplicados ou importe um período menor.');}
    save();renderFinanceDashboard();status.textContent=`${added} lançamento${added===1?' importado':'s importados'} de ${file.name}. Confira as sugestões antes de usá-las no resultado.`;input.value='';
  } catch(error){status.textContent=error.message||'Não foi possível ler este extrato.';input.value='';}
}
document.addEventListener('change',event=>{
  const select=event.target.closest('[data-company-statement-class]');if(!select)return;
  const business=select.dataset.business,record=companyTransactions(business).find(row=>row.id===select.dataset.rowId);if(!record)return;
  record.category=select.value;save();renderFinanceDashboard();
});

function renderStructure() {
  const c = profile().config, m = calculate();
  $('#structuralCost').textContent = wholeMoney(m.fixed);
  $('#minimumRevenue').textContent = wholeMoney(m.revenue);
  const parts = [];
  if (num(c.taxRate)) parts.push(`${c.taxRate}% de imposto`);
  if (num(c.profitMargin)) parts.push(`${c.profitMargin}% de lucro`);
  if (num(c.safetyReserve)) parts.push(`${c.safetyReserve}% de reserva`);
  if (num(c.riskBuffer)) parts.push(`${c.riskBuffer}% de folga`);
  $('#structureExplanation').textContent = m.fixed ? `Para cobrir ${wholeMoney(m.fixed)} em custos e preservar ${parts.join(', ') || 'a operação'}, a empresa precisa faturar pelo menos ${wholeMoney(m.revenue)} por mês.` : 'Preencha os valores acima para ver a composição.';
}

function renderTime() {
  const p = profile(), m = calculate();
  $('#productiveHours').textContent = `${m.deliveryHours.toFixed(1).replace('.', ',')}h`;
  $('#deliveryHours').textContent = `${m.deliveryHours.toFixed(1).replace('.', ',')}h`;
  $('#adminHours').textContent = `${m.adminHours.toFixed(1).replace('.', ',')}h`;
  $('#deliveryTrack').style.width = `${m.productive ? m.deliveryHours / m.productive * 100 : 0}%`;
  $('#costHour').textContent = money(m.costHour); $('#healthyHour').textContent = money(m.healthyHour);
  const invisible = Object.values(p.time).reduce((a,b) => a + num(b), 0);
  $('#timeInsight').textContent = invisible > m.adminHours && m.adminHours > 0 ? `Você registrou ${invisible.toFixed(1)}h de tarefas invisíveis, acima das ${m.adminHours.toFixed(1)}h reservadas. Reduza a entrega disponível ou aumente a faixa de gestão.` : invisible ? `Você já mapeou ${invisible.toFixed(1)}h mensais de trabalho invisível. Isso protege sua precificação.` : 'Registre o tempo invisível para não cobrar apenas pela execução.';
}

function renderOffers() {
  const p = profile(), metrics = calculate();
  $('#offerGrid').innerHTML = p.offers.map(offer => {
    const prices = offerPrices(offer, metrics);
    return `<article class="offer-card"><div class="offer-card-head"><div><h3>${escapeHtml(offer.name)}</h3><p>${escapeHtml(offer.deliverables || 'Defina as entregas desta oferta.')}</p></div><button class="icon-btn" data-edit-offer="${offer.id}" aria-label="Editar oferta">•••</button></div><div class="offer-prices"><div><span>Preço mínimo</span><strong>${wholeMoney(prices.floor)}</strong></div><div><span>Preço saudável</span><strong>${wholeMoney(prices.healthy)}</strong></div><div><span>Preço estratégico</span><strong>${wholeMoney(prices.strategic)}</strong></div></div><div class="offer-meta"><span>${num(offer.hours)}h/cliente</span><span>${num(offer.risk)}% risco</span><span>${num(offer.premium)}% valor</span></div><div class="offer-actions"><button data-edit-offer="${offer.id}">Editar</button><button data-delete-offer="${offer.id}">Excluir</button></div></article>`;
  }).join('') || '<div class="empty-state"><div>▦</div><h3>Nenhuma oferta</h3><p>Crie uma oferta para começar a precificar.</p></div>';
  $('#mixRows').innerHTML = p.offers.map(offer => { const pr = offerPrices(offer, metrics); return `<div class="mix-row"><span>${escapeHtml(offer.name)}</span><small>${wholeMoney(pr.healthy)} cada</small><input type="number" min="0" step="1" value="${num(offer.mix)}" data-mix="${offer.id}" aria-label="Quantidade de ${escapeHtml(offer.name)}"><strong>${wholeMoney(pr.healthy * num(offer.mix))}</strong></div>`; }).join('');
  renderMix(); renderOfferSelect();
}

function renderMix() {
  const p = profile(), m = calculate();
  let revenue = 0, hours = 0;
  p.offers.forEach(offer => { const count = num(offer.mix); const prices = offerPrices(offer, m); revenue += prices.healthy * count; hours += num(offer.hours) * count; });
  const capacityPct = m.deliveryHours ? hours / m.deliveryHours * 100 : 0;
  $('#mixRevenue').textContent = wholeMoney(revenue); $('#mixHours').textContent = `${hours.toFixed(1).replace('.', ',')}h`; $('#mixCapacity').textContent = pct(capacityPct);
  $('#mixResult').textContent = !m.deliveryHours ? 'Configure o tempo' : hours > m.deliveryHours ? 'Exige delegação' : revenue >= m.revenue ? 'Meta alcançada' : 'Abaixo da meta';
}

function renderOfferSelect() {
  $('#clientOffer').innerHTML = profile().offers.map(o => `<option value="${o.id}">${escapeHtml(o.name)}</option>`).join('') || '<option value="">Sem oferta</option>';
}

function renderClients() {
  const p = profile(), m = calculate(), list = $('#clientList');
  list.innerHTML = p.clients.map(client => {
    const offer = p.offers.find(o => o.id === client.offer);
    const tax = num(client.price) * num(p.config.taxRate) / 100;
    const available = Math.max(0, num(client.price) - tax - num(client.directCost));
    const invest = available * num(p.splits.invest) / 100;
    const prolabore = available * num(p.splits.prolabore) / 100;
    const cash = available * num(p.splits.cash) / 100;
    const profit = num(client.price) - tax - num(client.directCost) - num(client.hours) * m.costHour;
    const margin = num(client.price) ? profit / num(client.price) * 100 : 0;
    const status = margin < 0 ? ['bad','Prejuízo'] : margin < num(p.config.profitMargin) ? ['warn','Atenção'] : ['good','Saudável'];
    return `<article class="client-card"><div class="client-row"><div class="client-name"><span>${state.activeBusiness === 'diva' ? 'ALUNA / VENDA' : 'CLIENTE'}</span><strong>${escapeHtml(client.name)}</strong></div><div><span>OFERTA</span><strong>${escapeHtml(offer?.name || 'Personalizada')}</strong></div><div><span>VALOR</span><strong>${wholeMoney(client.price)}</strong></div><div><span>HORAS</span><strong>${num(client.hours)}h</strong></div><div><span>VALOR/HORA</span><strong>${money(num(client.hours) ? num(client.price)/num(client.hours) : 0)}</strong></div><div><span>MARGEM</span><strong>${pct(margin)}</strong></div><strong class="profit-status ${status[0]}">${status[1]}</strong><div class="client-row-actions"><button class="icon-btn" data-edit-client="${client.id}" aria-label="Editar registro">✎</button><button class="icon-btn danger-link" data-delete-client="${client.id}" aria-label="Excluir registro">×</button></div></div><div class="client-allocation"><div><span>DISPONÍVEL PARA DIVIDIR</span><strong>${money(available)}</strong><small>após ${money(tax)} de imposto e ${money(client.directCost)} de custo direto</small></div><div class="allocation-item invest-item"><span>INVESTIMENTO ${num(p.splits.invest)}%</span><strong>${money(invest)}</strong></div><div class="allocation-item prolabore-item"><span>PRÓ-LABORE ${num(p.splits.prolabore)}%</span><strong>${money(prolabore)}</strong></div><div class="allocation-item cash-item"><span>CAIXA ${num(p.splits.cash)}%</span><strong>${money(cash)}</strong></div></div></article>`;
  }).join('');
  $('#clientEmpty').style.display = p.clients.length ? 'none' : 'block';
}

function renderReceipts() {
  const p = profile(), split = p.splits, valid = num(split.invest)+num(split.prolabore)+num(split.cash) === 100;
  const totalEl = $('#splitTotal'); totalEl.textContent = `${num(split.invest)+num(split.prolabore)+num(split.cash)}%`; totalEl.classList.toggle('invalid', !valid);
  const totals = p.receipts.reduce((acc,r) => { Object.keys(acc).forEach(k => acc[k] += num(r[k])); return acc; }, { gross:0,tax:0,invest:0,prolabore:0,cash:0 });
  $('#receiptGrossTotal').textContent=wholeMoney(totals.gross); $('#receiptTaxTotal').textContent=wholeMoney(totals.tax); $('#receiptInvestTotal').textContent=wholeMoney(totals.invest); $('#receiptProlaboreTotal').textContent=wholeMoney(totals.prolabore); $('#receiptCashTotal').textContent=wholeMoney(totals.cash);
  $('#receiptList').innerHTML = p.receipts.slice().reverse().map(r => `<article class="receipt-row"><div class="source"><span>${formatDate(r.date)}</span><strong>${escapeHtml(r.source)}</strong></div><div><span>RECEBIDO</span><strong>${wholeMoney(r.gross)}</strong></div><div><span>IMPOSTO</span><strong>${wholeMoney(r.tax)}</strong></div><div><span>INVESTIMENTO</span><strong>${wholeMoney(r.invest)}</strong></div><div><span>PRÓ-LABORE</span><strong>${wholeMoney(r.prolabore)}</strong></div><div><span>CAIXA</span><strong>${wholeMoney(r.cash)}</strong></div><button class="icon-btn danger-link" data-delete-receipt="${r.id}" aria-label="Excluir recebimento">×</button></article>`).join('');
  $('#receiptEmpty').style.display = p.receipts.length ? 'none' : 'block';
  renderDashboard();
}

function renderAll() { renderStructure(); renderTime(); renderOffers(); renderClients(); renderReceipts(); renderDashboard(); renderFinanceDashboard(); window.DEVILPaymentCalendar?.render(); }

function openOfferModal(id = '') {
  const form = $('#offerForm'); form.reset();
  const offer = profile().offers.find(o => o.id === id);
  $('#offerModalTitle').textContent = offer ? 'Editar oferta' : 'Nova oferta';
  form.elements.id.value = offer?.id || '';
  form.elements.name.value = offer?.name || '';
  form.elements.deliverables.value = offer?.deliverables || '';
  form.elements.hours.value = offer?.hours || '';
  form.elements.directCost.value = offer?.directCost || '';
  form.elements.risk.value = offer?.risk ?? 10;
  form.elements.premium.value = offer?.premium ?? 20;
  $('#offerModal').classList.add('open'); $('#offerModal').setAttribute('aria-hidden','false');
  setTimeout(() => form.elements.name.focus(), 50);
}

function closeOfferModal() { $('#offerModal').classList.remove('open'); $('#offerModal').setAttribute('aria-hidden','true'); }
function resetClientForm() {
  const form = $('#clientForm');
  form.reset(); form.elements.id.value = '';
  $('#saveClientBtn').textContent = 'Adicionar';
  $('#cancelClientEdit').hidden = true;
  applyBusinessCopy(); renderOfferSelect();
}
function editClient(id) {
  const client = profile().clients.find(item => item.id === id);
  if (!client) return;
  const form = $('#clientForm');
  form.elements.id.value = client.id;
  form.elements.name.value = client.name || '';
  form.elements.offer.value = client.offer || '';
  form.elements.price.value = num(client.price);
  form.elements.hours.value = num(client.hours);
  form.elements.directCost.value = num(client.directCost);
  $('#addClientTitle').textContent = state.activeBusiness === 'diva' ? 'Editar aluna ou venda' : 'Editar cliente';
  $('#saveClientBtn').textContent = 'Salvar alterações';
  $('#cancelClientEdit').hidden = false;
  form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  setTimeout(() => form.elements.name.focus(), 250);
}
function escapeHtml(value='') { const div=document.createElement('div'); div.textContent=String(value); return div.innerHTML; }
function formatDate(value) { if(!value) return ''; return new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC'}).format(new Date(`${value}T00:00:00Z`)); }
function toast(message) { const el=$('#toast'); el.textContent=message; el.classList.add('show'); setTimeout(()=>el.classList.remove('show'),2200); }

document.addEventListener('click', event => {
  const theme = event.target.closest('[data-theme-choice]'); if(theme) setTheme(theme.dataset.themeChoice);
  const nav = event.target.closest('[data-view]'); if(nav) setView(nav.dataset.view);
  const go = event.target.closest('[data-go]'); if(go) setView(go.dataset.go);
  const business = event.target.closest('[data-business]'); if(business) setBusiness(business.dataset.business);
  const edit = event.target.closest('[data-edit-offer]'); if(edit) openOfferModal(edit.dataset.editOffer);
  const editClientButton = event.target.closest('[data-edit-client]'); if(editClientButton) editClient(editClientButton.dataset.editClient);
  const delOffer = event.target.closest('[data-delete-offer]');
  if(delOffer && confirm('Excluir esta oferta? Os clientes continuam salvos como oferta personalizada.')) { profile().offers = profile().offers.filter(o=>o.id!==delOffer.dataset.deleteOffer); save(); renderAll(); }
  const delClient = event.target.closest('[data-delete-client]');
  if(delClient && confirm('Excluir este cliente do diagnóstico?')) { profile().clients = profile().clients.filter(c=>c.id!==delClient.dataset.deleteClient); save(); renderAll(); }
  const delReceipt = event.target.closest('[data-delete-receipt]');
  if(delReceipt && confirm('Excluir este recebimento do histórico?')) { profile().receipts = profile().receipts.filter(r=>r.id!==delReceipt.dataset.deleteReceipt); save(); renderAll(); }
});

$$('.nav-item').forEach(btn => btn.addEventListener('click', () => setView(btn.dataset.view)));
$$('.business-btn').forEach(btn => btn.addEventListener('click', () => setBusiness(btn.dataset.business)));
$$('[data-field]').forEach(input => input.addEventListener('input', () => { profile().config[input.dataset.field] = input.type==='checkbox' ? input.checked : num(input.value); save(); renderAll(); }));
$$('[data-time]').forEach(input => input.addEventListener('input', () => { profile().time[input.dataset.time] = num(input.value); save(); renderTime(); }));
$$('[data-split]').forEach(input => input.addEventListener('input', () => { profile().splits[input.dataset.split] = num(input.value); save(); renderReceipts(); }));

$('#mobileMenu').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
$('#officeFinancePeriod').addEventListener('change', event => { financePeriods.oficina=event.target.value; renderFinanceDashboard(); });
$('#divaFinancePeriod').addEventListener('change', event => { financePeriods.diva=event.target.value; renderFinanceDashboard(); });
$('#alineFinancePeriod').addEventListener('change', event => { financePeriods.aline=event.target.value; renderFinanceDashboard(); });
$('#alineStatementFile').addEventListener('change', event => importAlineStatement(event.target.files?.[0]));
$('#exportBtn').addEventListener('click', () => window.print());
$('#addOfferBtn').addEventListener('click', () => openOfferModal());
$('#closeOfferModal').addEventListener('click', closeOfferModal);
$('#offerModal').addEventListener('click', e => { if(e.target === $('#offerModal')) closeOfferModal(); });
document.addEventListener('keydown', e => { if(e.key==='Escape') closeOfferModal(); });

$('#offerForm').addEventListener('submit', event => {
  event.preventDefault(); const f = new FormData(event.currentTarget); const id=f.get('id') || crypto.randomUUID(); const existing=profile().offers.find(o=>o.id===id);
  const data={id,name:String(f.get('name')).trim(),deliverables:String(f.get('deliverables')).trim(),hours:num(f.get('hours')),directCost:num(f.get('directCost')),risk:num(f.get('risk')),premium:num(f.get('premium')),mix:existing?.mix||0};
  if(existing) Object.assign(existing,data); else profile().offers.push(data); save(); closeOfferModal(); renderAll(); toast('Oferta salva');
});

$('#clientForm').addEventListener('submit', event => {
  event.preventDefault();
  const f = new FormData(event.currentTarget), id = String(f.get('id') || ''), existing = profile().clients.find(item => item.id === id);
  const data = { id: id || crypto.randomUUID(), name:String(f.get('name')).trim(), offer:String(f.get('offer')), price:num(f.get('price')), hours:num(f.get('hours')), directCost:num(f.get('directCost')) };
  if (existing) Object.assign(existing, data); else profile().clients.push(data);
  const wasEditing = Boolean(existing); resetClientForm(); save(); renderAll(); toast(wasEditing ? 'Alterações salvas' : 'Registro adicionado');
});

$('#cancelClientEdit').addEventListener('click', resetClientForm);

$('#clientOffer').addEventListener('change', event => {
  const offer = profile().offers.find(item => item.id === event.target.value);
  if (!offer) return;
  const form = $('#clientForm');
  form.elements.hours.value = num(offer.hours) || '';
  form.elements.directCost.value = num(offer.directCost) || '';
});

$('#receiptForm').addEventListener('submit', event => {
  event.preventDefault(); const p=profile(), f=new FormData(event.currentTarget), total=num(p.splits.invest)+num(p.splits.prolabore)+num(p.splits.cash);
  if(total!==100){toast('A regra de distribuição precisa somar 100%');return;}
  const gross=num(f.get('gross')), directCost=num(f.get('directCost')), tax=gross*num(p.config.taxRate)/100, net=Math.max(0,gross-tax-directCost);
  p.receipts.push({id:crypto.randomUUID(),source:String(f.get('source')).trim(),date:String(f.get('date')),gross,directCost,tax,net,invest:net*num(p.splits.invest)/100,prolabore:net*num(p.splits.prolabore)/100,cash:net*num(p.splits.cash)/100});
  event.currentTarget.reset(); event.currentTarget.elements.date.value=new Date().toISOString().slice(0,10); save(); renderAll(); toast('Recebimento organizado');
});

$('#mixRows').addEventListener('input', event => { if(!event.target.matches('[data-mix]'))return; const offer=profile().offers.find(o=>o.id===event.target.dataset.mix); if(offer){offer.mix=num(event.target.value);save();renderOffers();} });

$('#receiptForm').elements.date.value = new Date().toISOString().slice(0,10);
window.DEVILPaymentCalendar?.configure({
  getState: () => state,
  getProfile: profile,
  getBusiness: () => state.activeBusiness,
  save,
  saveNow: () => { if (cloudSaveTimer) { clearTimeout(cloudSaveTimer); cloudSaveTimer = 0; } return cloudRequest('save', JSON.stringify(state)); },
  cloudRequest,
  getCredential: () => googleCredential,
  toast,
  money,
  escapeHtml,
  formatDate
});
setBusiness(state.activeBusiness || 'oficina');
setView(state.activeView || 'dashboard');

