import { Link } from 'react-router-dom';
import SiteLayout from '@/site/SiteLayout';
import useSeo from '@/site/useSeo';
import { seoFor } from '@/site/seoPages';
import { Accordion, Reveal, SectionIntro } from '@/site/ui';
import { FAQS, HOTEL, waLink } from '@/site/hotel';

const FAQ = () => {
  useSeo(seoFor('/faq'));

  return (
    <SiteLayout>
      <section className="section">
        <div className="wrap-narrow">
          <SectionIntro as="h1" eyebrow="Useful information" title="Questions & answers" />
          <Reveal className="mt-14"><Accordion items={FAQS} defaultOpen={0} /></Reveal>
          <Reveal className="mt-16 rounded-[28px] bg-linen p-8 sm:p-10 text-center">
            <p className="display-sm">Still have a question?</p>
            <p className="mt-3 text-ink-soft">Our front desk is open 24 hours.</p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <a href={waLink()} target="_blank" rel="noopener noreferrer" className="pill-clay">WhatsApp us</a>
              <a href={`tel:${HOTEL.phone}`} className="pill-line">Call {HOTEL.phoneLabel}</a>
              <Link to="/contact" className="pill-line">Contact page</Link>
            </div>
          </Reveal>
        </div>
      </section>
    </SiteLayout>
  );
};

export default FAQ;
