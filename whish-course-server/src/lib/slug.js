import { db } from '../db/index.js';

export function slugify(s) {
  return (
    String(s)
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9؀-ۿ]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'course'
  );
}

export function uniqueCourseSlug(title, exceptId = 0) {
  const base = slugify(title);
  let slug = base;
  for (let i = 2; db().prepare('SELECT 1 FROM courses WHERE slug = ? AND id != ?').get(slug, exceptId); i++) {
    slug = `${base}-${i}`;
  }
  return slug;
}
