import { Link } from 'react-router-dom';
import SiteLayout from '@/site/SiteLayout';
import useSeo from '@/site/useSeo';

const NotFound = () => {
  useSeo({ title: 'Page not found | Hotel Bhopal Inn', description: 'This page could not be found.', noindex: true });
  return (
    <SiteLayout>
      <section className="section">
        <div className="wrap-narrow text-center">
          <p className="eyebrow mb-4">Page not found</p>
          <h1 className="display-lg">We could not find that page</h1>
          <p className="lead mt-5">It may have moved. These links will get you where you need to go.</p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Link to="/" className="pill-clay">Home</Link>
            <Link to="/rooms" className="pill-line">Rooms</Link>
            <Link to="/booking" className="pill-line">Book a stay</Link>
          </div>
        </div>
      </section>
    </SiteLayout>
  );
};

export default NotFound;
