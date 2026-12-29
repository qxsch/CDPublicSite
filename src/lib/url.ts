const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Prefix a path from /public with the site base (GitHub Pages serves project sites under a sub-path). */
export const asset = (path: string) => `${BASE}/${path.replace(/^\//, '')}`;
