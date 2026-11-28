# Contributing

Thank you for helping make local speech easier to use. Small, focused contributions are welcome.

1. Open an issue for significant behavior or API changes; include the browser/version, transport, minimal English text, and steps to reproduce.
2. Fork the repository and work on a focused branch.
3. Run `npm ci` and `npm run check` with Node.js 22 or later.
4. For playback changes, also check actual browser MSE/Web Audio playback, cancellation, replay, and error handling. Node audio substitutes do not prove browser codec compatibility.
5. Update documentation, declarations, and CHANGELOG when behavior changes, and open a pull request describing the result and validation.

Do not commit node_modules, generated dist/releases, local secrets, or identifying local paths. Keep the SDK free of runtime npm dependencies and implicit network requests.

Vendored upstream sources are intentionally pinned and unmodified. To update them, preserve notices, record the upstream commit/file hashes in UPSTREAM.json, run the verification checks, and explain the update. Model or core phonemizer improvements should be coordinated with tiny-voca or dizione rather than represented as original work here.

By intentionally submitting contributions, you offer them under the repository's Apache-2.0 license. No additional CLA is required. Please follow CODE_OF_CONDUCT.md and report vulnerabilities privately as described in SECURITY.md.
