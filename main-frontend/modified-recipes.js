// modified recipes page, replaceInput and replaceOutput rules
// needs dexie, converter.js, shared.js, items-hook.js, recipes-hook.js, recipe-types.js, recipe-model.js, recipe-cards.js, rules.js

const ruleList = document.getElementById("rule-list");
const ruleStatus = document.getElementById("rule-status");
const kindSelect = document.getElementById("replace-kind");
const fromInput = document.getElementById("replace-from");
const toInput = document.getElementById("replace-to");
const filterBuilder = createFilterBuilder(document.getElementById("rule-builder"));

let gameRecipesLoaded = false;

function makeReplacementCard(replacement, index) {
    const infoElements = [];

    const ruleText = document.createElement("div");
    ruleText.className = "rule-text";
    ruleText.textContent = "replace " + replacement.kind + " " + replacement.from + " with " + replacement.to +
        "  |  in recipes where " + describeRule(replacement.filter);
    infoElements.push(ruleText);

    const visual = document.createElement("div");
    visual.className = "card-visual";
    visual.appendChild(makeCell(replacement.from));
    visual.appendChild(makeArrow());
    visual.appendChild(makeCell(replacement.to));
    infoElements.push(visual);

    const recipeId = getIdOnlyRule(replacement.filter);
    const recipe = recipeId && gameRecipesLoaded ? GameRecipes.byId.get(recipeId) : null;
    if (recipe) {
        infoElements.push(makeRecipeVisual(recipe));
    }

    return makeCardShell(infoElements, [
        makeButton("Delete", function () {
            deleteReplacement(index);
        })
    ]);
}

async function drawReplacements() {
    const doc = await getSimpleDoc();
    ruleList.innerHTML = "";

    if (doc === null) {
        ruleList.textContent = "The saved recipes couldn't be read.";
        return;
    }
    const replacements = doc.replacements || [];
    if (replacements.length === 0) {
        const message = document.createElement("p");
        message.className = "page-note list-message";
        message.textContent = "No modifications yet. Use Modify Recipe in Game Recipes or add one above.";
        ruleList.appendChild(message);
        return;
    }

    replacements.forEach(function (replacement, index) {
        try {
            ruleList.appendChild(makeReplacementCard(replacement, index));
        } catch (error) {
            console.error("couldn't draw modification " + index + ":", error);
        }
    });
}

async function addReplacement() {
    let normalized;
    try {
        normalized = normalizeReplacement({
            kind: kindSelect.value,
            filter: filterBuilder.getRule(),
            from: fromInput.value.trim(),
            to: toInput.value.trim()
        }, "modification");
    } catch (error) {
        ruleStatus.textContent = error.message.replace("modification: ", "");
        return;
    }

    const doc = await getSimpleDoc();
    if (doc === null) {
        ruleStatus.textContent = "the saved recipes are broken, can't add";
        return;
    }
    doc.replacements = doc.replacements || [];
    doc.replacements.push(normalized);
    await saveSimpleDoc(doc);

    filterBuilder.reset();
    fromInput.value = "";
    toInput.value = "";
    ruleStatus.textContent = "modification added";
    drawReplacements();
}

async function deleteReplacement(index) {
    const doc = await getSimpleDoc();
    if (doc === null || !doc.replacements) {
        return;
    }
    doc.replacements.splice(index, 1);
    await saveSimpleDoc(doc);
    drawReplacements();
}

document.getElementById("add-rule").addEventListener("click", addReplacement);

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
    drawReplacements();
}

window.addEventListener("DOMContentLoaded", startPage);
