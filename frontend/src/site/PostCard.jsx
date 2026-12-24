import { Link } from 'react-router-dom';
import { Reveal } from './ui';
import { mediaUrl } from './hotel';

// One article in a list: photo, topic, title, summary.
const PostCard = ({ post }) => (
  <Reveal as="article" className="group flex flex-col">
    <Link to={`/blog/${post.slug}`} className="relative block aspect-[16/10] overflow-hidden rounded-[24px] bg-sand">
      <img
        src={post.coverImage ? mediaUrl(post.coverImage, 900) : '/photos/blog/city-of-lakes.webp'}
        alt={post.coverAlt || post.title}
        loading="lazy"
        className="img-cover transition-transform duration-700 group-hover:scale-[1.04]"
      />
    </Link>
    <p className="eyebrow mt-6">{post.category} · {post.minutes} min read</p>
    <h2 className="display-sm mt-3"><Link to={`/blog/${post.slug}`} className="hover:text-clay transition-colors">{post.title}</Link></h2>
    <p className="mt-3 text-[16px] leading-relaxed text-ink-soft">{post.excerpt}</p>
  </Reveal>
);

export default PostCard;
