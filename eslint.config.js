const typescriptEslint = require("@typescript-eslint/eslint-plugin");
const oxlint = require("eslint-plugin-oxlint");
const oxlintConfig = require("./.oxlintrc.json");

const config = {
    "files": ["**/*.ts"],
    "languageOptions": {
        "parserOptions": {
            "project": "tsconfig.json",
            "tsconfigRootDir": __dirname,
            "sourceType": "module"
        }
    },
    "plugins": {
        "jsdoc": require("eslint-plugin-jsdoc"),
        "prefer-arrow": require("eslint-plugin-prefer-arrow")
    },
    "rules": {
        "@typescript-eslint/adjacent-overload-signatures": "error",
        "@typescript-eslint/array-type": [
            "error",
            {
                "default": "array-simple"
            }
        ],
        "@typescript-eslint/dot-notation": "error",
        "@typescript-eslint/explicit-function-return-type": [
            "error",
            {
                "allowExpressions": true
            }
        ],
        "@typescript-eslint/explicit-module-boundary-types": "off",
        "@typescript-eslint/naming-convention": [
            "warn",
            { "selector": "default", "format": ["camelCase"] },
            { "selector": "import", "format": ["camelCase", "PascalCase", "UPPER_CASE"] },
            { "selector": "parameter", "modifiers": ["unused"], "format": ["camelCase"], "leadingUnderscore": "allow" },
            { "selector": "typeLike", "format": ["PascalCase"] },
            { "selector": "property", "modifiers": ["private"], "format": ["camelCase"], "leadingUnderscore": "require" },
            { "selector": "property", "modifiers": ["static", "readonly"], "format": ["UPPER_CASE"] },
            { "selector": "property", "modifiers": ["private", "static", "readonly"], "format": ["UPPER_CASE"], "leadingUnderscore": "forbid" },
            { "selector": "enumMember", "format": ["PascalCase"] }
        ],
        "@typescript-eslint/no-inferrable-types": 0,
        "@typescript-eslint/no-misused-new": "error",
        "@typescript-eslint/no-namespace": "error",
        "@typescript-eslint/parameter-properties": "warn",
        "@typescript-eslint/no-shadow": "error",
        // Binary format parsers compare raw numeric values and bitmasks with enum members.
        "@typescript-eslint/no-unsafe-enum-comparison": "off",
        "@typescript-eslint/no-unused-vars": ["error", { "args": "none", "caughtErrors": "none" }],
        "@typescript-eslint/prefer-namespace-keyword": "error",
        "@typescript-eslint/restrict-template-expressions": 0,
        "@typescript-eslint/triple-slash-reference": [
            "off",
            {
                "path": "always",
                "types": "prefer-import",
                "lib": "always"
            }
        ],
        "@typescript-eslint/unbound-method": [
            "error",
            {
                "ignoreStatic": true
            }
        ],
        "@typescript-eslint/unified-signatures": "error",
        "constructor-super": "error",
        "dot-notation": [
            "error",
            {
                "allowPattern": "^_.+"
            }
        ],
        "eqeqeq": "error",
        "guard-for-in": "error",
        "jsdoc/check-alignment": "error",
        "max-len": [
            "warn",
            {
                "code": 120
            }
        ],
        "new-parens": "error",
        "no-caller": "error",
        "no-cond-assign": "error",
        "no-console": "error",
        "no-debugger": "error",
        "no-empty": "error",
        "no-empty-function": "error",
        "no-eval": "error",
        "no-invalid-this": "error",
        "no-multiple-empty-lines": "warn",
        "no-new-wrappers": "error",
        "no-shadow": "off", // Required for @typescript-eslint/no-shadow to work properly
        "no-throw-literal": "error",
        "no-trailing-spaces": "error",
        "no-undef-init": "error",
        "no-unsafe-finally": "error",
        "no-unused-expressions": "error",
        "no-unused-labels": "error",
        "no-var": "error",
        "one-var": [
            "error",
            "never"
        ],
        "prefer-arrow/prefer-arrow-functions": "error",
        "prefer-const": "error",
        "radix": "error",
        "spaced-comment": [ "error", "always" ],
        "use-isnan": "error",
        "valid-typeof": "error"
    }
};

module.exports = [
    ...typescriptEslint.configs["flat/recommended"],
    config,
    ...oxlint.buildFromOxlintConfig(oxlintConfig)
];
