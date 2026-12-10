import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import {assert} from "chai";
import {suite, test} from "@testdeck/mocha";

import ExtendedFileTests from "./utilities/extendedFileTests";
import IsoChunkLargeOffsetBox from "../src/mpeg4/boxes/isoChunkLargeOffsetBox";
import Mpeg4FileParser from "../src/mpeg4/mpeg4FileParser";
import TestConstants from "./utilities/testConstants";
import {ByteVector, File, FileAccessMode, Mpeg4AppleAdditionalInfoBox, Mpeg4BoxType, Mpeg4File, ReadStyle} from "../src";
import {StandardFileTests, TestTagLevel} from "./utilities/standardFileTests";

@suite class Mpeg4_m4a_FileTests {
    private static readonly sampleFilePath: string = TestConstants.getSampleFilePath("sample.m4a");
    private static readonly tmpFilePath: string = TestConstants.getTempFilePath("tmpwrite.m4a");

    private static file: File;

    public static before() {
        Mpeg4_m4a_FileTests.file = File.createFromPath(Mpeg4_m4a_FileTests.sampleFilePath);
    }

    public static after() {
        if (Mpeg4_m4a_FileTests.file) { Mpeg4_m4a_FileTests.file.dispose(); }
    }

    @test
    public appleTags_MoreTests() {
        // This tests that a 'text' atom inside an 'stsd' atom is parsed correctly
        // We just ensure that this does not throw an exception. I don't know how to
        // verify the content is correct.
        File.createFromPath(TestConstants.getSampleFilePath("apple_tags.m4a"));
    }

    @test
    public bgo_676934() {
        // This file contains an atom which says its 800MB in size
        const file: File = File.createFromPath(TestConstants.getSampleFilePath("bgo_676934.m4a"));
        assert.isTrue(file.isPossiblyCorrupt);
    }

    @test
    public bgo_701689() {
        // This file contains a musicbrainz track id "883821fc-9bbc-4e04-be79-b4b12c4c4a4e"
        // This case also handles bgo #701690 as a proper value for the tag must be returned
        const file: File = File.createFromPath(TestConstants.getSampleFilePath("bgo_701689.m4a"));
        assert.equal(file.tag.musicBrainzTrackId, "883821fc-9bbc-4e04-be79-b4b12c4c4a4e");
    }

    @test
    public readAppleAacTags() {
        const file = <Mpeg4File>File.createFromPath(TestConstants.getSampleFilePath("bgo_658920.m4a"));
        // eslint-disable-next-line dot-notation
        assert.equal(file['_udtaBoxes'].length, 2);

        // eslint-disable-next-line dot-notation
        const first = file['_udtaBoxes'][0];
        const firstChildren = first.children;
        assert.equal(firstChildren.length, 1);

        assert.instanceOf(firstChildren[0], Mpeg4AppleAdditionalInfoBox);
        const child = <Mpeg4AppleAdditionalInfoBox>firstChildren[0];
        assert.isTrue(ByteVector.equals(child.boxType, Mpeg4BoxType.NAME));
        assert.equal(child.data.length, 0);
    }

    @test
    public readAudioProperties() {
        assert.approximately(Mpeg4_m4a_FileTests.file.properties.audioBitrate, 56, 1);
        assert.equal(Mpeg4_m4a_FileTests.file.properties.audioChannels, 2);
        assert.equal(Mpeg4_m4a_FileTests.file.properties.audioSampleRate, 44100);
        assert.equal(Mpeg4_m4a_FileTests.file.properties.bitsPerSample, 0);
        assert.approximately(Mpeg4_m4a_FileTests.file.properties.durationMilliseconds, 5253, 1);
        assert.equal(Mpeg4_m4a_FileTests.file.properties.description, "MPEG-4 Audio (mp4a)");
    }

    @test
    public readTags() {
        assert.equal(Mpeg4_m4a_FileTests.file.tag.album, "M4A album");
        assert.equal(Mpeg4_m4a_FileTests.file.tag.firstPerformer, "M4A artist");
        assert.equal(Mpeg4_m4a_FileTests.file.tag.comment, "M4A comment");
        assert.equal(Mpeg4_m4a_FileTests.file.tag.firstGenre, "Acid Punk");
        assert.equal(Mpeg4_m4a_FileTests.file.tag.title, "M4A title");
        assert.equal(Mpeg4_m4a_FileTests.file.tag.track, 6);
        assert.equal(Mpeg4_m4a_FileTests.file.tag.trackCount, 7);
        assert.equal(Mpeg4_m4a_FileTests.file.tag.year, 1234);
    }

    @test
    public readReplayGain() {
        const fileWithRg = File.createFromPath(TestConstants.getSampleFilePath("sample_replaygain.m4a"));
        assert.approximately(fileWithRg.tag.replayGainTrackGain, -1.43, 0.01);
    }

    @test
    public writeStandardTags() {
        StandardFileTests.writeStandardTags(
            Mpeg4_m4a_FileTests.sampleFilePath,
            Mpeg4_m4a_FileTests.tmpFilePath,
            TestTagLevel.Medium
        );
    }

    @test
    public safeSaveReplacesOnlyAfterSuccessfulSave() {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "taglib-safe-test-"));
        const target = path.join(directory, "test.m4a");
        try {
            fs.copyFileSync(Mpeg4_m4a_FileTests.sampleFilePath, target);
            const original = fs.readFileSync(target);

            assert.throws(() => File.saveSafely(target, file => {
                file.tag.title = "Discarded title";
                file.save();
                throw new Error("Injected edit failure");
            }), /Injected edit failure/);
            assert.deepStrictEqual(fs.readFileSync(target), original);
            assert.deepStrictEqual(fs.readdirSync(directory), ["test.m4a"]);

            assert.throws(() => File.saveSafely(target, file => {
                file.markAsCorrupt("Injected corruption");
            }), /not writable/);
            assert.deepStrictEqual(fs.readFileSync(target), original);
            assert.deepStrictEqual(fs.readdirSync(directory), ["test.m4a"]);

            const nativeFs: typeof import("fs") = require("fs");
            const originalCopy = nativeFs.copyFileSync;
            try {
                Object.defineProperty(nativeFs, "copyFileSync", {
                    configurable: true,
                    writable: true,
                    value: (source: fs.PathLike, destination: fs.PathLike, flags: number) => {
                        originalCopy(source, destination, flags);
                        throw new Error("Injected copy failure");
                    }
                });
                assert.throws(() => File.saveSafely(target, () => undefined), /Injected copy failure/);
            } finally {
                Object.defineProperty(nativeFs, "copyFileSync", {configurable: true, writable: true, value: originalCopy});
            }
            assert.deepStrictEqual(fs.readFileSync(target), original);
            assert.deepStrictEqual(fs.readdirSync(directory), ["test.m4a"]);

            const originalWrite = nativeFs.writeSync;
            try {
                Object.defineProperty(nativeFs, "writeSync", {
                    configurable: true,
                    writable: true,
                    value: (fd: number, buffer: Uint8Array, offset: number, length: number, position: number) => {
                        originalWrite(fd, buffer, offset, length, position);
                        throw new Error("Injected write failure");
                    }
                });
                assert.throws(() => File.saveSafely(target, file => {
                    file.tag.title = "Discarded after write";
                }), /Injected write failure/);
            } finally {
                Object.defineProperty(nativeFs, "writeSync", {configurable: true, writable: true, value: originalWrite});
            }
            assert.deepStrictEqual(fs.readFileSync(target), original);
            assert.deepStrictEqual(fs.readdirSync(directory), ["test.m4a"]);

            const originalRename = nativeFs.renameSync;
            try {
                Object.defineProperty(nativeFs, "renameSync", {
                    configurable: true,
                    writable: true,
                    value: () => { throw new Error("Injected rename failure"); }
                });
                assert.throws(() => File.saveSafely(target, file => {
                    file.tag.title = "Discarded after save";
                }), /Injected rename failure/);
            } finally {
                Object.defineProperty(nativeFs, "renameSync", {configurable: true, writable: true, value: originalRename});
            }
            assert.deepStrictEqual(fs.readFileSync(target), original);
            assert.deepStrictEqual(fs.readdirSync(directory), ["test.m4a"]);

            assert.throws(() => File.saveSafely(target, async () => undefined), /synchronous/);
            assert.throws(() => File.saveSafely(directory, () => undefined), /regular file/);

            File.saveSafely(target, file => { file.tag.title = "Saved safely"; });
            const saved = File.createFromPath(target);
            try {
                assert.strictEqual(saved.tag.title, "Saved safely");
            } finally {
                saved.dispose();
            }
            assert.deepStrictEqual(fs.readdirSync(directory), ["test.m4a"]);
        } finally {
            if (fs.existsSync(target)) { fs.unlinkSync(target); }
            fs.rmdirSync(directory);
        }
    }

    @test
    public writeExtendedTags() {
        ExtendedFileTests.writeExtendedTags(Mpeg4_m4a_FileTests.sampleFilePath, Mpeg4_m4a_FileTests.tmpFilePath);
    }

    @test
    public testCorruptionResistance() {
        StandardFileTests.testCorruptionResistance(TestConstants.getCorruptFilePath("corrupt.m4a"));
    }

    @test
    public corruptionResistanceRejectsValidFile() {
        assert.throws(() => StandardFileTests.testCorruptionResistance(Mpeg4_m4a_FileTests.sampleFilePath));
    }

    @test
    public saveWithoutExistingUserData() {
        StandardFileTests.performTestWithTmpFile(
            Mpeg4_m4a_FileTests.sampleFilePath,
            Mpeg4_m4a_FileTests.tmpFilePath,
            () => {
                const path = Mpeg4_m4a_FileTests.tmpFilePath;
                const boxes = this.readUserDataBoxes(path);
                assert.lengthOf(boxes, 1);
                const original = fs.readFileSync(path);
                original.write("free", boxes[0].position + 4, "ascii");
                fs.writeFileSync(path, original);
                assert.lengthOf(this.readUserDataBoxes(path), 0);
                const originalOffsets = this.readChunkOffsets(path);
                assert.isNotEmpty(originalOffsets);

                const file = File.createFromPath(path);
                file.tag.title = "A new MPEG-4 title";
                file.save();
                file.tag.title = "Short";
                file.save();
                file.dispose();

                const saved = File.createFromPath(path);
                assert.strictEqual(saved.tag.title, "Short");
                saved.dispose();
                const savedBytes = fs.readFileSync(path);
                assert.deepStrictEqual(this.readMediaData(savedBytes), this.readMediaData(original));
                const shift = this.mediaDataPosition(savedBytes) - this.mediaDataPosition(original);
                assert.deepStrictEqual(this.readChunkOffsets(path), originalOffsets.map((offset) => offset + shift));
            }
        );
    }

    @test
    public saveWithMultipleUserDataBoxesWithoutAppleTags() {
        StandardFileTests.performTestWithTmpFile(
            TestConstants.getSampleFilePath("bgo_658920.m4a"),
            Mpeg4_m4a_FileTests.tmpFilePath,
            () => {
                const path = Mpeg4_m4a_FileTests.tmpFilePath;
                const boxes = this.readUserDataBoxes(path);
                assert.lengthOf(boxes, 2);
                const topLevelBox = boxes.find((box) => box.depth === 2);
                assert.isDefined(topLevelBox);
                const original = fs.readFileSync(path);
                assert.strictEqual(original.toString("ascii", topLevelBox.position + 12, topLevelBox.position + 16), "meta");
                original.write("free", topLevelBox.position + 12, "ascii");
                fs.writeFileSync(path, original);
                const preserved = this.readUserDataBoxes(path).map((box) => box.bytes);

                const file = File.createFromPath(path);
                file.tag.title = "New tag alongside existing boxes";
                file.save();
                file.dispose();

                const saved = File.createFromPath(path);
                assert.strictEqual(saved.tag.title, "New tag alongside existing boxes");
                saved.dispose();
                const savedBoxes = this.readUserDataBoxes(path);
                assert.lengthOf(savedBoxes, 3);
                assert.deepStrictEqual(savedBoxes.slice(0, 2).map((box) => box.bytes), preserved);
                assert.deepStrictEqual(this.readMediaData(fs.readFileSync(path)), this.readMediaData(original));
            }
        );
    }

    private readUserDataBoxes(path: string): {position: number; depth: number; bytes: Buffer}[] {
        const file = File.createFromPath(path, undefined, ReadStyle.None);
        try {
            file.mode = FileAccessMode.Read;
            const parser = new Mpeg4FileParser(file);
            parser.parseTag();
            assert.isFalse(file.isPossiblyCorrupt);
            const bytes = fs.readFileSync(path);
            return parser.userDataBoxes.map((box) => {
                const tree = box.parentTree;
                const header = tree[tree.length - 1];
                return {
                    position: header.position,
                    depth: tree.length,
                    bytes: bytes.subarray(header.position, header.position + header.totalBoxSize)
                };
            });
        } finally {
            file.dispose();
        }
    }

    private readMediaData(bytes: Buffer): Buffer {
        const position = this.mediaDataPosition(bytes);
        return bytes.subarray(position + 8, position + bytes.readUInt32BE(position));
    }

    private mediaDataPosition(bytes: Buffer): number {
        for (let position = 0; position + 8 <= bytes.length;) {
            const size = bytes.readUInt32BE(position);
            assert.isAtLeast(size, 8);
            if (bytes.toString("ascii", position + 4, position + 8) === "mdat") {
                return position;
            }
            position += size;
        }
        throw new Error("Missing mdat box in test fixture");
    }

    private readChunkOffsets(path: string): number[] {
        const file = File.createFromPath(path, undefined, ReadStyle.None);
        try {
            file.mode = FileAccessMode.Read;
            const parser = new Mpeg4FileParser(file);
            parser.parseChunkOffsets();
            assert.isFalse(file.isPossiblyCorrupt);
            return parser.chunkOffsetBoxes.flatMap((box) => {
                const data = box.data;
                const width = box instanceof IsoChunkLargeOffsetBox ? 8 : 4;
                const count = data.subarray(0, 4).toUint();
                return Array.from({length: count}, (_, i) => {
                    const value = data.subarray(4 + i * width, width);
                    return width === 8 ? Number(value.toUlong()) : value.toUint();
                });
            });
        } finally {
            file.dispose();
        }
    }
}
