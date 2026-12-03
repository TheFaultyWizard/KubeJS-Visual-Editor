// game recipes page, every recipe from Resources/Recipes.json with copy, modify and remove buttons
// needs dexie, converter.js, shared.js, items-hook.js, recipes-hook.js, recipe-types.js, recipe-model.js, recipe-cards.js, rules.js

const pageSize = 30;

const recipeList = document.getElementById("recipe-list");
const searchInput = document.getElementById("recipe-search");
const typeFilter = document.getElementById("type-filter");
const prevButton = document.getElementById("prev-page");
const nextButton = document.getElementById("next-page");
const pageStatus = document.getElementById("page-status");
const actionStatus = document.getElementById("action-status");

const modifyDialog = document.getElementById("modify-dialog");
const modifyRecipeId = document.getElementById("modify-recipe-id");
const modifyKind = document.getElementById("modify-kind");
const modifyFrom = document.getElementById("modify-from");
const modifyTo = document.getElementById("modify-to");
const modifyError = document.getElementById("modify-error");

let filteredRecipes = [];
let pageNumber = 0;
let removals = [];
let recipeBeingModified = null;

const searchTextCache = new WeakMap();

function getSearchText(recipe) {
    if (!searchTextCache.has(recipe)) {
        const info = recipeInfo(recipe);
        const names = info.outputIds.map(function (outputId) {
            return ItemSprites.nameOf(outputId);
        });
        searchTextCache.set(recipe, (info.id + " " + info.type + " " + info.outputIds.join(" ") + " " + names.join(" ")).toLowerCase());
    }
    return searchTextCache.get(recipe);
}

function applyFilters() {
    const search = searchInput.value.trim().toLowerCase();
    const wantedType = typeFilter.value;

    filteredRecipes = GameRecipes.recipes.filter(function (recipe) {
        if (wantedType && recipeFullType(recipe) !== wantedType) {
            return false;
        }
        return search === "" || getSearchText(recipe).includes(search);
    });
    pageNumber = 0;
    drawPage();
}

function setActionStatus(text) {
    actionStatus.textContent = text;
}

// the buttons depend on whether a rule already removes the recipe
function makeGameCard(recipe) {
    const removingRule = findRemovingRule(removals, recipe);
    const removedById = removingRule !== null && getIdOnlyRule(removingRule) === recipe.id;

    const details = makeRecipeDetails(recipe);
    if (removingRule) {
        const badge = document.createElement("span");
        badge.className = "badge";
        badge.textContent = "removed";
        details.appendChild(badge);
    }

    const buttons = [
        makeButton("Copy to project", function (event) {
            copyToProject(recipe, event.target);
        }),
        makeButton("Modify Recipe", function () {
            openModifyDialog(recipe);
        })
    ];

    if (removedById) {
        buttons.push(makeButton("Restore recipe", function () {
            restoreRecipe(recipe);
        }));
    } else if (removingRule) {
        const ruleButton = makeButton("Removed by a rule", function () {});
        ruleButton.disabled = true;
        ruleButton.title = describeRule(removingRule);
        buttons.push(ruleButton);
    } else {
        buttons.push(makeButton("Remove recipe", function () {
            removeRecipe(recipe);
        }));
    }

    return makeCardShell([details, makeRecipeVisual(recipe)], buttons);
}

function drawPage() {
    const pageCount = Math.max(1, Math.ceil(filteredRecipes.length / pageSize));
    pageNumber = Math.min(pageNumber, pageCount - 1);

    recipeList.innerHTML = "";
    if (filteredRecipes.length === 0) {
        const message = document.createElement("p");
        message.className = "page-note list-message";
        message.textContent = "No recipes match.";
        recipeList.appendChild(message);
    }

    filteredRecipes.slice(pageNumber * pageSize, (pageNumber + 1) * pageSize).forEach(function (recipe) {
        try {
            recipeList.appendChild(makeGameCard(recipe));
        } catch (error) {
            console.error("couldn't draw " + recipe.id + ":", error);
        }
    });
    recipeList.scrollTop = 0;

    pageStatus.textContent = filteredRecipes.length + " recipes, page " + (pageNumber + 1) + " of " + pageCount;
    prevButton.disabled = pageNumber === 0;
    nextButton.disabled = pageNumber >= pageCount - 1;
}

prevButton.addEventListener("click", function () {
    pageNumber--;
    drawPage();
});

nextButton.addEventListener("click", function () {
    pageNumber++;
    drawPage();
});

searchInput.addEventListener("input", applyFilters);
typeFilter.addEventListener("change", applyFilters);

// buttons

async function copyToProject(recipe, button) {
    try {
        const doc = await getSimpleDoc();
        if (doc === null) {
            setActionStatus("the saved recipes are broken, can't copy");
            return;
        }

        // no id on the copy, so it adds a new recipe instead of replacing the original
        const copy = JSON.parse(JSON.stringify(recipe));
        delete copy.id;
        doc.recipes.push(normalizeRecipe(copy, "recipe"));
        await saveSimpleDoc(doc);

        button.textContent = "Copied!";
        setTimeout(function () {
            button.textContent = "Copy to project";
        }, 1200);
        setActionStatus("copied " + recipe.id + " to My Recipes");
    } catch (error) {
        console.error(error);
        setActionStatus("couldn't copy: " + error.message);
    }
}

async function removeRecipe(recipe) {
    const doc = await getSimpleDoc();
    if (doc === null) {
        setActionStatus("the saved recipes are broken, can't remove");
        return;
    }

    doc.removals = doc.removals || [];
    doc.removals.push({ id: recipe.id });
    await saveSimpleDoc(doc);
    removals = doc.removals;

    setActionStatus("added " + recipe.id + " to Removed Recipes");
    drawPage();
}

async function restoreRecipe(recipe) {
    const doc = await getSimpleDoc();
    if (doc === null || !doc.removals) {
        return;
    }

    doc.removals = doc.removals.filter(function (rule) {
        return getIdOnlyRule(rule) !== recipe.id;
    });
    await saveSimpleDoc(doc);
    removals = doc.removals;

    setActionStatus("restored " + recipe.id);
    drawPage();
}

// the modify window

function fillModifyFrom() {
    const description = describeRecipe(recipeBeingModified);
    const ids = [];

    if (modifyKind.value === "input") {
        description.inputs.forEach(function (group) {
            group.ids.forEach(function (id) {
                if (ids.indexOf(id) < 0) ids.push(id);
            });
        });
    } else {
        description.outputs.forEach(function (output) {
            if (output.id && ids.indexOf(output.id) < 0) ids.push(output.id);
        });
    }

    modifyFrom.innerHTML = "";
    ids.forEach(function (id) {
        const option = document.createElement("option");
        option.value = id;
        option.textContent = ItemSprites.nameOf(id) + " (" + id + ")";
        modifyFrom.appendChild(option);
    });
}

function openModifyDialog(recipe) {
    recipeBeingModified = recipe;
    modifyRecipeId.textContent = recipe.id;
    modifyKind.value = "input";
    modifyTo.value = "";
    modifyError.textContent = "";
    fillModifyFrom();
    modifyDialog.hidden = false;
}

function closeModifyDialog() {
    modifyDialog.hidden = true;
    recipeBeingModified = null;
}

modifyKind.addEventListener("change", fillModifyFrom);
document.getElementById("modify-cancel").addEventListener("click", closeModifyDialog);

modifyDialog.addEventListener("mousedown", function (event) {
    if (event.target === modifyDialog) {
        closeModifyDialog();
    }
});

document.getElementById("modify-save").addEventListener("click", async function () {
    const replacement = {
        kind: modifyKind.value,
        filter: { id: recipeBeingModified.id },
        from: modifyFrom.value,
        to: modifyTo.value.trim()
    };

    let normalized;
    try {
        normalized = normalizeReplacement(replacement, "modification");
    } catch (error) {
        modifyError.textContent = error.message.replace("modification: ", "");
        return;
    }

    const doc = await getSimpleDoc();
    if (doc === null) {
        modifyError.textContent = "the saved recipes are broken, can't save";
        return;
    }
    doc.replacements = doc.replacements || [];
    doc.replacements.push(normalized);
    await saveSimpleDoc(doc);

    setActionStatus("added a modification for " + recipeBeingModified.id);
    closeModifyDialog();
});

// startup

async function startPage() {
    try {
        await ItemSprites.load();
    } catch (error) {
        console.error(error);
    }

    try {
        await GameRecipes.load();
    } catch (error) {
        console.error(error);
        pageStatus.textContent = "couldn't load Resources/Recipes.json (" + error.message + ")";
        return;
    }

    GameRecipes.fullTypes.forEach(function (fullType) {
        const option = document.createElement("option");
        option.value = fullType;
        option.textContent = fullType;
        typeFilter.appendChild(option);
    });

    updateFilterSuggestions();

    const doc = await getSimpleDoc();
    removals = doc && doc.removals ? doc.removals : [];
    applyFilters();
}

window.addEventListener("DOMContentLoaded", startPage);
