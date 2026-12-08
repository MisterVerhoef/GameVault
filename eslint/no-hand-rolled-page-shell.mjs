/** @type {import("eslint").Rule.RuleModule} */
const noHandRolledPageShell = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Page shells use gv-layout-container instead of a copied max width or a hand-rolled page inset.",
    },
    schema: [],
    messages: {
      copiedWidth:
        "Use gv-layout-container instead of a hand-rolled 1920px max width. That copied shell is what misaligned the header, hero, and rows (gv-layout-01, #106) and was pasted onto later pages (#118, #120).",
      copiedInset:
        "Use gv-layout-container instead of the hand-rolled 16px/24px/32px page inset. Those utilities duplicate --gv-layout-padding-inline and drift from the shared page shell (gv-layout-01, #106).",
      partialInset:
        "Use gv-layout-container instead of a page inset that stops after the 24px step. That partial inset leaves the grid at 24px while the heading follows the shared shell, so they no longer share a left edge (publisher games wall).",
      secondMaxWidth:
        "Do not add another max-width utility on gv-layout-container. The ultrawide override added in #116 fights the shared shell and would break wide-screen alignment.",
    },
  },
  create(context) {
    /**
     * @param {string} text
     * @param {import("eslint").Rule.Node} node
     */
    function check(text, node) {
      if (!text) return;
      const tokens = new Set(text.split(/\s+/).filter(Boolean));
      const copiedMaxWidth = "max-w-[" + "1920px]";
      if ([...tokens].some((token) => token.includes(copiedMaxWidth))) {
        context.report({ node, messageId: "copiedWidth" });
      }
      if (tokens.has("px-4") && tokens.has("sm:px-6") && tokens.has("lg:px-8")) {
        context.report({ node, messageId: "copiedInset" });
      } else if (tokens.has("px-4") && tokens.has("sm:px-6")) {
        context.report({ node, messageId: "partialInset" });
      }
      if (
        tokens.has("gv-layout-container") &&
        [...tokens].some((token) => token.includes("max-w-"))
      ) {
        context.report({ node, messageId: "secondMaxWidth" });
      }
    }

    return {
      Literal(node) {
        if (typeof node.value === "string") check(node.value, node);
      },
      TemplateElement(node) {
        check(node.value.raw, node);
      },
    };
  },
};

const plugin = {
  meta: { name: "gamevault", version: "1.0.0" },
  rules: {
    "no-hand-rolled-page-shell": noHandRolledPageShell,
  },
};

export default plugin;
