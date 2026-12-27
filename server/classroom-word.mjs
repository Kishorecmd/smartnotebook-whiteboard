// One word of the LMS picture dictionary, for Word of the day. The dictionary is
// public, but its word list may only be read by the LMS's own pages, so it is
// read here. Pictures and sounds load straight from the LMS.
const DICTIONARY = 'https://lms.jaihind.school';
const MEDIA = /^\/dictionary-media\/words\/[\w-]+\/[\w-]+\.(?:webp|mp3)(?:\?v=[\w.-]+)?$/;
const media = value => typeof value === 'string' && MEDIA.test(value) ? DICTIONARY + value : null;

export function wordHandler(fetchImpl = fetch, now = () => Date.now()) {
  let words = null, loadedAt = 0, pending = null, retryAt = 0;
  async function load() {
    const result = await fetchImpl(new URL('/dictionary-media/dictionary.json', DICTIONARY), { redirect: 'error', signal: AbortSignal.timeout(8000) });
    if (!result.ok) throw new Error('Unavailable');
    const { words: list } = await result.json();
    if (!Array.isArray(list) || !list.length) throw new Error('Invalid data');
    words = new Map(list.map(w => [w.id, w]));
    loadedAt = now();
  }
  return async (request, response) => {
    response.set('Cache-Control', 'no-store');
    try {
      if ((!words || now() - loadedAt >= 60 * 60000) && now() >= retryAt) {
        pending ||= load().finally(() => { pending = null; });
        // An hour-old list is better than none.
        await pending.catch(() => { retryAt = now() + 60000; });
      }
      if (!words) throw new Error('Unavailable');
      const entry = words.get(request.params.id);
      if (!entry) { response.status(404).json({ code: 'WORD_NOT_FOUND' }); return; }
      response.json({ id: entry.id, word: String(entry.word).slice(0, 60), meaning: String(entry.definition ?? '').slice(0, 400), picture: media(entry.image_webp), sayWord: media(entry.audio_word), sayMeaning: media(entry.audio_def) });
    } catch { response.status(503).json({ code: 'DICTIONARY_UNAVAILABLE' }); }
  };
}
