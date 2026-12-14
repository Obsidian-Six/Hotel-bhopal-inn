import { Link } from 'react-router-dom';
import SiteLayout from '@/site/SiteLayout';
import useSeo, { breadcrumbSchema } from '@/site/useSeo';
import { PageHero, Reveal, SectionIntro } from '@/site/ui';
import { Location } from '@/site/sections';
import { HOTEL, PHOTOS } from '@/site/hotel';

const REASONS = [
  ['Good value', 'Fair prices with no compromise on cleanliness or comfort.'],
  ['Easy to reach', 'About 10 minutes from Rani Kamlapati Railway Station.'],
  ['Everyday comforts', 'Full AC, 24-hour hot and cold water and high-speed Wi-Fi.'],
  ['People who care', 'A friendly, trained team at the desk around the clock.'],
  ['Room to celebrate', 'A banquet hall and in-house catering for your events.'],
  ['Book direct', 'The best rate on our website, with no booking fees.'],
];

const About = () => {
  useSeo({
    title: 'About Hotel Bhopal Inn by Ten on Ten Stays | Bhopal',
    description: `Hotel Bhopal Inn by Ten on Ten Stays is a ${HOTEL.rooms}-room hotel in Danish Nagar, Bhopal, for business travellers, families and transit guests. Clean, comfortable and good value.`,
    path: '/about',
    image: PHOTOS.reception,
    schema: breadcrumbSchema([['Home', '/'], ['About Us', '/about']]),
  });

  return (
    <SiteLayout overlay>
      <PageHero image={PHOTOS.reception} eyebrow="About us" title="Our story" />

      <section className="section">
        <div className="wrap grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
          <SectionIntro align="left" eyebrow={`${HOTEL.name} by ${HOTEL.brand}`} title="Comfort, warmth and value for every guest">
            <p>
              Hotel Bhopal Inn was created with a simple belief: every guest deserves comfort, warmth and good value.
              From our home in Danish Nagar, we welcome business travellers, families and guests passing through Bhopal with the same care.
            </p>
            <p>Our {HOTEL.rooms} rooms are designed to give you the best stay in the city for the price, with a team that is always happy to help.</p>
          </SectionIntro>
          <Reveal className="relative aspect-[4/5] overflow-hidden rounded-[28px]">
            <img src={PHOTOS.roomDouble2} alt="A Double Deluxe Room at Hotel Bhopal Inn" loading="lazy" className="img-cover" />
          </Reveal>
        </div>
      </section>

      <section className="section bg-sage" aria-labelledby="why-h">
        <div className="wrap">
          <SectionIntro eyebrow="Why guests choose us" title={<span id="why-h">Small hotel, big care</span>} />
          <ul className="mt-16 grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {REASONS.map(([t, d], i) => (
              <Reveal as="li" key={t} delay={(i % 3) * 0.06} className="border-t border-ink/20 pt-6">
                <h3 className="display-sm">{t}</h3>
                <p className="mt-3 text-[17px] text-ink/80">{d}</p>
              </Reveal>
            ))}
          </ul>
        </div>
      </section>

      <section className="section">
        <div className="wrap-narrow text-center">
          <Reveal>
            <img src="/brand/logo.webp" alt={HOTEL.brand} className="mx-auto h-28 w-auto" loading="lazy" />
            <p className="lead mt-10">
              {HOTEL.brand} stands for top service, spotless rooms and a warm welcome. We believe in reliable comfort within reach, and a place that feels like home from the moment you walk in.
            </p>
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              <Link to="/booking" className="pill-clay">Book your stay</Link>
              <Link to="/contact" className="pill-line">Contact us</Link>
            </div>
          </Reveal>
        </div>
      </section>

      <Location />
    </SiteLayout>
  );
};

export default About;
