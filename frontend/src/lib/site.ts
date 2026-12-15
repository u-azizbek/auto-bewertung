// Public address of the website. Vercel sets VERCEL_PROJECT_PRODUCTION_URL (the production
// domain, without https://) at build time; set SITE_URL to override, e.g. for your own domain.
export const SITE_URL = (
  process.env.SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000")
).replace(/\/$/, "");
