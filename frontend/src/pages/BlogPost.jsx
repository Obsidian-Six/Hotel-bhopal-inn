import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Phone, Star, CalendarCheck, PartyPopper, Briefcase } from 'lucide-react';
import SiteLayout from '@/site/SiteLayout';
import useSeo, { breadcrumbSchema, faqSchema } from '@/site/useSeo';
import useApi from '@/site/useApi';
import { Accordion, Reveal, Spinner, WhatsAppIcon } from '@/site/ui';
import { BookDirect } from '@/site/sections';
import { HOTEL, GOOGLE_RATING, mediaUrl, waLink, eventsWaLink } from '@/site/hotel';
import { renderMarkdown } from '@/site/markdown';
import PostCard from '@/site/PostCard';
import { dateIn } from '@/site/blogUtils';

// What each article ends with, so every reader has one clear next step.
const CTAS = {
  stay: {
    Icon: CalendarCheck,
    title: 'Stay with us in Bhopal',
    text: `Air-conditioned rooms in Danish Nagar, 10 minutes from Rani Kamlapati Station. Book on our website for our best rate and free breakfast every morning, with no booking fees.`,
    primary: { to: '/booking', label: 'Check prices & book' },
    wa: () => waLink('Hi, I read your blog and want to ask about a room.'),
    waLabel: 'WhatsApp the front desk',
    tel: HOTEL.phone, telLabel: HOTEL.phoneLabel,
  },
  celebration: {
    Icon: PartyPopper,
    title: 'Plan your celebration with us',
    text: 'Birthday room decoration, rooftop parties and a family hall for up to 80 guests, with food from our own kitchen.',
    primary: { to: '/banquet', label: 'See celebrations' },
    wa: () => eventsWaLink('Hi, I read your blog and want to plan a celebration.'),
    waLabel: 'WhatsApp our events team',
    tel: HOTEL.phone2, telLabel: HOTEL.phone2Label,
  },
  corporate: {
    Icon: Briefcase,
    title: 'Travelling to Bhopal for work?',
    text: 'Clean, quiet rooms with free Wi-Fi, a 24-hour front desk and free breakfast when you book direct. Ask us about rates for your team or regular stays.',
    primary: { to: '/booking', label: 'Book a room' },
    wa: () => waLink('Hi, I want to ask about corporate rates.'),
    waLabel: 'Ask about corporate rates',
    tel: HOTEL.phone, telLabel: HOTEL.phoneLabel,
  },
};

const CtaCard = ({ kind = 'stay', compact = false }) => {
  const c = CTAS[kind] || CTAS.stay;
  return (
    <div className={`rounded-[28px] bg-sand ${compact ? 'p-7' : 'p-8 sm:p-10'}`}>
      <c.Icon size={26} strokeWidth={1.5} className="text-clay" />
      <p className={`${compact ? 'display-sm' : 'display-md'} mt-4`}>{c.title}</p>
      <p className="mt-3 text-[16px] leading-relaxed text-ink-soft">{c.text}</p>
      <div className="mt-6 flex flex-col gap-3">
        <Link to={c.primary.to} className="pill-clay justify-center">{c.primary.label}</Link>
        <a href={c.wa()} target="_blank" rel="noopener noreferrer" className="pill-line justify-center gap-2"><WhatsAppIcon className="w-4 h-4" /> {c.waLabel}</a>
        <a href={`tel:${c.tel}`} className="inline-flex items-center justify-center gap-2 text-[15px] link-line"><Phone size={15} /> {c.telLabel}</a>
      </div>
    </div>
  );
};

const ReviewNudge = () => (
  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-line py-5 text-[15px]">
    <span className="inline-flex items-center gap-1 text-gold" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <Star key={i} size={16} fill="currentColor" strokeWidth={0} />)}</span>
    <span><strong>{GOOGLE_RATING.score}</strong> on Google from {GOOGLE_RATING.count}+ guests.</span>
    <a href={GOOGLE_RATING.url} target="_blank" rel="noopener noreferrer" className="link-line">Read reviews</a>
    <span className="text-ink-soft">Stayed with us? <a href={GOOGLE_RATING.url} target="_blank" rel="noopener noreferrer" className="link-line">Leave a review</a></span>
  </div>
);

const BlogPost = () => {
  const { slug } = useParams();
  const { data: post, loading } = useApi(`/api/blog/${encodeURIComponent(slug)}`, null);
  const ok = post && post._id;
  const html = useMemo(() => (ok ? renderMarkdown(post.body, post.photoCredits) : ''), [ok, post]);
  const credit = ok ? post.photoCredits?.[post.coverImage] : null;
  const path = `/blog/${slug}`;

  useSeo({
    title: ok ? (post.metaTitle || `${post.title} | ${HOTEL.name}`) : `Blog | ${HOTEL.name}`,
    description: ok ? (post.metaDescription || post.excerpt || post.title) : 'Bhopal guides and hotel news.',
    path,
    image: ok && post.coverImage ? mediaUrl(post.coverImage) : undefined,
    noindex: !loading && !ok,
    schema: ok ? [
      {
        '@context': 'https://schema.org', '@type': 'BlogPosting',
        headline: post.title.slice(0, 110), description: post.metaDescription || post.excerpt,
        url: `${HOTEL.url}${path}`, mainEntityOfPage: `${HOTEL.url}${path}`,
        image: post.coverImage ? [mediaUrl(post.coverImage)] : undefined,
        datePublished: post.publishedAt, dateModified: post.updatedAt, inLanguage: 'en-IN',
        author: { '@type': 'Organization', name: post.author || `Team ${HOTEL.name}`, url: HOTEL.url },
        publisher: { '@id': `${HOTEL.url}/#hotel` }, articleSection: post.category,
      },
      breadcrumbSchema([['Home', '/'], ['Blog', '/blog'], [post.title, path]]),
      ...(post.faqs?.length ? [faqSchema(post.faqs)] : []),
    ] : undefined,
  });

  if (loading && !ok) return <SiteLayout><Spinner className="py-40" /></SiteLayout>;
  if (!ok) {
    return (
      <SiteLayout>
        <section className="section text-center wrap">
          <h1 className="display-lg">We could not find that article</h1>
          <Link to="/blog" className="pill-clay mt-8">See all articles</Link>
        </section>
      </SiteLayout>
    );
  }

  return (
    <SiteLayout>
      <article className="section pt-10 sm:pt-14">
        <div className="wrap">
          <nav aria-label="Breadcrumb" className="text-[14px] text-ink-soft">
            <Link to="/" className="hover:text-ink">Home</Link> <span aria-hidden="true">/</span>{' '}
            <Link to="/blog" className="hover:text-ink">Blog</Link> <span aria-hidden="true">/</span>{' '}
            <span>{post.category}</span>
          </nav>
          <Reveal className="max-w-4xl">
            <h1 className="display-lg mt-6">{post.title}</h1>
            <p className="mt-5 text-[15px] text-ink-soft">{dateIn(post.publishedAt)} · {post.minutes} min read · {post.author}</p>
          </Reveal>
          {post.coverImage && (
            <div className="relative mt-10 aspect-[16/9] sm:aspect-[16/8] overflow-hidden rounded-[28px] bg-sand">
              <img src={mediaUrl(post.coverImage, 1600)} alt={post.coverAlt || post.title} className="img-cover" fetchPriority="high" />
            </div>
          )}
          {credit && (
            <p className="mt-3 text-[13px] text-ink-soft">
              {credit.caption}. Photo: <a className="link-line" href={credit.source} target="_blank" rel="noopener noreferrer">{credit.credit}</a>, <a className="link-line" href={credit.licenseUrl} target="_blank" rel="noopener noreferrer">{credit.license}</a>
            </p>
          )}

          <div className="mt-12 grid gap-14 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-20">
            <div className="max-w-[720px]">
              <div className="prose-blog" dangerouslySetInnerHTML={{ __html: html }} />
              {post.faqs?.length > 0 && (
                <section className="mt-14">
                  <h2 className="display-sm mb-6">Questions and answers</h2>
                  <Accordion items={post.faqs} />
                </section>
              )}
              <div className="mt-14"><ReviewNudge /></div>
              <div className="mt-10 lg:hidden"><CtaCard kind={post.cta} /></div>
            </div>
            <aside className="hidden lg:block">
              <div className="sticky top-28"><CtaCard kind={post.cta} compact /></div>
            </aside>
          </div>
        </div>
      </article>

      {post.related?.length > 0 && (
        <section className="section-sm border-t border-line">
          <div className="wrap">
            <h2 className="display-md mb-10">Keep reading</h2>
            <div className="grid gap-x-10 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
              {post.related.map((p) => <PostCard key={p._id} post={p} />)}
            </div>
          </div>
        </section>
      )}

      {post.cta !== 'celebration' && <BookDirect />}
    </SiteLayout>
  );
};

export default BlogPost;
