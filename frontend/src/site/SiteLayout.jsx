import SiteHeader from './SiteHeader';
import SiteFooter from './SiteFooter';

// Every guest-facing page: header, page content, footer. `overlay` lets the header float over a hero.
const SiteLayout = ({ children, overlay = false, className = '' }) => (
  <div className="site min-h-screen flex flex-col">
    <SiteHeader overlay={overlay} />
    <main id="main" className={`flex-grow ${overlay ? '' : 'pt-[76px] sm:pt-[88px]'} ${className}`}>
      {children}
    </main>
    <SiteFooter />
  </div>
);

export default SiteLayout;
