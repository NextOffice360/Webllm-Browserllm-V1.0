WHICH FOLDER SHOULD I UPLOAD?
=============================

1) deploy/1-php-mariadb-hosting/
   -> Use this for Shared PHP Hosting (cPanel, Hostinger, Namecheap, GoDaddy, Bluehost, etc.)
   -> Contains: index.html, .htaccess, assets/, php-api/ (schema.sql, config.example.php, products.php)

2) deploy/2-netlify-vercel-github/
   -> Use this for Netlify, Vercel, or GitHub Pages
   -> Contains: index.html, assets/, _headers, _redirects, vercel.json

Re-run "pnpm run build" anytime after editing code to refresh both folders automatically.
