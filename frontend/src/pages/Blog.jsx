import { useState } from 'react';
import { Link } from 'react-router-dom';
import SiteLayout from '@/site/SiteLayout';
import useSeo, { breadcrumbSchema } from '@/site/useSeo';
import useApi from '@/site/useApi';
import { PageHero, Spinner } from '@/site/ui';
import { BookDirect } from '@/site/sections';
import { HOTEL } from '@/site/hotel';
import { BLOG_CATEGORIES } from '@/site/blogUtils';
import PostCard from '@/site/PostCard';

const Blog = () => {
  const { data: posts, loading } = useApi('/api/blog', []);
  const [cat, setCat] = useState('');
  useSeo({
    title: 'Bhopal Travel Guide & Hotel Blog | Hotel Bhopal Inn',
    description: 'Where to stay, eat and celebrate in Bhopal: local guides, travel tips and hotel news from Hotel Bhopal Inn, Danish Nagar, near Rani Kamlapati Station.',
    path: '/blog',
    image: '/photos/blog/taj-ul-masajid-lake.webp',
    schema: [
      { '@context': 'https://schema.org', '@type': 'Blog', name: `${HOTEL.name} blog`, url: `${HOTEL.url}/blog`, inLanguage: 'en-IN', publisher: { '@id': `${HOTEL.url}/#hotel` } },
      breadcrumbSchema([['Home', '/'], ['Blog', '/blog']]),
    ],
  });

  const list = (Array.isArray(posts) ? posts : []).filter((p) => !cat || p.category === cat);
  const cats = BLOG_CATEGORIES.filter((c) => (Array.isArray(posts) ? posts : []).some((p) => p.category === c));

  return (
    <SiteLayout overlay>
      <PageHero image="/photos/blog/taj-ul-masajid-lake.webp" eyebrow="Bhopal guide" title="Stories, tips and local know-how" height="short">
        Where to go, what to eat and how to celebrate in the City of Lakes, from the team at {HOTEL.name}.
      </PageHero>
      <p className="wrap pt-3 text-right text-[13px] text-ink-soft">
        Taj-ul-Masajid across the water. Photo: <a className="link-line" href="https://www.flickr.com/photos/dalbera/16930201535/" target="_blank" rel="noopener noreferrer">Jean-Pierre Dalbéra</a>, <a className="link-line" href="https://creativecommons.org/licenses/by/2.0/" target="_blank" rel="noopener noreferrer">CC BY 2.0</a>
      </p>

      <section className="section">
        <div className="wrap">
          {cats.length > 1 && (
            <div className="flex flex-wrap gap-2 mb-12" role="tablist" aria-label="Topics">
              {['', ...cats].map((c) => (
                <button
                  key={c || 'all'}
                  type="button"
                  onClick={() => setCat(c)}
                  className={`rounded-full border px-4 py-2 text-[14px] transition-colors ${cat === c ? 'bg-ink text-ivory border-ink' : 'border-line hover:border-ink'}`}
                >
                  {c || 'All'}
                </button>
              ))}
            </div>
          )}
          {loading && !list.length ? <Spinner /> : list.length ? (
            <div className="grid gap-x-10 gap-y-16 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((p) => <PostCard key={p._id} post={p} />)}
            </div>
          ) : (
            <p className="lead text-center">New articles are on the way. Meanwhile, <Link to="/rooms" className="link-line">see our rooms</Link>.</p>
          )}
        </div>
      </section>

      <BookDirect />
    </SiteLayout>
  );
};

export default Blog;
