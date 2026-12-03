// my recipes page, lists the saved recipes with edit and delete buttons
// needs dexie, converter.js, shared.js, items-hook.js, recipe-types.js, recipe-model.js, recipe-cards.js

const recipeList = document.getElementById("recipe-list");

function makeCard(recipe, index) {
    return makeCardShell(
        [makeRecipeDetails(recipe), makeRecipeVisual(recipe)],
        [
            makeButton("Edit", function () {
                editRecipe(index, recipe);
            }),
            makeButton("Delete", function () {
                deleteRecipe(index);
            })
        ]
    );
}

async function editRecipe(index, recipe) {
    const draft = recipeToState(recipe);
    draft.editingIndex = index;
    await saveDraft(draft);
    location.href = "recipe-create.html";
}

async function deleteRecipe(index) {
    if (!confirm("Delete this recipe?")) {
        return;
    }

    const doc = await getSimpleDoc();
    doc.recipes.splice(index, 1);
    await saveSimpleDoc(doc);

    // keep a recipe that is being edited pointing at the right entry
    const draft = await getDraft();
    if (draft && draft.editingIndex !== null && draft.editingIndex !== undefined) {
        if (draft.editingIndex === index) {
            draft.editingIndex = null;
        } else if (draft.editingIndex > index) {
            draft.editingIndex -= 1;
        }
        await saveDraft(draft);
    }

    drawRecipes();
}

function showMessage(text) {
    recipeList.innerHTML = "";
    const message = document.createElement("p");
    message.className = "page-note list-message";
    message.textContent = text;
    recipeList.appendChild(message);
}

async function drawRecipes() {
    const doc = await getSimpleDoc();
    if (doc === null) {
        showMessage("The saved recipes couldn't be read.");
        return;
    }
    if (doc.recipes.length === 0) {
        showMessage("No recipes yet. Save one from Recipe Creation.");
        return;
    }

    recipeList.innerHTML = "";
    doc.recipes.forEach(function (recipe, index) {
        try {
            recipeList.appendChild(makeCard(recipe, index));
        } catch (error) {
            console.error("couldn't draw recipe " + index + ":", error);
        }
    });
}

async function startPage() {
    try {
        await ItemSprites.load();
    } catch (error) {
        console.error(error);
    }
    drawRecipes();
}

window.addEventListener("DOMContentLoaded", startPage);
