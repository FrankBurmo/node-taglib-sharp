function containsThis(node, visitorKeys) {
    if (!node || node.type === "FunctionDeclaration" || node.type === "FunctionExpression") {
        return false;
    }
    if (node.type === "ThisExpression") {
        return true;
    }
    return (visitorKeys[node.type] || []).some(key => {
        const child = node[key];
        return Array.isArray(child)
            ? child.some(value => containsThis(value, visitorKeys))
            : containsThis(child, visitorKeys);
    });
}

function isPrototypeAssignment(node) {
    let current = node.parent;
    while (current) {
        if (current.type === "MemberExpression") {
            if (current.property.type === "Identifier" && current.property.name === "prototype") {
                return true;
            }
            current = current.object;
        } else if (current.type === "AssignmentExpression") {
            current = current.left;
        } else if (current.type === "Property" || current.type === "ObjectExpression") {
            current = current.parent;
        } else {
            return false;
        }
    }
    return false;
}

module.exports = {
    rules: {
        "prefer-arrow-functions": {
            meta: {schema: []},
            create(context) {
                const sourceCode = context.sourceCode;
                function check(node) {
                    if (node.generator || node.parent.type === "MethodDefinition"
                        || node.parent.kind === "get" || node.parent.kind === "set"
                        || isPrototypeAssignment(node)
                        || node.params.some(param => containsThis(param, sourceCode.visitorKeys))
                        || containsThis(node.body, sourceCode.visitorKeys)) {
                        return;
                    }
                    context.report({node, message: "Prefer using arrow functions over plain functions."});
                }
                return {"FunctionDeclaration:exit": check, "FunctionExpression:exit": check};
            }
        },
        "check-jsdoc-alignment": {
            meta: {schema: [], fixable: "code"},
            create(context) {
                const sourceCode = context.sourceCode;
                return {
                    "Program:exit"() {
                        for (const comment of sourceCode.getAllComments()) {
                            if (comment.type !== "Block" || !comment.value.startsWith("*")
                                || comment.value.startsWith("**")) {
                                continue;
                            }
                            const text = sourceCode.getText(comment);
                            const lines = text.split("\n");
                            const lineStart = sourceCode.lines[comment.loc.start.line - 1];
                            const indent = (lineStart.startsWith("\t") ? "\t" : " ")
                                .repeat(comment.loc.start.column);
                            const expected = indent.length + 1;
                            const invalid = lines.findIndex((line, index) => {
                                if (index === 0) {
                                    return false;
                                }
                                const beforeStar = line.split("*", 1)[0];
                                return !beforeStar.trim() && beforeStar.length !== expected;
                            });
                            if (invalid !== -1) {
                                context.report({
                                    loc: {
                                        line: comment.loc.start.line + invalid,
                                        column: 0
                                    },
                                    message: "Expected JSDoc block to be aligned.",
                                    fix(fixer) {
                                        const fixed = lines.map((line, index) =>
                                            index > 0 && !line.split("*", 1)[0].trim()
                                                ? `${indent} ${line.trimStart()}`
                                                : line);
                                        return fixer.replaceText(comment, fixed.join("\n"));
                                    }
                                });
                            }
                        }
                    }
                };
            }
        }
    }
};
