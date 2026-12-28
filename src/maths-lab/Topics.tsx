import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/** The topics of one group. Arrows appear when there are more than fit. */
export function Topics<T extends { id: string; name: string }>({ list, tool, pick }: { list: T[]; tool: T; pick: (one: T) => void }) {
  const row = useRef<HTMLDivElement>(null), [more, setMore] = useState({ left: false, right: false, any: false });
  const look = () => { const el = row.current; if (el) setMore({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4, any: el.scrollWidth > el.parentElement!.clientWidth + 1 }); };
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    // Both arrows keep their place once needed, so the row only changes size when the window or the arrows do.
    const watch = new ResizeObserver(() => { const on = el.querySelector<HTMLElement>('[aria-pressed=true]'); if (on) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2; look(); });
    watch.observe(el);
    return () => watch.disconnect();
  }, [tool]);
  const slide = (way: number) => { const el = row.current; if (el) el.scrollLeft += way * el.clientWidth * 0.7; };
  const arrow = (way: 1 | -1, on: boolean) => more.any && <button type="button" className="ml-arrow" style={{ visibility: on ? undefined : 'hidden' }} aria-label={way < 0 ? 'Earlier topics' : 'More topics'} onClick={() => slide(way)}>{way < 0 ? <ChevronLeft size={22} /> : <ChevronRight size={22} />}</button>;
  return <div className="ml-topics">
    {arrow(-1, more.left)}
    <div className="ml-chips" role="group" aria-label="Activities" ref={row} onScroll={look}>{list.map((one) => <button key={one.id} type="button" aria-pressed={one === tool} onClick={() => pick(one)}>{one.name}</button>)}</div>
    {arrow(1, more.right)}
  </div>;
}
