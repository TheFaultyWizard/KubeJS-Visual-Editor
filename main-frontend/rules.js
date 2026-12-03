// removal rules and replacements: matching them against recipes, describing them, and the filter form
// a filter looks like { id, output, input, mod, type, not: { ... } }, a rule is one filter or a list of filters
// needs items-hook.js, recipe-model.js

const simpleTypeIds = {
    shaped: "minecraft:crafting_shaped",
    shapeless: "minecraft:crafting_shapeless",
    smithing: "minecraft:smithing_transform",
    smelting: "minecraft:smelting",
    blasting: "minecraft:blasting",
    smoking: "minecraft:smoking",
    campfire_cooking: "minecraft:campfire_cooking",
    stonecutting: "minecraft:stonecutting"
};

// the full type id like "minecraft:smelting"
function recipeFullType(recipe) {
    if (recipe.type === "custom") {
        return recipe.json.type || "custom";
    }
    return simpleTypeIds[recipe.type] || recipe.type;
}

const recipeInfoCache = new WeakMap();

// everything the filters need to know about a recipe, worked out once
function recipeInfo(recipe) {
    if (recipeInfoCache.has(recipe)) {
        return recipeInfoCache.get(recipe);
    }

    const description = describeRecipe(recipe);
    const id = recipe.id || "";
    const info = {
        id: id,
        type: recipeFullType(recipe),
        namespace: id.indexOf(":") >= 0 ? id.split(":")[0] : "",
        path: id.indexOf(":") >= 0 ? id.split(":")[1] : id,
        inputGroups: description.inputs,
        outputIds: description.outputs.map(function (output) { return output.id; })
    };
    recipeInfoCache.set(recipe, info);
    return info;
}

// "stone" means "minecraft:stone"
function normalizeId(text) {
    if (text.indexOf(":") < 0) {
        return "minecraft:" + text;
    }
    return text;
}

// does a filter value (item id or #tag) match an item id or #tag of a recipe
function filterValueMatches(filterValue, candidateId) {
    if (filterValue.charAt(0) === "#") {
        const wantedTag = filterValue.slice(1);
        if (candidateId.charAt(0) === "#") {
            return candidateId.slice(1) === wantedTag;
        }
        return ItemSprites.hasTag(candidateId, wantedTag);
    }

    const wantedId = normalizeId(filterValue);
    if (candidateId.charAt(0) === "#") {
        return ItemSprites.hasTag(wantedId, candidateId.slice(1));
    }
    return candidateId === wantedId;
}

function recipeMatchesFilter(recipe, filter) {
    const info = recipeInfo(recipe);

    return Object.keys(filter).every(function (key) {
        const value = filter[key];
        if (key === "not") {
            return !recipeMatchesFilter(recipe, value);
        }
        if (key === "id") {
            return info.id === normalizeId(value);
        }
        if (key === "mod") {
            return info.namespace === value;
        }
        if (key === "type") {
            return info.type === normalizeId(value);
        }
        if (key === "name") {
            return info.path === value;
        }
        if (key === "output") {
            return info.outputIds.some(function (outputId) {
                return filterValueMatches(value, outputId);
            });
        }
        if (key === "input") {
            return info.inputGroups.some(function (group) {
                return group.ids.some(function (inputId) {
                    return filterValueMatches(value, inputId);
                });
            });
        }
        // group can't be checked against the dump
        return false;
    });
}

function recipeMatchesRule(recipe, rule) {
    if (Array.isArray(rule)) {
        return rule.some(function (filter) {
            return recipeMatchesFilter(recipe, filter);
        });
    }
    return recipeMatchesFilter(recipe, rule);
}

// writing rules as text

function describeFilter(filter) {
    const keys = Object.keys(filter);
    if (keys.length === 0) {
        return "everything (blank filter)";
    }
    return keys.map(function (key) {
        if (key === "not") {
            return "not (" + describeFilter(filter.not) + ")";
        }
        return key + ": " + filter[key];
    }).join(", ");
}

function describeRule(rule) {
    if (Array.isArray(rule)) {
        return rule.map(describeFilter).join("  OR  ");
    }
    return describeFilter(rule);
}

// the recipe id of a rule that is only { id }, otherwise null
function getIdOnlyRule(rule) {
    if (!Array.isArray(rule) && Object.keys(rule).length === 1 && rule.id) {
        return rule.id;
    }
    return null;
}

// plain item ids named in a rule, for showing sprites
function getRuleItemIds(rule) {
    const filters = Array.isArray(rule) ? rule : [rule];
    const itemIds = [];
    filters.forEach(function (filter) {
        ["output", "input"].forEach(function (key) {
            if (filter[key] && filter[key].charAt(0) !== "#") {
                itemIds.push(normalizeId(filter[key]));
            }
        });
    });
    return itemIds;
}

function isBlankRule(rule) {
    const filters = Array.isArray(rule) ? rule : [rule];
    return filters.some(function (filter) {
        return Object.keys(filter).length === 0;
    });
}

// the rule that removes a recipe, if there is one
function findRemovingRule(removals, recipe) {
    for (let index = 0; index < removals.length; index++) {
        if (recipeMatchesRule(recipe, removals[index])) {
            return removals[index];
        }
    }
    return null;
}

// the filter form

const filterFields = [
    { key: "id", label: "recipe id", placeholder: "minecraft:glowstone", list: "" },
    { key: "output", label: "output", placeholder: "minecraft:stone_pickaxe or #minecraft:wool", list: "list-item-ids" },
    { key: "input", label: "input", placeholder: "minecraft:redstone or #c:dusts/redstone", list: "list-item-ids" },
    { key: "mod", label: "mod", placeholder: "farmersdelight", list: "list-namespaces" },
    { key: "type", label: "recipe type", placeholder: "minecraft:smelting", list: "list-recipe-types" }
];

const commonRecipeTypes = [
    "minecraft:crafting_shaped", "minecraft:crafting_shapeless", "minecraft:smelting", "minecraft:blasting",
    "minecraft:smoking", "minecraft:campfire_cooking", "minecraft:stonecutting", "minecraft:smithing_transform"
];

function addDatalist(listId, values) {
    const old = document.getElementById(listId);
    if (old) {
        old.remove();
    }
    const list = document.createElement("datalist");
    list.id = listId;
    values.forEach(function (value) {
        const option = document.createElement("option");
        option.value = value;
        list.appendChild(option);
    });
    document.body.appendChild(list);
}

// suggestions for the form, call again once the data has loaded
function updateFilterSuggestions() {
    addDatalist("list-item-ids", ItemSprites.items.map(function (item) { return item.itemID; }));
    addDatalist("list-namespaces", ItemSprites.namespaces);
    const types = typeof GameRecipes !== "undefined" && GameRecipes.fullTypes.length > 0 ? GameRecipes.fullTypes : commonRecipeTypes;
    addDatalist("list-recipe-types", types);
}

function makeFieldInputs(holder) {
    const inputs = {};
    filterFields.forEach(function (field) {
        const label = document.createElement("label");
        label.className = "filter-field";
        label.textContent = field.label;

        const input = document.createElement("input");
        input.type = "text";
        input.placeholder = field.placeholder;
        input.spellcheck = false;
        if (field.list) {
            input.setAttribute("list", field.list);
        }
        label.appendChild(input);
        holder.appendChild(label);
        inputs[field.key] = input;
    });
    return inputs;
}

function readFieldInputs(inputs) {
    const filter = {};
    filterFields.forEach(function (field) {
        const text = inputs[field.key].value.trim();
        if (text) {
            filter[field.key] = text;
        }
    });
    return filter;
}

function fillFieldInputs(inputs, filter) {
    filterFields.forEach(function (field) {
        inputs[field.key].value = filter && filter[field.key] ? filter[field.key] : "";
    });
}

// builds the form into container, gives back getRule(), setRule(rule) and reset()
// more than one group means any of them (a list of filters)
function createFilterBuilder(container) {
    const groups = [];
    const groupHolder = document.createElement("div");
    const addGroupButton = makeButton("+ add another filter (or)", function () {
        addGroup(null);
    });
    addGroupButton.className = "add-group-button";
    container.appendChild(groupHolder);
    container.appendChild(addGroupButton);

    function redrawRemoveButtons() {
        groups.forEach(function (group) {
            group.removeButton.hidden = groups.length < 2;
        });
    }

    function addGroup(filter) {
        const element = document.createElement("div");
        element.className = "filter-group";

        const fieldHolder = document.createElement("div");
        fieldHolder.className = "filter-fields";
        const inputs = makeFieldInputs(fieldHolder);
        element.appendChild(fieldHolder);

        const notDetails = document.createElement("details");
        notDetails.className = "filter-not";
        const summary = document.createElement("summary");
        summary.textContent = "except where... (not)";
        notDetails.appendChild(summary);
        const notHolder = document.createElement("div");
        notHolder.className = "filter-fields";
        const notInputs = makeFieldInputs(notHolder);
        notDetails.appendChild(notHolder);
        element.appendChild(notDetails);

        const group = { element: element, inputs: inputs, notInputs: notInputs, removeButton: null };
        group.removeButton = makeButton("remove this filter", function () {
            groups.splice(groups.indexOf(group), 1);
            element.remove();
            redrawRemoveButtons();
        });
        group.removeButton.className = "remove-group-button";
        element.appendChild(group.removeButton);

        if (filter) {
            fillFieldInputs(inputs, filter);
            if (filter.not) {
                fillFieldInputs(notInputs, filter.not);
                notDetails.open = true;
            }
        }

        groups.push(group);
        groupHolder.appendChild(element);
        redrawRemoveButtons();
    }

    function reset() {
        groups.length = 0;
        groupHolder.innerHTML = "";
        addGroup(null);
    }

    function getRule() {
        const filters = groups.map(function (group) {
            const filter = readFieldInputs(group.inputs);
            const notFilter = readFieldInputs(group.notInputs);
            if (Object.keys(notFilter).length > 0) {
                filter.not = notFilter;
            }
            return filter;
        });
        return filters.length === 1 ? filters[0] : filters;
    }

    function setRule(rule) {
        groups.length = 0;
        groupHolder.innerHTML = "";
        (Array.isArray(rule) ? rule : [rule]).forEach(addGroup);
    }

    reset();
    return { getRule: getRule, setRule: setRule, reset: reset };
}
