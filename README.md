# Calculator

A scientific calculator PWA designed primarily for offline smartphone usage. Uses [MathLive](https://github.com/arnog/mathlive) for expression entry and [Compute Engine](https://github.com/cortex-js/compute-engine) for evaluation. It supports exact arithmetic, complex numbers, calculus, and basic symbolic simplification.

## Development

Use Node.js 24 or later and npm.

```sh
npm ci
npm run dev
```

GitHub Actions runs the tests, type check, and production build on pull requests.

## Production build

The service worker runs in the production build.
The build ships the [app license](LICENSE) as `LICENSE.txt` and the notices for bundled software and fonts as `THIRD-PARTY-NOTICES.txt`.

```sh
npm run typecheck
npm test
npm run build
npm run preview
```
