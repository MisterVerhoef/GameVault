/** @type {import("eslint").Rule.RuleModule} */
const noExplicitAnyDisable = {
  meta: {
    type: "problem",
    docs: {
      description: "Keep @typescript-eslint/no-explicit-any enabled.",
    },
    schema: [],
    messages: {
      disabled:
        "Do not disable @typescript-eslint/no-explicit-any. Type the value as IgdbRawGame or unknown and narrow each field. The IGDB mappers turned this check off in #100, #109, and #120.",
    },
  },
  create(context) {
    const source = context.sourceCode ?? context.getSourceCode();
    return {
      Program() {
        for (const comment of source.getAllComments()) {
          if (/eslint-disable(?:-next-line|-line)?\b[^\n]*\bno-explicit-any\b/.test(comment.value)) {
            context.report({ loc: comment.loc, messageId: "disabled" });
          }
        }
      },
    };
  },
};

const plugin = {
  meta: { name: "gamevault-types", version: "1.0.0" },
  rules: {
    "no-explicit-any-disable": noExplicitAnyDisable,
  },
};

export default plugin;
