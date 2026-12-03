// turns the editor state into simple format recipes and back
// slot values are item ids, tags look like "#minecraft:planks", fluids are plain fluid ids
// needs recipe-types.js and converter.js

// a slot can also hold alternatives, written "~id|id|id", create uses these for expanded tags
function slotIds(slotValue) {
    if (slotValue.charAt(0) === "~") {
        return slotValue.slice(1).split("|");
    }
    return [slotValue];
}

function slotDisplayName(slotValue) {
    const names = slotIds(slotValue).map(function (id) {
        return typeof ItemSprites !== "undefined" ? ItemSprites.nameOf(id) : id;
    });
    if (names.length <= 6) {
        return names.join(", ");
    }
    return names.slice(0, 6).join(", ") + " and " + (names.length - 6) + " more";
}

function slotKind(slotValue) {
    if (slotValue.charAt(0) === "~") {
        return "alt";
    }
    if (slotValue.charAt(0) === "#") {
        return "tag";
    }
    if (typeof ItemSprites !== "undefined" && ItemSprites.typeOf(slotValue) === "fluid") {
        return "fluid";
    }
    return "item";
}

function slotAccepts(accepts, slotValue) {
    if (!accepts || accepts === "any") {
        return true;
    }
    const kind = slotKind(slotValue);
    if (accepts === "fluid") {
        return kind === "fluid";
    }
    return kind !== "fluid";
}

function slotValueToStack(slotValue) {
    if (slotValue.charAt(0) === "~") {
        slotValue = slotIds(slotValue)[0];
    }
    if (slotValue.charAt(0) === "#") {
        return { tag: slotValue.slice(1) };
    }
    return { item: slotValue };
}

function stackToSlotValue(stack) {
    if (!stack) {
        return null;
    }
    if (stack.tag) {
        return "#" + stack.tag;
    }
    return stack.item || null;
}

function readNumber(text) {
    if (text === "" || text === null || text === undefined) {
        return undefined;
    }
    return Number(text);
}

function deepEqual(first, second) {
    if (first === second) {
        return true;
    }
    if (typeof first !== "object" || typeof second !== "object" || first === null || second === null) {
        return false;
    }
    if (Array.isArray(first) !== Array.isArray(second)) {
        return false;
    }
    const firstKeys = Object.keys(first);
    const secondKeys = Object.keys(second);
    if (firstKeys.length !== secondKeys.length) {
        return false;
    }
    return firstKeys.every(function (key) {
        return deepEqual(first[key], second[key]);
    });
}

// the editor state, one place for every field
function newState() {
    return {
        recipeType: "shaped",
        slots: {},
        extras: {},          // per slot: { count, chance, amount } as text
        outputCount: 1,
        resultCount: 0,      // 0 means "just the ones the type starts with"
        xp: "",
        cookingTime: "",
        processingTime: "",
        heat: "",
        keepHeldItem: false,
        acceptMirrored: false,
        defined: {},         // optional true/false keys that were in the original recipe
        gridWidth: 5,
        gridHeight: 5,
        letters: {},         // key letters of a mechanical recipe, so editing keeps them
        loops: "",
        steps: [],           // sequenced assembly steps: { kind: "apply" | "pressing" | "cutting" }
        createFormat: "modern",
        leftover: {},        // json keys the editor doesn't know, kept as they were
        customText: "",
        recipeId: null,
        editingIndex: null
    };
}

// the two ways create writes its recipes
// modern is 1.21 (neoforge), legacy is 1.20.1 (forge)
const createFormats = {
    modern: {
        itemKey: "id",
        fluidResultKey: "id",
        transitional: "transitional_item",
        processingTime: "processing_time",
        heat: "heat_requirement",
        keepHeld: "keep_held_item",
        acceptMirrored: "accept_mirrored",
        fluidIngredient: function (fluidId, amount) {
            return { type: "neoforge:single", fluid: fluidId, amount: amount };
        }
    },
    legacy: {
        itemKey: "item",
        fluidResultKey: "fluid",
        transitional: "transitionalItem",
        processingTime: "processingTime",
        heat: "heatRequirement",
        keepHeld: "keepHeldItem",
        acceptMirrored: "acceptMirrored",
        fluidIngredient: function (fluidId, amount) {
            return { fluid: fluidId, amount: amount };
        }
    }
};

// simple types

// builds a recipe from the editor state without checking it
function buildRawRecipe(state) {
    const recipeType = state.recipeType;
    const layout = recipeTypes[recipeType].layout;

    if (layout === "custom") {
        let json = null;
        try {
            json = JSON.parse(state.customText);
        } catch (error) {
            json = null;
        }
        return { type: "custom", json: json };
    }

    if (recipeTypes[recipeType].create) {
        const createRecipe = { type: "custom", json: buildCreateJson(state) };
        if (state.recipeId) {
            createRecipe.id = state.recipeId;
        }
        return createRecipe;
    }

    const recipe = {
        type: recipeType,
        output: { item: state.slots.out || null, count: state.outputCount }
    };

    if (recipeType === "shaped") {
        fillShapedRecipe(recipe, state.slots);
    } else if (recipeType === "shapeless") {
        recipe.ingredients = [];
        const stacksByValue = {};
        layoutSlots.grid.forEach(function (slotName) {
            const slotValue = state.slots[slotName];
            if (!slotValue) {
                return;
            }
            // the same item in several slots becomes one stack with a count
            if (stacksByValue[slotValue]) {
                stacksByValue[slotValue].count = (stacksByValue[slotValue].count || 1) + 1;
            } else {
                stacksByValue[slotValue] = slotValueToStack(slotValue);
                recipe.ingredients.push(stacksByValue[slotValue]);
            }
        });
    } else if (recipeType === "smithing") {
        if (state.slots.template) {
            recipe.template = slotValueToStack(state.slots.template);
        }
        recipe.base = state.slots.base ? slotValueToStack(state.slots.base) : null;
        recipe.addition = state.slots.addition ? slotValueToStack(state.slots.addition) : null;
    } else {
        recipe.input = state.slots.input ? slotValueToStack(state.slots.input) : null;
        if (recipeTypes[recipeType].cooking) {
            const xp = readNumber(state.xp);
            const cookingTime = readNumber(state.cookingTime);
            if (xp !== undefined) recipe.xp = xp;
            if (cookingTime !== undefined) recipe.cookingTime = cookingTime;
        }
    }

    if (state.recipeId) {
        recipe.id = state.recipeId;
    }
    return recipe;
}

// crops the grid to the used area and gives each item a letter
function fillShapedRecipe(recipe, slots) {
    recipe.pattern = [];
    recipe.key = {};

    let firstRow = 3;
    let lastRow = -1;
    let firstCol = 3;
    let lastCol = -1;

    for (let slotIndex = 0; slotIndex < 9; slotIndex++) {
        if (slots[String(slotIndex)]) {
            const row = Math.floor(slotIndex / 3);
            const col = slotIndex % 3;
            firstRow = Math.min(firstRow, row);
            lastRow = Math.max(lastRow, row);
            firstCol = Math.min(firstCol, col);
            lastCol = Math.max(lastCol, col);
        }
    }

    if (lastRow === -1) {
        return;
    }

    const letters = {};
    let letterCount = 0;

    for (let row = firstRow; row <= lastRow; row++) {
        let line = "";
        for (let col = firstCol; col <= lastCol; col++) {
            const slotValue = slots[String(row * 3 + col)];
            if (!slotValue) {
                line += " ";
                continue;
            }
            if (!letters[slotValue]) {
                letters[slotValue] = String.fromCharCode(65 + letterCount);
                letterCount++;
                recipe.key[letters[slotValue]] = slotValueToStack(slotValue);
            }
            line += letters[slotValue];
        }
        recipe.pattern.push(line);
    }
}

// create recipes, they are saved as custom recipes with the create json

function extraOf(state, slotName) {
    return state.extras[slotName] || {};
}

function ingredientJson(slotValue, extra, format) {
    const kind = slotKind(slotValue);
    if (kind === "alt") {
        return slotIds(slotValue).map(function (id) {
            return id.charAt(0) === "#" ? { tag: id.slice(1) } : { item: id };
        });
    }
    if (kind === "tag") {
        return { tag: slotValue.slice(1) };
    }
    if (kind === "fluid") {
        return format.fluidIngredient(slotValue, Number(extra.amount) || 1000);
    }
    return { item: slotValue };
}

function resultJson(slotValue, extra, format) {
    if (slotKind(slotValue) === "fluid") {
        const fluidResult = {};
        fluidResult[format.fluidResultKey] = slotValue;
        fluidResult.amount = Number(extra.amount) || 1000;
        return fluidResult;
    }

    const itemResult = {};
    itemResult[format.itemKey] = slotValue;
    const count = readNumber(extra.count);
    const chance = readNumber(extra.chance);
    if (count !== undefined && count >= 1) itemResult.count = count;
    if (chance !== undefined && !isNaN(chance)) itemResult.chance = chance;
    return itemResult;
}

function itemStackJson(itemId, format) {
    const stack = {};
    stack[format.itemKey] = itemId;
    return stack;
}

function buildCreateJson(state) {
    const layout = recipeTypes[state.recipeType].layout;
    let json;
    if (layout === "mechanical") {
        json = buildMechanicalJson(state);
    } else if (layout === "sequenced") {
        json = buildSequencedJson(state);
    } else {
        json = buildMachineJson(state);
    }
    return Object.assign(json, state.leftover);
}

function buildMachineJson(state) {
    const spec = recipeTypes[state.recipeType];
    const format = createFormats[state.createFormat];
    const json = { type: state.recipeType, ingredients: [], results: [] };

    getInputSlots(state).forEach(function (inputSlot) {
        const slotValue = state.slots[inputSlot.slot];
        if (slotValue) {
            json.ingredients.push(ingredientJson(slotValue, extraOf(state, inputSlot.slot), format));
        }
    });
    getResultSlots(state).forEach(function (resultSlot) {
        const slotValue = state.slots[resultSlot.slot];
        if (slotValue) {
            json.results.push(resultJson(slotValue, extraOf(state, resultSlot.slot), format));
        }
    });

    if (spec.processingTime !== undefined && state.processingTime !== "") {
        json[format.processingTime] = Number(state.processingTime);
    }
    if (spec.heat && state.heat) {
        json[format.heat] = state.heat;
    }
    if (spec.keepHeldItem && (state.keepHeldItem || state.defined.keepHeldItem)) {
        json[format.keepHeld] = state.keepHeldItem;
    }
    return json;
}

// the whole grid is used, like it is drawn
function buildMechanicalJson(state) {
    const format = createFormats[state.createFormat];
    const json = { type: state.recipeType, pattern: [], key: {} };

    const usedValues = {};
    for (let row = 0; row < state.gridHeight; row++) {
        for (let col = 0; col < state.gridWidth; col++) {
            const slotValue = state.slots[mechanicalSlotName(row, col)];
            if (slotValue) usedValues[slotValue] = true;
        }
    }

    // keep the letters the recipe already had, new items get the next free letter
    const letters = {};
    const takenLetters = {};
    Object.keys(usedValues).forEach(function (slotValue) {
        if (state.letters[slotValue] && !takenLetters[state.letters[slotValue]]) {
            letters[slotValue] = state.letters[slotValue];
            takenLetters[state.letters[slotValue]] = true;
        }
    });

    let nextLetterCode = 65;
    function takeNextLetter() {
        while (takenLetters[String.fromCharCode(nextLetterCode)]) {
            nextLetterCode++;
        }
        const letter = String.fromCharCode(nextLetterCode);
        takenLetters[letter] = true;
        return letter;
    }

    for (let row = 0; row < state.gridHeight; row++) {
        let line = "";
        for (let col = 0; col < state.gridWidth; col++) {
            const slotValue = state.slots[mechanicalSlotName(row, col)];
            if (!slotValue) {
                line += " ";
                continue;
            }
            if (!letters[slotValue]) {
                letters[slotValue] = takeNextLetter();
            }
            json.key[letters[slotValue]] = ingredientJson(slotValue, {}, format);
            line += letters[slotValue];
        }
        json.pattern.push(line);
    }

    json.result = itemStackJson(state.slots.out || null, format);
    if (state.outputCount > 1 || state.defined.outputCount) {
        json.result.count = state.outputCount;
    }
    if (state.acceptMirrored || state.defined.acceptMirrored) {
        json[format.acceptMirrored] = state.acceptMirrored;
    }
    return json;
}

// steps: an item or tag is deployed, a fluid is filled
function getStepType(state, stepIndex) {
    const step = state.steps[stepIndex];
    if (step.kind === "pressing") {
        return "create:pressing";
    }
    if (step.kind === "cutting") {
        return "create:cutting";
    }
    const slotValue = state.slots[getStepSlotName(stepIndex)];
    return slotValue && slotKind(slotValue) === "fluid" ? "create:filling" : "create:deploying";
}

function buildSequencedJson(state) {
    const format = createFormats[state.createFormat];
    const transitionalItem = state.slots.transitional;
    const json = { type: state.recipeType };

    json.ingredient = state.slots.ingredient ? ingredientJson(state.slots.ingredient, {}, format) : null;
    json.results = [];
    getResultSlots(state).forEach(function (resultSlot) {
        const slotValue = state.slots[resultSlot.slot];
        if (slotValue) {
            json.results.push(resultJson(slotValue, extraOf(state, resultSlot.slot), format));
        }
    });

    const loops = readNumber(state.loops);
    if (loops !== undefined) {
        json.loops = loops;
    }

    json.sequence = state.steps.map(function (step, stepIndex) {
        const stepType = getStepType(state, stepIndex);
        const stepSlotName = getStepSlotName(stepIndex);
        const stepIngredients = [{ item: transitionalItem }];
        if (stepType === "create:deploying" || stepType === "create:filling") {
            const appliedValue = state.slots[stepSlotName];
            stepIngredients.push(appliedValue ? ingredientJson(appliedValue, extraOf(state, stepSlotName), format) : null);
        }
        return { type: stepType, ingredients: stepIngredients, results: [itemStackJson(transitionalItem, format)] };
    });

    json[format.transitional] = itemStackJson(transitionalItem, format);
    return json;
}

// the other way around for create json, null if the editor can't show it exactly

function parseIngredientJson(json, formatName) {
    // a list of items and tags is a slot with alternatives
    if (Array.isArray(json)) {
        const ids = [];
        for (let index = 0; index < json.length; index++) {
            const entry = json[index];
            if (!isPlainObject(entry) || Object.keys(entry).length !== 1) {
                return null;
            }
            if (typeof entry.item === "string") ids.push(entry.item);
            else if (typeof entry.tag === "string") ids.push("#" + entry.tag);
            else return null;
        }
        return ids.length >= 2 ? { value: "~" + ids.join("|") } : null;
    }
    if (!isPlainObject(json)) {
        return null;
    }
    const keys = Object.keys(json);

    if (keys.length === 1 && typeof json.item === "string") {
        return { value: json.item };
    }
    if (keys.length === 1 && typeof json.tag === "string") {
        return { value: "#" + json.tag };
    }

    const fluidShape = createFormats[formatName].fluidIngredient("x", 1);
    const fluidKeys = Object.keys(fluidShape).sort().join(",");
    if (keys.slice().sort().join(",") === fluidKeys && typeof json.fluid === "string" && typeof json.amount === "number") {
        if (formatName === "modern" && json.type !== "neoforge:single") {
            return null;
        }
        if (slotKind(json.fluid) !== "fluid") {
            return null;
        }
        return { value: json.fluid, amount: json.amount };
    }
    return null;
}

function parseResultJson(json, formatName) {
    const format = createFormats[formatName];
    if (!isPlainObject(json)) {
        return null;
    }

    const extras = {};
    const isFluid = json.amount !== undefined;
    const idKey = isFluid ? format.fluidResultKey : format.itemKey;
    if (typeof json[idKey] !== "string") {
        return null;
    }
    const allowedKeys = isFluid ? [idKey, "amount"] : [idKey, "count", "chance"];
    if (Object.keys(json).some(function (key) { return allowedKeys.indexOf(key) < 0; })) {
        return null;
    }
    if (isFluid && slotKind(json[idKey]) !== "fluid") {
        return null;
    }

    ["count", "chance", "amount"].forEach(function (field) {
        if (json[field] !== undefined) {
            if (typeof json[field] !== "number") {
                extras.invalid = true;
            }
            extras[field] = String(json[field]);
        }
    });
    if (extras.invalid) {
        return null;
    }
    return { value: json[idKey], extras: extras };
}

function takeFreeSlot(slotInfos, usedSlots, slotValue) {
    for (let index = 0; index < slotInfos.length; index++) {
        const slotInfo = slotInfos[index];
        if (!usedSlots[slotInfo.slot] && slotAccepts(slotInfo.accepts, slotValue)) {
            usedSlots[slotInfo.slot] = true;
            return slotInfo.slot;
        }
    }
    return null;
}

function otherKeys(json, handledKeys) {
    const leftover = {};
    Object.keys(json).forEach(function (key) {
        if (handledKeys.indexOf(key) < 0) {
            leftover[key] = json[key];
        }
    });
    return leftover;
}

function parseMachineJson(json, formatName) {
    const spec = recipeTypes[json.type];
    const format = createFormats[formatName];
    if (!Array.isArray(json.ingredients) || !Array.isArray(json.results)) {
        return null;
    }

    const state = newState();
    state.recipeType = json.type;
    const handledKeys = ["type", "ingredients", "results"];

    const usedInputs = {};
    for (let index = 0; index < json.ingredients.length; index++) {
        const parsed = parseIngredientJson(json.ingredients[index], formatName);
        const slotName = parsed ? takeFreeSlot(spec.inputs, usedInputs, parsed.value) : null;
        if (!slotName) {
            return null;
        }
        state.slots[slotName] = parsed.value;
        if (parsed.amount !== undefined) {
            state.extras[slotName] = { amount: String(parsed.amount) };
        }
    }

    const usedResults = {};
    const resultSlots = allResultSlots(spec);
    for (let index = 0; index < json.results.length; index++) {
        const parsed = parseResultJson(json.results[index], formatName);
        const slotName = parsed ? takeFreeSlot(resultSlots, usedResults, parsed.value) : null;
        if (!slotName) {
            return null;
        }
        state.slots[slotName] = parsed.value;
        state.extras[slotName] = parsed.extras;
    }
    state.resultCount = json.results.length;

    if (spec.processingTime !== undefined) {
        handledKeys.push(format.processingTime);
        if (json[format.processingTime] !== undefined) {
            if (typeof json[format.processingTime] !== "number") return null;
            state.processingTime = String(json[format.processingTime]);
        }
    }
    if (spec.heat) {
        handledKeys.push(format.heat);
        if (json[format.heat] !== undefined) {
            if (json[format.heat] !== "heated" && json[format.heat] !== "superheated") return null;
            state.heat = json[format.heat];
        }
    }
    if (spec.keepHeldItem) {
        handledKeys.push(format.keepHeld);
        if (json[format.keepHeld] !== undefined) {
            if (typeof json[format.keepHeld] !== "boolean") return null;
            state.keepHeldItem = json[format.keepHeld];
            state.defined.keepHeldItem = true;
        }
    }

    state.leftover = otherKeys(json, handledKeys);
    return state;
}

function parseMechanicalJson(json, formatName) {
    const format = createFormats[formatName];
    if (!Array.isArray(json.pattern) || !isPlainObject(json.key) || !isPlainObject(json.result)) {
        return null;
    }

    const height = json.pattern.length;
    const width = height > 0 && typeof json.pattern[0] === "string" ? json.pattern[0].length : 0;
    const isRectangle = json.pattern.every(function (row) {
        return typeof row === "string" && row.length === width;
    });
    if (!isRectangle || height < 1 || height > 9 || width < 1 || width > 9) {
        return null;
    }

    const state = newState();
    state.recipeType = json.type;
    state.gridWidth = width;
    state.gridHeight = height;

    for (let row = 0; row < height; row++) {
        for (let col = 0; col < width; col++) {
            const letter = json.pattern[row].charAt(col);
            if (letter === " ") {
                continue;
            }
            const parsed = parseIngredientJson(json.key[letter], formatName);
            if (!parsed || parsed.amount !== undefined) {
                return null;
            }
            state.slots[mechanicalSlotName(row, col)] = parsed.value;
            state.letters[parsed.value] = letter;
        }
    }

    const result = json.result;
    const resultKeys = Object.keys(result);
    if (typeof result[format.itemKey] !== "string" || resultKeys.some(function (key) {
        return key !== format.itemKey && key !== "count";
    })) {
        return null;
    }
    state.slots.out = result[format.itemKey];
    if (result.count !== undefined) {
        if (typeof result.count !== "number") return null;
        state.outputCount = result.count;
        state.defined.outputCount = true;
    }

    if (json[format.acceptMirrored] !== undefined) {
        if (typeof json[format.acceptMirrored] !== "boolean") return null;
        state.acceptMirrored = json[format.acceptMirrored];
        state.defined.acceptMirrored = true;
    }

    state.leftover = otherKeys(json, ["type", "pattern", "key", "result", format.acceptMirrored]);
    return state;
}

function parseSequencedJson(json, formatName) {
    const spec = recipeTypes[json.type];
    const format = createFormats[formatName];
    if (!Array.isArray(json.results) || !Array.isArray(json.sequence)) {
        return null;
    }

    const state = newState();
    state.recipeType = json.type;

    const start = parseIngredientJson(json.ingredient, formatName);
    const transitional = json[format.transitional];
    if (!start || start.amount !== undefined || !isPlainObject(transitional) ||
        Object.keys(transitional).length !== 1 || typeof transitional[format.itemKey] !== "string") {
        return null;
    }
    state.slots.ingredient = start.value;
    state.slots.transitional = transitional[format.itemKey];

    const usedResults = {};
    const resultSlots = allResultSlots(spec);
    for (let index = 0; index < json.results.length; index++) {
        const parsed = parseResultJson(json.results[index], formatName);
        const slotName = parsed ? takeFreeSlot(resultSlots, usedResults, parsed.value) : null;
        if (!slotName || slotKind(parsed.value) === "fluid") {
            return null;
        }
        state.slots[slotName] = parsed.value;
        state.extras[slotName] = parsed.extras;
    }
    state.resultCount = json.results.length;

    if (json.loops !== undefined) {
        if (typeof json.loops !== "number") return null;
        state.loops = String(json.loops);
    }

    const stepTypes = ["create:deploying", "create:filling", "create:pressing", "create:cutting"];
    for (let stepIndex = 0; stepIndex < json.sequence.length; stepIndex++) {
        const step = json.sequence[stepIndex];
        if (!isPlainObject(step) || stepTypes.indexOf(step.type) < 0 || !Array.isArray(step.ingredients)) {
            return null;
        }
        if (!deepEqual(step.ingredients[0], { item: state.slots.transitional })) {
            return null;
        }

        const stepSlotName = getStepSlotName(stepIndex);
        if (step.type === "create:pressing" || step.type === "create:cutting") {
            state.steps.push({ kind: step.type === "create:pressing" ? "pressing" : "cutting" });
        } else {
            const applied = parseIngredientJson(step.ingredients[1], formatName);
            const isFluid = applied && applied.amount !== undefined;
            if (!applied || (step.type === "create:filling") !== Boolean(isFluid)) {
                return null;
            }
            state.steps.push({ kind: "apply" });
            state.slots[stepSlotName] = applied.value;
            if (isFluid) {
                state.extras[stepSlotName] = { amount: String(applied.amount) };
            }
        }
    }

    state.leftover = otherKeys(json, ["type", "ingredient", "results", "loops", "sequence", format.transitional]);
    return state;
}

// create expands the first step of a sequenced assembly to "transitional item or starting ingredient"
// when it loads the recipe, so dumps show that, it is written back the short way
function relaxSequencedJson(json, formatName) {
    const format = createFormats[formatName];
    const transitional = json[format.transitional];
    if (!Array.isArray(json.sequence) || json.sequence.length === 0 || !isPlainObject(transitional)) {
        return json;
    }

    const firstStep = json.sequence[0];
    const expanded = isPlainObject(firstStep) && Array.isArray(firstStep.ingredients) ? firstStep.ingredients[0] : null;
    const transitionalIngredient = { item: transitional[format.itemKey] };
    if (Array.isArray(expanded) && expanded.length === 2 && deepEqual(expanded[0], transitionalIngredient) &&
        deepEqual(expanded[1], json.ingredient)) {
        const relaxed = JSON.parse(JSON.stringify(json));
        relaxed.sequence[0].ingredients[0] = transitionalIngredient;
        return relaxed;
    }
    return json;
}

// tries both create formats, the state is only used if it builds back to exactly the same json
function parseCreateJson(originalJson) {
    const spec = isPlainObject(originalJson) ? recipeTypes[originalJson.type] : null;
    if (!spec || !spec.create) {
        return null;
    }

    const parsers = { machine: parseMachineJson, mechanical: parseMechanicalJson, sequenced: parseSequencedJson };
    const parse = parsers[spec.layout];

    const formatNames = ["modern", "legacy"];
    for (let index = 0; index < formatNames.length; index++) {
        const json = spec.layout === "sequenced" ? relaxSequencedJson(originalJson, formatNames[index]) : originalJson;
        let state = null;
        try {
            state = parse(json, formatNames[index]);
        } catch (error) {
            state = null;
        }
        if (state) {
            state.createFormat = formatNames[index];
            if (deepEqual(buildCreateJson(state), json)) {
                return state;
            }
        }
    }
    return null;
}

// checking

function slotLabelOf(slotInfo) {
    return slotInfo.label || slotInfo.slot;
}

// message for the first thing that is missing in a create recipe
function findMissingCreatePart(state) {
    const spec = recipeTypes[state.recipeType];

    const checkSlots = function (slotInfos, needsOne, noun) {
        let filled = 0;
        for (let index = 0; index < slotInfos.length; index++) {
            const slotInfo = slotInfos[index];
            const slotValue = state.slots[slotInfo.slot];
            if (slotValue && !slotTakesValue(state, slotInfo.slot, slotValue)) {
                return "the " + slotLabelOf(slotInfo) + " slot can't hold " + slotValue;
            }
            if (!slotValue && slotInfo.required) {
                return "fill the " + slotLabelOf(slotInfo) + " slot";
            }
            if (slotValue) filled++;
        }
        if (needsOne && filled === 0) {
            return "add at least one " + noun;
        }
        return null;
    };

    if (spec.layout === "mechanical") {
        if (!state.slots.out) return "add an output item first";
        if (!slotTakesValue(state, "out", state.slots.out)) return "the output can't be a tag";
        return checkSlots(getInputSlots(state), true, "ingredient");
    }

    const inputMessage = checkSlots(getInputSlots(state), spec.minInputs > 0, "ingredient");
    if (inputMessage) return inputMessage;
    const resultMessage = checkSlots(getResultSlots(state), true, "result");
    if (resultMessage) return resultMessage;

    if (spec.layout === "sequenced") {
        if (state.steps.length === 0) return "add at least one step";
        for (let stepIndex = 0; stepIndex < state.steps.length; stepIndex++) {
            if (state.steps[stepIndex].kind === "apply" && !state.slots[getStepSlotName(stepIndex)]) {
                return "step " + (stepIndex + 1) + " needs an item or fluid";
            }
        }
    }
    return null;
}

function findMissingPart(state, raw) {
    if (raw.type === "custom") {
        if (recipeTypes[state.recipeType].create) {
            const createMessage = findMissingCreatePart(state);
            if (createMessage) {
                return createMessage;
            }
        }
        if (!raw.json || typeof raw.json !== "object" || Array.isArray(raw.json)) {
            return "the custom json isn't a valid json object";
        }
        if (typeof raw.json.type !== "string") {
            return 'the custom json needs a "type"';
        }
        return null;
    }
    if (!raw.output.item) {
        return "add an output item first";
    }
    if (raw.type === "shaped" && raw.pattern.length === 0) {
        return "add at least one ingredient";
    }
    if (raw.type === "shapeless" && raw.ingredients.length === 0) {
        return "add at least one ingredient";
    }
    if (raw.type === "smithing" && (!raw.base || !raw.addition)) {
        return "smithing needs a base and an addition";
    }
    if (raw.input === null) {
        return "add an input item first";
    }
    return null;
}

// returns { recipe } if it can be saved, otherwise { error }
// normalizeRecipe is the converter's own check
function buildRecipe(state) {
    const raw = buildRawRecipe(state);
    const missingPart = findMissingPart(state, raw);
    if (missingPart) {
        return { error: missingPart };
    }

    try {
        return { recipe: normalizeRecipe(raw, "recipe") };
    } catch (error) {
        return { error: error.message };
    }
}

// editing

function recipeToState(recipe) {
    let state = newState();
    state.recipeType = recipe.type;
    state.recipeId = recipe.id || null;

    if (recipe.type === "custom") {
        const createState = parseCreateJson(recipe.json);
        if (createState) {
            createState.recipeId = state.recipeId;
            return createState;
        }
        state.customText = JSON.stringify(recipe.json, null, 2);
        return state;
    }

    state.slots.out = recipe.output.item;
    state.outputCount = recipe.output.count || 1;

    if (recipe.type === "shaped") {
        recipe.pattern.forEach(function (line, row) {
            for (let col = 0; col < line.length; col++) {
                const letter = line.charAt(col);
                if (letter !== " " && recipe.key[letter]) {
                    state.slots[String(row * 3 + col)] = stackToSlotValue(recipe.key[letter]);
                }
            }
        });
    } else if (recipe.type === "shapeless") {
        let slotIndex = 0;
        recipe.ingredients.forEach(function (stack) {
            const copies = stack.count || 1;
            for (let copy = 0; copy < copies && slotIndex < 9; copy++) {
                state.slots[String(slotIndex)] = stackToSlotValue(stack);
                slotIndex++;
            }
        });
    } else if (recipe.type === "smithing") {
        state.slots.template = stackToSlotValue(recipe.template);
        state.slots.base = stackToSlotValue(recipe.base);
        state.slots.addition = stackToSlotValue(recipe.addition);
    } else {
        state.slots.input = stackToSlotValue(recipe.input);
        if (recipe.xp !== undefined) state.xp = String(recipe.xp);
        if (recipe.cookingTime !== undefined) state.cookingTime = String(recipe.cookingTime);
    }

    return state;
}

// describing any recipe as inputs and outputs, used for cards, matching and the modify window
// an input is { ids: [alternatives], amount }, an output is { id, count, chance, amount }

function ingredientGroup(value) {
    if (typeof value === "string") {
        return { ids: [value] };
    }
    if (Array.isArray(value)) {
        const ids = [];
        let amount;
        value.forEach(function (entry) {
            const entryGroup = ingredientGroup(entry);
            if (entryGroup) {
                entryGroup.ids.forEach(function (id) { ids.push(id); });
                if (amount === undefined) amount = entryGroup.amount;
            }
        });
        return { ids: ids, amount: amount };
    }
    if (value && typeof value === "object") {
        const ids = [];
        ["item", "tag", "fluid", "fluids", "id"].forEach(function (key) {
            if (typeof value[key] === "string") {
                ids.push(key === "tag" ? "#" + value[key] : value[key]);
            }
        });
        if (Array.isArray(value.children)) {
            value.children.forEach(function (child) {
                const childGroup = ingredientGroup(child);
                if (childGroup) childGroup.ids.forEach(function (id) { ids.push(id); });
            });
        }
        return { ids: ids, amount: value.amount };
    }
    return null;
}

function outputInfo(value) {
    if (typeof value === "string") {
        return { id: value };
    }
    if (value && typeof value === "object") {
        const id = value.id || value.item || value.fluid;
        if (typeof id === "string") {
            return { id: id, count: value.count, chance: value.chance, amount: value.amount };
        }
    }
    return null;
}

function describeCustomRecipe(json) {
    const description = { inputs: [], outputs: [], grid: null };

    function addInput(value) {
        const group = ingredientGroup(value);
        if (group && group.ids.length > 0) {
            description.inputs.push(group);
        }
    }
    function addOutput(value) {
        if (Array.isArray(value)) {
            value.forEach(addOutput);
            return;
        }
        const output = outputInfo(value);
        if (output) description.outputs.push(output);
    }

    Object.keys(json).forEach(function (key) {
        const value = json[key];
        if ((key === "ingredients" || key === "inputs") && Array.isArray(value)) {
            value.forEach(addInput);
        } else if (key === "key" && isPlainObject(value)) {
            Object.keys(value).forEach(function (letter) { addInput(value[letter]); });
        } else if (["ingredient", "input", "base", "addition", "template", "tool", "catalyst"].indexOf(key) >= 0) {
            addInput(value);
        } else if (["results", "result", "output", "outputs"].indexOf(key) >= 0) {
            addOutput(value);
        }
    });

    // patterned recipes keep their shape, so they can be drawn as a grid
    if (Array.isArray(json.pattern) && isPlainObject(json.key)) {
        description.grid = json.pattern.map(function (row) {
            return String(row).split("").map(function (letter) {
                return letter === " " ? null : ingredientGroup(json.key[letter]);
            });
        });
    }

    // nothing recognised, so look for any item, tag or fluid in the json
    if (description.inputs.length === 0 && description.outputs.length === 0) {
        walkForItems(json, false, description);
    }
    return description;
}

function walkForItems(value, isOutput, description) {
    if (Array.isArray(value)) {
        value.forEach(function (entry) { walkForItems(entry, isOutput, description); });
        return;
    }
    if (value === null || typeof value !== "object") {
        return;
    }

    const group = ingredientGroup(value);
    if (group && group.ids.length > 0) {
        if (isOutput) {
            description.outputs.push(outputInfo(value) || { id: group.ids[0] });
        } else {
            description.inputs.push(group);
        }
    }
    Object.keys(value).forEach(function (key) {
        const keyIsOutput = /^(result|results|output|outputs)$/.test(key);
        if (typeof value[key] === "string" && keyIsOutput) {
            description.outputs.push({ id: value[key] });
        } else {
            walkForItems(value[key], isOutput || keyIsOutput, description);
        }
    });
}

function describeRecipe(recipe) {
    if (recipe.type === "custom") {
        return describeCustomRecipe(recipe.json);
    }

    const recipeState = recipeToState(recipe);
    const inputs = [];
    Object.keys(recipeState.slots).forEach(function (slotName) {
        if (slotName !== "out" && recipeState.slots[slotName]) {
            inputs.push({ ids: slotIds(recipeState.slots[slotName]) });
        }
    });
    return {
        inputs: inputs,
        outputs: [{ id: recipeState.slots.out, count: recipeState.outputCount }],
        grid: null
    };
}
