<h1 align="center">Inkwell</h1>
<p align="center">A friendly blog platform to write, read and share articles.</p>

<p align="center">
  <a href="../../actions/workflows/deploy.yml"><img alt="Deploy" src="../../actions/workflows/deploy.yml/badge.svg"></a>
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue">
</p>

<p align="center"><a href="../../issues">Report an issue</a> · <a href="docs/DEPLOYMENT.md">Deployment</a> · <a href="docs/FIREBASE_SETUP.md">Firebase setup</a></p>

## About

Inkwell lets people create an account, publish articles, and discover posts by category or search. Readers can like articles and join the discussion in comments. It installs on a phone like an app and keeps working for pages already visited when the connection drops.

## Features

- Register, log in, log out, reset password, update profile
- Rich editor: toolbar for bold, italic, headings, quotes, lists, links, images and code, live side-by-side preview, keyboard shortcuts, word count and an automatic draft saved on your device
- Create, edit and delete your own articles (with a confirmation before deleting)
- Sign in with email or Google
- Categories, search by title, author, category or keyword, paginated listings
- Comments (add, edit and delete your own; post authors can remove comments on their posts)
- Likes with a live total, reading time, related articles
- Light and dark themes, responsive layout, keyboard and screen reader friendly
- Installable PWA with an offline page and an update prompt

## Tech stack

Vanilla JavaScript and CSS, Vite, Firebase Authentication and Cloud Firestore (free Spark plan), GitHub Actions and GitHub Pages.

## Project structure

```
index.html            page shell
src/main.js           routing, views and app logic
src/firebase.js       Firebase set-up from build-time secrets
src/style.css         design tokens and styles
public/               manifest, service worker, icons, offline and 404 pages
firestore.rules       database security rules
.github/workflows/    deploy, CodeQL; dependabot.yml keeps dependencies fresh
docs/                 deployment and Firebase guides
```

## Contributing

Local development: install Node.js 22, run `npm install`, then `npm run dev`. Provide the four `VITE_FIREBASE_*` values in a local `.env` file (never commit it).

## Security

See [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE). Fonts are the visitor's own system fonts; no third-party fonts or icon sets are bundled.
