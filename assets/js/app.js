import { createSeedData } from "./seed.js";
import { readState, writeState } from "./storage.js";
import {
  acceptRequest,
  acknowledgeChanges,
  completeRequest,
  createDeal,
  handoffDeal,
  updateDeal,
} from "./services.js";
import { renderApp } from "./ui.js";

const root = document.querySelector("#app-root");
let state = null;
let section = "sales";
let selectedDealId = null;
let selectedRequestId = null;
let monitorFilter = "all";
let createDealModalOpen = false;
let notice = null;
let error = null;

try {
  state = readState();
  if (state === null) {
    const seed = createSeedData();
    writeState(seed);
    state = seed;
    notice = "Демо-данные загружены.";
  }
} catch (cause) {
  error = `Не удалось загрузить данные: ${cause.message}`;
}

function render() {
  document.body.classList.toggle("modal-open", createDealModalOpen);
  renderApp(root, {
    state,
    section,
    selectedDealId,
    selectedRequestId,
    monitorFilter,
    createDealModalOpen,
    notice,
    error,
  });
}

function commit(operation, successMessage, onSuccess) {
  if (!state) return;
  try {
    const result = operation(state);
    if (result.state !== state) writeState(result.state);
    state = result.state;
    notice = typeof successMessage === "function" ? successMessage(result) : successMessage;
    onSuccess?.(result);
    error = null;
  } catch (cause) {
    const message = `Операция не выполнена: ${cause.message}`;
    if (createDealModalOpen) {
      const alert = document.querySelector("#create-deal-error");
      alert.hidden = false;
      alert.textContent = message;
      alert.scrollIntoView({ block: "nearest" });
      return;
    }
    error = message;
    notice = null;
  }
  render();
}

function resetDemo() {
  if (!window.confirm("Сбросить тестовые сделки и заявки? Текущее демо-состояние будет заменено.")) return;
  try {
    const seed = createSeedData();
    writeState(seed);
    state = seed;
    section = "sales";
    selectedDealId = null;
    selectedRequestId = null;
    monitorFilter = "all";
    createDealModalOpen = false;
    notice = "Демонстрационные данные восстановлены.";
    error = null;
  } catch (cause) {
    error = `Сброс не выполнен: ${cause.message}`;
    notice = null;
  }
  render();
}

document.addEventListener("click", (event) => {
  if (event.target.id === "create-deal-modal") {
    closeCreateDealModal();
    return;
  }
  const control = event.target.closest("[data-action]");
  if (!control) return;
  const { action } = control.dataset;

  if (action === "reset") {
    resetDemo();
  } else if (action === "navigate") {
    section = control.dataset.section;
    createDealModalOpen = false;
    notice = null;
    error = null;
    render();
  } else if (action === "open-create-deal-modal") {
    createDealModalOpen = true;
    notice = null;
    error = null;
    render();
    document.querySelector("#new-deal-title")?.focus();
  } else if (action === "close-create-deal-modal") {
    closeCreateDealModal();
  } else if (action === "select-deal") {
    selectedDealId = control.dataset.dealId;
    render();
  } else if (action === "select-request") {
    selectedRequestId = control.dataset.requestId;
    render();
  } else if (action === "filter-monitor") {
    monitorFilter = control.dataset.filter;
    render();
  } else if (action === "handoff") {
    commit((current) => handoffDeal(current, control.dataset.dealId), (result) =>
      result.created
        ? `Создана заявка ${result.request.id}.`
        : result.request.status === "COMPLETED"
          ? "Передача уже завершена"
          : `Заявка ${result.request.id} уже существует; дубликат не создан.`,
    );
  } else if (action === "open-request") {
    selectedRequestId = control.dataset.requestId;
    section = "logistics";
    notice = null;
    render();
  } else if (action === "accept-request") {
    commit((current) => acceptRequest(current, control.dataset.requestId), "Заявка принята в работу.");
  } else if (action === "acknowledge") {
    commit((current) => acknowledgeChanges(current, control.dataset.requestId), (result) =>
      result.changed ? "Ознакомление подтверждено." : "Новых изменений для подтверждения нет.",
    );
  } else if (action === "complete-request") {
    commit((current) => completeRequest(current, control.dataset.requestId), "Передача завершена.");
  }
});

function closeCreateDealModal() {
  createDealModalOpen = false;
  render();
  document.querySelector('[data-action="open-create-deal-modal"]')?.focus();
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && createDealModalOpen) closeCreateDealModal();
});

document.addEventListener("submit", (event) => {
  const createForm = event.target.closest('form[data-form="create-deal"]');
  if (createForm) {
    event.preventDefault();
    const values = new FormData(createForm);
    commit((current) => createDeal(current, {
      title: values.get("title"),
      vin: values.get("vin"),
      delivery_city: values.get("delivery_city"),
      scheduled_date: values.get("scheduled_date"),
    }), (result) => `Сделка «${result.deal.title}» создана.`, (result) => {
      selectedDealId = result.deal.id;
      createDealModalOpen = false;
    });
    return;
  }

  const form = event.target.closest('form[data-form="save-deal"]');
  if (!form) return;
  event.preventDefault();
  const values = new FormData(form);
  commit((current) => updateDeal(current, form.dataset.dealId, {
    delivery_city: values.get("delivery_city"),
    scheduled_date: values.get("scheduled_date"),
  }), (result) => result.changed ? "Данные сделки сохранены." : "Данные не изменились.");
});

render();
