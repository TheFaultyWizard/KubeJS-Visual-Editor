// stuff every page uses: the database and the left sidebar buttons
// needs dexie, jszip and converter.js loaded first

// same database as kubejs-simple/backend.js
// row 1 = { kubejs, simple } simple is the whole recipe json as text
// row 2 = { draft } the recipe currently being built
// items = the custom items from item creation, keyed by name
// fluids = the custom fluids from item creation, keyed by name
const db = new Dexie("StorageDatabase");
db.version(1).stores({ values: "id, kubejs, simple" });
// the sprite blob is stored on each item but not indexed
db.version(2).stores({ values: "id, kubejs, simple", items: "name" });
db.version(3).stores({ values: "id, kubejs, simple", items: "name", fluids: "name" });

function makeEmptyDoc() {
    return { format: "simple-recipes", version: 1, recipes: [] };
}

// gives back the simple doc as an object
// gives back null if the saved text is broken so we dont overwrite it
async function getSimpleDoc() {
    const row = await db.values.get(1);
    if (!row || !row.simple || row.simple.trim() === "") {
        return makeEmptyDoc();
    }

    try {
        const data = JSON.parse(row.simple);
        if (Array.isArray(data)) {
            return { format: "simple-recipes", version: 1, recipes: data };
        }
        if (data && Array.isArray(data.recipes)) {
            return data;
        }
        return null;
    } catch (error) {
        return null;
    }
}

async function saveSimpleDoc(doc) {
    const oldRow = (await db.values.get(1)) || {};
    let text;
    if (typeof formatSimple === "function") {
        text = formatSimple(doc);
    } else {
        text = JSON.stringify(doc, null, 2);
    }
    await db.values.put({ ...oldRow, id: 1, simple: text });
}

async function getSimpleText() {
    const row = await db.values.get(1);
    if (row && row.simple) {
        return row.simple;
    }
    return "";
}

async function setSimpleText(text) {
    const oldRow = (await db.values.get(1)) || {};
    await db.values.put({ ...oldRow, id: 1, simple: text });
}

async function getDraft() {
    const row = await db.values.get(2);
    if (row) {
        return row.draft;
    }
    return null;
}

async function saveDraft(draft) {
    await db.values.put({ id: 2, draft: draft });
}

// custom items
// an item looks like { name, displayName, type, tier, maxStackSize, maxDamage,
// rarity, glow, fireResistant, burnTime, tooltip: [], tags: [], sprite: Blob }

// item types and tiers from https://kubejs.com/wiki/tutorials/item-registry
const toolItemTypes = ["sword", "pickaxe", "axe", "shovel", "hoe"];
const armorItemTypes = ["helmet", "chestplate", "leggings", "boots"];
const toolTiers = ["wood", "stone", "iron", "gold", "diamond", "netherite"];
const armorTiers = ["leather", "chainmail", "iron", "gold", "diamond", "turtle", "netherite"];

async function getCustomItems() {
    return db.items.toArray();
}

function customItemId(name) {
    return "kubejs:" + name;
}

// kubejs looks for the sprite here by default
function itemTexturePath(name) {
    return "kubejs/assets/kubejs/textures/item/" + name + ".png";
}

function quoteJs(text) {
    return "'" + String(text).replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\n/g, "\\n") + "'";
}

function isGearType(type) {
    return toolItemTypes.includes(type) || armorItemTypes.includes(type);
}

// one event.create(...) chain for an item
function itemBuilderCode(item) {
    let start = "event.create(" + quoteJs(item.name);
    if (item.type && item.type !== "basic") {
        start += ", " + quoteJs(item.type);
    }
    const lines = [start + ")"];

    if (item.displayName) {
        lines.push(".displayName(" + quoteJs(item.displayName) + ")");
    }
    if (isGearType(item.type)) {
        if (item.tier) {
            lines.push(".tier(" + quoteJs(item.tier) + ")");
        }
    } else if (item.maxDamage) {
        // durability makes it unstackable anyway
        lines.push(".maxDamage(" + item.maxDamage + ")");
    } else if (item.maxStackSize && item.maxStackSize !== 64) {
        lines.push(".maxStackSize(" + item.maxStackSize + ")");
    }
    if (item.rarity && item.rarity !== "common") {
        lines.push(".rarity(" + quoteJs(item.rarity) + ")");
    }
    if (item.glow) {
        lines.push(".glow(true)");
    }
    if (item.fireResistant) {
        lines.push(".fireResistant(true)");
    }
    if (item.burnTime) {
        lines.push(".burnTime(" + item.burnTime + ")");
    }
    (item.tooltip || []).forEach(function (line) {
        lines.push(".tooltip(" + quoteJs(line) + ")");
    });
    (item.tags || []).forEach(function (tag) {
        lines.push(".tag(" + quoteJs(tag) + ")");
    });

    return "    " + lines.join("\n        ") + ";";
}

function buildItemScript(items) {
    return "// custom items, sprites are in kubejs/assets/kubejs/textures/item\n\n" +
        "StartupEvents.registry('item', event => {\n" +
        items.map(itemBuilderCode).join("\n\n") +
        "\n})\n";
}

// custom fluids
// a fluid looks like { name, displayName, version: "1.21" or "1.20", look: "thin" or "thick",
// color: "#rrggbb", lightLevel, density, temperature, viscosity, rarity,
// translucent, noBucket, noBlock, tags: [] }
// see https://kubejs.com/wiki/tutorials/fluid-registry

async function getCustomFluids() {
    return db.fluids.toArray();
}

// "#3f76e4" -> "0x3F76E4"
function colorToHex(color) {
    return "0x" + String(color || "#ffffff").replace("#", "").toUpperCase();
}

// one event.create(...) chain for a fluid
function fluidBuilderCode(fluid) {
    const look = fluid.look === "thick" ? "thick" : "thin";
    const color = colorToHex(fluid.color);
    const lines = [];

    if (fluid.version === "1.20") {
        // the older builder, 1.20.1 and below
        lines.push("event.create(" + quoteJs(fluid.name) + ")");
        lines.push("." + look + "Texture(" + color + ")");
        lines.push(".bucketColor(" + color + ")");
        if (fluid.displayName) {
            lines.push(".displayName(" + quoteJs(fluid.displayName) + ")");
        }
        if (fluid.lightLevel) {
            lines.push(".luminosity(" + fluid.lightLevel + ")");
        }
    } else {
        lines.push("event.create(" + quoteJs(fluid.name) + ", " + quoteJs(look) + ")");
        if (fluid.displayName) {
            lines.push(".displayName(" + quoteJs(fluid.displayName) + ")");
        }
        lines.push(".tint(" + color + ")");
        if (fluid.translucent) {
            lines.push(".translucent()");
        }
        if (fluid.lightLevel) {
            lines.push(".lightLevel(" + fluid.lightLevel + ")");
        }
    }

    ["density", "temperature", "viscosity"].forEach(function (key) {
        if (fluid[key] !== null && fluid[key] !== undefined) {
            lines.push("." + key + "(" + fluid[key] + ")");
        }
    });

    if (fluid.version !== "1.20") {
        if (fluid.rarity && fluid.rarity !== "common") {
            lines.push(".rarity(" + quoteJs(fluid.rarity) + ")");
        }
        if (fluid.noBucket) {
            lines.push(".noBucket()");
        }
        if (fluid.noBlock) {
            lines.push(".noBlock()");
        }
        if (fluid.tags && fluid.tags.length > 0) {
            lines.push(".tag([" + fluid.tags.map(quoteJs).join(", ") + "])");
        }
    } else {
        (fluid.tags || []).forEach(function (tag) {
            lines.push(".tag(" + quoteJs(tag) + ")");
        });
    }

    return "    " + lines.join("\n        ") + ";";
}

function buildFluidScript(fluids) {
    return "// custom fluids, they use the built in thin/thick textures with a tint\n\n" +
        "StartupEvents.registry('fluid', event => {\n" +
        fluids.map(fluidBuilderCode).join("\n\n") +
        "\n})\n";
}

// a 32x32 icon for a fluid so it can show up in the editor
const fluidIconCache = new Map();

function makeFluidIcon(color) {
    if (fluidIconCache.has(color)) {
        return fluidIconCache.get(color);
    }
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 32;
    const context = canvas.getContext("2d");
    context.fillStyle = color || "#3f76e4";
    context.fillRect(2, 2, 28, 28);
    // a few lighter streaks so it reads as liquid
    context.fillStyle = "rgba(255, 255, 255, 0.25)";
    [[6, 7, 10], [16, 12, 8], [8, 19, 12], [18, 24, 6]].forEach(function (streak) {
        context.fillRect(streak[0], streak[1], streak[2], 2);
    });
    context.strokeStyle = "rgba(0, 0, 0, 0.35)";
    context.lineWidth = 2;
    context.strokeRect(2, 2, 28, 28);

    const url = canvas.toDataURL("image/png");
    fluidIconCache.set(color, url);
    return url;
}

// file stuff

function pickFile(accept, onFile) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.addEventListener("change", function () {
        if (input.files.length > 0) {
            onFile(input.files[0]);
        }
    });
    input.click();
}

async function downloadZip(zipName, files) {
    const zip = new JSZip();
    Object.keys(files).forEach(function (path) {
        zip.file(path, files[path]);
    });

    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = zipName;
    link.click();
    URL.revokeObjectURL(url);
}

// left sidebar buttons

// reads the js files in a zip, converts them to simple json and saves it
function uploadScripts() {
    pickFile(".zip", async function (file) {
        try {
            const zip = await JSZip.loadAsync(file);

            // skip folders and hidden files
            const entries = Object.values(zip.files).filter(function (entry) {
                const fileName = entry.name.split("/").pop();
                return !entry.dir && fileName.charAt(0) !== ".";
            });

            // startup and client scripts arent recipes
            let scripts = entries.filter(function (entry) {
                return /\.js$/i.test(entry.name) && !/(^|\/)(startup|client)_scripts\//.test(entry.name);
            });

            // prefer server_scripts if there is one
            const serverScripts = scripts.filter(function (entry) {
                return /(^|\/)server_scripts\//.test(entry.name);
            });
            if (serverScripts.length > 0) {
                scripts = serverScripts;
            }

            if (scripts.length === 0) {
                alert("That zip doesn't contain any .js scripts.");
                return;
            }

            const texts = await Promise.all(scripts.map(function (entry) {
                return entry.async("string");
            }));

            let code = texts[0];
            if (scripts.length > 1) {
                code = scripts.map(function (entry, index) {
                    return "// ---- " + entry.name + " ----\n" + texts[index];
                }).join("\n\n");
            }

            const result = kubeTextToSimpleText(code);
            await setSimpleText(result.text);

            // the recipe being built isnt in the same spot anymore
            const draft = await getDraft();
            if (draft) {
                draft.editingIndex = null;
                await saveDraft(draft);
            }

            if (result.warnings.length > 0) {
                alert("Imported, but some things were skipped:\n\n- " + result.warnings.join("\n- "));
            } else {
                alert("Scripts imported.");
            }
        } catch (error) {
            console.error(error);
            alert("Couldn't import that zip: " + error.message);
        }
    });
}

// turns the saved recipes and custom items into kubejs files and downloads them
async function downloadScripts() {
    try {
        const files = {};

        const text = await getSimpleText();
        if (text.trim() !== "") {
            files["kubejs/server_scripts/kubejs-scripts.js"] = simpleTextToKubeText(text);
        }

        const items = await getCustomItems();
        if (items.length > 0) {
            files["kubejs/startup_scripts/kubejs-items.js"] = buildItemScript(items);
            items.forEach(function (item) {
                if (item.sprite) {
                    files[itemTexturePath(item.name)] = item.sprite;
                }
            });
        }

        const fluids = await getCustomFluids();
        if (fluids.length > 0) {
            files["kubejs/startup_scripts/kubejs-fluids.js"] = buildFluidScript(fluids);
        }

        if (Object.keys(files).length === 0) {
            alert("There are no recipes, items or fluids to download yet.");
            return;
        }
        await downloadZip("kubejs-scripts.zip", files);
    } catch (error) {
        console.error(error);
        alert("Couldn't build the scripts: " + error.message);
    }
}

window.addEventListener("DOMContentLoaded", function () {
    document.getElementById("btn-upload-scripts").addEventListener("click", uploadScripts);
    document.getElementById("btn-download-scripts").addEventListener("click", downloadScripts);
});
