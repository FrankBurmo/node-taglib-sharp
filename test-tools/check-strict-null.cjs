const path = require("node:path");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const checkedFiles = [
    "src/file.ts",
    "src/fileAbstraction.ts",
    "src/stream.ts",
    "src/ebml/ebmlParser.ts",
    "src/mpeg4/mpeg4FileParser.ts",
    "src/mpeg4/mpeg4Utils.ts",
];

function canonical(fileName) {
    const resolved = path.resolve(fileName);
    return ts.sys.useCaseSensitiveFileNames ? resolved : resolved.toLowerCase();
}

function selectDiagnostics(diagnostics, files) {
    const selected = new Set(files.map(canonical));
    return diagnostics.filter(diagnostic => !diagnostic.file || selected.has(canonical(diagnostic.file.fileName)));
}

function createStrictProgram(files, options, host) {
    return ts.createProgram(files, {...options, noEmit: true, strictNullChecks: true}, host);
}

function run() {
    const configPath = path.join(root, "tsconfig.json");
    const config = ts.readConfigFile(configPath, ts.sys.readFile);
    if (config.error) {
        throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, "\n"));
    }
    const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
    if (parsed.errors.length) {
        throw new Error(ts.formatDiagnosticsWithColorAndContext(parsed.errors, formatHost));
    }

    const files = checkedFiles.map(file => path.join(root, file));
    const program = createStrictProgram(parsed.fileNames, parsed.options);
    const included = new Set(program.getSourceFiles().map(file => canonical(file.fileName)));
    for (const file of files) {
        if (!included.has(canonical(file))) {
            throw new Error(`Strict null check target is not included in the project: ${file}`);
        }
    }

    const diagnostics = selectDiagnostics(ts.getPreEmitDiagnostics(program), files);
    if (diagnostics.length) {
        process.stderr.write(ts.formatDiagnosticsWithColorAndContext(diagnostics, formatHost));
        process.exitCode = 1;
    } else {
        console.log(`Strict null checks passed for ${files.length} files.`);
    }
}

const formatHost = {
    getCanonicalFileName: fileName => fileName,
    getCurrentDirectory: () => root,
    getNewLine: () => ts.sys.newLine,
};

if (require.main === module) {
    run();
}

module.exports = {createStrictProgram, selectDiagnostics};
