const path = require("node:path");
const {API} = require("@typescript/native/unstable/sync");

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
    return process.platform === "win32" || process.platform === "darwin" ? resolved.toLowerCase() : resolved;
}

function selectDiagnostics(diagnostics, files) {
    const selected = new Set(files.map(canonical));
    return diagnostics.filter(diagnostic => !diagnostic.fileName || selected.has(canonical(diagnostic.fileName)));
}

function checkStrictNull(configPath, files) {
    const api = new API({cwd: path.dirname(configPath)});
    try {
        const snapshot = api.updateSnapshot({openProjects: [configPath]});
        try {
            const project = snapshot.getProject(configPath);
            if (!project) {
                throw new Error(`Could not load TypeScript project: ${configPath}`);
            }
            const program = project.program;
            const configDiagnostics = program.getConfigFileParsingDiagnostics();
            if (configDiagnostics.length) {
                return configDiagnostics.map(diagnostic => formatDiagnostic(diagnostic, program));
            }
            if (project.compilerOptions.strictNullChecks !== true || project.compilerOptions.noEmit !== true) {
                throw new Error("Strict null checking requires strictNullChecks and noEmit to be enabled");
            }
            const included = new Set(program.getSourceFileNames().map(canonical));
            for (const file of files) {
                if (!included.has(canonical(file))) {
                    throw new Error(`Strict null check target is not included in the project: ${file}`);
                }
            }

            const diagnostics = [
                ...program.getProgramDiagnostics(),
                ...program.getGlobalDiagnostics(),
                ...program.getSyntacticDiagnostics(),
                ...program.getBindDiagnostics(),
                ...program.getSemanticDiagnostics(),
                ...program.getDeclarationDiagnostics(),
            ];
            return selectDiagnostics(diagnostics, files).map(diagnostic => formatDiagnostic(diagnostic, program));
        } finally {
            snapshot.dispose();
        }
    } finally {
        api.close();
    }
}

function formatDiagnostic(diagnostic, program) {
    let location = diagnostic.fileName || "";
    if (diagnostic.fileName) {
        const source = program.getSourceFile(diagnostic.fileName);
        if (source && diagnostic.pos >= 0) {
            const {line, character} = source.getLineAndCharacterOfPosition(diagnostic.pos);
            location += `(${line + 1},${character + 1})`;
        }
        location += ": ";
    }
    return {...diagnostic, formatted: `${location}error TS${diagnostic.code}: ${diagnostic.text}`};
}

function run() {
    const files = checkedFiles.map(file => path.join(root, file));
    const diagnostics = checkStrictNull(path.join(root, "tsconfig.strict-null.json"), files);
    if (diagnostics.length) {
        process.stderr.write(diagnostics.map(diagnostic => diagnostic.formatted).join("\n") + "\n");
        process.exitCode = 1;
    } else {
        console.log(`Strict null checks passed for ${files.length} files.`);
    }
}

if (require.main === module) {
    run();
}

module.exports = {checkStrictNull, selectDiagnostics};
