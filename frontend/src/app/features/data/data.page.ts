import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ApiError, apiGet, apiRequest } from '../../core/storage/api';
import { StorageModeService } from '../../core/storage/storage-mode.service';
import { backupLabel } from './backup-label';
import { PageHeaderDirective } from '../../shared/ui/page-header/page-header.directive';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { LanguageService } from '../../core/i18n/language.service';

interface BackupFile {
  name: string;
  size: number;
  modifiedAt: string;
}

/**
 * Route /daten: where the data lives, the automatic backups of the data server, full backup download and restore.
 * Without the server it explains that data only lives in this browser and how to start the tool properly.
 */
@Component({
  selector: 'app-data-page',
  imports: [TranslatePipe, PageHeaderDirective, MatButtonModule, MatIconModule],
  templateUrl: './data.page.html',
  styleUrl: './data.page.css',
})
export class DataPage {
  protected readonly i18n = inject(LanguageService);
  protected readonly storage = inject(StorageModeService);
  protected readonly backups = signal<BackupFile[]>([]);
  protected readonly status = signal<{ text: string; error: boolean } | null>(null);
  protected readonly busy = signal(false);
  /** Name of the backup (or "upload") waiting for "Ja, wiederherstellen". */
  protected readonly confirming = signal<string | null>(null);
  private upload: unknown = null;
  protected label(name: string): string {
    return backupLabel(name, (de, p) => this.i18n.t(de, p), this.i18n.locale());
  }

  constructor() {
    if (this.storage.usesServer) void this.loadBackups();
  }

  protected time(iso: string): string {
    return new Intl.DateTimeFormat(this.i18n.locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
  }

  protected size(bytes: number): string {
    return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString(this.i18n.locale())} kB`;
  }

  protected href(name: string): string {
    return `/api/backups/${encodeURIComponent(name)}`;
  }

  private async loadBackups(): Promise<void> {
    try {
      this.backups.set(await apiGet<BackupFile[]>('/backups'));
    } catch (e) {
      this.fail(e);
    }
  }

  protected async pickFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      this.upload = JSON.parse(await file.text());
      this.status.set(null);
      this.confirming.set('upload');
    } catch {
      this.status.set({ text: this.i18n.t('Die Datei ist kein gültiges JSON.'), error: true });
    }
  }

  protected async restore(name: string): Promise<void> {
    this.busy.set(true);
    try {
      const path = name === 'upload' ? '/backup/restore' : `/backups/${encodeURIComponent(name)}/restore`;
      const body = name === 'upload' ? JSON.stringify(this.upload) : undefined;
      await apiRequest(path, { method: 'POST', body });
      this.status.set({ text: this.i18n.t('Wiederhergestellt. Die Seite wird neu geladen …'), error: false });
      // every store loaded its data once; a reload is the simple way to show the restored state everywhere
      setTimeout(() => location.reload(), 800);
    } catch (e) {
      this.fail(e);
      this.busy.set(false);
    }
    this.confirming.set(null);
  }

  private fail(e: unknown): void {
    const text = e instanceof ApiError ? e.message : this.i18n.t('Der Datenserver ist nicht erreichbar. Läuft das Tool noch?');
    this.status.set({ text, error: true });
  }
}
