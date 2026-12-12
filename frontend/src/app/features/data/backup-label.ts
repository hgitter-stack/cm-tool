import { Translate, interpolate } from '../../core/i18n/language.service';

/** Human label for a backup file name from the data server. */
export function backupLabel(name: string, t: Translate = interpolate, locale = 'de-DE'): string {
  if (name === 'latest.json') return t('Neuester Stand (nach jeder Änderung)');
  let m = /^backup-(\d{4})-(\d{2})-(\d{2})\.json$/.exec(name);
  if (m) {
    const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(+m[1], +m[2] - 1, +m[3]));
    return t('Tagesstand vom {date} (vor der ersten Änderung des Tages)', { date });
  }
  m = /^vor-wiederherstellung-(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})-(\d{2})\.json$/.exec(name);
  if (m) {
    const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
    return t('Stand vor dem Wiederherstellen am {date}', { date });
  }
  return name;
}
