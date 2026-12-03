// recipe creation page, drag items into the slots with interact.js
// needs interact.js, dexie, converter.js, shared.js, items-hook.js, recipe-types.js, recipe-model.js

const state = newState();

const typeSelect = document.getElementById("recipe-type");
const shapelessLabel = document.getElementById("shapeless-label");
const shapelessBox = document.getElementById("shapeless-toggle");
const formatLabel = document.getElementById("format-label");
const formatSelect = document.getElementById("create-format");
const inputArea = document.getElementById("input-area");
const resultArea = document.getElementById("result-area");
const outputWrap = document.getElementById("output-wrap");
const craftLayout = document.getElementById("craft-layout");
const stepsArea = document.getElementById("steps-area");
const stepsList = document.getElementById("steps-list");
const addStepButton = document.getElementById("add-step");
const addResultButton = document.getElementById("add-result");
const slotMenu = document.getElementById("slot-menu");
const miniPalette = document.getElementById("mini-palette");
const miniSearch = document.getElementById("mini-search");
const miniGrid = document.getElementById("mini-grid");
const extraFields = document.getElementById("extra-fields");
const customArea = document.getElementById("custom-area");
const customInput = document.getElementById("custom-json");
const countInput = document.getElementById("output-count");
const saveButton = document.getElementById("save-recipe");
const saveStatus = document.getElementById("save-status");
const paletteSection = document.getElementById("palette-section");
const paletteGrid = document.getElementById("palette-grid");
const paletteStatus = document.getElementById("palette-status");
const paletteSearch = document.getElementById("palette-search");
const paletteType = document.getElementById("palette-type");
const paletteFilter = document.getElementById("palette-filter");
const tooltip = document.getElementById("item-tooltip");

const fieldInputs = {
    xp: document.getElementById("xp-input"),
    cookingTime: document.getElementById("cooking-time-input"),
    processingTime: document.getElementById("processing-time-input"),
    heat: document.getElementById("heat-select"),
    keepHeldItem: document.getElementById("keep-held-toggle"),
    acceptMirrored: document.getElementById("accept-mirrored-toggle"),
    gridWidth: document.getElementById("grid-width-input"),
    gridHeight: document.getElementById("grid-height-input"),
    loops: document.getElementById("loops-input")
};

let ghost = null;
let isDragging = false;
let draftQueue = Promise.resolve();

function currentSpec() {
    return recipeTypes[state.recipeType];
}

function getSlotElement(slotName) {
    if (slotName === "out") {
        return document.querySelector(".output-cell");
    }
    return document.querySelector('.grid-cell[data-slot="' + slotName + '"]');
}

function getSlot(slotName) {
    return state.slots[slotName] || null;
}

function setSlot(slotName, itemId) {
    state.slots[slotName] = itemId;
    if (!itemId) {
        delete state.extras[slotName];
    }
}

// the draft is saved after every change, saves are queued so they stay in order
function storeDraft() {
    const snapshot = JSON.parse(JSON.stringify(state));
    try {
        snapshot.recipe = buildRawRecipe(state);
    } catch (error) {
        snapshot.recipe = null;
    }

    draftQueue = draftQueue
        .then(function () {
            return saveDraft(snapshot);
        })
        .catch(function (error) {
            console.error("couldn't save the draft:", error);
        });
    return draftQueue;
}

// drawing

// small number boxes under a slot: amount for fluids, count and chance for results
function drawSlotExtras(slotName) {
    const cell = getSlotElement(slotName);
    const box = cell ? cell.closest(".slot-box") : null;
    if (!box) {
        return;
    }

    const holder = box.querySelector(".slot-extras");
    holder.innerHTML = "";

    const slotValue = getSlot(slotName);
    if (!slotValue) {
        return;
    }

    const kind = slotKind(slotValue);
    let fields = [];
    if (kind === "fluid") {
        fields = ["amount"];
    } else if (kind === "item" && isResultSlot(state, slotName)) {
        fields = ["count", "chance"];
    }

    const placeholders = { amount: "1000", count: "1", chance: "chance" };
    const titles = { amount: "amount in mB", count: "count", chance: "chance, like 0.25" };
    fields.forEach(function (field) {
        const input = document.createElement("input");
        input.type = "number";
        input.step = "any";
        input.min = "0";
        input.className = "slot-extra";
        input.dataset.slot = slotName;
        input.dataset.field = field;
        input.placeholder = placeholders[field];
        input.title = titles[field];
        input.value = (state.extras[slotName] && state.extras[slotName][field]) || "";
        holder.appendChild(input);
    });
}

function drawSlot(slotName) {
    const cell = getSlotElement(slotName);
    if (!cell) {
        return;
    }

    const oldItem = cell.querySelector(".slot-item");
    if (oldItem) {
        oldItem.remove();
    }

    const itemId = getSlot(slotName);
    if (itemId) {
        const holder = document.createElement("div");
        holder.className = "draggable-item slot-item";
        holder.dataset.item = itemId;
        holder.dataset.slot = slotName;

        const shownId = slotIds(itemId)[0];
        if (shownId.charAt(0) === "#") {
            const tagLabel = document.createElement("span");
            tagLabel.className = "tag-label";
            tagLabel.textContent = shownId.slice(1).split(":").pop();
            holder.appendChild(tagLabel);
        } else {
            holder.appendChild(ItemSprites.createSprite(shownId));
        }
        if (slotKind(itemId) === "alt") {
            const badge = document.createElement("span");
            badge.className = "count-badge";
            badge.textContent = "+" + (slotIds(itemId).length - 1);
            holder.appendChild(badge);
        }
        cell.appendChild(holder);
    }

    drawSlotExtras(slotName);
}

function getAllSlotNames() {
    const slotInfos = getInputSlots(state).concat(getResultSlots(state), getStepSlots(state));
    const names = slotInfos.map(function (slotInfo) {
        return slotInfo.slot;
    });
    names.push("out");
    return names;
}

function drawAllSlots() {
    getAllSlotNames().forEach(drawSlot);
    refreshStepLabels();
}

// a cell, machine and step cells also get a spot for the number boxes
function makeSlotCell(slotInfo, withExtras) {
    const cell = document.createElement("div");
    cell.className = "grid-cell";
    cell.dataset.slot = slotInfo.slot;
    if (slotInfo.label) {
        cell.dataset.label = slotInfo.label;
    }
    if (!withExtras) {
        return cell;
    }

    const box = document.createElement("div");
    box.className = "slot-box";

    // every box keeps this row so the cells stay lined up
    const topRow = document.createElement("div");
    topRow.className = "slot-top-row";
    if (slotInfo.secondary) {
        const removeButton = document.createElement("button");
        removeButton.className = "remove-slot";
        removeButton.textContent = "×";
        removeButton.title = "remove this result";
        removeButton.addEventListener("click", function () {
            removeResult(slotInfo.slot);
        });
        topRow.appendChild(removeButton);
    }
    box.appendChild(topRow);

    box.appendChild(cell);
    const extras = document.createElement("div");
    extras.className = "slot-extras";
    box.appendChild(extras);
    return box;
}

function fillCells(area, slotInfos, withExtras, columns) {
    area.innerHTML = "";
    slotInfos.forEach(function (slotInfo) {
        area.appendChild(makeSlotCell(slotInfo, withExtras));
    });
    area.style.gridTemplateColumns = columns ? "repeat(" + columns + ", " + (withExtras ? "58px" : "40px") + ")" : "";
}

// rebuilds the cells and shows the parts that the recipe type needs
function drawRecipeType() {
    const spec = currentSpec();
    const layout = spec.layout;
    const isCustom = layout === "custom";
    const isMachineLike = layout === "machine" || layout === "sequenced";

    if (layout === "sequenced" && state.steps.length === 0) {
        state.steps.push({ kind: "apply" });
    }

    inputArea.className = "input-grid " + layout;
    if (layout === "mechanical") {
        fillCells(inputArea, getInputSlots(state), false, state.gridWidth);
    } else if (isMachineLike) {
        fillCells(inputArea, getInputSlots(state), true, spec.columns || spec.inputs.length);
    } else {
        fillCells(inputArea, getInputSlots(state), false, 0);
    }

    const resultSlots = getResultSlots(state);
    fillCells(resultArea, resultSlots, true, resultSlots.length <= 2 ? resultSlots.length : 3);
    resultArea.hidden = !isMachineLike;
    outputWrap.hidden = isMachineLike;
    addResultButton.hidden = !canAddResult(state);

    craftLayout.hidden = isCustom;
    customArea.hidden = !isCustom;
    paletteSection.hidden = isCustom;
    stepsArea.hidden = layout !== "sequenced";

    typeSelect.value = layout === "grid" ? "crafting" : state.recipeType;
    shapelessLabel.hidden = layout !== "grid";
    shapelessBox.checked = state.recipeType === "shapeless";
    formatLabel.hidden = !spec.create;
    formatSelect.value = state.createFormat;

    const visibleFields = {
        xp: spec.cooking,
        cookingTime: spec.cooking,
        processingTime: spec.processingTime !== undefined,
        heat: spec.heat,
        keepHeldItem: spec.keepHeldItem,
        acceptMirrored: layout === "mechanical",
        gridWidth: layout === "mechanical",
        gridHeight: layout === "mechanical",
        loops: layout === "sequenced"
    };
    let anyFieldVisible = false;
    Object.keys(fieldInputs).forEach(function (fieldName) {
        const wrapper = fieldInputs[fieldName].parentElement;
        wrapper.hidden = !visibleFields[fieldName];
        if (visibleFields[fieldName]) anyFieldVisible = true;
    });
    extraFields.hidden = !anyFieldVisible;

    countInput.value = state.outputCount;
    fieldInputs.xp.value = state.xp;
    fieldInputs.cookingTime.value = state.cookingTime;
    fieldInputs.processingTime.value = state.processingTime;
    fieldInputs.heat.value = state.heat;
    fieldInputs.keepHeldItem.checked = state.keepHeldItem;
    fieldInputs.acceptMirrored.checked = state.acceptMirrored;
    fieldInputs.gridWidth.value = state.gridWidth;
    fieldInputs.gridHeight.value = state.gridHeight;
    fieldInputs.loops.value = state.loops;
    customInput.value = state.customText;
    saveButton.textContent = state.editingIndex === null ? "Save Recipe" : "Save Changes";

    closeSlotMenu();
    drawSteps();
    drawAllSlots();
    refreshPalette();
}

function slotsChanged(slotNames) {
    slotNames.forEach(drawSlot);
    refreshStepLabels();
    storeDraft();
}

// sequenced assembly steps

function makeStepRow(step, stepIndex) {
    const row = document.createElement("div");
    row.className = "step-row";

    const title = document.createElement("span");
    title.className = "step-title";
    title.textContent = "step " + (stepIndex + 1);
    row.appendChild(title);

    const kindSelect = document.createElement("select");
    [["apply", "Apply item or fluid"], ["pressing", "Press"], ["cutting", "Cut"]].forEach(function (kindOption) {
        const option = document.createElement("option");
        option.value = kindOption[0];
        option.textContent = kindOption[1];
        kindSelect.appendChild(option);
    });
    kindSelect.value = step.kind;
    kindSelect.addEventListener("change", function () {
        step.kind = kindSelect.value;
        if (step.kind !== "apply") {
            setSlot(getStepSlotName(stepIndex), null);
        }
        drawSteps();
        drawAllSlots();
        storeDraft();
    });
    row.appendChild(kindSelect);

    if (step.kind === "apply") {
        row.appendChild(makeSlotCell({ slot: getStepSlotName(stepIndex), accepts: "any" }, true));
    }

    const typeLabel = document.createElement("span");
    typeLabel.className = "step-type";
    row.appendChild(typeLabel);

    const removeButton = document.createElement("button");
    removeButton.textContent = "×";
    removeButton.title = "remove this step";
    removeButton.addEventListener("click", function () {
        removeStep(stepIndex);
    });
    row.appendChild(removeButton);
    return row;
}

function drawSteps() {
    stepsList.innerHTML = "";
    state.steps.forEach(function (step, stepIndex) {
        stepsList.appendChild(makeStepRow(step, stepIndex));
    });
}

// shows whether the step will be saved as deploying or filling
function refreshStepLabels() {
    if (currentSpec().layout !== "sequenced") {
        return;
    }
    stepsList.querySelectorAll(".step-row").forEach(function (row, stepIndex) {
        row.querySelector(".step-type").textContent = "→ " + getStepType(state, stepIndex).replace("create:", "");
    });
}

addResultButton.addEventListener("click", function () {
    state.resultCount = getResultSlots(state).length + 1;
    drawRecipeType();
    storeDraft();
});

// deleting a result moves the ones after it up a slot
function removeResult(slotName) {
    const slots = getResultSlots(state);
    const removedIndex = slots.findIndex(function (slotInfo) {
        return slotInfo.slot === slotName;
    });
    if (removedIndex < 0) {
        return;
    }

    for (let index = removedIndex; index < slots.length - 1; index++) {
        const currentName = slots[index].slot;
        const nextName = slots[index + 1].slot;
        state.slots[currentName] = state.slots[nextName] || null;
        if (state.extras[nextName]) {
            state.extras[currentName] = state.extras[nextName];
        } else {
            delete state.extras[currentName];
        }
    }

    const lastName = slots[slots.length - 1].slot;
    delete state.slots[lastName];
    delete state.extras[lastName];
    state.resultCount = slots.length - 1;

    drawRecipeType();
    storeDraft();
}

function removeStep(stepIndex) {
    state.steps.splice(stepIndex, 1);

    // the slots after the removed step move up one
    for (let index = stepIndex; index <= state.steps.length; index++) {
        const currentName = getStepSlotName(index);
        const nextName = getStepSlotName(index + 1);
        if (state.slots[nextName]) {
            state.slots[currentName] = state.slots[nextName];
        } else {
            delete state.slots[currentName];
        }
        if (state.extras[nextName]) {
            state.extras[currentName] = state.extras[nextName];
        } else {
            delete state.extras[currentName];
        }
    }

    drawSteps();
    drawAllSlots();
    storeDraft();
}

addStepButton.addEventListener("click", function () {
    state.steps.push({ kind: "apply" });
    drawSteps();
    drawAllSlots();
    storeDraft();
});

// controls

typeSelect.addEventListener("change", function () {
    const oldDefault = currentSpec().processingTime;

    if (typeSelect.value === "crafting") {
        state.recipeType = shapelessBox.checked ? "shapeless" : "shaped";
    } else {
        state.recipeType = typeSelect.value;
    }

    // the processing time follows the default of the type while it is still the default
    const newDefault = currentSpec().processingTime;
    if (newDefault !== undefined && (state.processingTime === "" || state.processingTime === String(oldDefault))) {
        state.processingTime = String(newDefault);
    }

    state.resultCount = 0;
    saveStatus.textContent = "";
    drawRecipeType();
    storeDraft();
});

shapelessBox.addEventListener("change", function () {
    state.recipeType = shapelessBox.checked ? "shapeless" : "shaped";
    refreshPalette();
    storeDraft();
});

formatSelect.addEventListener("change", function () {
    state.createFormat = formatSelect.value;
    storeDraft();
});

function readCount() {
    let count = parseInt(countInput.value, 10);
    if (isNaN(count)) {
        count = 1;
    }
    return Math.min(64, Math.max(1, count));
}

countInput.addEventListener("input", function () {
    if (countInput.value === "") {
        return;
    }
    state.outputCount = readCount();
    storeDraft();
});

countInput.addEventListener("change", function () {
    state.outputCount = readCount();
    countInput.value = state.outputCount;
    storeDraft();
});

// text boxes that go straight into the state
["xp", "cookingTime", "processingTime", "loops"].forEach(function (fieldName) {
    fieldInputs[fieldName].addEventListener("input", function () {
        state[fieldName] = fieldInputs[fieldName].value;
        storeDraft();
    });
});

fieldInputs.heat.addEventListener("change", function () {
    state.heat = fieldInputs.heat.value;
    storeDraft();
});

// true/false keys that weren't in a recipe are left out until the box is used
["keepHeldItem", "acceptMirrored"].forEach(function (fieldName) {
    fieldInputs[fieldName].addEventListener("change", function () {
        state[fieldName] = fieldInputs[fieldName].checked;
        state.defined[fieldName] = true;
        storeDraft();
    });
});

["gridWidth", "gridHeight"].forEach(function (fieldName) {
    fieldInputs[fieldName].addEventListener("change", function () {
        const size = parseInt(fieldInputs[fieldName].value, 10);
        state[fieldName] = Math.min(9, Math.max(1, isNaN(size) ? 1 : size));
        drawRecipeType();
        storeDraft();
    });
});

customInput.addEventListener("input", function () {
    state.customText = customInput.value;
    storeDraft();
});

// the number boxes under slots
document.addEventListener("input", function (event) {
    const input = event.target;
    if (input.classList && input.classList.contains("slot-extra")) {
        const slotName = input.dataset.slot;
        state.extras[slotName] = state.extras[slotName] || {};
        state.extras[slotName][input.dataset.field] = input.value;
        storeDraft();
    }
});

// saving the recipe to my recipes

async function saveRecipe() {
    const result = buildRecipe(state);
    if (result.error) {
        saveStatus.textContent = result.error;
        return;
    }

    try {
        const doc = await getSimpleDoc();
        if (doc === null) {
            saveStatus.textContent = "the saved recipes are broken, can't save";
            return;
        }

        const wasEditing = state.editingIndex !== null && doc.recipes[state.editingIndex];
        if (wasEditing) {
            doc.recipes[state.editingIndex] = result.recipe;
        } else {
            doc.recipes.push(result.recipe);
        }
        await saveSimpleDoc(doc);

        const keptType = state.recipeType;
        const keptFormat = state.createFormat;
        Object.assign(state, newState(), { recipeType: keptType, createFormat: keptFormat });
        await storeDraft();

        if (wasEditing) {
            location.href = "my-recipes.html";
            return;
        }
        drawRecipeType();
        saveStatus.textContent = "saved to My Recipes";
    } catch (error) {
        console.error(error);
        saveStatus.textContent = "couldn't save: " + error.message;
    }
}

saveButton.addEventListener("click", saveRecipe);

// tooltip with the display name

document.addEventListener("mousemove", function (event) {
    const hovered = event.target.closest ? event.target.closest(".draggable-item") : null;

    if (!hovered || isDragging) {
        tooltip.style.display = "none";
        return;
    }

    tooltip.textContent = slotDisplayName(hovered.dataset.item);
    tooltip.style.display = "block";
    tooltip.style.left = (event.clientX + 14) + "px";
    tooltip.style.top = (event.clientY + 18) + "px";
});

document.addEventListener("mouseleave", function () {
    tooltip.style.display = "none";
});

// dragging with interact.js

function makeGhost(slotValue) {
    const itemId = slotIds(slotValue)[0];
    if (itemId.charAt(0) === "#") {
        const tagGhost = document.createElement("div");
        tagGhost.className = "drag-ghost tag-ghost";
        tagGhost.textContent = itemId;
        return tagGhost;
    }
    const spriteGhost = document.createElement("img");
    spriteGhost.className = "drag-ghost";
    spriteGhost.src = ItemSprites.spriteUrl(itemId);
    return spriteGhost;
}

function moveGhost(event) {
    if (!ghost) {
        return;
    }
    ghost.style.left = (event.clientX - 16) + "px";
    ghost.style.top = (event.clientY - 16) + "px";
}

interact(".draggable-item").draggable({
    inertia: false,
    listeners: {
        start: function (event) {
            const dragged = event.target;
            isDragging = true;
            tooltip.style.display = "none";

            ghost = makeGhost(dragged.dataset.item);
            document.body.appendChild(ghost);
            moveGhost(event);

            dragged.classList.add("dragging-source");
        },
        move: moveGhost,
        end: function (event) {
            const dragged = event.target;
            isDragging = false;
            dragged.classList.remove("dragging-source");

            if (ghost) {
                ghost.remove();
                ghost = null;
            }

            // dropped a recipe item outside the slots, so remove it
            if (dragged.dataset.slot !== undefined && !event.dropzone) {
                const slotName = dragged.dataset.slot;
                setSlot(slotName, null);
                slotsChanged([slotName]);
            }
        }
    }
});

interact(".grid-cell, .output-cell").dropzone({
    accept: ".draggable-item",
    ondragenter: function (event) {
        event.target.classList.add("drop-hover");
    },
    ondragleave: function (event) {
        event.target.classList.remove("drop-hover");
    },
    ondrop: function (event) {
        const targetCell = event.target;
        targetCell.classList.remove("drop-hover");

        const toSlot = targetCell.dataset.slot;
        const dragged = event.relatedTarget;
        const itemId = dragged.dataset.item;
        const fromSlot = dragged.dataset.slot; // undefined when it came from the palette

        if (fromSlot === toSlot) {
            return;
        }
        // slots only take what they accept, like fluids only going in fluid slots
        if (!slotTakesValue(state, toSlot, itemId)) {
            return;
        }

        if (fromSlot !== undefined) {
            const displacedItem = getSlot(toSlot);
            if (displacedItem && !slotTakesValue(state, fromSlot, displacedItem)) {
                return;
            }
            setSlot(fromSlot, displacedItem);
            setSlot(toSlot, itemId);
            slotsChanged([fromSlot, toSlot]);
        } else {
            setSlot(toSlot, itemId);
            slotsChanged([toSlot]);
        }
    }
});

// right click menu on an input slot: match a tag, or add alternative items
// alternatives are only written for create recipes, the simple format has no place for them

let menuSlotName = null;
let miniPaletteBuilt = false;

function menuSlotIds() {
    const slotValue = getSlot(menuSlotName);
    return slotValue ? slotIds(slotValue) : [];
}

function setMenuSlot(ids) {
    setSlot(menuSlotName, ids.length > 1 ? "~" + ids.join("|") : ids[0]);
    slotsChanged([menuSlotName]);
}

function makeMenuButton(label, onClick, disabledReason) {
    const button = document.createElement("button");
    button.className = "slot-menu-button";
    button.textContent = label;
    if (disabledReason) {
        button.disabled = true;
        button.title = disabledReason;
    } else {
        button.addEventListener("click", onClick);
    }
    return button;
}

function addMenuHeading(text) {
    const heading = document.createElement("div");
    heading.className = "slot-menu-heading";
    heading.textContent = text;
    slotMenu.appendChild(heading);
}

function drawSlotMenu() {
    const ids = menuSlotIds();
    slotMenu.innerHTML = "";
    addMenuHeading(slotDisplayName(getSlot(menuSlotName) || ""));

    slotMenu.appendChild(makeMenuButton("Match tag", drawTagMenu));

    let alternativeReason = "";
    if (!currentSpec().create) {
        alternativeReason = "only Create recipes can hold a list of items";
    } else if (slotKind(ids[0]) === "fluid") {
        alternativeReason = "fluid slots hold one fluid";
    }
    slotMenu.appendChild(makeMenuButton("Add alternative item", openMiniPalette, alternativeReason));

    if (ids.length > 1) {
        addMenuHeading("this slot accepts");
        ids.forEach(function (itemId) {
            const row = document.createElement("div");
            row.className = "slot-menu-row";

            const name = document.createElement("span");
            name.textContent = ItemSprites.nameOf(itemId);
            row.appendChild(name);

            const removeButton = document.createElement("button");
            removeButton.textContent = "×";
            removeButton.title = "remove " + itemId;
            removeButton.addEventListener("click", function () {
                setMenuSlot(ids.filter(function (keptId) {
                    return keptId !== itemId;
                }));
                drawSlotMenu();
            });
            row.appendChild(removeButton);
            slotMenu.appendChild(row);
        });
    }
}

// the tags that every item in the slot has
function drawTagMenu() {
    const tags = ItemSprites.sharedTags(menuSlotIds().filter(function (itemId) {
        return itemId.charAt(0) !== "#";
    }));

    slotMenu.innerHTML = "";
    addMenuHeading(tags.length > 0 ? "match one of these tags" : "this item has no tags");

    tags.forEach(function (tagName) {
        const members = ItemSprites.tagsByName.get(tagName);
        const count = members ? members.members.length : 0;
        slotMenu.appendChild(makeMenuButton("#" + tagName + "  (" + count + ")", function () {
            setSlot(menuSlotName, "#" + tagName);
            slotsChanged([menuSlotName]);
            closeSlotMenu();
        }));
    });
}

// keeps a popup on screen when it opens near an edge
function placePopup(element, left, top) {
    const box = element.getBoundingClientRect();
    element.style.left = Math.max(4, Math.min(left, window.innerWidth - box.width - 8)) + "px";
    element.style.top = Math.max(4, Math.min(top, window.innerHeight - box.height - 8)) + "px";
}

function openSlotMenu(slotName, left, top) {
    menuSlotName = slotName;
    closeMiniPalette();
    drawSlotMenu();
    slotMenu.hidden = false;
    placePopup(slotMenu, left, top);
}

function closeSlotMenu() {
    slotMenu.hidden = true;
    closeMiniPalette();
    menuSlotName = null;
}

document.addEventListener("contextmenu", function (event) {
    const hovered = event.target.closest ? event.target.closest(".slot-item") : null;
    if (!hovered) {
        return;
    }
    // outputs always hold one plain item, so there is nothing to pick there
    if (isOutputSide(state, hovered.dataset.slot)) {
        return;
    }
    event.preventDefault();
    openSlotMenu(hovered.dataset.slot, event.clientX, event.clientY);
});

document.addEventListener("mousedown", function (event) {
    if (slotMenu.hidden) {
        return;
    }
    if (!slotMenu.contains(event.target) && !miniPalette.contains(event.target)) {
        closeSlotMenu();
    }
});

document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
        closeSlotMenu();
    }
});

// the small palette for picking an extra item by hand

function buildMiniPalette() {
    const fragment = document.createDocumentFragment();
    ItemSprites.items.forEach(function (item) {
        const cell = document.createElement("div");
        cell.className = "mini-palette-item";
        cell.dataset.item = item.itemID;
        cell.dataset.type = item.type || "item";
        cell.dataset.search = (item.DisplayName + " " + item.itemID).toLowerCase();
        cell.title = item.DisplayName + "\n" + item.itemID;

        const sprite = ItemSprites.createSprite(item.itemID);
        sprite.loading = "lazy";
        cell.appendChild(sprite);
        cell.addEventListener("click", function () {
            addAlternative(item.itemID);
        });
        fragment.appendChild(cell);
    });
    miniGrid.appendChild(fragment);
    miniPaletteBuilt = true;
}

function refreshMiniPalette() {
    const search = miniSearch.value.trim().toLowerCase();
    const alreadyIn = menuSlotIds();
    let shown = 0;

    miniGrid.querySelectorAll(".mini-palette-item").forEach(function (cell) {
        const matches = cell.dataset.type === "item" && search !== "" &&
            cell.dataset.search.includes(search) && alreadyIn.indexOf(cell.dataset.item) < 0;
        // only the first 120 matches, the list is just for picking one
        cell.hidden = !matches || shown >= 120;
        if (!cell.hidden) {
            shown++;
        }
    });
}

function openMiniPalette() {
    if (!miniPaletteBuilt) {
        buildMiniPalette();
    }
    miniSearch.value = "";
    refreshMiniPalette();
    miniPalette.hidden = false;

    const menuBox = slotMenu.getBoundingClientRect();
    placePopup(miniPalette, menuBox.right + 6, menuBox.top);
    miniSearch.focus();
}

function closeMiniPalette() {
    miniPalette.hidden = true;
}

function addAlternative(itemId) {
    const ids = menuSlotIds();
    if (ids.indexOf(itemId) < 0) {
        ids.push(itemId);
        setMenuSlot(ids);
    }
    drawSlotMenu();
    refreshMiniPalette();
}

miniSearch.addEventListener("input", refreshMiniPalette);

// item palette at the bottom

function buildPalette() {
    const fragment = document.createDocumentFragment();

    ItemSprites.items.forEach(function (item) {
        const cell = document.createElement("div");
        cell.className = "draggable-item palette-item";
        cell.dataset.item = item.itemID;
        cell.dataset.type = item.type || "item";
        if (item.custom) {
            cell.dataset.custom = "true";
        }
        cell.dataset.search = (item.DisplayName + " " + item.itemID + " " + (item.tags || []).join(" ")).toLowerCase();

        const sprite = ItemSprites.createSprite(item.itemID);
        sprite.loading = "lazy";
        cell.appendChild(sprite);
        fragment.appendChild(cell);
    });

    ItemSprites.tags.forEach(function (tag) {
        fragment.appendChild(makeTagCell(tag));
    });

    paletteGrid.appendChild(fragment);
    refreshPalette();
}

// a tag cell shows the sprite of one of its items with a # on it
function makeTagCell(tag) {
    const cell = document.createElement("div");
    cell.className = "draggable-item palette-item tag-cell";
    cell.dataset.item = "#" + tag.tag;
    cell.dataset.type = "tag";
    cell.dataset.search = (tag.tag + " " + ItemSprites.nameOf(tag.sample)).toLowerCase();

    const sprite = ItemSprites.createSprite(tag.sample);
    sprite.loading = "lazy";
    cell.appendChild(sprite);

    const marker = document.createElement("span");
    marker.className = "tag-marker";
    marker.textContent = "#";
    cell.appendChild(marker);
    return cell;
}

// shows the cells that match the search, the items/fluids selector and hideFluids
function refreshPalette() {
    const search = paletteSearch.value.trim().toLowerCase();
    const hideFluids = shouldHideFluids(state.recipeType);
    const filter = paletteFilter.value;

    paletteType.querySelector('option[value="fluid"]').disabled = hideFluids;
    if (hideFluids && paletteType.value === "fluid") {
        paletteType.value = "item";
    }
    paletteType.disabled = hideFluids;
    
    const wantedType = paletteType.value;
    let shown = 0;
    
    paletteGrid.querySelectorAll(".palette-item").forEach(function (cell) {
        const matchesSearch = search === "" || cell.dataset.search.includes(search);
        // tags start with #, so look past it
        const isVanilla = cell.dataset.item.replace(/^#/, "").startsWith("minecraft:");
        const isCustom = cell.dataset.custom === "true";
        let matchesFilter;
        if (filter === "my-items") {
            matchesFilter = isCustom;
        } else if (filter === "modded-items") {
            matchesFilter = !isVanilla && !isCustom;
        } else {
            matchesFilter = isVanilla;
        }
        cell.hidden = !(matchesSearch && matchesFilter && cell.dataset.type === wantedType);
        if (!cell.hidden) {
            shown++;
        }
    });

    paletteStatus.textContent = shown + " " + wantedType + "s";
}

paletteSearch.addEventListener("input", refreshPalette);
paletteType.addEventListener("change", refreshPalette);
paletteFilter.addEventListener("change", refreshPalette);

// startup

function buildTypeMenu() {
    typeMenu.forEach(function (menuGroup) {
        const optionGroup = document.createElement("optgroup");
        optionGroup.label = menuGroup.group;
        menuGroup.options.forEach(function (menuOption) {
            const option = document.createElement("option");
            option.value = menuOption[0];
            option.textContent = menuOption[1];
            optionGroup.appendChild(option);
        });
        typeSelect.appendChild(optionGroup);
    });
}

async function startPage() {
    buildTypeMenu();

    try {
        const draft = await getDraft();
        if (draft && recipeTypes[draft.recipeType]) {
            Object.keys(newState()).forEach(function (key) {
                if (draft[key] !== undefined && draft[key] !== null) {
                    state[key] = draft[key];
                }
            });
            if (draft.editingIndex === undefined) {
                state.editingIndex = null;
            }
        }
    } catch (error) {
        console.error("couldn't load the draft:", error);
    }

    // draw the draft before building the palette so its sprites load first
    drawRecipeType();

    try {
        await ItemSprites.load();
        buildPalette();
        drawAllSlots();
    } catch (error) {
        console.error(error);
        paletteStatus.textContent = "couldn't load Resources/Items.json (" + error.message + "). " +
            "Either run with five server OR run python -m http.server in the KubeJS-Visual-Editor folder and open " +
            "http://localhost:8000/main-frontend/recipe-create.html";
    }
}

window.addEventListener("DOMContentLoaded", startPage);
