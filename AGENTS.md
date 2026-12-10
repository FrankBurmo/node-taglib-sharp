# Repository guidance

## Project

- Node.js library for reading and writing media metadata. Runtime dependencies are intentionally absent.
- Use Node.js 24 or newer; CI currently uses Node 24 on Windows. The TypeScript source uses `nodenext`
  and currently builds to CommonJS. Preserve both CommonJS consumers and existing public exports.
- Format implementations are under `src/`; public exports are collected in `src/index.ts`.
  Tests are in `test-unit/` and `test-integration/`, with media fixtures under
  `test-integration/resources/`.

## Changes and validation

- Keep synchronous APIs and file-abstraction support intact unless a change explicitly requires otherwise.
  `File.save()` modifies the original in place; `File.saveSafely()` is an opt-in local-file operation.
- Treat file sizes, offsets and input data as untrusted. Check bounds and integer safety before
  allocating, reading or writing; avoid rejecting valid files without documenting a justified limit.
- Never modify source fixtures in place. Use isolated temporary copies for write and failure tests,
  and clean up only paths created by the test.
- Add focused regression tests for changed behavior. Run the smallest relevant Mocha selection first.
  For broader validation use `npm run build`, `npm run lint`, `npm run check-cycles`,
  `npm run typecheck-tests` and `npm test`. The test suites use `ts-node/register` and legacy decorators.
- `npm run test-fuzz` exercises deterministic malformed inputs in isolated, time-limited child
  processes. Keep fixtures read-only and preserve the worker resource limits.
- Keep type-only dependencies explicit using `import type` and `export type` where appropriate;
  the dependency-cycle check distinguishes type-only imports from runtime dependencies.
- Update README or API documentation when behavior or public APIs change. `npm run generate-docs`
  regenerates the API reference; avoid unrelated generated-documentation churn.
- Consult `plan.md` for current priorities and keep its status accurate when completing planned work.
