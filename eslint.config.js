const typescriptEslint = require("@typescript-eslint/eslint-plugin");
const typescriptParser = require("@typescript-eslint/parser");

module.exports = [{
    "files": ["**/*.ts"],
    "languageOptions": {
        "parser": typescriptParser,
        "parserOptions": {
            "project": "tsconfig.json",
            "tsconfigRootDir": __dirname,
            "sourceType": "module"
        }
    },
    "plugins": {
        "@typescript-eslint": typescriptEslint
    },
    "rules": {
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
        "no-invalid-this": "error",
        "no-undef-init": "error"
    }
}];
