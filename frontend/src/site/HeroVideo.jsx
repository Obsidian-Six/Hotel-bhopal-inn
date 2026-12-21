import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Pause, Play } from 'lucide-react';
import config from '@/config';
import { PHOTOS, mediaUrl } from './hotel';

const IMAGE_MS = 6000;
const FADE_MS = 1200;

const saveData = () => {
  try { return !!navigator.connection?.saveData; } catch { return false; }
};

/**
 * Full-screen film of the hotel. Plays the clips and photos set in Admin > Hero, one after another,
 * with a soft cross-fade. Shows a real photo straight away while the first clip loads.
 */
const HeroVideo = ({ children }) => {
  const [slides, setSlides] = useState([]);
  const [cur, setCur] = useState(0);
  const [prev, setPrev] = useState(null);
  const [paused, setPaused] = useState(false);
  const [ready, setReady] = useState(false);
  const videos = useRef({});
  const timer = useRef(null);
  const fading = useRef(false);

  useEffect(() => {
    let alive = true;
    axios.get(`${config.API_URL}/api/hero-images`, { timeout: 12000 })
      .then((r) => {
        if (!alive || !Array.isArray(r.data)) return;
        let list = r.data
          .filter((x) => x?.url && x.active !== false)
          .map((x) => ({ id: x._id || x.url, url: mediaUrl(x.url), type: String(x.type || '').toLowerCase() === 'video' ? 'video' : 'image' }));
        if (saveData()) list = list.filter((x) => x.type === 'image');
        setSlides(list);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const next = useCallback(() => {
    if (slides.length < 2 || fading.current) return;
    fading.current = true;
    setPrev(cur);
    setCur((c) => (c + 1) % slides.length);
    setTimeout(() => { setPrev(null); fading.current = false; }, FADE_MS);
  }, [slides.length, cur]);

  // Play the current slide; photos move on after a few seconds, clips when they end.
  useEffect(() => {
    clearTimeout(timer.current);
    const s = slides[cur];
    if (!s) return;
    if (s.type === 'video') {
      const v = videos.current[s.id];
      if (v) {
        v.muted = true;
        try { v.currentTime = 0; } catch { /* not loaded yet */ }
        if (!paused) v.play().catch(() => {});
      }
    } else if (!paused) {
      timer.current = setTimeout(next, IMAGE_MS);
    }
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur, slides, paused]);

  useEffect(() => {
    const s = slides[cur];
    const v = s?.type === 'video' ? videos.current[s.id] : null;
    if (!v) return;
    if (paused) v.pause(); else v.play().catch(() => {});
  }, [paused, cur, slides]);

  const onTime = (s) => (e) => {
    const v = e.currentTarget;
    // Start the cross-fade just before the clip ends, so the film never stops on a black frame.
    if (slides.length > 1 && v.duration && v.duration - v.currentTime < FADE_MS / 1000 && slides[cur]?.id === s.id) next();
  };

  // Only the current, previous and next slides are in the page, so a phone loads one clip at a time.
  const nextIdx = slides.length > 1 ? (cur + 1) % slides.length : -1;
  const mounted = new Set([cur, prev, nextIdx].filter((x) => x !== null && x >= 0));

  return (
    <section className="relative h-[100svh] min-h-[560px] w-full overflow-hidden bg-ink text-white" aria-label="Hotel film">
      <picture>
        <source srcSet={PHOTOS.heroPoster} type="image/webp" />
        <img src={PHOTOS.heroPoster.replace('.webp', '.jpg')} alt="Reception and lobby at Hotel Bhopal Inn" className={`img-cover transition-opacity duration-1000 ${ready ? 'opacity-0' : 'opacity-100'}`} fetchPriority="high" />
      </picture>

      {slides.map((s, i) => {
        if (!mounted.has(i)) return null;
        const show = i === cur || i === prev;
        const z = i === cur ? 2 : 1;
        const style = { zIndex: z, opacity: show ? 1 : 0, transition: `opacity ${FADE_MS}ms ease` };
        return s.type === 'video' ? (
          <video
            key={s.id}
            ref={(el) => { if (el) videos.current[s.id] = el; else delete videos.current[s.id]; }}
            src={s.url}
            muted
            playsInline
            preload={i === cur ? 'auto' : 'metadata'}
            autoPlay={i === cur}
            poster={i === 0 ? PHOTOS.heroPoster : undefined}
            onPlaying={() => i === cur && setReady(true)}
            onTimeUpdate={onTime(s)}
            onEnded={() => (slides.length > 1 ? next() : videos.current[s.id]?.play())}
            onError={() => i === cur && next()}
            className="img-cover"
            style={style}
            aria-hidden="true"
          />
        ) : (
          <img key={s.id} src={s.url} alt="" onLoad={() => i === cur && setReady(true)} className="img-cover" style={style} />
        );
      })}

      <div className="absolute inset-0 z-[3] bg-gradient-to-t from-black/55 via-black/5 to-black/30" />
      <div className="absolute inset-x-0 bottom-0 z-[4]">{children}</div>

      {slides.length > 0 && (
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? 'Play film' : 'Pause film'}
          className="absolute top-[124px] right-4 sm:top-[140px] sm:right-8 z-[5] grid h-11 w-11 place-items-center rounded-full border border-white/50 text-white backdrop-blur-sm hover:bg-white hover:text-ink transition-colors"
        >
          {paused ? <Play size={16} strokeWidth={1.5} /> : <Pause size={16} strokeWidth={1.5} />}
        </button>
      )}
    </section>
  );
};

export default HeroVideo;
