import { describe, expect, it } from 'vitest';
import { isAllowedLmsOrigin, lmsModeFromLocation, startIndex } from './bridge';

describe('LMS bridge', () => {
  it('opens only the view, edit and teach modes', () => {
    expect(lmsModeFromLocation('?lms=view')).toBe('view');
    expect(lmsModeFromLocation('?lms=edit')).toBe('edit');
    expect(lmsModeFromLocation('?lms=teach')).toBe('teach');
    expect(lmsModeFromLocation('?lms=admin')).toBeNull();
    expect(lmsModeFromLocation('?join=ABC')).toBeNull();
  });

  it('opens at the page asked for, or the first when the board no longer has it', () => {
    expect(startIndex(3, 5)).toBe(2);
    expect(startIndex(6, 5)).toBe(0);
    expect(startIndex(0, 5)).toBe(0);
    expect(startIndex(undefined, 5)).toBe(0);
    expect(startIndex('2', 5)).toBe(0);
  });

  it('trusts the school LMS and rejects look-alike origins', () => {
    expect(isAllowedLmsOrigin('https://lms.jaihind.school')).toBe(true);
    expect(isAllowedLmsOrigin('http://lms.jaihind.school')).toBe(false);
    expect(isAllowedLmsOrigin('https://lms.jaihind.school.example.com')).toBe(false);
    expect(isAllowedLmsOrigin('https://evil.example')).toBe(false);
  });
});
