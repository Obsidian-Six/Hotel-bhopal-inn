// Shared by the blog pages.
export const BLOG_CATEGORIES = ['Stay in Bhopal', 'Bhopal guide', 'Celebrations', 'Food', 'Business travel'];

export const dateIn = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

