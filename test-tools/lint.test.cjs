const assert = require("node:assert/strict");
const {spawnSync} = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const oxlint = path.join(root, "node_modules", "oxlint", "bin", "oxlint");
const eslint = path.join(root, "node_modules", "eslint", "bin", "eslint.js");

function lint(source) {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "taglib-lint-"));
    try {
        const file = path.join(directory, "probe.ts");
        const tsconfig = path.join(directory, "tsconfig.json");
        const eslintConfig = path.join(directory, "eslint.config.cjs");
        fs.writeFileSync(file, source);
        fs.writeFileSync(tsconfig, JSON.stringify({
            extends: path.join(root, "tsconfig.json"),
            compilerOptions: {rootDir: ".", types: [], noEmit: true},
            include: ["*.ts"]
        }));
        fs.writeFileSync(eslintConfig, `
            module.exports = [
                ...require(${JSON.stringify(path.join(root, "eslint.config.js"))}),
                {files: ["**/*.ts"], languageOptions: {parserOptions: {
                    project: ${JSON.stringify(tsconfig)},
                    tsconfigRootDir: ${JSON.stringify(directory)}
                }}}
            ];
        `);
        const run = (cli, config) => spawnSync(process.execPath, [cli, "-c", config, file], {
            cwd: directory,
            encoding: "utf8"
        });
        return {
            oxlint: run(oxlint, path.join(root, ".oxlintrc.json")),
            eslint: run(eslint, eslintConfig)
        };
    } finally {
        fs.rmSync(directory, {recursive: true, force: true});
    }
}

test("Oxlint enforces a migrated rule", () => {
    const {oxlint: result} = lint('console.log("unexpected");\n');
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout + result.stderr, /no-console/);
});

test("Oxlint runs type-aware rules", () => {
    const {oxlint: result} = lint(
        "class Example { method(): number { return 1; } }\n" +
        "const instance = new Example();\n" +
        "export const method = instance.method;\n"
    );
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout + result.stderr, /unbound-method/);
});

test("Oxlint honors the migrated inline exception", () => {
    const unsuppressed = lint("export type Callback = Function;\n").oxlint;
    assert.equal(unsuppressed.status, 1, unsuppressed.stderr);
    assert.match(unsuppressed.stdout + unsuppressed.stderr, /no-unsafe-function-type/);
    const {oxlint: result} = lint(
        "// oxlint-disable-next-line typescript/no-unsafe-function-type\n" +
        "export type Callback = Function;\n"
    );
    assert.equal(result.status, 0, result.stdout + result.stderr);
});

test("Oxlint preserves the stricter TypeScript dot-notation rule", () => {
    const {oxlint: result} = lint(
        'export const read = (value: { _key: number }): number => value["_key"];\n'
    );
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout + result.stderr, /dot-notation/);
});

test("ESLint retains the unsupported naming rule as a warning", () => {
    const {eslint: result} = lint("export const Bad_name: number = 1;\n");
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout + result.stderr, /@typescript-eslint\/naming-convention/);
    assert.match(result.stdout + result.stderr, /warning/);
});

test("ESLint retains the TypeScript shadow rule", () => {
    const {eslint: result} = lint(
        "export const value = 1;\n" +
        "export const read = (value: number): number => value;\n"
    );
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout + result.stderr, /@typescript-eslint\/no-shadow/);
});

test("ESLint retains JSDoc alignment checking", () => {
    const {eslint: result} = lint(
        "/**\n * First line.\n  * Misaligned line.\n */\nexport const value = 1;\n"
    );
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout + result.stderr, /jsdoc\/check-alignment/);
});

test("ESLint retains the prefer-arrow plugin", () => {
    const {eslint: result} = lint("export function example(): number { return 1; }\n");
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout + result.stderr, /prefer-arrow\/prefer-arrow-functions/);
});
