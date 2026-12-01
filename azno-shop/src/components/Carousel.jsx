import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale } from '../i18n';

export function Carousel({ label, className = '', children, initialIndex = 0 }) {
  const {rtl,t}=useLocale();
  const track = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  const measure = useCallback(() => {
    const el = track.current;
    if (el) {const position=Math.max(0,rtl?-el.scrollLeft:el.scrollLeft);setEdges({ start:position<2, end:position+el.clientWidth>=el.scrollWidth-2 });}
  }, [rtl]);
  useEffect(() => {
    const el = track.current;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (el.firstElementChild) el.scrollLeft = (rtl?-1:1)*initialIndex * (el.firstElementChild.getBoundingClientRect().width + parseFloat(getComputedStyle(el).gap || 0));
    measure();
    return () => observer.disconnect();
  }, [measure, initialIndex,rtl]);
  const move = direction => {
    const el = track.current;
    const step = (el.firstElementChild?.getBoundingClientRect().width || el.clientWidth) + parseFloat(getComputedStyle(el).gap || 0);
    el.scrollBy({ left: (rtl?-1:1)*direction * step, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };
  return <div className={`carousel ${className}`} role="region" aria-label={t(label)}>
    <div className="carousel-track" ref={track} onScroll={measure} tabIndex={0} onKeyDown={e => { if (['ArrowLeft','ArrowRight'].includes(e.key)) { e.preventDefault(); move((e.key === 'ArrowRight' ? 1 : -1)*(rtl?-1:1)); } }}>{children}</div>
    {!edges.start && <button className="carousel-arrow previous" aria-label={t('Previous {label}',{label:t(label)})} onClick={() => move(-1)}>{rtl?'›':'‹'}</button>}
    {!edges.end && <button className="carousel-arrow next" aria-label={t('Next {label}',{label:t(label)})} onClick={() => move(1)}>{rtl?'‹':'›'}</button>}
  </div>;
}
