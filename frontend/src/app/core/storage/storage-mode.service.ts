import { Injectable, computed, signal } from '@angular/core';

/** What /api/health answers. */
export interface ServerInfo {
  app: 'cm-tool';
  api: number;
  /** Absolute path of the data folder on this computer. */
  dataDir: string;
  empty: boolean;
}

/**
 * Where data lives in this session, decided once at startup (storage-init.ts):
 * 'server' = files in the data folder via the local server, 'browser' = IndexedDB and localStorage of this browser only.
 */
@Injectable({ providedIn: 'root' })
export class StorageModeService {
  readonly server = signal<ServerInfo | null>(null);
  readonly mode = computed(() => (this.server() ? 'server' : 'browser'));
  /** Plain getter for repository factories (no reactive context needed). */
  get usesServer(): boolean {
    return this.server() !== null;
  }
}
