require("@swc/core").parseSync("export type Value = string;", {syntax: "typescript"});

module.exports = {
    forbidden: [
        {
            name: "no-circular-runtime-dependencies",
            severity: "error",
            from: {},
            to: {
                circular: true,
                viaOnly: {dependencyTypesNot: ["type-only"]}
            }
        }
    ],
    options: {
        doNotFollow: {path: "node_modules"},
        parser: "swc"
    }
};
