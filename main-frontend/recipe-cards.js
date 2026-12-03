// draws recipes as small pictures, used by my recipes, game recipes, removed and modified recipes
// needs items-hook.js, recipe-types.js and recipe-model.js

function makeTagLabel(text) {
    const label = document.createElement("span");
    label.className = "tag-label";
    label.textContent = text;
    return label;
}

function shortName(id) {
    return id.split(":").pop();
}

// one square with a sprite, badgeText is the small number in the corner
function makeCell(slotValue, badgeText, titleText) {
    const cell = document.createElement("div");
    cell.className = "mini-cell";
    if (!slotValue) {
        return cell;
    }
    if (slotValue.charAt(0) === "~") {
        return makeGroupCell({ ids: slotIds(slotValue) });
    }

    cell.title = titleText || ItemSprites.nameOf(slotValue);
    if (slotValue.charAt(0) === "#") {
        cell.appendChild(makeTagLabel(shortName(slotValue.slice(1))));
    } else {
        const sprite = ItemSprites.createSprite(slotValue);
        // items that aren't in Items.json have no sprite, so show their name instead
        sprite.addEventListener("error", function () {
            sprite.remove();
            cell.insertBefore(makeTagLabel(shortName(slotValue)), cell.firstChild);
        });
        cell.appendChild(sprite);
    }

    if (badgeText) {
        const badge = document.createElement("span");
        badge.className = "count-badge";
        badge.textContent = badgeText;
        cell.appendChild(badge);
    }
    return cell;
}

function makeArrow() {
    const arrow = document.createElement("span");
    arrow.className = "card-arrow";
    arrow.textContent = "→";
    return arrow;
}

// an input with alternatives shows the first one and how many more there are
function makeGroupCell(group) {
    if (!group || group.ids.length === 0) {
        return makeCell(null);
    }

    let badgeText = "";
    if (group.amount !== undefined) {
        badgeText = group.amount + "mB";
    } else if (group.ids.length > 1) {
        badgeText = "+" + (group.ids.length - 1);
    }

    const names = group.ids.slice(0, 8).map(function (id) {
        return ItemSprites.nameOf(id);
    });
    if (group.ids.length > 8) {
        names.push("and " + (group.ids.length - 8) + " more");
    }
    return makeCell(group.ids[0], badgeText, names.join("\n"));
}

function makeOutputCell(output) {
    let badgeText = "";
    if (output.amount !== undefined) {
        badgeText = output.amount + "mB";
    } else if (output.count > 1) {
        badgeText = String(output.count);
    }

    let titleText = ItemSprites.nameOf(output.id);
    if (output.chance !== undefined) {
        titleText += "\nchance " + output.chance;
    }
    return makeCell(output.id, badgeText, titleText);
}

function makeCellGroup(cells, className) {
    const group = document.createElement("div");
    group.className = className;
    cells.forEach(function (cell) {
        group.appendChild(cell);
    });
    return group;
}

// patterned recipes are drawn as their grid
function makePatternGrid(rows) {
    const columns = Math.max.apply(null, rows.map(function (row) { return row.length; }));
    const grid = document.createElement("div");
    grid.className = "mini-group pattern";
    grid.style.gridTemplateColumns = "repeat(" + columns + ", 32px)";

    rows.forEach(function (row) {
        for (let col = 0; col < columns; col++) {
            grid.appendChild(row[col] ? makeGroupCell(row[col]) : makeCell(null));
        }
    });
    return grid;
}

// the same picture as the creation page, other recipes only get their inputs and outputs
function makeRecipeVisual(recipe) {
    const visual = document.createElement("div");
    visual.className = "card-visual";

    if (recipe.type === "custom") {
        const description = describeCustomRecipe(recipe.json);

        if (description.grid) {
            visual.appendChild(makePatternGrid(description.grid));
        } else {
            visual.appendChild(makeCellGroup(description.inputs.map(makeGroupCell), "mini-group"));
        }
        visual.appendChild(makeArrow());
        visual.appendChild(makeCellGroup(description.outputs.map(makeOutputCell), "mini-group"));
        return visual;
    }

    const recipeState = recipeToState(recipe);
    const layout = recipeTypes[recipe.type].layout;
    const cells = layoutSlots[layout].map(function (slotName) {
        return makeCell(recipeState.slots[slotName] || null, "");
    });

    visual.appendChild(makeCellGroup(cells, "mini-group " + layout));
    visual.appendChild(makeArrow());
    visual.appendChild(makeCell(recipeState.slots.out, recipeState.outputCount > 1 ? String(recipeState.outputCount) : ""));
    return visual;
}

function makeRecipeDetails(recipe) {
    const parts = [recipe.type];
    if (recipe.type === "custom") {
        const json = recipe.json;
        if (typeof json.type === "string") parts[0] = json.type;
        ["processing_time", "processingTime"].forEach(function (key) {
            if (json[key] !== undefined) parts.push(json[key] + " ticks");
        });
        ["heat_requirement", "heatRequirement"].forEach(function (key) {
            if (json[key] !== undefined) parts.push(json[key]);
        });
        if (json.loops !== undefined) parts.push(json.loops + " loops");
        if (Array.isArray(json.sequence)) parts.push(json.sequence.length + " steps");
    }
    if (recipe.xp !== undefined) {
        parts.push("xp " + recipe.xp);
    }
    if (recipe.cookingTime !== undefined) {
        parts.push(recipe.cookingTime + " ticks");
    }
    if (recipe.id) {
        parts.push(recipe.id);
    }

    const details = document.createElement("div");
    details.className = "card-details";
    details.textContent = parts.join(" · ");
    return details;
}

function makeButton(label, onClick) {
    const button = document.createElement("button");
    button.textContent = label;
    button.addEventListener("click", onClick);
    return button;
}

// info on the left, buttons on the right
function makeCardShell(infoElements, buttons) {
    const card = document.createElement("div");
    card.className = "recipe-card";

    const info = document.createElement("div");
    info.className = "card-info";
    infoElements.forEach(function (element) {
        info.appendChild(element);
    });
    card.appendChild(info);

    const buttonHolder = document.createElement("div");
    buttonHolder.className = "card-buttons";
    buttons.forEach(function (button) {
        buttonHolder.appendChild(button);
    });
    card.appendChild(buttonHolder);
    return card;
}
