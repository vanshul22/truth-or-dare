import Storage from "expo-sqlite/kv-store";
import type { KeyValueStorage } from "../../../src/features/entry/storage";

/** The phone's storage, in the shape the website's seat and nickname code already uses. */
export const storage: KeyValueStorage = {
  getItem: (key) => Storage.getItemSync(key),
  setItem: (key, value) => Storage.setItemSync(key, value),
  removeItem: (key) => void Storage.removeItemSync(key),
};
