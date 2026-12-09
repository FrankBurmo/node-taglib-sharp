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

See the [API documentation](docs/README.md), especially [File](docs/classes/File.md) and
[Tag](docs/classes/Tag.md).

## Development

Use Node.js 24 (also specified in `.nvmrc`) and install the locked dependencies with `npm ci`.
The CI workflow runs on Windows with Node.js 24.

```sh
npm run build
npm run lint
npm run check-cycles
npm run typecheck-tests
npm test
```

`npm test` runs the dependency-cycle tool tests, unit tests and integration tests.
`npm run test-unit-with-coverage` reports unit coverage; `npm run generate-docs` generates the
API documentation. The cycle check uses dependency-cruiser and the SWC TypeScript parser across
the source tree; use explicit `import type` and `export type` for type-only dependencies.

See the [technical upgrade plan](plan.md) for completed and proposed work and the
[release guide](RELEASE_GUIDE.md) for the current release checklist.

## Limitations

* Matroska/WebM tagging is read-only.
* File positions use JavaScript numbers, limiting safe positions to `Number.MAX_SAFE_INTEGER`
  (approximately 8 PiB).

## License

[LGPL-2.1-or-later](LICENSE).
