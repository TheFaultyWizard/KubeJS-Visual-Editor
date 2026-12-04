// jest tests for the main features of the editor
// run with: npm test

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");

// fake dexie, just enough for shared.js to start and for tables to hand back rows
class FakeDexie {
    constructor() {
        this.rows = { values: [], items: [], fluids: [] };
    }
    version() {
        const dexie = this;
        return {
            stores(schema) {
                Object.keys(schema).forEach(function (table) {
                    dexie[table] = {
                        toArray: async function () {
                            return dexie.rows[table];
                        },
                        get: async function (key) {
                            return dexie.rows[table].find(function (row) {
                                return row.id === key || row.name === key;
                            });
                        }
                    };
                });
                return this;
            }
        };
    }
}

// a fake page, nothing in it is drawn
function makeFakeDocument() {
    return {
        readyState: "loading",
        head: { appendChild() {} },
        documentElement: { appendChild() {} },
        addEventListener() {},
        getElementById() {
            return null;
        },
        querySelectorAll() {
            return [];
        },
        createElement() {
            return { style: {}, remove() {}, addEventListener() {} };
        }
    };
}

// loads app files into one sandbox, like script tags on a page
function loadScripts(files, extraGlobals) {
    const sandbox = {
        console: console,
        Dexie: FakeDexie,
        document: makeFakeDocument(),
        window: { addEventListener() {} },
        setTimeout() {},
        URL: { createObjectURL: () => "blob:fake-sprite" },
        ...extraGlobals
    };
    const context = vm.createContext(sandbox);
    files.forEach(function (file) {
        const code = fs.readFileSync(path.join(root, file), "utf8");
        vm.runInContext(code, context, { filename: file });
    });
    // const and let at the top of a script arent on the sandbox object, so read them by name
    return function get(name) {
        return vm.runInContext(name, context);
    };
}

const sharedFiles = ["kubejs-json-converter/kubejs-simple/converter.js", "main-frontend/shared.js"];

describe("custom item scripts", () => {
    const get = loadScripts(sharedFiles);
    const buildItemScript = get("buildItemScript");

    test("a basic item becomes a startup registry script", () => {
        const script = buildItemScript([{ name: "ruby", displayName: "Ruby", type: "basic", maxStackSize: 16 }]);
        expect(script).toContain("StartupEvents.registry('item', event => {");
        expect(script).toContain("event.create('ruby')");
        expect(script).toContain(".displayName('Ruby')");
        expect(script).toContain(".maxStackSize(16)");
    });

    test("a sword gets its type and tier", () => {
        const script = buildItemScript([{ name: "ruby_sword", type: "sword", tier: "diamond" }]);
        expect(script).toContain("event.create('ruby_sword', 'sword')");
        expect(script).toContain(".tier('diamond')");
    });

    test("durability replaces the stack size", () => {
        const script = buildItemScript([{ name: "chisel", type: "basic", maxStackSize: 16, maxDamage: 250 }]);
        expect(script).toContain(".maxDamage(250)");
        expect(script).not.toContain("maxStackSize");
    });

    test("default values are left out of the script", () => {
        const script = buildItemScript([{ name: "plain", type: "basic", maxStackSize: 64, rarity: "common" }]);
        expect(script).not.toContain("maxStackSize");
        expect(script).not.toContain("rarity");
    });

    test("tooltips, tags and flags are added", () => {
        const script = buildItemScript([{
            name: "gem", type: "basic", glow: true, fireResistant: true, burnTime: 200,
            tooltip: ["shiny"], tags: ["forge:gems"]
        }]);
        expect(script).toContain(".glow(true)");
        expect(script).toContain(".fireResistant(true)");
        expect(script).toContain(".burnTime(200)");
        expect(script).toContain(".tooltip('shiny')");
        expect(script).toContain(".tag('forge:gems')");
    });

    test("quotes in names dont break the script", () => {
        const script = buildItemScript([{ name: "bobs_gem", displayName: "Bob's Gem", type: "basic" }]);
        expect(script).toContain(".displayName('Bob\\'s Gem')");
        // the whole thing has to still be valid javascript
        expect(() => new Function(script)).not.toThrow();
    });

    test("sprites are exported to the default kubejs texture path", () => {
        expect(get("itemTexturePath")("ruby")).toBe("kubejs/assets/kubejs/textures/item/ruby.png");
        expect(get("customItemId")("ruby")).toBe("kubejs:ruby");
    });

    test("tools and armor count as gear, basic items dont", () => {
        const isGearType = get("isGearType");
        expect(isGearType("pickaxe")).toBe(true);
        expect(isGearType("chestplate")).toBe(true);
        expect(isGearType("basic")).toBe(false);
    });
});

describe("custom fluid scripts", () => {
    const get = loadScripts(sharedFiles);
    const buildFluidScript = get("buildFluidScript");

    test("a 1.21 fluid uses the thin/thick builder with a tint", () => {
        const script = buildFluidScript([{
            name: "oil", displayName: "Oil", version: "1.21", look: "thick", color: "#332211",
            lightLevel: 4, noBlock: true, tags: ["c:oil"]
        }]);
        expect(script).toContain("StartupEvents.registry('fluid', event => {");
        expect(script).toContain("event.create('oil', 'thick')");
        expect(script).toContain(".tint(0x332211)");
        expect(script).toContain(".lightLevel(4)");
        expect(script).toContain(".noBlock()");
        expect(script).toContain(".tag(['c:oil'])");
    });

    test("a 1.20.1 fluid uses the older texture and bucket color methods", () => {
        const script = buildFluidScript([{ name: "juice", version: "1.20", look: "thin", color: "#ff8800", lightLevel: 3 }]);
        expect(script).toContain("event.create('juice')");
        expect(script).toContain(".thinTexture(0xFF8800)");
        expect(script).toContain(".bucketColor(0xFF8800)");
        expect(script).toContain(".luminosity(3)");
        expect(script).not.toContain(".tint(");
    });

    test("colors turn into hex numbers", () => {
        expect(get("colorToHex")("#3f76e4")).toBe("0x3F76E4");
    });

    test("the fluid script is valid javascript", () => {
        const script = buildFluidScript([{ name: "oil", version: "1.21", look: "thin", color: "#000000" }]);
        expect(() => new Function(script)).not.toThrow();
    });
});

describe("recipe converter", () => {
    const get = loadScripts(["kubejs-json-converter/kubejs-simple/converter.js"]);

    test("simple recipes turn into a kubejs script", () => {
        const kubeScript = get("simpleTextToKubeText")(get("exampleSimpleText")());
        expect(kubeScript).toContain("ServerEvents.recipes");
    });

    test("a script converted back keeps every recipe", () => {
        const simpleText = get("exampleSimpleText")();
        const kubeScript = get("simpleTextToKubeText")(simpleText);
        const result = get("kubeTextToSimpleText")(kubeScript);

        const before = JSON.parse(simpleText).recipes;
        const after = JSON.parse(result.text).recipes;
        expect(after.length).toBe(before.length);
        expect(after.map((recipe) => recipe.type)).toEqual(before.map((recipe) => recipe.type));
    });
});

describe("item list (items-hook.js)", () => {
    // a tiny items.json and one custom item in the database
    const fakeItems = [
        { itemID: "create:brass_ingot", DisplayName: "Brass Ingot", tags: ["c:ingots"] },
        { itemID: "minecraft:iron_ingot", DisplayName: "Iron Ingot", tags: ["c:ingots"] },
        { itemID: "minecraft:water", DisplayName: "Water", type: "fluid", tags: [] }
    ];
    const fakeFetch = async () => ({ ok: true, json: async () => fakeItems });

    async function loadItems() {
        const get = loadScripts(sharedFiles.concat(["main-frontend/items-hook.js"]), { fetch: fakeFetch });
        get("db").rows.items.push({ name: "ruby", displayName: "Ruby", tags: ["c:gems"], sprite: {} });
        const ItemSprites = get("ItemSprites");
        await ItemSprites.load();
        return ItemSprites;
    }

    test("my items come first, then vanilla, then modded", async () => {
        const ItemSprites = await loadItems();
        expect(ItemSprites.items.map((item) => item.itemID)).toEqual([
            "kubejs:ruby", "minecraft:iron_ingot", "minecraft:water", "create:brass_ingot"
        ]);
    });

    test("custom items use their uploaded sprite, others use the assets folder", async () => {
        const ItemSprites = await loadItems();
        expect(ItemSprites.spriteUrl("kubejs:ruby")).toBe("blob:fake-sprite");
        expect(ItemSprites.spriteUrl("minecraft:iron_ingot")).toBe("../Resources/assets/minecraft_iron_ingot.png");
        expect(ItemSprites.isCustom("kubejs:ruby")).toBe(true);
    });

    test("names, types and tags are looked up by id", async () => {
        const ItemSprites = await loadItems();
        expect(ItemSprites.nameOf("kubejs:ruby")).toBe("Ruby");
        expect(ItemSprites.nameOf("mod:unknown")).toBe("mod:unknown");
        expect(ItemSprites.typeOf("minecraft:water")).toBe("fluid");
        expect(ItemSprites.hasTag("create:brass_ingot", "c:ingots")).toBe(true);
        expect(ItemSprites.tagsByName.get("c:ingots").members.length).toBe(2);
    });

    test("search matches names, ids and tags", async () => {
        const ItemSprites = await loadItems();
        expect(ItemSprites.search("iron").map((item) => item.itemID)).toEqual(["minecraft:iron_ingot"]);
        expect(ItemSprites.search("c:gems").map((item) => item.itemID)).toEqual(["kubejs:ruby"]);
        expect(ItemSprites.search("").length).toBe(4);
    });
});

describe("dark mode colors", () => {
    const get = loadScripts(["main-frontend/lightnessInverter.js"], { indexedDB: {} });
    const lightnessFlip = get("lightnessFlip");

    test("black turns white and white turns black", () => {
        expect(lightnessFlip("rgb(0, 0, 0)")).toBe("hsl(0 0% 100%)");
        expect(lightnessFlip("rgb(255, 255, 255)")).toBe("hsl(0 0% 0%)");
    });

    test("see-through colors keep their alpha", () => {
        expect(lightnessFlip("rgba(0, 0, 0, 0.5)")).toBe("hsla(0 0% 100% / 0.5)");
    });

    test("fully transparent and unknown colors are left alone", () => {
        expect(lightnessFlip("rgba(0, 0, 0, 0)")).toBeNull();
        expect(lightnessFlip("currentcolor")).toBeNull();
    });

    test("the hue stays the same", () => {
        expect(get("rgbToHsl")(255, 0, 0)).toEqual([0, 100, 50]);
        expect(lightnessFlip("rgb(0, 0, 128)")).toBe("hsl(240 100% 75%)");
    });
});
