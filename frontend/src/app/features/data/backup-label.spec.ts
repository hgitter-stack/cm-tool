import { backupLabel } from './backup-label';

describe('backupLabel', () => {
  it('names the three kinds of backup', () => {
    expect(backupLabel('latest.json')).toBe('Neuester Stand (nach jeder Änderung)');
    expect(backupLabel('backup-2026-12-11.json')).toBe('Tagesstand vom 11.12.2026 (vor der ersten Änderung des Tages)');
    expect(backupLabel('vor-wiederherstellung-2026-12-11T20-05-09.json')).toBe('Stand vor dem Wiederherstellen am 11.12.2026, 20:05');
    expect(backupLabel('x.json')).toBe('x.json');
  });
});
