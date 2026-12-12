import { Component, computed, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { WantsListsStore } from '../../../../core/wants/wants-lists.store';
import { WantsListDetail } from '../wants-list-detail/wants-list-detail';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { LanguageService } from '../../../../core/i18n/language.service';

/** "Meine Listen": the saved wants lists on the left, the open list on the right (one column on small screens). */
@Component({
  selector: 'app-my-lists',
  imports: [TranslatePipe, RouterLink, WantsListDetail, MatButtonModule, MatIconModule],
  templateUrl: './my-lists.html',
  styleUrl: './my-lists.css',
})
export class MyLists {
  protected readonly i18n = inject(LanguageService);
  protected readonly store = inject(WantsListsStore);
  private readonly router = inject(Router);

  /** ?liste=<id> */
  readonly selectedId = input<string | undefined>(undefined);
  protected readonly selected = computed(() => {
    const id = this.selectedId();
    return id && this.store.get(id) ? id : undefined;
  });

  constructor() {
    void this.store.load();
  }

  protected async createEmpty(): Promise<void> {
    const l = await this.store.createEmpty(this.i18n.t('Neue Wants-Liste'));
    void this.router.navigate(['/deck'], { queryParams: { ansicht: 'listen', liste: l.id } });
  }
}
