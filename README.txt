SNERA Search Console indexing safeguards — incremental patch
Apply after advanced SEO and admin listing patches. Back up existing files.
Changes: strict prerender default, validate sitemap candidates and redirects, reject ambiguous historical slugs, exclude alternate blog canonicals, include actual modification dates, return 404 for unknown blog routes on Apache.
Deploy backend first, then PRERENDER_STRICT=true npm run build in frontend with correct API URL. Deploy complete clean build including .htaccess; remove stale generated HTML from previous deployment (do not remove unrelated server files). Merge hosting-specific rules as needed.
Check curl -I https://snera.in/product/definitely-nonexistent-test-slug (404), old product URLs (301 to correct current slug), new URLs (200), sitemap.xml (200 XML). Check actual affected URLs from Search Console exports. Do not remove intentional noindex, robots blocks or redirects. No fabricated ratings; genuine review feature is not included.
Tests: node --check passed for four changed JS files. No live server, database, Apache or production build test performed. No DB changes. Google indexing not guaranteed.
