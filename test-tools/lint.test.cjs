const assert = require("node:assert/strict");
const {spawnSync} = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const oxlint = path.join(root, "node_modules", "oxlint", "bin", "oxlint");

function lint(source, json = false, fix = false) {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "taglib-lint-"));
    try {
        const file = path.join(directory, "probe.ts");
        const tsconfig = path.join(directory, "tsconfig.json");
        fs.writeFileSync(file, source);
        fs.writeFileSync(tsconfig, JSON.stringify({
            extends: path.join(root, "tsconfig.json"),
            compilerOptions: {rootDir: ".", types: [], noEmit: true},
            include: ["*.ts"]
        }));
        const result = spawnSync(process.execPath, [
            oxlint, "-c", path.join(root, ".oxlintrc.json"), ...(json ? ["-f", "json"] : []),
            ...(fix ? ["--fix"] : []), file
        ], {
            cwd: directory,
            encoding: "utf8"
        });
        result.fixedSource = fs.readFileSync(file, "utf8");
        return result;
    } finally {
        fs.rmSync(directory, {recursive: true, force: true});
    }
}

test("ESLint is not installed or present in the lockfile", () => {
    const lock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8"));
    assert.ok(Object.keys(lock.packages).every(name =>
        name !== "node_modules/eslint" && !name.endsWith("/node_modules/eslint")));
    assert.equal(fs.existsSync(path.join(root, "node_modules", "eslint")), false);
});

test("Oxlint enforces a migrated rule", () => {
    const result = lint('console.log("unexpected");\n');
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout + result.stderr, /no-console/);
});

test("Oxlint runs type-aware rules", () => {
    const result = lint(
        "class Example { method(): number { return 1; } }\n" +
        "const instance = new Example();\n" +
        "export const method = instance.method;\n"
    );
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout + result.stderr, /unbound-method/);
});

test("Oxlint honors the migrated inline exception", () => {
    const unsuppressed = lint("export type Callback = Function;\n");
    assert.equal(unsuppressed.status, 1, unsuppressed.stderr);
    assert.match(unsuppressed.stdout + unsuppressed.stderr, /no-unsafe-function-type/);
    const result = lint(
        "// oxlint-disable-next-line typescript/no-unsafe-function-type\n" +
        "export type Callback = Function;\n"
    );
    assert.equal(result.status, 0, result.stdout + result.stderr);
});

test("Oxlint preserves the stricter TypeScript dot-notation rule", () => {
    const result = lint(
        'export const read = (value: { _key: number }): number => value["_key"];\n'
    );
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout + result.stderr, /dot-notation/);
});

test("Oxlint checks dot notation across member expression forms", () => {
    const source = [
        'export const a = (x: { name: string }) => x["name"];',
        'export const b = (x: { name: string } | null) => x?.["name"];',
        'export const c = (x: { _hidden: string }) => x["_hidden"];',
        'export const d = (x: { "not-valid": string }) => x["not-valid"];',
        'export const e = (x: { class: string }) => x["class"];',
        "export const f = (x: { name: string }) => x[`name`];",
        "export const g = (x: Record<string, string>, key: string) => x[key];",
        'export const h = (x: Record<string, string>) => x["name"];',
        ""
    ].join("\n");
    const result = lint(source, true);
    assert.equal(result.status, 1, result.stderr);
    const lines = JSON.parse(result.stdout).diagnostics
        .filter(diagnostic => diagnostic.code.includes("dot-notation"))
        .map(diagnostic => diagnostic.labels[0].span.line);
    assert.deepEqual(lines, [1, 2, 3, 5, 6, 8]);
});

test("Oxlint reports naming violations as warnings", () => {
    const result = lint("export const Bad_name: number = 1;\n", true);
    assert.equal(result.status, 0, result.stderr);
    const diagnostics = JSON.parse(result.stdout).diagnostics
        .filter(diagnostic => diagnostic.code === "naming(naming-convention)");
    assert.equal(diagnostics.length, 1);
    assert.equal(diagnostics[0].severity, "warning");
});

test("Oxlint checks configured naming selectors", () => {
    const source = [
        'import Bad_default from "node:fs"; import * as Bad_namespace from "node:fs"; import {readFile as Bad_import} from "node:fs";',
        "export type bad_type = string;",
        "export const Bad_name = 1;",
        "export const read = (_unusedArg: string, _usedArg: string): string => _usedArg;",
        "export class Example {",
        "    private badMember = 1;",
        "    private _validMember = 2;",
        "    private static readonly VALID_VALUE = 3; public static readonly badStatic = 3;",
        "    private static readonly _BAD_VALUE = 4;",
        "    public Bad_member = 5;",
        "}",
        "export enum ExampleEnum { GoodMember, BAD_MEMBER }",
        'export const obj = { GOOD_BAD: 1, "quoted-property": 2 };',
        "export const consume = (_typeOnly: string): void => { type Reference = typeof _typeOnly; };",
        "export const destruct = ({_used}: {_used: string}): string => _used;",
        ""
    ].join("\n");
    const result = lint(source, true);
    assert.ok(result.status === 0 || result.status === 1, result.stderr);
    const diagnostics = JSON.parse(result.stdout).diagnostics
        .filter(diagnostic => diagnostic.code === "naming(naming-convention)")
        .map(diagnostic => ({
            severity: diagnostic.severity,
            line: diagnostic.labels[0].span.line,
            message: diagnostic.message
        }));
    assert.ok(diagnostics.every(diagnostic => diagnostic.severity === "warning"));
    assert.deepEqual(diagnostics.map(diagnostic => diagnostic.line), [1, 1, 2, 3, 4, 6, 8, 9, 10, 12, 13, 13, 15, 15]);
});

test("Oxlint naming honors inline exceptions", () => {
    const source = [
        "// oxlint-disable-next-line naming/naming-convention",
        "export const Bad_name = 1;",
        "export const Other_bad_name = 2;",
        ""
    ].join("\n");
    const result = lint(source, true);
    assert.equal(result.status, 0, result.stderr);
    const diagnostics = JSON.parse(result.stdout).diagnostics
        .filter(diagnostic => diagnostic.code === "naming(naming-convention)");
    assert.deepEqual(diagnostics.map(diagnostic => diagnostic.labels[0].span.line), [3]);
});

test("naming exceptions leave surrounding declarations checked", () => {
    const source = [
        "export const Before_bad = 1;",
        "/* oxlint-disable naming/naming-convention */",
        "export const Suppressed_bad = 2;",
        "/* oxlint-enable naming/naming-convention */",
        "export const After_bad = 3;",
        ""
    ].join("\n");
    const result = lint(source, true);
    assert.equal(result.status, 0, result.stderr);
    const lines = JSON.parse(result.stdout).diagnostics
        .filter(diagnostic => diagnostic.code === "naming(naming-convention)")
        .map(diagnostic => diagnostic.labels[0].span.line);
    assert.deepEqual(lines, [1, 5]);
});

test("Oxlint checks this binding and undefined initialization", () => {
    const source = [
        "export const invalid = (): unknown => this;",
        "export const obj = { read(): unknown { return this; } };",
        "export class Example { field = this; read(): unknown { return this; } }",
        "export function Constructor(): unknown { return this; }",
        "export function invalidFunction(): unknown { return this; }",
        "export const valid = undefined;",
        "export let redundant: string | undefined = undefined;",
        "export const shadow = (undefined: string): string => { let value = undefined; return value; };",
        'export const reset = (): void => { let value: string | undefined = undefined; value = "set"; };',
        "export const defaults = ({value = undefined}: {value?: string}): string | undefined => value;",
        "export const nested = { read(): () => unknown { return () => this; } };",
        ""
    ].join("\n");
    const result = lint(source, true);
    assert.equal(result.status, 1, result.stderr);
    const diagnostics = JSON.parse(result.stdout).diagnostics
        .filter(diagnostic => ["eslint-js(no-invalid-this)", "eslint-js(no-undef-init)"].includes(diagnostic.code))
        .map(diagnostic => ({
            rule: diagnostic.code.slice("eslint-js(".length, -1),
            severity: diagnostic.severity,
            line: diagnostic.labels[0].span.line
        }));
    const order = (left, right) => left.line - right.line || left.rule.localeCompare(right.rule);
    assert.ok(diagnostics.every(diagnostic => diagnostic.severity === "error"));
    assert.deepEqual(diagnostics.sort(order).map(diagnostic => [diagnostic.rule, diagnostic.line]), [
        ["no-invalid-this", 1],
        ["no-invalid-this", 5],
        ["no-undef-init", 7],
        ["no-undef-init", 9]
    ]);
});

test("Oxlint honors inline exceptions for migrated core rules", () => {
    const source = [
        "// oxlint-disable-next-line eslint-js/no-invalid-this",
        "export const read = (): unknown => this;",
        "// oxlint-disable-next-line eslint-js/no-undef-init",
        "export let value: string | undefined = undefined;",
        'value = "set";',
        ""
    ].join("\n");
    const result = lint(source);
    assert.equal(result.status, 0, result.stdout + result.stderr);
});

test("Oxlint checks shadowing in value and type scopes", () => {
    const cases = [
        ["export const value = 1;\nexport const read = (value: number): number => value;\n", true],
        ["type Value = string;\nexport const read = (Value: Value): string => Value;\n", false],
        ["export const value = 1;\nexport type Fn = (value: string) => string;\n", false],
        ["export type Foo = string;\nexport const read = <Foo>(x: Foo): Foo => x;\n", true],
        ["export const A = 1;\nexport enum Example { A = A }\n", true]
    ];
    for (const [source, expected] of cases) {
        const result = lint(source);
        assert.ok(result.status === 0 || result.status === 1, result.stderr);
        assert.equal(/no-shadow/.test(result.stdout + result.stderr), expected, source);
    }
});

test("Oxlint enforces JSDoc alignment", () => {
    const result = lint(
        "/**\n * First line.\n  * Misaligned line.\n */\nexport const value = 1;\n"
    );
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout + result.stderr, /project\(check-jsdoc-alignment\)/);
});

test("JSDoc alignment checks multiline comments and fixes indentation", () => {
    const source = [
        "export class Example {",
        "    /**",
        "      * Misaligned.",
        "     */",
        "    public value = 1;",
        "}",
        ""
    ].join("\n");
    const result = lint(source, true);
    assert.equal(result.status, 1, result.stderr);
    const diagnostics = JSON.parse(result.stdout).diagnostics
        .filter(diagnostic => diagnostic.code === "project(check-jsdoc-alignment)");
    assert.equal(diagnostics.length, 1);
    assert.equal(diagnostics[0].labels[0].span.line, 3);
    const fixed = lint(source, false, true);
    assert.equal(fixed.status, 0, fixed.stdout + fixed.stderr);
    assert.match(fixed.fixedSource, /\n     \* Misaligned\.\n     \*\//);
});

test("JSDoc alignment handles inline blocks and ignores ordinary multi-asterisk comments", () => {
    const source = [
        "/***",
        "  * Not JSDoc.",
        " */",
        "export const value = 1; /**",
        " * Misaligned with the opening delimiter.",
        " */",
        ""
    ].join("\n");
    const result = lint(source, true);
    assert.equal(result.status, 1, result.stderr);
    const lines = JSON.parse(result.stdout).diagnostics
        .filter(diagnostic => diagnostic.code === "project(check-jsdoc-alignment)")
        .map(diagnostic => diagnostic.labels[0].span.line);
    assert.deepEqual(lines, [5]);
});

test("Oxlint enforces the prefer-arrow rule", () => {
    const result = lint("export function example(): number { return 1; }\n");
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout + result.stderr, /project\(prefer-arrow-functions\)/);
});

test("prefer-arrow preserves functions requiring their own this or prototype", () => {
    const source = [
        "export function plain(): number { return 1; }",
        "export function withThis(): unknown { return this; }",
        "export function* generator(): Generator<number> { yield 1; }",
        "export class Example { method(): number { return 1; } }",
        "export const object = { method() { return 1; }, get value() { return 1; } };",
        "export const capturesThis = function() { return () => this; };",
        "export const nested = function() { return function() { return this; }; };",
        "Example.prototype.method = function() { return 2; };",
        ""
    ].join("\n");
    const result = lint(source, true);
    assert.equal(result.status, 1, result.stderr);
    const lines = JSON.parse(result.stdout).diagnostics
        .filter(diagnostic => diagnostic.code === "project(prefer-arrow-functions)")
        .map(diagnostic => diagnostic.labels[0].span.line)
        .sort((left, right) => left - right);
    assert.deepEqual(lines, [1, 5, 7]);
});

test("Oxlint accepts aligned JSDoc and arrow functions", () => {
    const result = lint(
        "/**\n * Description.\n */\nexport const example = (): number => 1;\n"
    );
    assert.equal(result.status, 0, result.stdout + result.stderr);
});

test("Oxlint checks formatting rules, severities and the 120-character limit", () => {
    const rules = {
        "max-len": ["warn", {code: 120}],
        "new-parens": "error",
        "no-multiple-empty-lines": "warn",
        "no-trailing-spaces": "error",
        "spaced-comment": ["error", "always"]
    };
    const source = [
        `// ${"x".repeat(117)}`,
        `// ${"x".repeat(118)}`,
        "export const value = new Date;",
        "//bad",
        "export const other = 1; ",
        "",
        "",
        "",
        "export const last = 2;",
        ""
    ].join("\n");
    const result = lint(source, true);
    assert.equal(result.status, 1, result.stderr);

    const diagnostics = JSON.parse(result.stdout).diagnostics
        .filter(diagnostic => diagnostic.code.startsWith("eslint-js("))
        .map(diagnostic => ({
            rule: diagnostic.code.slice("eslint-js(".length, -1),
            severity: diagnostic.severity,
            line: diagnostic.labels[0].span.line
        }));
    assert.deepEqual(diagnostics.map(diagnostic => diagnostic.rule).sort(), Object.keys(rules).sort());
    assert.deepEqual(diagnostics.find(diagnostic => diagnostic.rule === "max-len"), {
        rule: "max-len", severity: "warning", line: 2
    });
    assert.equal(diagnostics.find(diagnostic => diagnostic.rule === "no-multiple-empty-lines").severity, "warning");
    assert.ok(diagnostics.filter(diagnostic =>
        !["max-len", "no-multiple-empty-lines"].includes(diagnostic.rule))
        .every(diagnostic => diagnostic.severity === "error"));
});

test("a line-length warning does not fail lint", () => {
    const source = `// ${"x".repeat(118)}\nexport const value = 1;\n`;
    const result = lint(source, true);
    assert.equal(result.status, 0, result.stderr);
    const diagnostics = JSON.parse(result.stdout).diagnostics;
    assert.ok(diagnostics.some(diagnostic =>
        diagnostic.code === "eslint-js(max-len)" && diagnostic.severity === "warning"));
});

test("Oxlint accepts correctly formatted code", () => {
    const result = lint("// Valid comment.\nexport const value = new Date();\n");
    assert.equal(result.status, 0, result.stdout + result.stderr);
});
