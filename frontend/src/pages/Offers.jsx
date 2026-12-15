import { Link } from 'react-router-dom';
import SiteLayout from '@/site/SiteLayout';
import useSeo, { breadcrumbSchema } from '@/site/useSeo';
import useApi from '@/site/useApi';
import { PageHero, Reveal, SectionIntro, Spinner } from '@/site/ui';
import { BookDirect } from '@/site/sections';
import { PHOTOS, mediaUrl, waLink } from '@/site/hotel';

const Offers = () => {
  const { data, loading } = useApi('/api/offers/active', []);
  const offers = Array.isArray(data) ? data : [];

  useSeo({
    title: 'Hotel Offers & Deals in Bhopal | Book Direct | Hotel Bhopal Inn',
    description: 'Current offers at Hotel Bhopal Inn, Bhopal. Book on our official website for the best rate, no booking fees and pay at hotel on most dates.',
    path: '/offers',
    schema: breadcrumbSchema([['Home', '/'], ['Offers', '/offers']]),
  });

  return (
    <SiteLayout overlay>
      <PageHero image={PHOTOS.rooftop} eyebrow="Offers" title="Special offers" height="short" />

      <section className="section">
        <div className="wrap">
          <SectionIntro title="Stay a little longer, pay a little less">
            <p>Our latest deals on rooms and celebrations. The best price is always on our own website.</p>
          </SectionIntro>

          {loading ? <Spinner /> : offers.length ? (
            <div className="mt-16 grid gap-14 md:grid-cols-2 lg:grid-cols-3">
              {offers.map((o) => (
                <Reveal as="article" key={o._id} className="flex flex-col">
                  {o.imageUrl && (
                    <div className="relative aspect-square overflow-hidden rounded-[28px] bg-sand">
                      <img src={mediaUrl(o.imageUrl, 960)} alt={o.title} loading="lazy" className="img-cover" />
                    </div>
                  )}
                  <h2 className="display-sm mt-6">{o.title}</h2>
                  {o.description && <p className="mt-3 text-[17px] text-ink/85">{o.description}</p>}
                  {o.validity && <p className="mt-3 text-[15px] text-ink-soft">{o.validity}</p>}
                  {o.terms && <p className="mt-1 text-[14px] text-ink-soft">{o.terms}</p>}
                  <div className="mt-6 flex flex-wrap gap-3">
                    <Link to="/booking" className="pill-clay">Book this offer</Link>
                    <a href={waLink(`Hi, I want to know more about the offer: ${o.title}`)} target="_blank" rel="noopener noreferrer" className="pill-line">Ask on WhatsApp</a>
                  </div>
                </Reveal>
              ))}
            </div>
          ) : (
            <Reveal className="mt-14 text-center">
              <p className="lead">There are no special offers right now, but booking direct is always our best rate.</p>
              <Link to="/booking" className="pill-clay mt-8">Check room prices</Link>
            </Reveal>
          )}
        </div>
      </section>

      <BookDirect />
    </SiteLayout>
  );
};

export default Offers;
