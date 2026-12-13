import { assertValidState } from "./services.js";

export const STORAGE_KEY = "zeecar_mvp_v1";

export function readState(storage = globalThis.localStorage) {
  const raw = storage.getItem(STORAGE_KEY);
  if (raw === null) return null;
  let state;
  try {
    state = JSON.parse(raw);
  } catch {
    throw new Error("Сохранённые данные повреждены. Проверьте их или сбросьте демо вручную.");
  }
  return assertValidState(state);
}

export function writeState(state, storage = globalThis.localStorage) {
  assertValidState(state);
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}