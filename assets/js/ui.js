import { findRequestByDeal, getLocalDate, getMonitoring } from "./services.js";

const SECTION_LABELS = {
  sales: "Продажи",
  logistics: "Логистика",
  monitoring: "Мониторинг",
};

const REQUEST_LABELS = {
  NOT_SUBMITTED: "Не передана",
  NEW: "Ожидает принятия",
  IN_PROGRESS: "В работе",
  COMPLETED: "Завершена",
};

const FILTERS = [
  ["all", "Все"],
  ["NOT_SUBMITTED", "Не переданы"],
  ["NEW", "Ожидают принятия"],
  ["IN_PROGRESS", "В работе"],
  ["COMPLETED", "Завершены"],
  ["OVERDUE", "Просрочены"],
];

function node(tag, attributes = {}, children = []) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "className") element.className = value;
    else if (key === "text") element.textContent = value;
    else if (key === "value") element.value = value;
    else if (key === "disabled") element.disabled = Boolean(value);
    else if (key === "dataset") Object.assign(element.dataset, value);
    else if (value === true) element.setAttribute(key, "");
    else element.setAttribute(key, value);
  }
  for (const child of Array.isArray(children) ? children : [children]) {
    if (child instanceof Node) element.append(child);
    else if (child !== null && child !== undefined) element.append(document.createTextNode(String(child)));
  }
  return element;
}

function button(label, action, { className = "btn btn-outline-secondary", ...attributes } = {}) {
  return node("button", {
    type: "button",
    className,
    dataset: { action, ...attributes.dataset },
    ...Object.fromEntries(Object.entries(attributes).filter(([key]) => key !== "dataset")),
  }, label);
}

function sectionHeader(eyebrow, title, description) {
  return node("div", { className: "section-heading" }, [
    node("p", { className: "eyebrow", text: eyebrow }),
    node("h1", { text: title }),
    node("p", { className: "section-description", text: description }),
  ]);
}

function statusBadge(status, overdue = false) {
  const tone = overdue ? "badge-overdue" : {
    NOT_SUBMITTED: "badge-muted",
    NEW: "badge-coral",
    IN_PROGRESS: "badge-teal",
    COMPLETED: "badge-green",
  }[status] ?? "badge-muted";
  return node("span", { className: `status-badge ${tone}`, text: overdue ? "Просрочена" : REQUEST_LABELS[status] });
}

function formatDate(value) {
  if (!value) return "—";
  const [year, month, day] = value.split("-");
  return `${day}.${month}.${year}`;
}

function dealTableRow(deal, request, selected) {
  const row = node("tr", { className: selected ? "is-selected" : "" });
  row.append(
    node("td", {}, button(deal.title, "select-deal", {
      className: "table-link",
      dataset: { dealId: deal.id },
    })),
    node("td", { className: "mono" }, deal.vin),
    node("td", {}, deal.delivery_city),
    node("td", {}, formatDate(deal.scheduled_date)),
    node("td", {}, statusBadge(request?.status ?? "NOT_SUBMITTED")),
  );
  return row;
}

function renderSales(state, selectedDealId, createDealModalOpen) {
  const selectedId = state.deals.some((deal) => deal.id === selectedDealId)
    ? selectedDealId
    : state.deals[0]?.id;
  const selected = state.deals.find((deal) => deal.id === selectedId);
  const request = selected ? findRequestByDeal(state, selected.id) : null;
  const completed = request?.status === "COMPLETED";
  const wrapper = node("section", { className: "workspace-section" });
  wrapper.append(sectionHeader(
    "ПЕРЕДАЧА ИЗ ПРОДАЖ",
    "Сделки",
    "Изменяйте плановые данные и передавайте автомобиль в логистику.",
  ));

  const layout = node("div", { className: "split-layout" });
  const list = node("section", { className: "work-panel", "aria-labelledby": "deals-title" });
  list.append(
    node("div", { className: "panel-heading" }, [
      node("div", {}, [node("p", { className: "eyebrow", text: "ПОРТФЕЛЬ" }), node("h2", { id: "deals-title", text: "Активные сделки" })]),
      node("div", { className: "sales-actions" }, [
        node("span", { className: "quiet-count", text: String(state.deals.filter((deal) => deal.status === "ACTIVE").length) }),
        button("Создать сделку", "open-create-deal-modal", { className: "btn btn-coral" }),
      ]),
    ]),
  );
  const table = node("table", { className: "table data-table" });
  table.append(node("thead", {}, node("tr", {}, ["Сделка", "VIN", "Город", "План", "Передача"].map((label) => node("th", { scope: "col", text: label })))));
  const body = node("tbody");
  state.deals.filter((deal) => deal.status === "ACTIVE").forEach((deal) => body.append(dealTableRow(deal, findRequestByDeal(state, deal.id), deal.id === selectedId)));
  table.append(body);
  list.append(node("div", { className: "table-scroll" }, table));

  const detail = node("section", { className: "work-panel detail-panel", "aria-labelledby": "deal-detail-title" });
  if (!selected) {
    detail.append(node("p", { className: "empty-state", text: "Нет активных сделок." }));
  } else {
    detail.append(node("div", { className: "panel-heading" }, [
      node("div", {}, [node("p", { className: "eyebrow", text: "КАРТОЧКА СДЕЛКИ" }), node("h2", { id: "deal-detail-title", text: selected.title })]),
      statusBadge(request?.status ?? "NOT_SUBMITTED"),
    ]));
    detail.append(node("dl", { className: "detail-list" }, [
      node("div", {}, [node("dt", { text: "VIN" }), node("dd", { className: "mono", text: selected.vin })]),
      node("div", {}, [node("dt", { text: "Статус сделки" }), node("dd", { text: selected.status === "ACTIVE" ? "Активна" : selected.status })]),
      node("div", {}, [node("dt", { text: "Заявка" }), node("dd", { className: "mono", text: request?.id ?? "Не создана" })]),
    ]));

    const form = node("form", { className: "deal-form", dataset: { form: "save-deal", dealId: selected.id } });
    const cityLabel = node("label", { className: "form-label", for: "delivery-city", text: "Город доставки" });
    const cityInput = node("input", {
      id: "delivery-city", name: "delivery_city", className: "form-control", type: "text",
      value: selected.delivery_city, maxlength: "100", required: true, disabled: completed,
    });
    const dateLabel = node("label", { className: "form-label", for: "scheduled-date", text: "Плановая дата" });
    const dateInput = node("input", {
      id: "scheduled-date", name: "scheduled_date", className: "form-control", type: "date",
      value: selected.scheduled_date, required: true, disabled: completed,
    });
    const cityField = node("div", { className: "form-field" }, [cityLabel, cityInput]);
    const dateField = node("div", { className: "form-field" }, [dateLabel, dateInput]);
    form.append(node("div", { className: "form-grid" }, [cityField, dateField]));
    form.append(node("div", { className: "form-actions" }, [
      node("button", { type: "submit", className: "btn btn-dark", disabled: completed, text: "Сохранить данные" }),
      button("Передать в логистику", "handoff", {
        className: "btn btn-coral",
        dataset: { dealId: selected.id },
      }),
      ...(request ? [button("Открыть заявку в логистике", "open-request", {
        className: "btn btn-outline-secondary",
        dataset: { dealId: selected.id, requestId: request?.id },
      })] : []),
    ]));
    detail.append(form);
    if (completed) {
      detail.append(node("p", { className: "inline-note", text: "Завершённую передачу нельзя изменить." }));
    } else if (request?.status === "IN_PROGRESS" && request.change_pending) {
      detail.append(node("p", { className: "inline-note note-coral", text: "Логисту нужно подтвердить ознакомление с изменениями." }));
    }
  }
  layout.append(list, detail);
  const modal = node("div", {
    id: "create-deal-modal",
    className: createDealModalOpen ? "modal zeecar-modal show" : "modal zeecar-modal",
    role: "dialog",
    "aria-modal": createDealModalOpen ? "true" : "false",
    "aria-hidden": createDealModalOpen ? "false" : "true",
    "aria-labelledby": "create-deal-modal-title",
  });
  const form = node("form", { className: "create-deal-form", dataset: { form: "create-deal" } }, [
    node("div", { className: "modal-header" }, [
      node("div", {}, [
        node("p", { className: "eyebrow", text: "НОВАЯ СДЕЛКА" }),
        node("h2", { className: "modal-title", id: "create-deal-modal-title", text: "Создать сделку" }),
      ]),
      button("Закрыть", "close-create-deal-modal", { className: "modal-close" }),
    ]),
    node("div", { className: "modal-body" }, [
      node("div", { id: "create-deal-error", className: "notice notice-error", role: "alert", hidden: true }),
      node("div", { className: "form-field" }, [
        node("label", { className: "form-label", for: "new-deal-title", text: "Наименование сделки" }),
        node("input", { id: "new-deal-title", className: "form-control", name: "title", type: "text", maxlength: "255", required: true }),
      ]),
      node("div", { className: "form-field" }, [
        node("label", { className: "form-label", for: "new-deal-vin", text: "VIN автомобиля" }),
        node("input", { id: "new-deal-vin", className: "form-control mono", name: "vin", type: "text", minlength: "17", maxlength: "17", pattern: "[A-HJ-NPR-Za-hj-npr-z0-9]{17}", required: true }),
      ]),
      node("div", { className: "form-field" }, [
        node("label", { className: "form-label", for: "new-deal-city", text: "Город доставки" }),
        node("input", { id: "new-deal-city", className: "form-control", name: "delivery_city", type: "text", maxlength: "100", required: true }),
      ]),
      node("div", { className: "form-field" }, [
        node("label", { className: "form-label", for: "new-deal-date", text: "Плановая дата передачи" }),
        node("input", { id: "new-deal-date", className: "form-control", name: "scheduled_date", type: "date", required: true }),
      ]),
    ]),
    node("div", { className: "modal-footer" }, [
      button("Отмена", "close-create-deal-modal", { className: "btn btn-outline-secondary" }),
      node("button", { type: "submit", className: "btn btn-coral", text: "Создать сделку" }),
    ]),
  ]);
  modal.append(node("div", { className: "modal-dialog modal-dialog-centered" }, node("div", { className: "modal-content" }, form)));
  wrapper.append(layout, modal);
  return wrapper;
}

function renderLogistics(state, selectedRequestId) {
  const selectedId = state.logistics_requests.some((request) => request.id === selectedRequestId)
    ? selectedRequestId
    : state.logistics_requests[0]?.id;
  const selected = state.logistics_requests.find((request) => request.id === selectedId);
  const deal = selected ? state.deals.find((item) => item.id === selected.deal_id) : null;
  const wrapper = node("section", { className: "workspace-section" });
  wrapper.append(sectionHeader(
    "РАБОЧАЯ ОЧЕРЕДЬ",
    "Логистика",
    "Принимайте заявки, сверяйте актуальные данные сделки и отмечайте передачу.",
  ));

  const layout = node("div", { className: "split-layout logistics-layout" });
  const list = node("section", { className: "work-panel", "aria-labelledby": "requests-title" });
  list.append(node("div", { className: "panel-heading" }, [
    node("div", {}, [node("p", { className: "eyebrow", text: "ОЧЕРЕДЬ" }), node("h2", { id: "requests-title", text: "Заявки" })]),
    node("span", { className: "quiet-count", text: String(state.logistics_requests.length) }),
  ]));
  if (state.logistics_requests.length === 0) {
    list.append(node("p", { className: "empty-state", text: "Новых заявок пока нет." }));
  } else {
    const table = node("table", { className: "table data-table" });
    table.append(node("thead", {}, node("tr", {}, ["ID заявки", "Сделка / VIN", "Город", "План", "Статус", "Изменения"].map((label) => node("th", { scope: "col", text: label })))));
    const body = node("tbody");
    state.logistics_requests.forEach((request) => {
      const requestDeal = state.deals.find((item) => item.id === request.deal_id);
      const row = node("tr", { className: request.id === selectedId ? "is-selected" : "" });
      const dealCell = node("td", {}, [
        button(requestDeal?.title ?? "Сделка не найдена", "select-request", {
          className: "table-link", dataset: { requestId: request.id },
        }),
        node("span", { className: "table-subtext mono", text: requestDeal?.vin ?? "VIN недоступен" }),
      ]);
      const changeCell = node("td", {});
      if (request.change_pending) {
        changeCell.append(node("span", {
          className: "status-badge badge-gold change-list-badge",
          role: "alert",
          text: "Требует ознакомления",
        }));
      } else {
        changeCell.append(node("span", { className: "table-subtext", text: "Нет" }));
      }
      row.append(
        node("td", { className: "mono request-id-cell" }, request.id),
        dealCell,
        node("td", {}, requestDeal?.delivery_city ?? "—"),
        node("td", {}, formatDate(requestDeal?.scheduled_date)),
        node("td", {}, statusBadge(request.status)),
        changeCell,
      );
      body.append(row);
    });
    table.append(body);
    list.append(node("div", { className: "table-scroll" }, table));
  }

  const detail = node("section", { className: "work-panel detail-panel", "aria-labelledby": "request-detail-title" });
  if (!selected || !deal) {
    detail.append(node("p", { className: "empty-state", text: "Выберите заявку, чтобы открыть карточку." }));
  } else {
    detail.append(node("div", { className: "panel-heading" }, [
      node("div", {}, [node("p", { className: "eyebrow", text: "КАРТОЧКА ЗАЯВКИ" }), node("h2", { id: "request-detail-title", text: deal.title })]),
      statusBadge(selected.status),
    ]));
    if (selected.change_pending) {
      detail.append(node("div", { className: "change-alert", role: "alert" }, [
        node("strong", { text: "Данные сделки изменились" }),
        node("p", { text: "Проверьте актуальные город и дату, затем подтвердите ознакомление." }),
      ]));
    }
    detail.append(node("dl", { className: "detail-list request-data" }, [
      node("div", {}, [node("dt", { text: "ID заявки" }), node("dd", { className: "mono", text: selected.id })]),
      node("div", {}, [node("dt", { text: "ID сделки" }), node("dd", { className: "mono", text: selected.deal_id })]),
      node("div", {}, [node("dt", { text: "VIN" }), node("dd", { className: "mono", text: deal.vin })]),
      node("div", {}, [node("dt", { text: "Город доставки" }), node("dd", { text: deal.delivery_city })]),
      node("div", {}, [node("dt", { text: "Плановая дата" }), node("dd", { text: formatDate(deal.scheduled_date) })]),
    ]));
    const actions = node("div", { className: "form-actions" });
    if (selected.status === "NEW") {
      actions.append(button("Принять в работу", "accept-request", { className: "btn btn-dark", dataset: { requestId: selected.id } }));
    } else if (selected.status === "IN_PROGRESS") {
      if (selected.change_pending) {
        actions.append(button("Подтвердить ознакомление", "acknowledge", { className: "btn btn-teal", dataset: { requestId: selected.id } }));
      }
      actions.append(button("Завершить передачу", "complete-request", {
        className: "btn btn-outline-secondary",
        dataset: { requestId: selected.id },
        disabled: selected.change_pending,
      }));
    }
    if (actions.childElementCount > 0) detail.append(actions);
    detail.append(node("p", { className: "inline-note", text: `Создана: ${new Date(selected.created_at).toLocaleString("ru-RU")}` }));
  }
  layout.append(list, detail);
  wrapper.append(layout);
  return wrapper;
}

function filterRows(rows, filter) {
  if (filter === "OVERDUE") return rows.filter((row) => row.overdue);
  if (filter === "all") return rows;
  return rows.filter((row) => row.transferStatus === filter);
}

function renderMonitoring(state, monitorFilter, now) {
  const { rows, counts } = getMonitoring(state, now);
  const filtered = filterRows(rows, monitorFilter);
  const wrapper = node("section", { className: "workspace-section" });
  wrapper.append(sectionHeader(
    "КОНТРОЛЬ ПЕРЕДАЧ",
    "Мониторинг",
    "Сводка и сроки рассчитаны по текущим сделкам и связанным заявкам.",
  ));

  const metrics = [
    ["Всего активных", counts.active, "metric-ink"],
    ["Не переданы", counts.notSubmitted, "metric-muted"],
    ["Ожидают принятия", counts.new, "metric-coral"],
    ["В работе", counts.inProgress, "metric-teal"],
    ["Завершены", counts.completed, "metric-green"],
    ["Просрочены", counts.overdue, "metric-overdue"],
    ["Нужно ознакомление", counts.changePending, "metric-gold"],
  ];
  wrapper.append(node("div", { className: "metric-grid" }, metrics.map(([label, value, tone]) =>
    node("article", { className: `metric ${tone}` }, [
      node("p", { text: label }),
      node("strong", { text: String(value) }),
    ]),
  )));

  const panel = node("section", { className: "work-panel monitor-panel", "aria-labelledby": "monitor-table-title" });
  panel.append(node("div", { className: "monitor-heading" }, [
    node("div", {}, [node("p", { className: "eyebrow", text: "АКТИВНЫЕ АВТОМОБИЛИ" }), node("h2", { id: "monitor-table-title", text: "Состояние передач" })]),
    node("span", { className: "as-of", text: `На ${formatDate(getLocalDate(now))}` }),
  ]));
  const filterGroup = node("div", { className: "filter-group", role: "group", "aria-label": "Фильтр передач" });
  FILTERS.forEach(([value, label]) => filterGroup.append(button(label, "filter-monitor", {
    className: value === monitorFilter ? "filter-button is-active" : "filter-button",
    dataset: { filter: value },
    "aria-pressed": value === monitorFilter ? "true" : "false",
  })));
  panel.append(filterGroup);

  const table = node("table", { className: "table data-table monitor-table" });
  table.append(node("thead", {}, node("tr", {}, ["Сделка / VIN", "Город", "План", "Передача", "Заявка", "Контроль"].map((label) => node("th", { scope: "col", text: label })))));
  const body = node("tbody");
  if (filtered.length === 0) {
    body.append(node("tr", {}, node("td", { colspan: "6", className: "empty-state", text: "По выбранному фильтру записей нет." })));
  } else {
    filtered.forEach((row) => {
      const dealCell = node("td", {}, [node("strong", { text: row.deal.title }), node("span", { className: "table-subtext mono", text: row.deal.vin })]);
      const requestCell = node("td", { className: "mono" }, row.request?.id ?? "—");
      const markers = node("td", { className: "marker-cell" });
      if (row.overdue) markers.append(statusBadge(row.transferStatus, true));
      if (row.changePending) markers.append(node("span", { className: "status-badge badge-gold", text: "Изменения" }));
      if (!row.overdue && !row.changePending) markers.append(node("span", { className: "table-subtext", text: "—" }));
      const tableRow = node("tr", { className: row.overdue ? "row-overdue" : "" });
      tableRow.append(
        dealCell,
        node("td", {}, row.deal.delivery_city),
        node("td", {}, formatDate(row.deal.scheduled_date)),
        node("td", {}, statusBadge(row.transferStatus)),
        requestCell,
        markers,
      );
      body.append(tableRow);
    });
  }
  table.append(body);
  panel.append(node("div", { className: "table-scroll" }, table));
  wrapper.append(panel);
  return wrapper;
}

export function renderApp(root, { state, section, selectedDealId, selectedRequestId, monitorFilter, createDealModalOpen, notice, error, now = new Date() }) {
  const shell = node("div", { className: "app-shell" });
  const nav = node("nav", { className: "section-nav", role: "tablist", "aria-label": "Разделы портала" });
  Object.entries(SECTION_LABELS).forEach(([key, label]) => nav.append(node("button", {
    type: "button",
    className: section === key ? "nav-tab is-active" : "nav-tab",
    role: "tab",
    "aria-selected": section === key ? "true" : "false",
    dataset: { action: "navigate", section: key },
    text: label,
  })));
  shell.append(nav);
  if (error || notice) {
    shell.append(node("div", {
      className: error ? "notice notice-error" : "notice notice-success",
      role: error ? "alert" : "status",
      text: error ?? notice,
    }));
  }
  if (!state) {
    shell.append(node("section", { className: "recovery-panel" }, [
      node("p", { className: "eyebrow", text: "ДАННЫЕ НЕДОСТУПНЫ" }),
      node("h1", { text: "Не удалось открыть демо" }),
      node("p", { text: "Сохранённые данные не были изменены. Проверьте ошибку выше или сбросьте демонстрационные данные." }),
    ]));
  } else if (section === "sales") shell.append(renderSales(state, selectedDealId, createDealModalOpen));
  else if (section === "logistics") shell.append(renderLogistics(state, selectedRequestId));
  else shell.append(renderMonitoring(state, monitorFilter, now));
  root.replaceChildren(shell);
}
