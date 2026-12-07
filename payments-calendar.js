(() => {
  let context = null;
  let monthCursor = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  let operationInProgress = false;
  const waitingForSave = new Map();
  const waitingForCalendar = new Map();
  const $ = selector => document.querySelector(selector);

  const dayKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const escape = value => context?.escapeHtml ? context.escapeHtml(value) : String(value || '');
  const formatDate = value => value ? new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`)) : '';
  const getProfile = business => context?.getState()?.profiles?.[business];
  const ensurePayments = profile => {
    if (profile && !Array.isArray(profile.payments)) profile.payments = [];
    return profile?.payments || [];
  };

  function configure(value) {
    context = value;
    render();
  }

  function render() {
    if (!context || !$('#paymentCalendarGrid')) return;
    const business = context.getBusiness();
    const payments = ensurePayments(context.getProfile());
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    $('#paymentMonthLabel').textContent = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(monthCursor);

    const first = new Date(year, month, 1);
    const start = new Date(year, month, 1 - ((first.getDay() + 6) % 7));
    const today = dayKey(new Date());
    $('#paymentCalendarGrid').innerHTML = Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      const key = dayKey(date);
      const items = payments.filter(item => item.date === key);
      const chips = items.slice(0, 2).map(item => {
        const amount = Number(item.amount) > 0 ? ` · ${escape(context.money(item.amount))}` : '';
        return `<button type="button" class="payment-chip ${key < today ? 'overdue' : ''}" data-edit-payment="${escape(item.id)}" title="${escape(item.title + amount)}">${escape(item.title)}</button>`;
      }).join('');
      const more = items.length > 2 ? `<span class="payment-more">+${items.length - 2} mais</span>` : '';
      const outside = date.getMonth() !== month;
      return `<div class="payment-day ${outside ? 'outside-month' : ''} ${key === today ? 'is-today' : ''} ${items.length ? 'has-payment' : ''}" role="gridcell">
        <button class="payment-day-add" type="button" data-add-payment-date="${key}" aria-label="Adicionar pagamento em ${formatDate(key)}">
          <span class="payment-day-number">${date.getDate()}<i></i></span>
        </button>
        <div class="payment-day-items">${chips}${more}</div>
      </div>`;
    }).join('');

    const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
    const rows = payments
      .filter(item => String(item.date || '').startsWith(monthKey))
      .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
    const total = rows.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    $('#paymentMonthSummary').textContent = `${rows.length} vencimento${rows.length === 1 ? '' : 's'} · total ${context.money(total)}`;
    $('#paymentListCount').textContent = `${rows.length} pagamento${rows.length === 1 ? '' : 's'}`;
    const pending = rows.filter(item => item.syncStatus !== 'synced').length;
    $('#paymentGoogleStatus').parentElement.classList.toggle('pending', pending > 0);
    $('#paymentGoogleStatus').textContent = pending
      ? `${pending} pagamento${pending === 1 ? '' : 's'} aguardando sincronização`
      : 'Pagamentos sincronizados com Google Agenda';

    $('#paymentList').innerHTML = rows.map(item => {
      const date = new Date(`${item.date}T12:00:00`);
      const dateLabel = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(date).replace('.', '');
      const status = item.syncStatus === 'synced' ? 'Google sincronizado'
        : item.syncStatus === 'error' ? 'Revisar sincronização'
        : item.syncStatus === 'saving' ? 'Salvando'
        : 'Pendente';
      const amount = Number(item.amount) > 0 ? context.money(item.amount) : 'Valor não informado';
      const notes = item.notes ? `<small>${escape(item.notes)}</small>` : '';
      const error = item.syncError ? `<small class="danger-link">${escape(item.syncError)}</small>` : '';
      return `<article class="payment-row">
        <div class="payment-date-badge"><small>${escape(dateLabel)}</small><strong>${String(date.getDate()).padStart(2, '0')}</strong></div>
        <div class="payment-main"><strong>${escape(item.title)}</strong><span>${formatDate(item.date)} · ${escape(amount)}</span>${notes}${error}</div>
        <span class="payment-status ${item.syncStatus === 'synced' ? '' : 'pending'}">${status}</span>
        <div class="payment-row-actions">
          <button class="icon-btn" type="button" data-edit-payment="${escape(item.id)}" aria-label="Editar pagamento">✎</button>
          <button class="icon-btn" type="button" data-retry-payment="${escape(item.id)}" aria-label="Sincronizar pagamento" title="Sincronizar com Google Agenda">↻</button>
          <button class="icon-btn danger-link" type="button" data-delete-payment="${escape(item.id)}" aria-label="Excluir pagamento">×</button>
        </div>
      </article>`;
    }).join('');
    $('#paymentEmpty').style.display = rows.length ? 'none' : 'block';
    $('#paymentEmpty').querySelector('h3').textContent = business === 'aline'
      ? 'Nenhum pagamento pessoal neste mês'
      : 'Nenhum pagamento neste mês';
  }

  function openModal(id = '', date = '') {
    const form = $('#paymentForm');
    const item = ensurePayments(context.getProfile()).find(row => row.id === id);
    form.reset();
    form.elements.id.value = item?.id || '';
    form.elements.title.value = item?.title || '';
    form.elements.date.value = item?.date || date || dayKey(new Date());
    form.elements.amount.value = item?.amount ?? '';
    form.elements.notes.value = item?.notes || '';
    $('#paymentModalTitle').textContent = item ? 'Editar pagamento' : 'Adicionar pagamento';
    $('#paymentModal').classList.add('open');
    $('#paymentModal').setAttribute('aria-hidden', 'false');
    setTimeout(() => form.elements.title.focus(), 30);
  }

  function closeModal() {
    $('#paymentModal').classList.remove('open');
    $('#paymentModal').setAttribute('aria-hidden', 'true');
  }

  function saveForm(event) {
    event.preventDefault();
    if (operationInProgress) return;
    if (!context?.getCredential?.()) {
      context.toast('Entre na conta autorizada para sincronizar pagamentos.');
      return;
    }
    const form = event.currentTarget;
    const data = new FormData(form);
    const business = context.getBusiness();
    const profile = context.getProfile();
    const id = String(data.get('id') || '');
    const title = String(data.get('title') || '').trim();
    const date = String(data.get('date') || '');
    const parsedDate = new Date(`${date}T12:00:00`);
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date) || dayKey(parsedDate) !== date) {
      context.toast('Informe o pagamento e uma data válida.');
      return;
    }
    const payments = ensurePayments(profile);
    const existing = payments.find(item => item.id === id);
    const item = {
      id: id || crypto.randomUUID(),
      title,
      date,
      amount: Math.max(0, Number(data.get('amount')) || 0),
      notes: String(data.get('notes') || '').trim(),
      calendarEventId: existing?.calendarEventId || '',
      syncStatus: 'saving',
      syncError: ''
    };
    if (existing) Object.assign(existing, item);
    else payments.push(item);
    operationInProgress = true;
    closeModal();
    render();
    const requestId = context.saveNow();
    waitingForSave.set(requestId, { business, paymentId: item.id });
  }

  function sendCalendarOperation(type, business, paymentId) {
    const item = ensurePayments(getProfile(business)).find(row => row.id === paymentId);
    if (!item) {
      operationInProgress = false;
      return;
    }
    const action = type === 'delete' ? 'paymentCalendarDelete' : 'paymentCalendarUpsert';
    const data = JSON.stringify({ business, payment: { id: item.id, title: item.title, date: item.date, amount: item.amount, notes: item.notes } });
    const requestId = context.cloudRequest(action, data);
    waitingForCalendar.set(requestId, { business, paymentId, type });
  }

  function setError(business, paymentId, message, rollbackDelete = false) {
    const item = ensurePayments(getProfile(business)).find(row => row.id === paymentId);
    if (item) {
      item.syncStatus = rollbackDelete ? 'synced' : 'error';
      item.syncError = rollbackDelete ? '' : String(message || 'Falha na sincronização.').slice(0, 180);
      if (!rollbackDelete) context.save();
    }
    operationInProgress = false;
    render();
    context.toast(rollbackDelete
      ? 'Não foi possível remover o lembrete do Google Agenda.'
      : 'O pagamento foi salvo, mas a sincronização falhou. Tente novamente.');
  }

  function handleCloudResult(result) {
    const saving = waitingForSave.get(result.requestId);
    if (saving) {
      waitingForSave.delete(result.requestId);
      if (!result.ok) {
        setError(saving.business, saving.paymentId, result.error);
        return true;
      }
      sendCalendarOperation('upsert', saving.business, saving.paymentId);
      return true;
    }
    const operation = waitingForCalendar.get(result.requestId);
    if (!operation) return false;
    waitingForCalendar.delete(result.requestId);
    if (!result.ok) {
      setError(operation.business, operation.paymentId, result.error, operation.type === 'delete');
      return true;
    }
    const profile = getProfile(operation.business);
    if (operation.type === 'delete') {
      if (profile) profile.payments = ensurePayments(profile).filter(item => item.id !== operation.paymentId);
    } else {
      const item = ensurePayments(profile).find(row => row.id === operation.paymentId);
      if (item) {
        item.calendarEventId = result.calendarEventId || '';
        item.syncStatus = 'synced';
        item.syncError = '';
      }
    }
    operationInProgress = false;
    context.save();
    render();
    context.toast(operation.type === 'delete' ? 'Pagamento removido' : 'Pagamento sincronizado com Google Agenda');
    return true;
  }

  function deletePayment(id) {
    const item = ensurePayments(context.getProfile()).find(row => row.id === id);
    if (!item || operationInProgress) return;
    if (!context.getCredential()) {
      context.toast('Entre na conta autorizada para sincronizar pagamentos.');
      return;
    }
    if (!confirm(`Remover “${item.title}” e o lembrete correspondente do Google Agenda?`)) return;
    operationInProgress = true;
    item.syncStatus = 'saving';
    render();
    sendCalendarOperation('delete', context.getBusiness(), id);
  }

  function retryPayment(id) {
    const item = ensurePayments(context.getProfile()).find(row => row.id === id);
    if (!item || operationInProgress) return;
    if (!context.getCredential()) {
      context.toast('Entre na conta autorizada para sincronizar pagamentos.');
      return;
    }
    operationInProgress = true;
    item.syncStatus = 'saving';
    item.syncError = '';
    render();
    const requestId = context.saveNow();
    waitingForSave.set(requestId, { business: context.getBusiness(), paymentId: id });
  }

  document.addEventListener('click', event => {
    if (event.target.closest('#paymentPrevMonth')) {
      monthCursor = new Date(monthCursor.getFullYear(), monthCursor.getMonth() - 1, 1);
      render();
      return;
    }
    if (event.target.closest('#paymentNextMonth')) {
      monthCursor = new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 1);
      render();
      return;
    }
    if (event.target.closest('#paymentTodayBtn')) {
      monthCursor = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
      render();
      return;
    }
    if (event.target.closest('#addPaymentBtn')) {
      openModal();
      return;
    }
    const day = event.target.closest('[data-add-payment-date]');
    if (day) {
      openModal('', day.dataset.addPaymentDate);
      return;
    }
    const edit = event.target.closest('[data-edit-payment]');
    if (edit) {
      openModal(edit.dataset.editPayment);
      return;
    }
    const retry = event.target.closest('[data-retry-payment]');
    if (retry) {
      retryPayment(retry.dataset.retryPayment);
      return;
    }
    const remove = event.target.closest('[data-delete-payment]');
    if (remove) {
      deletePayment(remove.dataset.deletePayment);
      return;
    }
    if (event.target.closest('#closePaymentModal, #cancelPaymentBtn') || event.target === $('#paymentModal')) closeModal();
  });

  $('#paymentForm')?.addEventListener('submit', saveForm);
  $('#paymentModal')?.addEventListener('click', event => {
    if (event.target === $('#paymentModal')) closeModal();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeModal();
  });

  window.DEVILPaymentCalendar = { configure, render, handleCloudResult };
})();
