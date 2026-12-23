import { useState } from 'react';
import { Reveal } from './ui';
import { GOOGLE_RATING, GOOGLE_REVIEWS } from './hotel';
import { IS_DEMO } from '@/lib/demo';

// Guest reviews laid out like Google's own review cards, so guests recognise them at a glance.
// Live reviews from /api/reviews are used when the Google key is set up; otherwise the saved ones.

export const GoogleG = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

const Stars = ({ value, size = 16 }) => (
  <span className="inline-flex gap-[2px]" aria-label={`${value} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((i) => {
      const fill = Math.max(0, Math.min(1, value - (i - 1)));
      return (
        <svg key={i} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
          <defs>
            <linearGradient id={`g${i}-${Math.round(fill * 100)}`}>
              <stop offset={`${fill * 100}%`} stopColor="#FBBC04" />
              <stop offset={`${fill * 100}%`} stopColor="#DADCE0" />
            </linearGradient>
          </defs>
          <path fill={`url(#g${i}-${Math.round(fill * 100)})`} d="M12 17.3 18.2 21l-1.6-7L22 9.2l-7.2-.6L12 2 9.2 8.6 2 9.2 7.5 14l-1.7 7z" />
        </svg>
      );
    })}
  </span>
);

const COLORS = ['#1A73E8', '#D93025', '#188038', '#E37400', '#9334E6', '#00796B', '#C5221F', '#5F6368'];
const colorFor = (name) => COLORS[[...String(name)].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];

const monthsAgo = (date) => {
  if (!date) return '';
  const d = new Date(date);
  const now = new Date();
  const m = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
  if (m <= 0) return 'this month';
  if (m === 1) return 'a month ago';
  if (m < 12) return `${m} months ago`;
  return m < 24 ? 'a year ago' : `${Math.floor(m / 12)} years ago`;
};

const ReviewCard = ({ r }) => {
  const [more, setMore] = useState(false);
  const long = r.text.length > 190;
  return (
    <article className="flex h-full flex-col rounded-2xl border border-[#E0E0E0] bg-white p-5 sm:p-6 shadow-[0_1px_2px_rgba(60,64,67,0.15)]" style={{ fontFamily: 'Roboto, Arial, "DM Sans Variable", sans-serif' }}>
      <header className="flex items-start gap-3">
        {r.photo ? (
          <img src={r.photo} alt="" className="h-10 w-10 rounded-full object-cover" loading="lazy" referrerPolicy="no-referrer" />
        ) : (
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-[17px] font-medium text-white" style={{ background: colorFor(r.name) }} aria-hidden="true">
            {String(r.name).trim().charAt(0).toUpperCase()}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-medium text-[#202124]">{r.name}</p>
          <p className="text-[13px] text-[#70757A]">{r.when}</p>
        </div>
        <GoogleG className="h-5 w-5 shrink-0" />
      </header>
      <div className="mt-3"><Stars value={r.rating} /></div>
      <p className={`mt-2.5 text-[14.5px] leading-[1.6] text-[#3C4043] ${long && !more ? 'line-clamp-5' : ''}`}>{r.text}</p>
      {long && (
        <button type="button" onClick={() => setMore((v) => !v)} className="mt-1 self-start text-[14px] font-medium text-[#1A73E8] hover:underline">
          {more ? 'Less' : 'Read more'}
        </button>
      )}
    </article>
  );
};

const GoogleReviews = ({ live }) => {
  if (IS_DEMO) return null; // real guests' words, not to be shown as the demo hotel's
  const fromApi = Array.isArray(live) && live.length
    ? live.filter((r) => r.text && r.rating >= 4).map((r) => ({ name: r.name, rating: r.rating, text: r.text, when: r.time, photo: r.profile_photo_url }))
    : [];
  const reviews = (fromApi.length >= 3 ? fromApi : GOOGLE_REVIEWS.map((r) => ({ ...r, when: monthsAgo(r.date) }))).slice(0, 6);

  return (
    <section className="section border-t border-line" aria-labelledby="reviews-h">
      <div className="wrap">
        <Reveal className="flex flex-col items-center text-center">
          <p className="eyebrow mb-4">Guest reviews</p>
          <h2 id="reviews-h" className="display-lg">What our guests say</h2>
          <a
            href={GOOGLE_RATING.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-8 inline-flex items-center gap-4 rounded-2xl border border-[#E0E0E0] bg-white px-5 py-4 shadow-[0_1px_2px_rgba(60,64,67,0.15)] hover:shadow-md transition-shadow"
            style={{ fontFamily: 'Roboto, Arial, "DM Sans Variable", sans-serif' }}
          >
            <GoogleG className="h-9 w-9" />
            <span className="text-left">
              <span className="block text-[15px] text-[#3C4043]">Google Reviews</span>
              <span className="flex items-center gap-2">
                <span className="text-[22px] font-medium text-[#202124] leading-none">{GOOGLE_RATING.score}</span>
                <Stars value={GOOGLE_RATING.score} size={18} />
                <span className="text-[14px] text-[#70757A]">({GOOGLE_RATING.count})</span>
              </span>
            </span>
          </a>
        </Reveal>

        <div className="mt-12 -mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3 sm:gap-5">
          {reviews.map((r, i) => (
            <Reveal key={r.name} delay={(i % 3) * 0.08} className="w-[85%] shrink-0 snap-center sm:w-auto">
              <ReviewCard r={r} />
            </Reveal>
          ))}
        </div>

        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <a href={GOOGLE_RATING.url} target="_blank" rel="noopener noreferrer" className="pill pill-ink">See all {GOOGLE_RATING.count} reviews on Google</a>
        </div>
      </div>
    </section>
  );
};

export default GoogleReviews;
