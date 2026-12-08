const pastedIdList = ["3", "5", "6", "7", "11", "12", "14"].join(",");
const deprecatedGamesCategory = "category" + " =";

/** @type {import("eslint").Rule.RuleModule} */
const noPastedIgdbGameType = {
  meta: {
    type: "problem",
    docs: {
      description:
        "IGDB games queries use igdbExcludedGameTypeClause() instead of a pasted id list or the removed category filter.",
    },
    schema: [],
    messages: {
      pastedIds:
        "Build this IGDB game_type filter with igdbExcludedGameTypeClause() or IGDB_LIVE_SEARCH_GAME_TYPE_FILTER. Live search pasted a where-clause id list, #108 had to replace it, and #118 pasted the list again on the publisher query.",
      deprecatedCategory:
        "IGDB dropped the games category filter (#108) and every live search came back empty. Filter with game_type via igdbExcludedGameTypeClause() or IGDB_LIVE_SEARCH_GAME_TYPE_FILTER.",
    },
  },
  create(context) {
    const filename = context.filename ?? context.getFilename();
    const inIgdb = filename.includes("src/lib/igdb/");

    /**
     * @param {string} text
     * @param {import("eslint").Rule.Node} node
     */
    function check(text, node) {
      if (!text) return;
      if (text.includes(pastedIdList)) {
        context.report({ node, messageId: "pastedIds" });
      }
      if (inIgdb && text.includes(deprecatedGamesCategory)) {
        context.report({ node, messageId: "deprecatedCategory" });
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
  meta: { name: "gamevault-igdb", version: "1.0.0" },
  rules: {
    "no-pasted-igdb-game-type": noPastedIgdbGameType,
  },
};

export default plugin;
