import React, { useEffect, useRef, useState } from 'react';
import data from '../data.json';
import { useLocale } from '../i18n';

export function Hero({ onSignIn }) {
  const {t,number}=useLocale();
  const [slide, setSlide] = useState(1);
  const [playing, setPlaying] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [hovered, setHovered] = useState(false);
  const video = useRef(null);
  const current = data.hero[slide];
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => { if (preference.matches) setPlaying(false); };
    preference.addEventListener('change', change);
    return () => preference.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    if (!playing || hovered) return;
    const timer = setInterval(() => setSlide(index => (index + 1) % data.hero.length), 8000);
    return () => clearInterval(timer);
  }, [playing, hovered, slide]);
  useEffect(() => { if (video.current) { if (playing && !hovered) video.current.play().catch(() => {}); else video.current.pause(); } }, [playing, hovered, slide]);
  function choose(index) { setSlide(index); setPlaying(false); }
  return <section id="featured" className={`hero hero-slide-${slide + 1}`} aria-label={t("Featured shops")} aria-roledescription="carousel" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocusCapture={() => setPlaying(false)}>
    <img className="hero-image" src={current.image} alt="" fetchPriority="high" />
    {current.video && <video ref={video} key={current.video} className="hero-image" muted playsInline loop preload="none" poster={current.image}>{slide===2 && <source media="(max-width:600px)" src="/assets/about-shop-mobile.webm" type="video/webm"/>}<source src={current.video} type={slide === 0 ? 'video/mp4' : 'video/webm'} /></video>}
    <div className="hero-shade" />
    <div className="hero-copy" aria-live={playing ? 'off' : 'polite'}>
      <h1>{t(current.title)}</h1><p>{t(current.description)}</p>
    </div>
    <div className="hero-controls">
      {slide === 2 && <button className="hero-cta" onClick={onSignIn}>{t("Sign in")}</button>}
      <a className="hero-cta" href={current.href} target="_blank" rel="noreferrer">{t(current.cta)}</a>
      <div className="hero-dots" role="group" aria-label={t("Choose a featured shop")}>{data.hero.map((_,i) => <button key={i} aria-label={t('Go to slide {number}',{number:number(i+1)})} aria-pressed={slide === i} onClick={() => choose(i)}><span /></button>)}</div>
      <button className="hero-pause" aria-label={t(playing ? 'Pause slideshow' : 'Play slideshow')} onClick={() => setPlaying(!playing)}>{playing ? 'Ⅱ' : '▶'}</button>
    </div>
  </section>;
}
