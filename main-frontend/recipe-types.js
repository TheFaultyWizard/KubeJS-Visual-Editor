// layout: which input slots the recipe type uses
// hideFluids: true hides fluids in the item browser for that type
// machine types list their own input slots, accepts is "item", "fluid" or "any"
// results: base is how many result slots the type starts with, max is how far
// "add secondary result" goes, accepts is what those extra slots hold

function growableResults(base, accepts) {
    return { base: base, max: 16, accepts: accepts };
}

function slotList(prefix, count, accepts) {
    const list = [];
    for (let index = 0; index < count; index++) {
        list.push({ slot: prefix + index, accepts: accepts });
    }
    return list;
}

const recipeTypes = {
    shaped: { layout: "grid", hideFluids: true },
    shapeless: { layout: "grid", hideFluids: true },
    smithing: { layout: "smithing", hideFluids: true },
    smelting: { layout: "single", hideFluids: true, cooking: true },
    blasting: { layout: "single", hideFluids: true, cooking: true },
    smoking: { layout: "single", hideFluids: true, cooking: true },
    campfire_cooking: { layout: "single", hideFluids: true, cooking: true },
    stonecutting: { layout: "single", hideFluids: true },

    "create:mechanical_crafting": { layout: "mechanical", hideFluids: true, create: true },
    "create:crushing": {
        layout: "machine", hideFluids: true, create: true, processingTime: 350,
        inputs: [{ slot: "input", accepts: "item", required: true }],
        results: growableResults(1, "item")
    },
    "create:milling": {
        layout: "machine", hideFluids: true, create: true, processingTime: 100,
        inputs: [{ slot: "input", accepts: "item", required: true }],
        results: growableResults(1, "item")
    },
    "create:cutting": {
        layout: "machine", hideFluids: true, create: true, processingTime: 50,
        inputs: [{ slot: "input", accepts: "item", required: true }],
        results: growableResults(1, "item")
    },
    "create:splashing": {
        layout: "machine", hideFluids: true, create: true,
        inputs: [{ slot: "input", accepts: "item", required: true }],
        results: growableResults(1, "item")
    },
    "create:haunting": {
        layout: "machine", hideFluids: true, create: true,
        inputs: [{ slot: "input", accepts: "item", required: true }],
        results: growableResults(1, "item")
    },
    "create:pressing": {
        layout: "machine", hideFluids: true, create: true,
        inputs: [{ slot: "input", accepts: "item", required: true }],
        results: growableResults(1, "item")
    },
    "create:compacting": {
        layout: "machine", hideFluids: false, create: true, heat: true, minInputs: 1, columns: 3,
        inputs: slotList("i", 9, "any"),
        results: growableResults(1, "any")
    },
    "create:mixing": {
        layout: "machine", hideFluids: false, create: true, heat: true, minInputs: 1, columns: 3,
        inputs: slotList("i", 9, "any"),
        results: growableResults(1, "any")
    },
    "create:filling": {
        layout: "machine", hideFluids: false, create: true,
        inputs: [
            { slot: "item", accepts: "item", required: true },
            { slot: "fluid", accepts: "fluid", required: true }
        ],
        results: growableResults(1, "any")
    },
    "create:emptying": {
        layout: "machine", hideFluids: false, create: true,
        inputs: [{ slot: "item", accepts: "item", required: true }],
        results: growableResults(2, "any")
    },
    "create:deploying": {
        layout: "machine", hideFluids: true, create: true, keepHeldItem: true,
        inputs: [
            { slot: "target", accepts: "item", required: true },
            { slot: "held", accepts: "item", required: true }
        ],
        results: growableResults(1, "item")
    },
    "create:item_application": {
        layout: "machine", hideFluids: true, create: true,
        inputs: [
            { slot: "target", accepts: "item", required: true },
            { slot: "applied", accepts: "item", required: true }
        ],
        results: growableResults(1, "item")
    },
    "create:sandpaper_polishing": {
        layout: "machine", hideFluids: true, create: true,
        inputs: [{ slot: "input", accepts: "item", required: true }],
        results: growableResults(1, "item")
    },
    "create:sequenced_assembly": {
        layout: "sequenced", hideFluids: false, create: true, columns: 3,
        inputs: [
            { slot: "ingredient", accepts: "item", required: true },
            { slot: "transitional", accepts: "item", required: true }
        ],
        results: growableResults(1, "item")
    },

    custom: { layout: "custom", hideFluids: false }
};

// the dropdown on the creation page, vanilla first then create
const typeMenu = [
    {
        group: "Vanilla",
        options: [
            ["crafting", "Crafting"], ["smithing", "Smithing"], ["smelting", "Smelting"],
            ["blasting", "Blasting"], ["smoking", "Smoking"], ["campfire_cooking", "Campfire cooking"],
            ["stonecutting", "Stonecutting"]
        ]
    },
    {
        group: "Create",
        options: [
            ["create:mechanical_crafting", "Mechanical crafting"], ["create:crushing", "Crushing"],
            ["create:milling", "Milling"], ["create:cutting", "Cutting"], ["create:splashing", "Splashing"],
            ["create:haunting", "Haunting"], ["create:pressing", "Pressing"], ["create:compacting", "Compacting"],
            ["create:mixing", "Mixing"], ["create:filling", "Filling"], ["create:emptying", "Emptying"],
            ["create:deploying", "Deploying"], ["create:item_application", "Item application"],
            ["create:sandpaper_polishing", "Sandpaper polishing"],
            ["create:sequenced_assembly", "Sequenced assembly"]
        ]
    },
    { group: "Other", options: [["custom", "Custom json"]] }
];

const layoutSlots = {
    grid: ["0", "1", "2", "3", "4", "5", "6", "7", "8"],
    smithing: ["template", "base", "addition"],
    single: ["input"],
    custom: []
};

function mechanicalSlotName(row, col) {
    return "m" + row + "_" + col;
}

// the input slots of the current recipe type, as { slot, accepts, label, required }
function getInputSlots(state) {
    const spec = recipeTypes[state.recipeType];

    if (spec.layout === "grid") {
        return layoutSlots.grid.map(function (slotName) {
            return { slot: slotName, accepts: "item" };
        });
    }
    if (spec.layout === "smithing") {
        return [
            { slot: "template", accepts: "item", label: "template" },
            { slot: "base", accepts: "item", label: "base", required: true },
            { slot: "addition", accepts: "item", label: "addition", required: true }
        ];
    }
    if (spec.layout === "single") {
        return [{ slot: "input", accepts: "item", required: true }];
    }
    if (spec.layout === "mechanical") {
        const slots = [];
        for (let row = 0; row < state.gridHeight; row++) {
            for (let col = 0; col < state.gridWidth; col++) {
                slots.push({ slot: mechanicalSlotName(row, col), accepts: "item" });
            }
        }
        return slots;
    }
    if (spec.layout === "machine" || spec.layout === "sequenced") {
        // only small groups of slots get a label under them
        const showLabels = spec.inputs.length > 1 && spec.inputs.length <= 3;
        return spec.inputs.map(function (inputSlot) {
            return { ...inputSlot, label: inputSlot.label || (showLabels ? inputSlot.slot : "") };
        });
    }
    return [];
}

// result slots, only machine and sequenced types have more than the single output cell
// the ones past the base count are secondary, so they can be deleted again
function getResultSlots(state) {
    const spec = recipeTypes[state.recipeType];
    if (spec.layout !== "machine" && spec.layout !== "sequenced") {
        return [];
    }

    const wanted = Math.max(spec.results.base, state.resultCount || 0);
    const count = Math.min(spec.results.max, wanted);
    const slots = [];
    for (let index = 0; index < count; index++) {
        slots.push({
            slot: "r" + index,
            accepts: spec.results.accepts,
            secondary: index >= spec.results.base
        });
    }
    return slots;
}

// every result slot the type could ever have, used when reading a recipe
function allResultSlots(spec) {
    const slots = [];
    for (let index = 0; index < spec.results.max; index++) {
        slots.push({ slot: "r" + index, accepts: spec.results.accepts });
    }
    return slots;
}

function canAddResult(state) {
    const spec = recipeTypes[state.recipeType];
    if (spec.layout !== "machine" && spec.layout !== "sequenced") {
        return false;
    }
    return getResultSlots(state).length < spec.results.max;
}

function getStepSlotName(stepIndex) {
    return "step" + stepIndex;
}

function getStepSlots(state) {
    return state.steps.map(function (step, stepIndex) {
        return { slot: getStepSlotName(stepIndex), accepts: "any" };
    });
}

// what a slot accepts, "item" for the plain output cell
function getSlotAccepts(state, slotName) {
    const allSlots = getInputSlots(state).concat(getResultSlots(state), getStepSlots(state));
    for (let index = 0; index < allSlots.length; index++) {
        if (allSlots[index].slot === slotName) {
            return allSlots[index].accepts;
        }
    }
    return "item";
}

// true for the slots a recipe produces, those only take one real item or fluid
function isOutputSide(state, slotName) {
    return slotName === "out" || isResultSlot(state, slotName);
}

function slotTakesValue(state, slotName, slotValue) {
    const kind = slotKind(slotValue);
    if (isOutputSide(state, slotName) && (kind === "tag" || kind === "alt")) {
        return false;
    }
    return slotAccepts(getSlotAccepts(state, slotName), slotValue);
}

function isResultSlot(state, slotName) {
    return getResultSlots(state).some(function (resultSlot) {
        return resultSlot.slot === slotName;
    });
}

let fluidsForced = false;

function shouldHideFluids(recipeType) {
    if (fluidsForced) {
        return false;
    }
    const settings = recipeTypes[recipeType];
    return Boolean(settings && settings.hideFluids);
}

// debug command for the console, forceShowFluids(false) turns it off
function forceShowFluids(turnOn) {
    if (turnOn === undefined) {
        turnOn = true;
    }
    fluidsForced = Boolean(turnOn);

    if (typeof refreshPalette === "function") {
        refreshPalette();
    }
    console.log("fluids forced: " + fluidsForced);
}
window.forceShowFluids = forceShowFluids;
