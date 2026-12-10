import { suite, test } from "@testdeck/mocha";
import { assert } from "chai";

import Mpeg4File from "../../src/mpeg4/mpeg4File";
import Mpeg4BoxHeader from "../../src/mpeg4/mpeg4BoxHeader";
import IsoChunkOffsetBox from "../../src/mpeg4/boxes/isoChunkOffsetBox";
import IsoChunkLargeOffsetBox from "../../src/mpeg4/boxes/isoChunkLargeOffsetBox";
import { default as TestFile } from "../utilities/testFile";
import { ByteVector, StringType } from "../../src/byteVector";
import { ReadStyle } from "../../src/file";
import { IPicture, PictureLazy } from "../../src/picture";

@suite
class Mpeg4Tests {
    private createFile(): Mpeg4File {
        const data = new Uint8Array([
            0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34,
            0x32, 0x00, 0x00, 0x00, 0x00, 0x6d, 0x70, 0x34, 0x32, 0x69, 0x73,
            0x6f, 0x6d, 0x00, 0x00, 0x00, 0x08, 0x6d, 0x6f, 0x6f, 0x76,
        ]);

        const fileBytes = ByteVector.fromByteArray(data);

        const testAbstraction = TestFile.getFileAbstraction(fileBytes);

        return new Mpeg4File(testAbstraction, ReadStyle.None);
    }

    private createPicture(pictureData: string): IPicture {
        const data = ByteVector.concatenate(0xff, 0xd8, 0xff, ByteVector.fromString(pictureData, StringType.Latin1));

        // Act
        return PictureLazy.fromData(data);
    }

    @test
    public testClear() {
        // Arrange
        const file: Mpeg4File = this.createFile();

        file.tag.title = "A";
        file.tag.performers = ["B"];
        file.tag.albumArtists = ["C"];
        file.tag.composers = ["D"];
        file.tag.album = "E";
        file.tag.comment = "F";
        file.tag.genres = ["Blues"];
        file.tag.year = 123;
        file.tag.track = 234;
        file.tag.trackCount = 234;
        file.tag.disc = 234;
        file.tag.discCount = 234;
        file.tag.lyrics = "G";
        file.tag.grouping = "H";
        file.tag.beatsPerMinute = 234;
        file.tag.conductor = "I";
        file.tag.copyright = "J";
        file.tag.pictures = [this.createPicture("foo")];

        const initialIsEmpty = file.tag.isEmpty;

        file.tag.clear();

        const clearedIsEmpty = file.tag.isEmpty;

        // Act

        // Assert
        assert.isFalse(initialIsEmpty);
        assert.isTrue(clearedIsEmpty);
        assert.isUndefined(file.tag.title);
        assert.equal(0, file.tag.performers.length);
        assert.equal(0, file.tag.albumArtists.length);
        assert.equal(0, file.tag.composers.length);
        assert.isUndefined(file.tag.album);
        assert.isUndefined(file.tag.comment);
        assert.equal(0, file.tag.genres.length);
        assert.equal(0, file.tag.year);
        assert.equal(0, file.tag.track);
        assert.equal(0, file.tag.trackCount);
        assert.equal(0, file.tag.disc);
        assert.equal(0, file.tag.discCount);
        assert.isUndefined(file.tag.lyrics);
        assert.isUndefined(file.tag.comment);
        assert.equal(0, file.tag.beatsPerMinute);
        assert.isUndefined(file.tag.conductor);
        assert.isUndefined(file.tag.copyright);
        assert.equal(0, file.tag.pictures.length);
    }

    @test
    public chunkOffsetsSupportShrinkingAndRejectInvalidResults() {
        const data = ByteVector.concatenate(
            ByteVector.fromUint(24),
            ByteVector.fromString("stco", StringType.Latin1),
            ByteVector.fromUint(0),
            ByteVector.fromUint(2),
            ByteVector.fromUint(10),
            ByteVector.fromUint(100)
        );
        const file = TestFile.getFile(data);
        const header = Mpeg4BoxHeader.fromFileAndPosition(file, 0);
        const box = IsoChunkOffsetBox.fromFile(header, file, undefined);

        box.updatePositions(-5, 50);
        assert.strictEqual(box.data.subarray(4, 4).toUint(), 10);
        assert.strictEqual(box.data.subarray(8, 4).toUint(), 95);
        assert.throws(() => box.updatePositions(-100, 50), /chunk offset/);
        assert.throws(() => box.updatePositions(0xffffffff, 50), /chunk offset/);
    }

    @test
    public largeChunkOffsetsSupportShrinkingAndRejectInvalidResults() {
        const data = ByteVector.concatenate(
            ByteVector.fromUint(32),
            ByteVector.fromString("co64", StringType.Latin1),
            ByteVector.fromUint(0),
            ByteVector.fromUint(2),
            ByteVector.fromUlong(10),
            ByteVector.fromUlong(100)
        );
        const file = TestFile.getFile(data);
        const header = Mpeg4BoxHeader.fromFileAndPosition(file, 0);
        const box = IsoChunkLargeOffsetBox.fromFile(header, file, undefined);

        box.updatePosition(-5, 50);
        assert.strictEqual(box.data.subarray(4, 8).toUlong(), 10n);
        assert.strictEqual(box.data.subarray(12, 8).toUlong(), 95n);
        assert.throws(() => box.updatePosition(-100, 50), /chunk offset/);
    }

    @test
    public chunkOffsetsRejectInvalidCountsAndUnsafeValues() {
        for (const [type, factory] of [
            ["stco", IsoChunkOffsetBox],
            ["co64", IsoChunkLargeOffsetBox]
        ] as const) {
            const data = ByteVector.concatenate(
                ByteVector.fromUint(16), ByteVector.fromString(type, StringType.Latin1),
                ByteVector.fromUint(0), ByteVector.fromUint(0xffffffff)
            );
            const file = TestFile.getFile(data);
            const header = Mpeg4BoxHeader.fromFileAndPosition(file, 0);
            assert.throws(() => factory.fromFile(header, file, undefined), /count/);
        }
        const data = ByteVector.concatenate(
            ByteVector.fromUint(24), ByteVector.fromString("co64", StringType.Latin1),
            ByteVector.fromUint(0), ByteVector.fromUint(1), ByteVector.fromUlong(9007199254740992n)
        );
        const file = TestFile.getFile(data);
        assert.throws(
            () => IsoChunkLargeOffsetBox.fromFile(Mpeg4BoxHeader.fromFileAndPosition(file, 0), file, undefined),
            /safe integer/
        );
    }

    @test
    public boxHeaderSupportsShrinking() {
        const data = ByteVector.concatenate(
            ByteVector.fromUint(32),
            ByteVector.fromString("moov", StringType.Latin1),
            ByteVector.fromSize(24)
        );
        const file = TestFile.getFile(data);
        const header = Mpeg4BoxHeader.fromFileAndPosition(file, 0);

        assert.strictEqual(header.overwrite(file, -8), -8);
        assert.strictEqual(header.totalBoxSize, 24);
        assert.throws(() => header.overwrite(file, -100));
    }

    @test
    public boxHeaderValidatesSizesAndParentBoundaries() {
        const header = (bytes: number[], end?: number) =>
            Mpeg4BoxHeader.fromFileAndPosition(TestFile.getFile(bytes), 0, end);
        assert.throws(() => header([0, 0, 0, 1, 0x6d, 0x6f, 0x6f, 0x76]), /header/);
        assert.throws(() => header([0, 0, 0, 4, 0x6d, 0x6f, 0x6f, 0x76]), /size/);
        assert.throws(() => header([0, 0, 0, 12, 0x6d, 0x6f, 0x6f, 0x76, 0, 0, 0, 0], 8), /size/);
        assert.throws(() => header([0, 0, 0, 1, 0x6d, 0x6f, 0x6f, 0x76, 0, 0x20, 0, 0, 0, 0, 0, 0]), /safe/);
        const zeroSize = header([0, 0, 0, 0, 0x6d, 0x6f, 0x6f, 0x76, 0, 0, 0, 0]);
        assert.strictEqual(zeroSize.totalBoxSize, 12);
        const uuid = header([0, 0, 0, 24, 0x75, 0x75, 0x69, 0x64, ...new Array(16).fill(0x42)]);
        assert.strictEqual(uuid.extendedType.length, 16);
        assert.strictEqual(uuid.extendedType.get(0), 0x42);
        assert.deepStrictEqual(Array.from(uuid.render().toByteArray()),
            [0, 0, 0, 24, 0x75, 0x75, 0x69, 0x64, ...new Array(16).fill(0x42)]);
    }

    @test
    public rejectsExcessiveBoxNesting() {
        let nested = ByteVector.empty();
        for (let i = 0; i < 130; i++) {
            nested = ByteVector.concatenate(
                ByteVector.fromUint(nested.length + 8),
                ByteVector.fromString(i === 129 ? "moov" : "mdia", StringType.Latin1),
                nested
            );
        }
        const bytes = ByteVector.concatenate(
            ByteVector.fromUint(8), ByteVector.fromString("ftyp", StringType.Latin1), nested
        );
        const file = new Mpeg4File(TestFile.getFileAbstraction(bytes), ReadStyle.None);
        assert.isTrue(file.isPossiblyCorrupt);
        assert.match(file.corruptionReasons.join(" "), /nesting/);
    }

    @test
    public mutatedBoxHeadersStayWithinBounds() {
        let seed = 0x12345678;
        for (let i = 0; i < 512; i++) {
            const bytes = new Uint8Array(i % 33);
            for (let j = 0; j < bytes.length; j++) {
                seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
                bytes[j] = seed >>> 24;
            }
            let header: Mpeg4BoxHeader;
            try {
                header = Mpeg4BoxHeader.fromFileAndPosition(TestFile.getFile(ByteVector.fromByteArray(bytes)), 0);
            } catch (error) {
                assert.instanceOf(error, Error);
                continue;
            }
            assert.isAtLeast(header.totalBoxSize, header.headerSize);
            assert.isAtMost(header.totalBoxSize, bytes.length);
        }
    }
}
