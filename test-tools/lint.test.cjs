const assert = require("node:assert/strict");
const {spawnSync} = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const oxlint = path.join(root, "node_modules", "oxlint", "bin", "oxlint");
const eslint = path.join(root, "node_modules", "eslint", "bin", "eslint.js");

function lint(source, referenceRules = {}, json = false, oxlintConfig = ".oxlintrc.json") {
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
                }}, rules: ${JSON.stringify(referenceRules)}}
            ];
        `);
        const run = (cli, config) => spawnSync(process.execPath, [
            cli, "-c", config, ...(json ? ["-f", "json"] : []), file
        ], {
            cwd: directory,
            encoding: "utf8"
        });
        return {
            oxlint: run(oxlint, path.join(root, oxlintConfig)),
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

test("Oxlint covers the remaining ESLint dot-notation checks", () => {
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
    const results = lint(source, {"dot-notation": ["error", {allowPattern: "^_.+"}]}, true);
    assert.equal(results.oxlint.status, 1, results.oxlint.stderr);
    assert.equal(results.eslint.status, 1, results.eslint.stderr);
    const oxlintLines = JSON.parse(results.oxlint.stdout).diagnostics
        .filter(diagnostic => diagnostic.code.includes("dot-notation"))
        .map(diagnostic => diagnostic.labels[0].span.line);
    const eslintLines = JSON.parse(results.eslint.stdout)[0].messages
        .filter(diagnostic => diagnostic.ruleId === "dot-notation")
        .map(diagnostic => diagnostic.line);
    assert.deepEqual(eslintLines, [1, 2, 5, 6, 8]);
    assert.ok(eslintLines.every(line => oxlintLines.includes(line)),
        `Oxlint: ${oxlintLines}; ESLint: ${eslintLines}`);
    assert.ok(oxlintLines.includes(3));
    assert.ok(!eslintLines.includes(3));
});

test("ESLint retains the unsupported naming rule as a warning", () => {
    const {eslint: result} = lint("export const Bad_name: number = 1;\n");
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout + result.stderr, /@typescript-eslint\/naming-convention/);
    assert.match(result.stdout + result.stderr, /warning/);
});

test("experimental Oxlint naming matches the ESLint reference for configured selectors", () => {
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
    const results = lint(source, {}, true, ".oxlint-naming.json");
    assert.equal(results.oxlint.status, 0, results.oxlint.stderr);
    assert.equal(results.eslint.status, 0, results.eslint.stderr);
    const oxlintDiagnostics = JSON.parse(results.oxlint.stdout).diagnostics
        .filter(diagnostic => diagnostic.code === "naming(naming-convention)")
        .map(diagnostic => ({
            severity: diagnostic.severity,
            line: diagnostic.labels[0].span.line,
            message: diagnostic.message
        }));
    const eslintDiagnostics = JSON.parse(results.eslint.stdout)[0].messages
        .filter(diagnostic => diagnostic.ruleId === "@typescript-eslint/naming-convention")
        .map(diagnostic => ({
            severity: diagnostic.severity === 1 ? "warning" : "error",
            line: diagnostic.line,
            message: diagnostic.message
        }));
    assert.deepEqual(oxlintDiagnostics, eslintDiagnostics);
    assert.deepEqual(oxlintDiagnostics.map(diagnostic => diagnostic.line), [1, 1, 2, 3, 4, 6, 8, 9, 10, 12, 13, 13, 15, 15]);
});

test("experimental Oxlint naming honors inline exceptions", () => {
    const source = [
        "// oxlint-disable-next-line naming/naming-convention",
        "export const Bad_name = 1;",
        "export const Other_bad_name = 2;",
        ""
    ].join("\n");
    const {oxlint: result} = lint(source, {}, true, ".oxlint-naming.json");
    assert.equal(result.status, 0, result.stderr);
    const diagnostics = JSON.parse(result.stdout).diagnostics
        .filter(diagnostic => diagnostic.code === "naming(naming-convention)");
    assert.deepEqual(diagnostics.map(diagnostic => diagnostic.labels[0].span.line), [3]);
});

test("Oxlint matches ESLint for this binding and undefined initialization", () => {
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
    const rules = {"no-invalid-this": "error", "no-undef-init": "error"};
    const results = lint(source, rules, true);
    assert.equal(results.oxlint.status, 1, results.oxlint.stderr);
    assert.equal(results.eslint.status, 1, results.eslint.stderr);
    const oxlintDiagnostics = JSON.parse(results.oxlint.stdout).diagnostics
        .filter(diagnostic => diagnostic.code.startsWith("eslint-js("))
        .map(diagnostic => ({
            rule: diagnostic.code.slice("eslint-js(".length, -1),
            severity: diagnostic.severity,
            line: diagnostic.labels[0].span.line
        }));
    const eslintDiagnostics = JSON.parse(results.eslint.stdout)[0].messages
        .filter(diagnostic => Object.hasOwn(rules, diagnostic.ruleId))
        .map(diagnostic => ({
            rule: diagnostic.ruleId,
            severity: diagnostic.severity === 1 ? "warning" : "error",
            line: diagnostic.line
        }));
    const order = (left, right) => left.line - right.line || left.rule.localeCompare(right.rule);
    assert.deepEqual(oxlintDiagnostics.sort(order), eslintDiagnostics.sort(order));
    assert.deepEqual(oxlintDiagnostics.map(diagnostic => [diagnostic.rule, diagnostic.line]), [
        ["no-invalid-this", 1],
        ["no-invalid-this", 5],
        ["no-undef-init", 7],
        ["no-undef-init", 9]
    ]);

    const remaining = lint(source, {}, true).eslint;
    assert.ok(remaining.status === 0 || remaining.status === 1, remaining.stderr);
    assert.ok(JSON.parse(remaining.stdout)[0].messages.every(diagnostic => !Object.hasOwn(rules, diagnostic.ruleId)));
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
    const {oxlint: result} = lint(source);
    assert.equal(result.status, 0, result.stdout + result.stderr);
});

test("ESLint only runs the remaining rules on source files", async () => {
    const {ESLint} = require("eslint");
    const config = await new ESLint({cwd: root}).calculateConfigForFile(path.join(root, "src", "utils.ts"));
    const active = Object.entries(config.rules)
        .filter(([, settings]) => settings[0] !== 0)
        .map(([name]) => name)
        .sort();
    assert.deepEqual(active, ["@typescript-eslint/naming-convention"]);
});

test("Oxlint matches the TypeScript shadow rule for value and type scopes", () => {
    const cases = [
        ["export const value = 1;\nexport const read = (value: number): number => value;\n", true],
        ["type Value = string;\nexport const read = (Value: Value): string => Value;\n", false],
        ["export const value = 1;\nexport type Fn = (value: string) => string;\n", false],
        ["export type Foo = string;\nexport const read = <Foo>(x: Foo): Foo => x;\n", true],
        ["export const A = 1;\nexport enum Example { A = A }\n", true]
    ];
    for (const [source, expected] of cases) {
        const results = lint(source, {"@typescript-eslint/no-shadow": "error"});
        for (const [tool, result] of Object.entries(results)) {
            assert.ok(result.status === 0 || result.status === 1, result.stderr);
            assert.equal(/no-shadow/.test(result.stdout + result.stderr), expected, `${tool}: ${source}`);
        }
    }
});

test("Oxlint enforces JSDoc alignment", () => {
    const {oxlint: result} = lint(
        "/**\n * First line.\n  * Misaligned line.\n */\nexport const value = 1;\n"
    );
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout + result.stderr, /jsdoc-js\(check-alignment\)/);
});

test("Oxlint enforces the prefer-arrow rule", () => {
    const {oxlint: result} = lint("export function example(): number { return 1; }\n");
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout + result.stderr, /prefer-arrow\(prefer-arrow-functions\)/);
});

test("Oxlint accepts aligned JSDoc and arrow functions", () => {
    const {oxlint: result} = lint(
        "/**\n * Description.\n */\nexport const example = (): number => 1;\n"
    );
    assert.equal(result.status, 0, result.stdout + result.stderr);
});

test("Oxlint matches ESLint formatting rules, severities and the 120-character limit", () => {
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
    const results = lint(source, rules, true);
    assert.equal(results.oxlint.status, 1, results.oxlint.stderr);
    assert.equal(results.eslint.status, 1, results.eslint.stderr);

    const oxlintDiagnostics = JSON.parse(results.oxlint.stdout).diagnostics
        .filter(diagnostic => diagnostic.code.startsWith("@stylistic("))
        .map(diagnostic => ({
            rule: diagnostic.code.slice("@stylistic(".length, -1),
            severity: diagnostic.severity,
            line: diagnostic.labels[0].span.line
        }));
    const eslintDiagnostics = JSON.parse(results.eslint.stdout)[0].messages
        .filter(diagnostic => Object.hasOwn(rules, diagnostic.ruleId))
        .map(diagnostic => ({
            rule: diagnostic.ruleId,
            severity: diagnostic.severity === 1 ? "warning" : "error",
            line: diagnostic.line
        }));
    const order = (left, right) => left.rule.localeCompare(right.rule) || left.line - right.line;
    assert.deepEqual(oxlintDiagnostics.sort(order), eslintDiagnostics.sort(order));
    assert.deepEqual(oxlintDiagnostics.map(diagnostic => diagnostic.rule).sort(), Object.keys(rules).sort());
    assert.deepEqual(oxlintDiagnostics.find(diagnostic => diagnostic.rule === "max-len"), {
        rule: "max-len", severity: "warning", line: 2
    });

    const remaining = lint(source, {}, true).eslint;
    assert.equal(remaining.status, 0, remaining.stderr);
    assert.ok(JSON.parse(remaining.stdout)[0].messages.every(diagnostic => !Object.hasOwn(rules, diagnostic.ruleId)));
});

test("a line-length warning does not fail lint", () => {
    const source = `// ${"x".repeat(118)}\nexport const value = 1;\n`;
    const results = lint(source, {"max-len": ["warn", {code: 120}]}, true);
    assert.equal(results.oxlint.status, 0, results.oxlint.stderr);
    assert.equal(results.eslint.status, 0, results.eslint.stderr);
    const diagnostics = JSON.parse(results.oxlint.stdout).diagnostics;
    assert.ok(diagnostics.some(diagnostic =>
        diagnostic.code === "@stylistic(max-len)" && diagnostic.severity === "warning"));
});

test("Oxlint accepts correctly formatted code", () => {
    const {oxlint: result} = lint("// Valid comment.\nexport const value = new Date();\n");
    assert.equal(result.status, 0, result.stdout + result.stderr);
});
