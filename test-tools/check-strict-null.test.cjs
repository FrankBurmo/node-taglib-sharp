const assert = require("node:assert/strict");
const test = require("node:test");
const ts = require("typescript");
const {createStrictProgram, selectDiagnostics} = require("./check-strict-null.cjs");

test("strict null diagnostics are enforced for selected files and global errors", () => {
    const options = {strictNullChecks: false, noLib: true};
    const host = ts.createCompilerHost(options);
    const files = {
        "selected.ts": "const value: string = undefined;",
        "other.ts": "const other: string = undefined;",
    };
    host.getSourceFile = fileName => files[fileName] === undefined
        ? undefined
        : ts.createSourceFile(fileName, files[fileName], ts.ScriptTarget.Latest);
    host.fileExists = fileName => files[fileName] !== undefined;
    host.readFile = fileName => files[fileName];

    const program = createStrictProgram(Object.keys(files), options, host);
    const diagnostics = ts.getPreEmitDiagnostics(program);
    const selected = selectDiagnostics(diagnostics, ["selected.ts"]);
    assert.ok(selected.some(diagnostic => diagnostic.file?.fileName === "selected.ts" && diagnostic.code === 2322));
    assert.ok(!selected.some(diagnostic => diagnostic.file?.fileName === "other.ts"));
    assert.ok(selected.some(diagnostic => !diagnostic.file));
});
