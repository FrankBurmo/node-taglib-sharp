const assert = require("node:assert/strict");
const {spawnSync} = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const fixtures = [
    "sample.aac", "sample.aif", "sample.ape", "sample.avi", "sample.flac",
    "sample.m4a", "sample.m4v", "sample.mkv", "sample.mp3", "sample.mpg",
    "sample.ogg", "sample.ogv", "sample.opus", "sample.wav", "sample.wma"
];

function runWorker(source, target) {
    const {File, ReadStyle} = require("../src");
    const original = fs.readFileSync(source);
    const NativeUint8Array = global.Uint8Array;
    global.Uint8Array = new Proxy(NativeUint8Array, {
        construct(type, args, newTarget) {
            if (typeof args[0] === "number" && args[0] > 16 * 1024 * 1024) {
                throw new RangeError("Fuzz allocation limit exceeded");
            }
            return Reflect.construct(type, args, newTarget);
        }
    });

    const variants = [{name: "original", data: original}];
    for (const length of [0, 1, 7, 16, 32, 128, Math.floor(original.length / 2), original.length - 1]) {
        variants.push({name: `truncate-${length}`, data: original.subarray(0, length)});
    }
    for (const offset of [4, 8, 16, 24, 32, 64, 128, 256, 512, 1024]) {
        if (offset + 4 <= original.length) {
            const data = Buffer.from(original);
            data.fill(0xff, offset, offset + 4);
            variants.push({name: `overwrite-${offset}`, data});
        }
    }

    for (const variant of variants) {
        fs.writeFileSync(target, variant.data);
        try {
            const file = File.createFromPath(target, undefined, ReadStyle.Average | ReadStyle.PictureLazy);
            try {
                if (file.tag) {
                    void file.tag.title;
                    for (const picture of file.tag.pictures) {
                        void picture.data;
                    }
                }
                if (file.properties) {
                    void file.properties.durationMilliseconds;
                }
            } finally {
                file.dispose();
            }
        } catch (error) {
            if (variant.name === "original" || !(error instanceof Error) ||
                error instanceof TypeError || error instanceof RangeError) {
                throw new Error(`${path.basename(source)} ${variant.name}: ${error.stack || error}`, {cause: error});
            }
        }
    }
}

if (process.argv[2] === "--worker") {
    runWorker(process.argv[3], process.argv[4]);
} else {
    const test = require("node:test");
    for (const fixture of fixtures) {
        test(`bounded mutated input: ${fixture}`, () => {
            const directory = fs.mkdtempSync(path.join(os.tmpdir(), "taglib-fuzz-"));
            const target = path.join(directory, fixture);
            let result;
            try {
                result = spawnSync(process.execPath, [
                    "--max-old-space-size=128", "--no-experimental-strip-types", "-r", "ts-node/register",
                    __filename, "--worker", path.join(root, "test-integration", "resources", "samples", fixture), target
                ], {
                    cwd: root,
                    env: {...process.env, TS_NODE_TRANSPILE_ONLY: "1"},
                    encoding: "utf8",
                    timeout: 15000
                });
            } finally {
                if (fs.existsSync(target)) { fs.unlinkSync(target); }
                fs.rmdirSync(directory);
            }
            assert.ifError(result.error);
            assert.equal(result.status, 0, result.stderr);
        });
    }
}
