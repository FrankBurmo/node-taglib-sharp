const assert = require("node:assert/strict");
const {spawnSync} = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const {checkStrictNull} = require("./check-strict-null.cjs");

function withProject(files, options, run) {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "taglib-strict-null-"));
    try {
        for (const [name, content] of Object.entries(files)) {
            fs.writeFileSync(path.join(directory, name), content);
        }
        const config = path.join(directory, "tsconfig.json");
        fs.writeFileSync(config, JSON.stringify({
            compilerOptions: {noEmit: true, strictNullChecks: true, types: [], ...options},
            include: ["*.ts"],
        }));
        return run(directory, config);
    } finally {
        fs.rmSync(directory, {recursive: true, force: true});
    }
}

test("enforces strict null diagnostics only for selected files", () => {
    withProject({
        "selected.ts": "const value: string = undefined;",
        "other.ts": "const other: string = undefined;",
    }, {}, (directory, config) => {
        const selected = path.join(directory, "selected.ts");
        const diagnostics = checkStrictNull(config, [selected]);
        assert.ok(diagnostics.some(diagnostic => diagnostic.fileName && path.resolve(diagnostic.fileName) === selected
            && diagnostic.code === 2322));
        assert.ok(!diagnostics.some(diagnostic => diagnostic.fileName?.endsWith("other.ts")));
        assert.match(diagnostics[0].formatted, /selected\.ts\(1,7\): error TS2322/);
    });
});

test("ignores diagnostics in unselected files when the selected file is valid", () => {
    withProject({
        "selected.ts": "const value: string = 'valid';",
        "other.ts": "const other: string = undefined;",
    }, {}, (directory, config) => {
        assert.deepEqual(checkStrictNull(config, [path.join(directory, "selected.ts")]), []);
    });
});

test("reports global diagnostics and rejects missing targets", () => {
    withProject({"selected.ts": "const value = 1;"}, {noLib: true}, (directory, config) => {
        const diagnostics = checkStrictNull(config, [path.join(directory, "selected.ts")]);
        assert.ok(diagnostics.some(diagnostic => !diagnostic.fileName && diagnostic.code === 2318));
        assert.throws(() => checkStrictNull(config, [path.join(directory, "missing.ts")]),
            /not included in the project/);
    });
});

test("reports invalid configuration and rejects disabled strict null checking", () => {
    withProject({"selected.ts": "const value = 1;"}, {target: "not-a-target"}, (directory, config) => {
        const diagnostics = checkStrictNull(config, [path.join(directory, "selected.ts")]);
        assert.ok(diagnostics.some(diagnostic => diagnostic.code === 6046));
    });
    withProject({"selected.ts": "const value = 1;"}, {strictNullChecks: false}, (directory, config) => {
        assert.throws(() => checkStrictNull(config, [path.join(directory, "selected.ts")]),
            /requires strictNullChecks and noEmit/);
    });
});

test("runs the project check without the TypeScript 6 API", () => {
    const script = `
        const Module = require("node:module");
        const load = Module._load;
        Module._load = function (id, ...args) {
            if (id === "typescript" || id.startsWith("typescript/")) throw new Error("TypeScript 6 API blocked");
            return load.call(this, id, ...args);
        };
        const path = require("node:path");
        const root = path.dirname(path.dirname(process.argv[1]));
        const {checkStrictNull} = require(process.argv[1]);
        const diagnostics = checkStrictNull(path.join(root, "tsconfig.strict-null.json"), [
            path.join(root, "src", "file.ts")
        ]);
        if (diagnostics.length) {
            process.stderr.write(diagnostics.map(diagnostic => diagnostic.formatted).join("\\n"));
            process.exitCode = 1;
        } else {
            console.log("TS7 check passed");
        }
    `;
    const cli = path.join(__dirname, "check-strict-null.cjs");
    const result = spawnSync(process.execPath, ["-e", script, cli], {encoding: "utf8"});
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /TS7 check passed/);
    assert.doesNotMatch(result.stderr, /TypeScript 6 API blocked/);
});
