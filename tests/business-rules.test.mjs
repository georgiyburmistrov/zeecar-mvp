import assert from "node:assert/strict";
import { createSeedData } from "../assets/js/seed.js";
import {
  acceptRequest,
  acknowledgeChanges,
  assertValidState,
  completeRequest,
  createDeal,
  findRequestByDeal,
  getMonitoring,
  handoffDeal,
  updateDeal,
} from "../assets/js/services.js";
import { readState, writeState, STORAGE_KEY } from "../assets/js/storage.js";

const now = new Date("2026-12-13T12:00:00.000Z");
const dealId = "00000000-0000-4000-8000-000000000001";
const requestId = "00000000-0000-4000-8000-000000000201";
const initial = createSeedData(now);
assert.equal(assertValidState(initial), initial);

const createdDealOne = createDeal(initial, {
  title: "  Новая демо-сделка  ",
  vin: "xta12345678901234",
  delivery_city: "  Тверь  ",
  scheduled_date: "2026-12-22",
}, { now, createId: () => "00000000-0000-4000-8000-000000000301" });
assert.equal(createdDealOne.deal.title, "Новая демо-сделка");
assert.equal(createdDealOne.deal.vin, "XTA12345678901234");
assert.equal(createdDealOne.deal.delivery_city, "Тверь");
assert.equal(createdDealOne.deal.scheduled_date, "2026-12-22");
assert.equal(createdDealOne.deal.status, "ACTIVE");
assert.equal(createdDealOne.deal.created_at, now.toISOString());
assert.equal(createdDealOne.deal.updated_at, now.toISOString());
assert.equal(createdDealOne.state.deals.length, 7);
assert.equal(createdDealOne.state.logistics_requests.length, 4);
assert.equal(findRequestByDeal(createdDealOne.state, createdDealOne.deal.id), null);
assert.equal(initial.deals.length, 6);

const createdDealTwo = createDeal(createdDealOne.state, {
  title: "Вторая новая сделка",
  vin: "XTA22345678901234",
  delivery_city: "Псков",
  scheduled_date: "2026-12-23",
}, { now, createId: () => "00000000-0000-4000-8000-000000000302" });
assert.equal(createdDealTwo.state.deals.length, 8);
assert.equal(new Set(createdDealTwo.state.deals.map((deal) => deal.id)).size, 8);
assert.equal(createdDealTwo.state.logistics_requests.length, 4);
assert.equal(createdDealTwo.state.deals[0].title, initial.deals[0].title);

assert.throws(() => createDeal(initial, { title: " ", vin: "XTA00000000000001", delivery_city: "Тверь", scheduled_date: "2026-12-22" }, { now }), /название/);
assert.throws(() => createDeal(initial, { title: "Тест", vin: "INVALID", delivery_city: "Тверь", scheduled_date: "2026-12-22" }, { now }), /VIN/);
assert.throws(() => createDeal(initial, { title: "Тест", vin: "XTA12345678901234", delivery_city: " ", scheduled_date: "2026-12-22" }, { now }), /город/);
assert.throws(() => createDeal(initial, { title: "Тест", vin: "XTA12345678901234", delivery_city: "Тверь", scheduled_date: "2026-02-30" }, { now }), /дату/);
assert.throws(() => createDeal(initial, { title: "Тест", vin: "XTA12345678901234", delivery_city: "Тверь", scheduled_date: "2026-12-22" }, {
  now,
  createId: () => initial.deals[0].id,
}), /UUID/);

assert.deepEqual(getMonitoring(initial, now).counts, {
  active: 6,
  notSubmitted: 2,
  new: 1,
  inProgress: 2,
  completed: 1,
  overdue: 1,
  changePending: 0,
});

// Старые сделки с одинаковым VIN остаются доступными после загрузки.
for (const request of initial.logistics_requests) {
  const source = initial.deals.find((deal) => deal.id === request.deal_id);
  const legacy = structuredClone(initial);
  legacy.deals[0].vin = source.vin;
  const snapshot = JSON.stringify(legacy);
  const conflict = (error) => error.message.includes(source.vin) && error.message.includes(request.id);
  assert.throws(() => createDeal(legacy, { ...source, vin: ` ${source.vin.toLowerCase()} ` }), conflict);
  assert.throws(() => handoffDeal(legacy, dealId), conflict);
  assert.equal(handoffDeal(legacy, source.id).request.id, request.id);
  assert.equal(JSON.stringify(legacy), snapshot);
}

const firstHandoff = handoffDeal(initial, dealId, { now, createId: () => requestId });
assert.equal(firstHandoff.created, true);
assert.equal(firstHandoff.request.status, "NEW");
assert.equal(firstHandoff.state.logistics_requests.length, 5);
const repeatedHandoff = handoffDeal(firstHandoff.state, dealId, {
  now,
  createId: () => assert.fail("ID не должен создаваться при повторной передаче"),
});
assert.equal(repeatedHandoff.created, false);
assert.equal(repeatedHandoff.request.id, requestId);
assert.equal(repeatedHandoff.state.logistics_requests.length, 5);
assert.equal(repeatedHandoff.state, firstHandoff.state);
assert.deepEqual(repeatedHandoff.request, firstHandoff.request);

const newDealId = "00000000-0000-4000-8000-000000000003";
const newRequestEdit = updateDeal(initial, newDealId, {
  delivery_city: "  Пенза  ",
  scheduled_date: "2026-12-17",
}, { now });
assert.equal(newRequestEdit.state.logistics_requests.find((request) => request.deal_id === newDealId).change_pending, false);
assert.equal(findRequestByDeal(newRequestEdit.state, newDealId).id, "00000000-0000-4000-8000-000000000103");

const accepted = acceptRequest(firstHandoff.state, requestId, { now });
const repeatedInProgressHandoff = handoffDeal(accepted.state, dealId, {
  now: new Date("2026-12-13T12:30:00.000Z"),
  createId: () => assert.fail("ID не должен создаваться при повторе IN_PROGRESS"),
});
assert.equal(repeatedInProgressHandoff.created, false);
assert.equal(repeatedInProgressHandoff.state, accepted.state);
assert.deepEqual(repeatedInProgressHandoff.request, accepted.state.logistics_requests.find((request) => request.id === requestId));
const changed = updateDeal(accepted.state, dealId, {
  delivery_city: "  Тула  ",
  scheduled_date: "2026-12-18",
}, { now: new Date("2026-12-13T13:00:00.000Z") });
const changedAgain = updateDeal(changed.state, dealId, {
  delivery_city: "Рязань",
  scheduled_date: "2026-12-20",
}, { now: new Date("2026-12-13T14:00:00.000Z") });
const unchangedPending = updateDeal(changedAgain.state, dealId, {
  delivery_city: "Рязань",
  scheduled_date: "2026-12-20",
}, { now: new Date("2026-12-13T15:00:00.000Z") });
const changedRequest = changedAgain.state.logistics_requests.find((request) => request.id === requestId);
assert.equal(changed.state.logistics_requests.length, 5);
assert.equal(changedRequest.status, "IN_PROGRESS");
assert.equal(changedRequest.accepted_at, now.toISOString());
assert.equal(changedRequest.change_pending, true);
assert.equal(changedAgain.state.deals[0].delivery_city, "Рязань");
assert.equal(changedAgain.state.deals[0].scheduled_date, "2026-12-20");
assert.equal(unchangedPending.changed, false);
assert.equal(unchangedPending.state.logistics_requests.find((request) => request.id === requestId).change_pending, true);
assert.throws(() => completeRequest(changedAgain.state, requestId, { now }), /ознакомление/);

const acknowledged = acknowledgeChanges(changedAgain.state, requestId, { now: new Date("2026-12-13T16:00:00.000Z") });
const acknowledgedRequest = acknowledged.state.logistics_requests.find((request) => request.id === requestId);
assert.equal(acknowledgedRequest.change_pending, false);
assert.equal(acknowledgedRequest.status, "IN_PROGRESS");
const completed = completeRequest(acknowledged.state, requestId, { now: new Date("2026-12-13T17:00:00.000Z") });
assert.equal(completed.request.status, "COMPLETED");
const completedSnapshot = JSON.stringify(completed.request);
const repeatedCompletedHandoff = handoffDeal(completed.state, dealId, {
  now: new Date("2026-12-13T18:00:00.000Z"),
  createId: () => assert.fail("ID не должен создаваться при повторе COMPLETED"),
});
assert.equal(repeatedCompletedHandoff.created, false);
assert.equal(repeatedCompletedHandoff.state, completed.state);
assert.equal(JSON.stringify(repeatedCompletedHandoff.request), completedSnapshot);
assert.throws(() => updateDeal(completed.state, dealId, {
  delivery_city: "Казань",
  scheduled_date: "2026-12-19",
}, { now }), /после завершения/);

const unsentDealEdit = updateDeal(initial, dealId, {
  delivery_city: "Вологда",
  scheduled_date: "2026-12-17",
}, { now });
assert.equal(unsentDealEdit.changed, true);
assert.equal(unsentDealEdit.state.logistics_requests.length, 4);
assert.equal(findRequestByDeal(unsentDealEdit.state, dealId), null);
assert.equal(unsentDealEdit.state.deals[0].delivery_city, "Вологда");

assert.throws(() => updateDeal(initial, dealId, { delivery_city: " ", scheduled_date: "2026-02-28" }, { now }), /город/);
assert.throws(() => updateDeal(initial, dealId, { delivery_city: "Казань", scheduled_date: "2026-02-30" }, { now }), /дату/);
assert.equal(updateDeal(initial, dealId, {
  delivery_city: initial.deals[0].delivery_city,
  scheduled_date: initial.deals[0].scheduled_date,
}, { now }).changed, false);

const copyState = (state) => JSON.parse(JSON.stringify(state));
const invalidDealTimestampFormat = copyState(initial);
invalidDealTimestampFormat.deals[0].updated_at = "2026-12-13T12:00:00Z";
assert.throws(() => assertValidState(invalidDealTimestampFormat), /Некорректные даты/);
const invalidCalendarTimestamp = copyState(initial);
invalidCalendarTimestamp.deals[0].updated_at = "2026-02-30T12:00:00.000Z";
assert.throws(() => assertValidState(invalidCalendarTimestamp), /Некорректные даты/);
const dealUpdatedBeforeCreated = copyState(initial);
dealUpdatedBeforeCreated.deals[0].updated_at = new Date(Date.parse(dealUpdatedBeforeCreated.deals[0].created_at) - 1).toISOString();
assert.throws(() => assertValidState(dealUpdatedBeforeCreated), /updated_at сделки/);

const requestUpdatedBeforeCreated = copyState(initial);
const requestForChronology = requestUpdatedBeforeCreated.logistics_requests[0];
requestForChronology.updated_at = new Date(Date.parse(requestForChronology.created_at) - 1).toISOString();
assert.throws(() => assertValidState(requestUpdatedBeforeCreated), /updated_at заявки/);

const acceptedBeforeCreated = copyState(initial);
const acceptedBeforeCreatedRequest = acceptedBeforeCreated.logistics_requests[0];
acceptedBeforeCreatedRequest.status = "IN_PROGRESS";
acceptedBeforeCreatedRequest.accepted_at = new Date(Date.parse(acceptedBeforeCreatedRequest.created_at) - 1).toISOString();
assert.throws(() => assertValidState(acceptedBeforeCreated), /accepted_at заявки/);

const updatedBeforeAccepted = copyState(initial);
const updatedBeforeAcceptedRequest = updatedBeforeAccepted.logistics_requests[0];
updatedBeforeAcceptedRequest.status = "IN_PROGRESS";
updatedBeforeAcceptedRequest.accepted_at = new Date(Date.parse(updatedBeforeAcceptedRequest.created_at) + 1000).toISOString();
assert.throws(() => assertValidState(updatedBeforeAccepted), /updated_at заявки не может быть раньше accepted_at/);

const completedBeforeAccepted = copyState(initial);
const completedBeforeAcceptedRequest = completedBeforeAccepted.logistics_requests[0];
completedBeforeAcceptedRequest.status = "COMPLETED";
completedBeforeAcceptedRequest.accepted_at = new Date(Date.parse(completedBeforeAcceptedRequest.created_at) + 2000).toISOString();
completedBeforeAcceptedRequest.completed_at = new Date(Date.parse(completedBeforeAcceptedRequest.created_at) + 1000).toISOString();
completedBeforeAcceptedRequest.updated_at = completedBeforeAcceptedRequest.accepted_at;
assert.throws(() => assertValidState(completedBeforeAccepted), /completed_at заявки не может быть раньше accepted_at/);

const updatedBeforeCompleted = copyState(initial);
const updatedBeforeCompletedRequest = updatedBeforeCompleted.logistics_requests[0];
updatedBeforeCompletedRequest.status = "COMPLETED";
updatedBeforeCompletedRequest.accepted_at = new Date(Date.parse(updatedBeforeCompletedRequest.created_at) + 1000).toISOString();
updatedBeforeCompletedRequest.completed_at = new Date(Date.parse(updatedBeforeCompletedRequest.created_at) + 2000).toISOString();
updatedBeforeCompletedRequest.updated_at = updatedBeforeCompletedRequest.accepted_at;
assert.throws(() => assertValidState(updatedBeforeCompleted), /updated_at заявки не может быть раньше completed_at/);

const yesterdayState = updateDeal(initial, "00000000-0000-4000-8000-000000000002", {
  delivery_city: "Самара",
  scheduled_date: "2026-12-12",
}, { now }).state;
assert.equal(getMonitoring(yesterdayState, now).counts.overdue, 2);
const todayState = updateDeal(initial, "00000000-0000-4000-8000-000000000002", {
  delivery_city: "Самара",
  scheduled_date: "2026-12-13",
}, { now }).state;
assert.equal(getMonitoring(todayState, now).counts.overdue, 1);

const memory = new Map();
const storage = {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => memory.set(key, value),
};
writeState(changed.state, storage);
assert.equal(readState(storage).logistics_requests.find((request) => request.id === requestId).change_pending, true);
assert.equal(memory.has(STORAGE_KEY), true);
assert.throws(() => readState({ getItem: () => "{" }), /повреждены/);
assert.throws(() => readState({ getItem: () => JSON.stringify({ deals: [], logistics_requests: [{ id: "invalid" }] }) }), /Структура/);
assert.throws(() => writeState(changed.state, {
  setItem: () => { throw new Error("QuotaExceededError"); },
}), /QuotaExceededError/);

console.log("PASS: seed, мониторинг, передача без дублей, изменение в работе, ознакомление, завершение, валидация и LocalStorage.");