import { Injectable } from '@angular/core';

/** Pure caches: they stay in this browser and never go to the data server. */
export const LOCAL_ONLY_KEYS: ReadonlySet<string> = new Set(['cmCardInfo', 'cmUsdEur']);

/** Sends one changed value to the server; undefined means "delete". */
export type RemoteWrite = (key: string, value: unknown) => void;

/**
 * Small JSON values (settings, open deck, price selections). Never throws: storage may be full, disabled or hold junk.
 *
 * Without the data server everything lives in localStorage. With it (useServer, called once at startup), values
 * come from the server's state and every write goes there too, so they survive another browser or port.
 * localStorage is still written as a reserve. Keys in LOCAL_ONLY_KEYS always stay local.
 */
@Injectable({ providedIn: 'root' })
export class StorageService {
  private remote: { values: Map<string, unknown>; send: RemoteWrite } | null = null;

  useServer(values: Map<string, unknown>, send: RemoteWrite): void {
    this.remote = { values, send };
  }

  /** Returns the parsed value, or undefined if missing or unreadable. Callers must validate the shape. */
  read(key: string): unknown {
    if (this.isRemote(key)) {
      const v = this.remote!.values.get(key);
      return v === undefined ? undefined : structuredClone(v);
    }
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? undefined : JSON.parse(raw);
    } catch {
      return undefined;
    }
  }

  write(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // quota exceeded or storage disabled: the server copy (if any) still counts
    }
    if (this.isRemote(key)) {
      // many effects write back what they just read at startup: only real changes go to the server
      if (JSON.stringify(this.remote!.values.get(key)) === JSON.stringify(value)) return;
      this.remote!.values.set(key, structuredClone(value));
      this.remote!.send(key, value);
    }
  }

  remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      // storage disabled
    }
    if (this.isRemote(key)) {
      this.remote!.values.delete(key);
      this.remote!.send(key, undefined);
    }
  }

  private isRemote(key: string): boolean {
    return this.remote !== null && !LOCAL_ONLY_KEYS.has(key);
  }
}
