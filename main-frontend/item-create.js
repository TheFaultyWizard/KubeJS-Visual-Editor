// item creation page, builds a custom item and saves it to my items
// the fluid side is in fluid-create.js, this file has the switcher between them
// needs dexie, jszip, converter.js and shared.js
// item-create.html?edit=ruby opens kubejs:ruby for editing
// item-create.html?kind=fluid&edit=oil opens the fluid kubejs:oil

const nameInput = document.getElementById("item-name");
const displayNameInput = document.getElementById("item-display-name");
const typeInput = document.getElementById("item-type");
const tierInput = document.getElementById("item-tier");
const stackSizeInput = document.getElementById("item-stack-size");
const maxDamageInput = document.getElementById("item-max-damage");
const rarityInput = document.getElementById("item-rarity");
const burnTimeInput = document.getElementById("item-burn-time");
const glowInput = document.getElementById("item-glow");
const fireResistantInput = document.getElementById("item-fire-resistant");
const tooltipInput = document.getElementById("item-tooltip");
const tagsInput = document.getElementById("item-tags");
const spriteBox = document.getElementById("sprite-box");
const spritePreview = document.getElementById("sprite-preview");
const spriteHint = document.getElementById("sprite-hint");
const scriptPreview = document.getElementById("script-preview");
const saveStatus = document.getElementById("save-status");

const spriteSize = 32;
const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];

let sprite = null;
let spriteUrl = null;
let editingName = null;
let currentKind = "item";
// stop filling the id from the display name once its typed by hand
let nameTouched = false;

function setStatus(text) {
    saveStatus.textContent = text;
}

// "Ruby Block" -> "ruby_block"
function nameFromDisplayName(text) {
    return text.trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
}

function readWholeNumber(input) {
    const number = Number(input.value);
    if (input.value.trim() === "" || !Number.isInteger(number)) {
        return null;
    }
    return number;
}

function splitList(text, separator) {
    return text.split(separator).map(function (part) {
        return part.trim();
    }).filter(function (part) {
        return part !== "";
    });
}

function readForm() {
    const type = typeInput.value;
    const item = {
        name: nameInput.value.trim(),
        displayName: displayNameInput.value.trim(),
        type: type,
        tier: isGearType(type) ? tierInput.value : null,
        maxStackSize: readWholeNumber(stackSizeInput),
        maxDamage: readWholeNumber(maxDamageInput),
        rarity: rarityInput.value,
        glow: glowInput.checked,
        fireResistant: fireResistantInput.checked,
        burnTime: readWholeNumber(burnTimeInput),
        tooltip: splitList(tooltipInput.value, "\n"),
        // a leading # is fine, kubejs just wants the id
        tags: splitList(tagsInput.value, ",").map(function (tag) {
            return tag.replace(/^#/, "");
        }),
        sprite: sprite
    };
    if (isGearType(type)) {
        item.maxStackSize = null;
        item.maxDamage = null;
    }
    return item;
}

function fillForm(item) {
    nameInput.value = item.name;
    displayNameInput.value = item.displayName || "";
    typeInput.value = item.type || "basic";
    drawTypeFields();
    if (item.tier) {
        tierInput.value = item.tier;
    }
    stackSizeInput.value = item.maxStackSize || "";
    maxDamageInput.value = item.maxDamage || "";
    rarityInput.value = item.rarity || "common";
    burnTimeInput.value = item.burnTime || "";
    glowInput.checked = Boolean(item.glow);
    fireResistantInput.checked = Boolean(item.fireResistant);
    tooltipInput.value = (item.tooltip || []).join("\n");
    tagsInput.value = (item.tags || []).join(", ");
    setSprite(item.sprite || null);
    nameTouched = true;
}

// gives back what is wrong with the item, or null if its fine
function findProblem(item) {
    if (item.name === "") {
        return "Give the item an id.";
    }
    if (!/^[a-z0-9_]+$/.test(item.name)) {
        return "The id can only have lowercase letters, numbers and _.";
    }
    if (item.maxStackSize !== null && (item.maxStackSize < 1 || item.maxStackSize > 64)) {
        return "Max stack size has to be 1-64.";
    }
    if (item.maxDamage !== null && item.maxDamage < 1) {
        return "Durability has to be at least 1.";
    }
    if (item.burnTime !== null && item.burnTime < 0) {
        return "Burn time can't be negative.";
    }
    const badTag = item.tags.find(function (tag) {
        return !/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(tag);
    });
    if (badTag) {
        return "\"" + badTag + "\" isn't a tag id, it should look like forge:gems.";
    }
    if (!item.sprite) {
        return "Upload a 32x32 png sprite for the item.";
    }
    return null;
}

// tier list depends on tool or armor, and gear has no stack size or durability
function drawTypeFields() {
    const type = typeInput.value;
    const isTool = toolItemTypes.includes(type);
    const isArmor = armorItemTypes.includes(type);
    const tiers = isTool ? toolTiers : armorTiers;

    if ((isTool || isArmor) && tierInput.dataset.kind !== (isTool ? "tool" : "armor")) {
        tierInput.innerHTML = "";
        tiers.forEach(function (tier) {
            const option = document.createElement("option");
            option.value = tier;
            option.textContent = tier;
            tierInput.appendChild(option);
        });
        tierInput.value = "iron";
        tierInput.dataset.kind = isTool ? "tool" : "armor";
    }

    document.getElementById("field-tier").hidden = !(isTool || isArmor);
    document.getElementById("field-stack-size").hidden = isTool || isArmor;
    document.getElementById("field-max-damage").hidden = isTool || isArmor;
}

function drawPreview() {
    const item = readForm();
    if (item.name === "") {
        item.name = "your_item";
    }
    let text = buildItemScript([item]);
    if (item.sprite) {
        text += "\n// sprite: " + itemTexturePath(item.name);
    }
    scriptPreview.textContent = text;
}

// sprite stuff

function setSprite(blob) {
    if (spriteUrl) {
        URL.revokeObjectURL(spriteUrl);
        spriteUrl = null;
    }
    sprite = blob;
    if (blob) {
        spriteUrl = URL.createObjectURL(blob);
        spritePreview.src = spriteUrl;
    }
    spritePreview.hidden = !blob;
    spriteHint.hidden = Boolean(blob);
    drawPreview();
}

function readImageSize(blob) {
    return new Promise(function (resolve, reject) {
        const url = URL.createObjectURL(blob);
        const image = new Image();
        image.onload = function () {
            URL.revokeObjectURL(url);
            resolve({ width: image.naturalWidth, height: image.naturalHeight });
        };
        image.onerror = function () {
            URL.revokeObjectURL(url);
            reject(new Error("That png couldn't be read."));
        };
        image.src = url;
    });
}

// checks its really a 32x32 png, then uses it
async function useSpriteFile(file) {
    try {
        const start = new Uint8Array(await file.slice(0, 8).arrayBuffer());
        const isPng = pngSignature.every(function (byte, index) {
            return start[index] === byte;
        });
        if (!isPng) {
            setStatus("The sprite has to be a .png file.");
            return;
        }

        const size = await readImageSize(file);
        if (size.width !== spriteSize || size.height !== spriteSize) {
            setStatus("The sprite has to be 32x32, that one is " + size.width + "x" + size.height + ".");
            return;
        }

        setSprite(new Blob([file], { type: "image/png" }));
        setStatus("");
    } catch (error) {
        console.error(error);
        setStatus(error.message);
    }
}

function pickSprite() {
    pickFile("image/png,.png", useSpriteFile);
}

spriteBox.addEventListener("click", pickSprite);
document.getElementById("pick-sprite").addEventListener("click", pickSprite);

spriteBox.addEventListener("dragover", function (event) {
    event.preventDefault();
    spriteBox.classList.add("drop-hover");
});
spriteBox.addEventListener("dragleave", function () {
    spriteBox.classList.remove("drop-hover");
});
spriteBox.addEventListener("drop", function (event) {
    event.preventDefault();
    spriteBox.classList.remove("drop-hover");
    if (event.dataTransfer.files.length > 0) {
        useSpriteFile(event.dataTransfer.files[0]);
    }
});

// saving

async function saveItem() {
    const item = readForm();
    const problem = findProblem(item);
    if (problem) {
        setStatus(problem);
        return;
    }

    try {
        if (await db.fluids.get(item.name)) {
            setStatus("A fluid already uses kubejs:" + item.name + ", pick another id.");
            return;
        }
        if (item.name !== editingName && await db.items.get(item.name)) {
            if (!confirm("kubejs:" + item.name + " already exists. Replace it?")) {
                return;
            }
        }

        await db.transaction("rw", db.items, async function () {
            // renamed, so drop the old one
            if (editingName && editingName !== item.name) {
                await db.items.delete(editingName);
            }
            await db.items.put(item);
        });

        editingName = item.name;
        updateUrl();
        drawTitle();
        setStatus("Saved kubejs:" + item.name + " to My Items.");
    } catch (error) {
        console.error(error);
        setStatus("Couldn't save the item: " + error.message);
    }
}

function newItem() {
    editingName = null;
    updateUrl();
    fillForm({ name: "" });
    nameTouched = false;
    drawTitle();
    setStatus("");
}

// the item or fluid being edited, depending on the switcher
function currentEditingName() {
    return currentKind === "fluid" ? fluidEditingName : editingName;
}

function drawTitle() {
    const name = currentEditingName();
    let title = currentKind === "fluid" ? "Fluid Creation" : "Item Creation";
    if (name) {
        title = "Editing kubejs:" + name;
    }
    document.getElementById("item-title").textContent = title;
}

// keeps ?kind and ?edit in step so a reload opens the same thing
function updateUrl() {
    const params = new URLSearchParams();
    if (currentKind === "fluid") {
        params.set("kind", "fluid");
    }
    if (currentEditingName()) {
        params.set("edit", currentEditingName());
    }
    const query = params.toString();
    history.replaceState(null, "", query ? "?" + query : location.pathname);
}

function showKind(kind) {
    currentKind = kind === "fluid" ? "fluid" : "item";
    document.getElementById("item-panel").hidden = currentKind !== "item";
    document.getElementById("fluid-panel").hidden = currentKind !== "fluid";
    document.querySelectorAll("#kind-switch button").forEach(function (button) {
        button.classList.toggle("active", button.dataset.kind === currentKind);
    });
    updateUrl();
    drawTitle();
}

document.querySelectorAll("#kind-switch button").forEach(function (button) {
    button.addEventListener("click", function () {
        showKind(button.dataset.kind);
    });
});

document.getElementById("save-item").addEventListener("click", saveItem);
document.getElementById("new-item").addEventListener("click", newItem);

displayNameInput.addEventListener("input", function () {
    if (!nameTouched) {
        nameInput.value = nameFromDisplayName(displayNameInput.value);
    }
});
nameInput.addEventListener("input", function () {
    nameTouched = nameInput.value !== "";
});
typeInput.addEventListener("change", drawTypeFields);
document.getElementById("item-panel").addEventListener("input", drawPreview);
document.getElementById("item-panel").addEventListener("change", drawPreview);

// startup

async function startPage() {
    // an old cached shared.js has none of the item stuff
    if (typeof isGearType !== "function" || !db.fluids) {
        setStatus("The page loaded old cached files, press Ctrl+F5 to reload them.");
        return;
    }
    drawTypeFields();

    const params = new URLSearchParams(location.search);
    const editName = params.get("edit");
    if (editName && params.get("kind") !== "fluid") {
        try {
            const item = await db.items.get(editName);
            if (item) {
                editingName = item.name;
                fillForm(item);
            } else {
                setStatus("kubejs:" + editName + " isn't in My Items anymore.");
            }
        } catch (error) {
            console.error(error);
            setStatus("Couldn't load the item: " + error.message);
        }
    }

    showKind(params.get("kind"));
    drawPreview();
}

window.addEventListener("DOMContentLoaded", startPage);
