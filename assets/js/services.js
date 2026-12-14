const DEAL_FIELDS = ["id", "title", "vin", "delivery_city", "scheduled_date", "status", "created_at", "updated_at"];
const REQUEST_FIELDS = ["id", "deal_id", "status", "created_at", "updated_at", "accepted_at", "completed_at", "change_pending"];
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/;
const DEAL_STATUSES = new Set(["ACTIVE", "HOLD", "CANCELLED", "COMPLETED"]);
const REQUEST_STATUSES = new Set(["NEW", "IN_PROGRESS", "COMPLETED"]);

function fail(message) {
  throw new Error(message);
}

function hasExactFields(value, fields) {
  return value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).length === fields.length
    && fields.every((field) => Object.hasOwn(value, field));
}

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isValidTimestamp(value) {
  if (typeof value !== "string" || !TIMESTAMP_PATTERN.test(value)) return false;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString() === value;
}

function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

function timestamp(now) {
  const value = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(value.getTime())) fail("Не удалось определить время операции.");
  return value.toISOString();
}

function assertCityAndDate(city, date) {
  if (typeof city !== "string" || city.trim().length < 1 || city.trim().length > 100) {
    fail("Укажите город длиной от 1 до 100 символов.");
  }
  if (!isValidDate(date)) fail("Укажите существующую дату в формате ГГГГ-ММ-ДД.");
}

export function assertValidState(state) {
  if (!state || !Array.isArray(state.deals) || !Array.isArray(state.logistics_requests)) {
    fail("Структура демо-данных повреждена. Сбросьте демо, чтобы восстановить данные.");
  }

  const dealIds = new Set();
  for (const deal of state.deals) {
    if (!hasExactFields(deal, DEAL_FIELDS)) fail("Структура сделки не соответствует модели данных.");
    if (!UUID_PATTERN.test(deal.id) || dealIds.has(deal.id)) fail("Найдена некорректная или повторная сделка.");
    if (typeof deal.title !== "string" || deal.title.length < 1 || deal.title.length > 255) fail("Некорректное название сделки.");
    if (typeof deal.vin !== "string" || deal.vin.length !== 17) fail("Некорректный VIN сделки.");
    if (typeof deal.delivery_city !== "string" || deal.delivery_city.trim().length < 1 || deal.delivery_city.length > 100) fail("Некорректный город сделки.");
    if (!isValidDate(deal.scheduled_date) || !DEAL_STATUSES.has(deal.status)) fail("Некорректная дата или статус сделки.");
    if (!isValidTimestamp(deal.created_at) || !isValidTimestamp(deal.updated_at)) fail("Некорректные даты создания или изменения сделки.");
    if (Date.parse(deal.updated_at) < Date.parse(deal.created_at)) fail("updated_at сделки не может быть раньше created_at.");
    dealIds.add(deal.id);
  }

  const requestIds = new Set();
  const requestDealIds = new Set();
  for (const request of state.logistics_requests) {
    if (!hasExactFields(request, REQUEST_FIELDS)) fail("Структура заявки не соответствует модели данных.");
    if (!UUID_PATTERN.test(request.id) || requestIds.has(request.id)) fail("Найдена некорректная или повторная заявка.");
    if (!dealIds.has(request.deal_id) || requestDealIds.has(request.deal_id)) fail("У заявки отсутствует сделка или создан дубликат по сделке.");
    if (!REQUEST_STATUSES.has(request.status) || typeof request.change_pending !== "boolean") fail("Некорректный статус или признак изменений заявки.");
    if (!isValidTimestamp(request.created_at) || !isValidTimestamp(request.updated_at)) fail("Некорректные даты заявки.");
    if (request.accepted_at !== null && !isValidTimestamp(request.accepted_at)) fail("Некорректный accepted_at заявки.");
    if (request.completed_at !== null && !isValidTimestamp(request.completed_at)) fail("Некорректный completed_at заявки.");
    const requestCreatedAt = Date.parse(request.created_at);
    const requestUpdatedAt = Date.parse(request.updated_at);
    const requestAcceptedAt = request.accepted_at === null ? null : Date.parse(request.accepted_at);
    const requestCompletedAt = request.completed_at === null ? null : Date.parse(request.completed_at);
    if (requestUpdatedAt < requestCreatedAt) fail("updated_at заявки не может быть раньше created_at.");
    if (requestAcceptedAt !== null && requestAcceptedAt < requestCreatedAt) fail("accepted_at заявки не может быть раньше created_at.");
    if (requestAcceptedAt !== null && requestUpdatedAt < requestAcceptedAt) fail("updated_at заявки не может быть раньше accepted_at.");
    if (requestCompletedAt !== null && requestAcceptedAt !== null && requestCompletedAt < requestAcceptedAt) fail("completed_at заявки не может быть раньше accepted_at.");
    if (requestCompletedAt !== null && requestUpdatedAt < requestCompletedAt) fail("updated_at заявки не может быть раньше completed_at.");
    if (request.status === "NEW" && (request.accepted_at !== null || request.completed_at !== null || request.change_pending)) {
      fail("Нарушена целостность заявки NEW.");
    }
    if (request.status === "IN_PROGRESS" && (!isValidTimestamp(request.accepted_at) || request.completed_at !== null)) {
      fail("Нарушена целостность заявки IN_PROGRESS.");
    }
    if (request.status === "COMPLETED" && (!isValidTimestamp(request.accepted_at) || !isValidTimestamp(request.completed_at) || request.change_pending)) {
      fail("Нарушена целостность завершённой заявки.");
    }
    requestIds.add(request.id);
    requestDealIds.add(request.deal_id);
  }

  return state;
}

export function findRequestByDeal(state, dealId) {
  return state.logistics_requests.find((request) => request.deal_id === dealId) ?? null;
}

function assertNoRequestForVin(state, vin) {
  const dealIds = new Set(state.deals.filter((deal) => deal.vin.toUpperCase() === vin).map((deal) => deal.id));
  const request = state.logistics_requests.find((item) => dealIds.has(item.deal_id));
  if (request) fail(`Для VIN ${vin} уже есть заявка ${request.id}.`);
}

export function createDeal(state, values, { now = new Date(), createId = () => globalThis.crypto.randomUUID() } = {}) {
  assertValidState(state);
  const title = typeof values?.title === "string" ? values.title.trim() : "";
  const vin = typeof values?.vin === "string" ? values.vin.trim().toUpperCase() : "";
  const deliveryCity = typeof values?.delivery_city === "string" ? values.delivery_city.trim() : "";
  const scheduledDate = values?.scheduled_date;

  if (title.length < 1 || title.length > 255) fail("Укажите название сделки длиной от 1 до 255 символов.");
  if (!VIN_PATTERN.test(vin)) fail("VIN должен содержать 17 допустимых латинских букв и цифр.");
  assertCityAndDate(deliveryCity, scheduledDate);
  assertNoRequestForVin(state, vin);

  const id = createId();
  if (!UUID_PATTERN.test(id)) fail("Не удалось создать корректный UUID сделки.");
  if (state.deals.some((deal) => deal.id === id) || state.logistics_requests.some((request) => request.id === id)) {
    fail("Сгенерирован уже используемый UUID. Повторите создание сделки.");
  }

  const createdAt = timestamp(now);
  const deal = {
    id,
    title,
    vin,
    delivery_city: deliveryCity,
    scheduled_date: scheduledDate,
    status: "ACTIVE",
    created_at: createdAt,
    updated_at: createdAt,
  };
  const next = cloneState(state);
  next.deals.push(deal);
  assertValidState(next);
  return { state: next, deal };
}

export function handoffDeal(state, dealId, { now = new Date(), createId = () => globalThis.crypto.randomUUID() } = {}) {
  assertValidState(state);
  const existing = findRequestByDeal(state, dealId);
  if (existing) return { state, request: existing, created: false };

  const deal = state.deals.find((item) => item.id === dealId);
  if (!deal) fail("Сделка не найдена.");
  if (deal.status !== "ACTIVE") fail("Передать можно только активную сделку.");
  assertCityAndDate(deal.delivery_city, deal.scheduled_date);
  if (!VIN_PATTERN.test(deal.vin)) fail("VIN должен содержать 17 допустимых латинских букв и цифр.");
  assertNoRequestForVin(state, deal.vin);

  const createdAt = timestamp(now);
  const request = {
    id: createId(),
    deal_id: deal.id,
    status: "NEW",
    created_at: createdAt,
    updated_at: createdAt,
    accepted_at: null,
    completed_at: null,
    change_pending: false,
  };
  const next = cloneState(state);
  next.logistics_requests.push(request);
  assertValidState(next);
  return { state: next, request, created: true };
}

export function updateDeal(state, dealId, values, { now = new Date() } = {}) {
  assertValidState(state);
  const deal = state.deals.find((item) => item.id === dealId);
  if (!deal) fail("Сделка не найдена.");
  const deliveryCity = typeof values?.delivery_city === "string" ? values.delivery_city.trim() : "";
  const scheduledDate = values?.scheduled_date;
  assertCityAndDate(deliveryCity, scheduledDate);

  const changed = deal.delivery_city !== deliveryCity || deal.scheduled_date !== scheduledDate;
  if (!changed) return { state, changed: false };

  const request = findRequestByDeal(state, dealId);
  if (request?.status === "COMPLETED") fail("Нельзя менять город или дату после завершения передачи.");

  const next = cloneState(state);
  const nextDeal = next.deals.find((item) => item.id === dealId);
  const updatedAt = timestamp(now);
  nextDeal.delivery_city = deliveryCity;
  nextDeal.scheduled_date = scheduledDate;
  nextDeal.updated_at = updatedAt;
  const nextRequest = findRequestByDeal(next, dealId);
  if (nextRequest?.status === "IN_PROGRESS") {
    nextRequest.change_pending = true;
    nextRequest.updated_at = updatedAt;
  }
  assertValidState(next);
  return { state: next, changed: true };
}

export function acceptRequest(state, requestId, { now = new Date() } = {}) {
  assertValidState(state);
  const current = state.logistics_requests.find((request) => request.id === requestId);
  if (!current) fail("Заявка не найдена.");
  if (current.status !== "NEW") fail("Принять в работу можно только новую заявку.");

  const next = cloneState(state);
  const request = next.logistics_requests.find((item) => item.id === requestId);
  const acceptedAt = timestamp(now);
  request.status = "IN_PROGRESS";
  request.accepted_at = acceptedAt;
  request.updated_at = acceptedAt;
  assertValidState(next);
  return { state: next, request };
}

export function acknowledgeChanges(state, requestId, { now = new Date() } = {}) {
  assertValidState(state);
  const current = state.logistics_requests.find((request) => request.id === requestId);
  if (!current) fail("Заявка не найдена.");
  if (current.status !== "IN_PROGRESS") fail("Ознакомиться с изменениями можно только по заявке в работе.");
  if (!current.change_pending) return { state, changed: false };

  const next = cloneState(state);
  const request = next.logistics_requests.find((item) => item.id === requestId);
  request.change_pending = false;
  request.updated_at = timestamp(now);
  assertValidState(next);
  return { state: next, changed: true };
}

export function completeRequest(state, requestId, { now = new Date() } = {}) {
  assertValidState(state);
  const current = state.logistics_requests.find((request) => request.id === requestId);
  if (!current) fail("Заявка не найдена.");
  if (current.status !== "IN_PROGRESS") fail("Завершить можно только заявку в работе.");
  if (current.change_pending) fail("Сначала подтвердите ознакомление с актуальными данными сделки.");

  const next = cloneState(state);
  const request = next.logistics_requests.find((item) => item.id === requestId);
  const completedAt = timestamp(now);
  request.status = "COMPLETED";
  request.completed_at = completedAt;
  request.updated_at = completedAt;
  assertValidState(next);
  return { state: next, request };
}

export function getLocalDate(now = new Date()) {
  const date = now instanceof Date ? now : new Date(now);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getMonitoring(state, now = new Date()) {
  assertValidState(state);
  const today = getLocalDate(now);
  const rows = state.deals.filter((deal) => deal.status === "ACTIVE").map((deal) => {
    const request = findRequestByDeal(state, deal.id);
    const transferStatus = request?.status ?? "NOT_SUBMITTED";
    return {
      deal,
      request,
      transferStatus,
      overdue: deal.scheduled_date < today && transferStatus !== "COMPLETED",
      changePending: Boolean(request?.change_pending),
    };
  });
  return {
    rows,
    counts: {
      active: rows.length,
      notSubmitted: rows.filter((row) => row.transferStatus === "NOT_SUBMITTED").length,
      new: rows.filter((row) => row.transferStatus === "NEW").length,
      inProgress: rows.filter((row) => row.transferStatus === "IN_PROGRESS").length,
      completed: rows.filter((row) => row.transferStatus === "COMPLETED").length,
      overdue: rows.filter((row) => row.overdue).length,
      changePending: rows.filter((row) => row.changePending).length,
    },
  };
}
