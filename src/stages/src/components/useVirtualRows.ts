import { useLayoutEffect, useRef, useState } from 'react';
import { virtualRowWindow } from '../lib/viewPerformance';

export function useVirtualRows(count: number, rowHeight: number, selectedIndex = -1) {
  const ref = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState({ start: 0, end: Math.min(count, 24) });
  const measureRef = useRef<() => void>(() => {});
  const scrollerRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const list = ref.current;
    if (!list) return;
    let parent = list.parentElement;
    while (parent && !/(auto|scroll|overlay)/.test(getComputedStyle(parent).overflowY)) parent = parent.parentElement;
    scrollerRef.current = parent;
    let frame: number | null = null;
    const measure = () => {
      frame = null;
      const viewport = parent?.getBoundingClientRect();
      const next = virtualRowWindow(count, rowHeight, list.getBoundingClientRect().top, viewport?.top ?? 0, parent?.clientHeight ?? innerHeight);
      setRange((previous) => previous.start === next.start && previous.end === next.end ? previous : next);
    };
    const schedule = () => { if (frame === null) frame = requestAnimationFrame(measure); };
    measureRef.current = measure;
    const target = parent ?? window;
    target.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    const resize = new ResizeObserver(schedule);
    resize.observe(parent ?? list);
    measure();
    return () => {
      measureRef.current = () => {};
      target.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      resize.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [count, rowHeight]);

  useLayoutEffect(() => {
    const list = ref.current;
    const scroller = scrollerRef.current;
    if (!list || !scroller || selectedIndex < 0) return;
    const viewport = scroller.getBoundingClientRect();
    const top = list.getBoundingClientRect().top + selectedIndex * rowHeight;
    if (top < viewport.top) scroller.scrollTop += top - viewport.top;
    else if (top + rowHeight > viewport.top + scroller.clientHeight) scroller.scrollTop += top + rowHeight - viewport.top - scroller.clientHeight;
    measureRef.current();
  }, [selectedIndex, rowHeight, count]);

  return { ref, start: range.start, end: Math.min(count, range.end) };
}