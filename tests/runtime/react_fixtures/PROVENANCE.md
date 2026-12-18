# Vendored React fixtures (RT6, 2026-12-18)

Production CommonJS builds copied verbatim (licence headers
intact, `LICENSE` file in each package) from the on-disk
`node_modules` of `~/workspace/ts-spaces/on-box-proofs-tracker`
— no CDN fetch, no bundler:

- `react` 19.2.5 — `index.js`, `cjs/react.production.js`
- `react-dom` 19.2.5 — `index.js`, `client.js`, `server.js`,
  `server.node.js`, `cjs/react-dom.production.js`,
  `cjs/react-dom-client.production.js`,
  `cjs/react-dom-server.node.production.js`,
  `cjs/react-dom-server-legacy.node.production.js`
- `scheduler` 0.27.0 — `index.js`,
  `cjs/scheduler.production.js`

Each `package.json` is a minimal local manifest (name,
version, licence, main/exports subset) written for this
fixture; upstream manifests carry the same name/version.
React is MIT-licensed (Meta Platforms, Inc. and affiliates);
see the `LICENSE` files. This is a compatibility test
fixture, not a tok-js dependency and not shipped in Pluto.
The Pluto differential vendors the same client builds under
`crates/pluto-js/tests/fixtures/react/` in the Pluto tree.
