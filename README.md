# Calculator

A smartphone-first scientific calculator PWA with offline MathLive expression entry and Compute Engine evaluation. It supports exact arithmetic, complex numbers, calculus, and basic symbolic simplification.

## Development

Use Node.js 24 or later and npm.

```sh
npm ci
npm run dev
```

GitHub Actions runs the tests, type check, and production build on pull requests.

## Production build and offline check

```sh
npm run typecheck
npm test
npm run build
npm run preview
```

The service worker runs in the production build. Open the preview on localhost, wait for the service worker to activate, then go offline and reload. To check installation on a phone, open the build over HTTPS, add it to the home screen, then reopen it with the network disabled.

## GitHub Pages

Set the publishing source to **GitHub Actions** under **Settings → Pages**. The workflow checks types, builds the static site, and deploys `dist` on pushes to `main`. The build uses relative URLs so it can run under the default repository path or at the root of a custom domain.
