// loads the game recipe dump from Resources/Recipes.json
// the file looks like { format, version, recipes: [ ... ] } in the simple format, with an id on every recipe
//
//   await GameRecipes.load()
//   GameRecipes.recipes       every recipe, vanilla first
//   GameRecipes.byId          Map of recipe id -> recipe
//   GameRecipes.fullTypes     every recipe type id, like "minecraft:smelting"

const GameRecipes = {
    recipes: [],
    byId: new Map(),
    fullTypes: [],
    loadPromise: null
};

GameRecipes.load = function () {
    if (GameRecipes.loadPromise) {
        return GameRecipes.loadPromise;
    }

    GameRecipes.loadPromise = fetch("../Resources/Recipes.json")
        .then(function (response) {
            if (!response.ok) {
                throw new Error("HTTP " + response.status);
            }
            return response.json();
        })
        .then(function (doc) {
            const list = Array.isArray(doc) ? doc : doc.recipes;

            const vanillaRecipes = list.filter(function (recipe) {
                return String(recipe.id).startsWith("minecraft:");
            });
            const moddedRecipes = list.filter(function (recipe) {
                return !String(recipe.id).startsWith("minecraft:");
            });
            GameRecipes.recipes = vanillaRecipes.concat(moddedRecipes);

            const types = new Set();
            GameRecipes.recipes.forEach(function (recipe) {
                GameRecipes.byId.set(recipe.id, recipe);
                types.add(recipeFullType(recipe));
            });
            GameRecipes.fullTypes = Array.from(types).sort();
            return GameRecipes.recipes;
        });

    return GameRecipes.loadPromise;
};
