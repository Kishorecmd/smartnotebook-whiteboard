import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// The lesson editor shares the My boards window, where opening a board first saves the open one on this device.
it('the LMS lesson editor opens My boards in lesson mode, which leaves the open lesson to the LMS', () => {
  expect(readFileSync('src/lms/LmsWhiteboard.tsx', 'utf8')).toContain('<SavedDocumentsModal forLesson />');
  const modal = readFileSync('src/components/Modals/SavedDocumentsModal.tsx', 'utf8');
  const open = modal.slice(modal.indexOf('const openFromDevice'));
  expect(open.indexOf('if (forLesson)')).toBeGreaterThan(0);
  expect(open.indexOf('if (forLesson)')).toBeLessThan(open.indexOf('saveBoardWhereItLives'));
});
