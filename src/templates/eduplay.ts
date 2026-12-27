import type { LessonTemplate } from '../types';

/** A ready lesson with pictures, fetched only when a teacher uses it. */
export const eduPlayTemplate: LessonTemplate = {
  id: 'builtin_eduplay',
  title: 'Jaihind EduPlay',
  description: 'Daily learning (date, weather, day, time), a welcome page, first sounds, build a word, make ten and an exit page. Change the words to suit your class.',
  category: 'general',
  tags: ['eduplay', 'daily learning', 'calendar', 'weather', 'phonics', 'maths', 'grade 1', 'exit ticket', 'jaihind'],
  pages: [],
  pageCount: 6,
  builtIn: true,
  createdAt: 0,
  updatedAt: 0,
  load: async () => {
    const [{ default: text }, { FileService }] = await Promise.all([import('./eduplay.jhw?raw'), import('../services/FileService')]);
    return (await FileService.fromPortableJSON(text)).pages;
  },
};
