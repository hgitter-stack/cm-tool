import type { MatDialog } from '@angular/material/dialog';

/** Opens the card detail dialog for a passcode. The dialog code is loaded on first use (see README „Bundle-Größe“). */
export async function openCardDetail(dialog: MatDialog, id: string): Promise<void> {
  const { CardDetailDialog } = await import('./card-detail.dialog');
  dialog.open(CardDetailDialog, { data: { id }, width: '640px', maxWidth: '95vw' });
}
