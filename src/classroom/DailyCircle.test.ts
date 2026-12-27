import { describe,expect,it } from 'vitest';
import { dailyFacts } from './dailyFacts';

describe('Daily learning', () => {
  it('changes the day and year at local midnight, with a Monday to Sunday week', () => {
    const t = Date.parse('2026-12-31T18:30:00Z');
    expect(dailyFacts(t-1,'Asia/Kolkata').year[0]).toBe('2026');
    const facts = dailyFacts(t,'Asia/Kolkata');
    expect(facts.day[0]).toBe('Friday');
    expect(facts.week[0]).toBe('28 Dec – 3 Jan');
    expect(facts.year[0]).toBe('2027');
    expect(dailyFacts(Date.parse('2028-02-01T12:00Z'),'Asia/Kolkata').month[2]).toContain('29 days');
  });
  it('has matching artwork in the installed EduPlay template', async () => {
    const {assets} = JSON.parse((await import('../templates/eduplay.jhw?raw')).default);
    for (const name of ['day','time','week','month','year']) {
      expect(assets).toContainEqual(expect.objectContaining({fileName:name+'.webp',mimeType:'image/webp'}));
    }
  });
});
