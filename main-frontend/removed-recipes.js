// removed recipes page, the removal rules, from single recipes to filters like "everything from a mod"
// needs dexie, converter.js, shared.js, items-hook.js, recipes-hook.js, recipe-types.js, recipe-model.js, recipe-cards.js, rules.js

const ruleList = document.getElementById("rule-list");
const ruleStatus = document.getElementById("rule-status");
const filterBuilder = createFilterBuilder(document.getElementById("rule-builder"));

let gameRecipesLoaded = false;

function countMatches(rule) {
    let matches = 0;
    GameRecipes.recipes.forEach(function (recipe) {
        if (recipeMatchesRule(recipe, rule)) matches++;
    });
    return matches;
}

function makeRuleCard(rule, index) {
    const infoElements = [];

    const ruleText = document.createElement("div");
    ruleText.className = "rule-text";
    ruleText.textContent = "remove: " + describeRule(rule);
    infoElements.push(ruleText);

    const recipeId = getIdOnlyRule(rule);
    const recipe = recipeId && gameRecipesLoaded ? GameRecipes.byId.get(recipeId) : null;

    if (recipe) {
        infoElements.push(makeRecipeVisual(recipe));
    } else {
        if (gameRecipesLoaded) {
            const matches = document.createElement("div");
            matches.className = "rule-matches";
            matches.textContent = "matches " + countMatches(rule) + " game recipes";
            infoElements.push(matches);
        }
        const itemIds = getRuleItemIds(rule).slice(0, 8);
        if (itemIds.length > 0) {
            const cells = itemIds.map(function (itemId) {
                return makeCell(itemId);
            });
            const visual = document.createElement("div");
            visual.className = "card-visual";
            visual.appendChild(makeCellGroup(cells, "mini-group"));
            infoElements.push(visual);
        }
    }

    return makeCardShell(infoElements, [
        makeButton("Delete rule", function () {
            deleteRule(index);
        })
    ]);
}

async function drawRules() {
    const doc = await getSimpleDoc();
    ruleList.innerHTML = "";

    if (doc === null) {
        ruleList.textContent = "The saved recipes couldn't be read.";
        return;
    }
    const removals = doc.removals || [];
    if (removals.length === 0) {
        const message = document.createElement("p");
        message.className = "page-note list-message";
        message.textContent = "No removal rules yet. Remove a recipe from Game Recipes or add a rule above.";
        ruleList.appendChild(message);
        return;
    }

    removals.forEach(function (rule, index) {
        try {
            ruleList.appendChild(makeRuleCard(rule, index));
        } catch (error) {
            console.error("couldn't draw rule " + index + ":", error);
        }
    });
}

async function addRule() {
    const rule = filterBuilder.getRule();

    let normalized;
    try {
        normalized = normalizeRule(rule, "rule");
    } catch (error) {
        ruleStatus.textContent = error.message;
        return;
    }

    if (isBlankRule(normalized) && !confirm("A blank filter removes ALL recipes. Add it anyway?")) {
        return;
    }

    const doc = await getSimpleDoc();
    if (doc === null) {
        ruleStatus.textContent = "the saved recipes are broken, can't add";
        return;
    }
    doc.removals = doc.removals || [];
    doc.removals.push(normalized);
    await saveSimpleDoc(doc);

    filterBuilder.reset();
    ruleStatus.textContent = "rule added";
    drawRules();
}

async function deleteRule(index) {
    const doc = await getSimpleDoc();
    if (doc === null || !doc.removals) {
        return;
    }
    doc.removals.splice(index, 1);
    await saveSimpleDoc(doc);
    drawRules();
}

document.getElementById("add-rule").addEventListener("click", addRule);

async function startPage() {
    try {
        await ItemSprites.load();
    } catch (error) {
        console.error(error);
    }
    try {
        await GameRecipes.load();
        gameRecipesLoaded = true;
    } catch (error) {
        console.error(error);
    }

    updateFilterSuggestions();
    drawRules();
}

window.addEventListener("DOMContentLoaded", startPage);
