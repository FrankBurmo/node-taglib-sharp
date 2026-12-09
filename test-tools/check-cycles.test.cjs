const assert = require("node:assert/strict");
const {spawnSync} = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const cli = path.join(root, "node_modules", "dependency-cruiser", "bin", "dependency-cruiser.mjs");
const config = path.join(root, ".dependency-cruiser.cjs");

function cruise(files, withoutTypeScript = false) {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "taglib-cycles-"));
    try {
        for (const [name, content] of Object.entries(files)) {
            const file = path.join(directory, name);
            fs.mkdirSync(path.dirname(file), {recursive: true});
            fs.writeFileSync(file, content);
        }
        const args = [];
        if (withoutTypeScript) {
            const hook = `
                import {registerHooks} from "node:module";
                registerHooks({resolve(specifier, context, nextResolve) {
                    if (specifier === "typescript" || specifier.startsWith("typescript/")) {
                        process.stderr.write("TypeScript API blocked\\n");
                        throw new Error("TypeScript API blocked");
                    }
                    return nextResolve(specifier, context);
                }});
            `;
            args.push("--import", `data:text/javascript,${encodeURIComponent(hook)}`);
        }
        return spawnSync(process.execPath, [...args, cli, "--config", config, "."], {
            cwd: directory,
            encoding: "utf8"
        });
    } finally {
        fs.rmSync(directory, {recursive: true, force: true});
    }
}

test("detects runtime cycles in files outside the entry point's graph", () => {
    const result = cruise({
        "index.ts": "export const entry = 1;",
        "nested/a.ts": "import { b } from './b.js'; export const a = () => b();",
        "nested/b.ts": "import { a } from './a.js'; export const b = () => a();"
    });
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout + result.stderr, /no-circular-runtime-dependencies/);
});

test("allows a cycle made entirely of type-only imports and exports", () => {
    const result = cruise({
        "a.ts": "import type { B } from './b.js'; export type A = B;",
        "b.ts": "export type { A as B } from './a.js';"
    });
    assert.equal(result.status, 0, result.stderr);
});

test("allows a cycle containing a type-only edge", () => {
    const result = cruise({
        "a.ts": "import { b } from './b.js'; export const a = () => b;",
        "b.ts": "import type { a } from './a.js'; export const b: typeof a | null = null;"
    });
    assert.equal(result.status, 0, result.stderr);
});

test("detects a runtime cycle even when the same modules also have type-only imports", () => {
    const result = cruise({
        "a.ts": "import type { B } from './b.js'; import { b } from './b.js'; export type A = B; export const a = () => b();",
        "b.ts": "import { a } from './a.js'; export type B = string; export const b = () => a();"
    });
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout + result.stderr, /no-circular-runtime-dependencies/);
});

test("detects runtime cycles without the TypeScript compiler API", () => {
    const result = cruise({
        "a.ts": "import { b } from './b.js'; export const a = () => b();",
        "b.ts": "import { a } from './a.js'; export const b = () => a();"
    }, true);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /TypeScript API blocked/);
    assert.match(result.stdout + result.stderr, /no-circular-runtime-dependencies/);
});

test("fails rather than silently falling back if SWC is unavailable", () => {
    const script = `
        const Module = require("node:module");
        const load = Module._load;
        Module._load = function (id, ...args) {
            if (id === "@swc/core") throw new Error("SWC unavailable");
            return load.call(this, id, ...args);
        };
        require(process.argv[1]);
    `;
    const result = spawnSync(process.execPath, ["-e", script, config], {encoding: "utf8"});
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /SWC unavailable/);
});
