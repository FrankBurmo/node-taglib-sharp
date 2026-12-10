# node-taglib-sharp

[![CI](https://github.com/FrankBurmo/node-taglib-sharp/actions/workflows/ci.yml/badge.svg)](https://github.com/FrankBurmo/node-taglib-sharp/actions/workflows/ci.yml)

Read and write metadata in audio and video files using a unified Node.js API. This library is a
TypeScript port of TagLib# and includes type declarations. Supported metadata depends on the
container and tagging format; Matroska and WebM are read-only.

The library requires Node.js 24 or newer and has no runtime npm dependencies.

## Supported Tagging Formats
* [APE](http://wiki.hydrogenaud.io/index.php?title=APE_key): `AAC`, `APE`, `FLAC`, `M2A`, `MP1`, `MP2`, `MP3`
* [Apple QuickTime/iTunes](https://developer.apple.com/documentation/quicktime-file-format/metadata_atoms_and_types) MPEG4: `M4A`, `M4B`, `M4P`, `M4V`, `MP4`
* [ASF](https://docs.microsoft.com/en-us/windows/win32/wmformat/overview-of-the-asf-format): `ASF`, `WMA`, `WMV`
* DIVX: `AVI`, `DIVX`, `WAV`
* [ID3v1](https://id3.org/ID3v1): `AAC`, `FLAC`, `M2A`, `MP1`, `MP2`, `MP3`
* [ID3v2](https://id3.org/Developer%20Information): `AAC`, `AIF`, `AIFF`, `AVI`, `DIVX`, `FLAC`, `M2A`, `MP1`, `MP2`, `MP3`, `WAV`
* [Matroska/WebM](https://www.matroska.org/technical/tagging.html): `MK3D`, `MKA`, `MKS`, `MKV`, `WEBM` _read-only_
* MovieID: `AVI`, `DIVX`, `WAV`
* [RIFF Info](https://www.exiftool.org/TagNames/RIFF.html#Info): `AVI`, `DIVX`, `WAV`
* [Xiph Comment](https://www.xiph.org/vorbis/doc/v-comment.html): `FLAC`, `OGA`, `OGG`, `OGV`, `OPUS`

## Supported File Formats
* Advanced Audio Codec (AAC): `AAC`
* Advanced Systems Format (ASF): `ASF`, `WMA`, `WMV`
* Audio Interchange Format (AIFF): `AIF`, `AIFF`
* Free Lossless Audio Codec (FLAC): `FLAC`
* Matroska: `MK3D`, `MKA`, `MKS`, `MKV`
* MPEG-1/2 Audio: `M2A`, `MP1`, `MP2`, `MP3`
* MPEG-1/2 Video: `M2V`, `MPE`, `MPEG`, `MPG`, `MPV2`
* MPEG4: `M4A`, `M4B`, `M4P`, `M4V`, `MP4`
* Monkey's Audio: `APE`
* Ogg: `OGA`, `OGG`, `OGV`, `OPUS`
* Resource Interchange File Format (RIFF): `AVI`, `DIVX`, `WAV`
* WebM: `WEBM`

## Installation
```sh
npm install node-taglib-sharp
```

## Getting Started
Use `File.createFromPath` to select a format from the file extension. An optional MIME type can
override this selection. The returned object's `tag` and `properties` provide a common interface;
format-specific classes are also available.

```typescript
import {File} from "node-taglib-sharp";

const file = File.createFromPath("path/to/file.mp3");
try {
    console.log(file.properties.audioBitrate);
    console.log(file.tag.title);

    file.tag.title = "Example title";
    file.tag.performers = ["Example artist"];
    file.save();
} finally {
    file.dispose();
}
```

File operations are synchronous. Saving modifies the original file in place and is not atomic:
keep a backup when data loss would be costly, and handle I/O errors. Files flagged as possibly
corrupt are not saved; check `isPossiblyCorrupt` and `corruptionReasons` for diagnostics.
Custom storage can implement `IFileAbstraction` with seekable `IStream` instances. `ReadStyle`
also supports skipping property reads and lazy picture loading where supported.

For local regular files, `File.saveSafely` edits a temporary copy before replacing the original:

```typescript
File.saveSafely("path/to/file.mp3", file => {
    file.tag.title = "Example title";
});
```

The callback must be synchronous and must not retain the supplied file. The original is not
modified if copying, editing or saving fails before replacement, provided nothing else changes it.
Use exclusive access: concurrent writers are not detected. Replacement uses a same-directory
temporary copy and `rename`; atomicity and replacement support depend on the filesystem and OS.
This is not a durability guarantee after a crash or power loss, and interrupted operations may
leave temporary files. It requires space for a full copy plus any growth, directory and file
permissions, and can fail if the target is open or locked. Symbolic links and custom file
abstractions are not supported. Replacement creates a new file: ownership, ACLs, timestamps, hard
links and other metadata may not be preserved. Continue to keep backups for valuable data.

See the [API documentation](docs/README.md), especially [File](docs/classes/File.md) and
[Tag](docs/classes/Tag.md).

## Development

Use Node.js 24 (also specified in `.nvmrc`) and install the locked dependencies with `npm ci`.
The CI workflow runs on Windows with Node.js 24.

```sh
npm run build
npm run lint
npm run check-cycles
npm run check-strict-null
npm run typecheck-tests
npm test
```

`npm run lint` runs Oxlint with type-aware rules followed by ESLint for rules not yet migrated.
Oxlint also runs JSDoc alignment, prefer-arrow, formatting and some ESLint core rules through
JavaScript plugins; Oxlint's JavaScript plugin support is currently alpha. ESLint still enforces
naming conventions.
For editor diagnostics, use the Oxc and ESLint extensions; both configurations are needed.
`npm run lint:naming-oxlint` separately evaluates an experimental Oxlint naming rule; it does not
replace ESLint in `npm run lint`. It uses an unofficial 0.x plugin and a prerelease Effect peer
dependency. The experimental configuration skips `src/id3v2/frameIdentifiers.ts` because its
ESLint inline exception is not understood by Oxlint; ESLint still checks the unsuppressed portion.
The plugin has known differences from the TypeScript ESLint rule, including no type-aware `types`
option and no checks for template-literal enum member names. These limitations must be assessed
before switching the default lint command.
The TypeScript 7 compiler builds and type-checks the project. TypeScript 6 remains installed as a
compatibility API for tools including ESLint, ts-node and TypeDoc.

`npm test` runs the lint and dependency-cycle tool tests, the staged strict-null check and its test,
bounded deterministic input mutations, unit tests and integration tests. `npm run test-lint` checks
the hybrid lint configuration, and `npm run test-fuzz` runs the
mutation tests separately. Each fixture is read in a child process with a 15-second timeout, a
128 MiB V8 heap limit and a 16 MiB limit on individual `Uint8Array` allocations. These test limits
are not runtime limits and do not bound total process memory.
`npm run test-unit-with-coverage` reports unit coverage; `npm run generate-docs` generates the
API documentation. The cycle check uses dependency-cruiser and the SWC TypeScript parser across
the source tree; use explicit `import type` and `export type` for type-only dependencies.

Strict null checking is being introduced incrementally. `npm run check-strict-null` checks the
central file/stream code and selected EBML and MPEG-4 parser files listed in
`test-tools/check-strict-null.cjs`. The TypeScript 7 native compiler's unstable API loads the
whole project using `tsconfig.strict-null.json`, but the check reports diagnostics only for
those files and project-wide diagnostics; errors in other source
files are not checked yet, and their declarations may still be inaccurate. It does not enable
`strictPropertyInitialization`. Expand the checked list as dependencies are corrected. Public
declarations that currently omit `undefined` must be reviewed as potential breaking changes and
scheduled for a major release rather than silently corrected in a patch release.

See the [technical upgrade plan](plan.md) for completed and proposed work and the
[release guide](RELEASE_GUIDE.md) for the current release checklist.

## Limitations

* Matroska/WebM tagging is read-only.
* File positions use JavaScript numbers, limiting safe positions to `Number.MAX_SAFE_INTEGER`
  (approximately 8 PiB).
* MPEG-4 box and EBML element nesting is limited to 128 levels. There is no general memory or
  execution-time limit for parsing; isolate untrusted files using appropriate process limits.

## License

[LGPL-2.1-or-later](LICENSE).
