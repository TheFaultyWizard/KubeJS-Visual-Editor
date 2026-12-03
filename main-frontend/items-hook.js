// connects Resources/Items.json to the sprites in Resources/assets
// items.json looks like [{ itemID, DisplayName, tags }]
// sprites are named like minecraft_oak_log.png for minecraft:oak_log
//
// how to use:
//   await ItemSprites.load()
//   ItemSprites.items           every item
//   ItemSprites.spriteUrl(id)   path to the sprite
//   ItemSprites.nameOf(id)      display name, or the id if its not found
//   ItemSprites.search(text)    items matching a name, id or tag
//   ItemSprites.typeOf(id)      "item" or "fluid"
//   ItemSprites.hasTag(id, tag) true if the item has that tag
//   ItemSprites.tags            every tag, as { tag, members, sample }
//   ItemSprites.tagsOf(id)      the tags of one item
//   ItemSprites.sharedTags(ids) the tags every one of those items has
//   ItemSprites.createSprite(id) makes an img element
//   ItemSprites.isCustom(id)    true for items from my items
//
// custom items from my items get added too, if shared.js is loaded
// needs to be served over http, fetch doesnt work on file://

const ItemSprites = {
    items: [],
    namespaces: [],
    tags: [],
    tagsByName: new Map(),
    byId: new Map(),
    customSprites: new Map(),
    loaded: false,
    loadPromise: null
};

const resourcesFolder = "../Resources/";

ItemSprites.spriteUrl = function (itemId) {
    const customUrl = ItemSprites.customSprites.get(itemId);
    if (customUrl) {
        return customUrl;
    }
    return resourcesFolder + "assets/" + String(itemId).replace(":", "_") + ".png";
};

ItemSprites.nameOf = function (itemId) {
    if (itemId.charAt(0) === "#") {
        const tag = ItemSprites.tagsByName.get(itemId.slice(1));
        if (tag) {
            return itemId + " (" + tag.members.length + " items)";
        }
        return itemId;
    }
    const item = ItemSprites.byId.get(itemId);
    if (item) {
        return item.DisplayName;
    }
    return itemId;
};

ItemSprites.tagsOf = function (itemId) {
    const item = ItemSprites.byId.get(itemId);
    if (item && item.tags) {
        return item.tags;
    }
    return [];
};

// only the tags that all of them have, so a slot with alternatives still works
ItemSprites.sharedTags = function (itemIds) {
    if (itemIds.length === 0) {
        return [];
    }
    return ItemSprites.tagsOf(itemIds[0]).filter(function (tag) {
        return itemIds.every(function (itemId) {
            return ItemSprites.hasTag(itemId, tag);
        });
    });
};

// "item" or "fluid"
ItemSprites.typeOf = function (itemId) {
    const item = ItemSprites.byId.get(itemId);
    if (item && item.type) {
        return item.type;
    }
    return "item";
}

ItemSprites.isCustom = function (itemId) {
    const item = ItemSprites.byId.get(itemId);
    return Boolean(item && item.custom);
};

// the items and fluids from my items, turned into the same shape as items.json
function loadCustomItems() {
    if (typeof db === "undefined" || !db.items) {
        return Promise.resolve([]);
    }
    const fluidRows = db.fluids ? db.fluids.toArray() : Promise.resolve([]);
    return Promise.all([db.items.toArray(), fluidRows])
        .then(function (results) {
            const items = results[0].map(function (row) {
                const itemId = "kubejs:" + row.name;
                if (row.sprite) {
                    ItemSprites.customSprites.set(itemId, URL.createObjectURL(row.sprite));
                }
                return { itemID: itemId, DisplayName: row.displayName || row.name, tags: row.tags || [], custom: true };
            });
            const fluids = results[1].map(function (row) {
                const fluidId = "kubejs:" + row.name;
                if (typeof makeFluidIcon === "function") {
                    ItemSprites.customSprites.set(fluidId, makeFluidIcon(row.color));
                }
                return { itemID: fluidId, DisplayName: row.displayName || row.name, tags: row.tags || [], type: "fluid", custom: true };
            });
            return items.concat(fluids);
        })
        .catch(function (error) {
            console.error("couldn't load my items:", error);
            return [];
        });
}

ItemSprites.hasTag = function (itemId, tag) {
    const item = ItemSprites.byId.get(itemId);
    return Boolean(item && item.tags && item.tags.includes(tag));
};

ItemSprites.load = function () {
    // only fetch once
    if (ItemSprites.loadPromise) {
        return ItemSprites.loadPromise;
    }

    const itemsFetch = fetch(resourcesFolder + "Items.json")
        .then(function (response) {
            if (!response.ok) {
                throw new Error("HTTP " + response.status);
            }
            return response.json();
        });

    ItemSprites.loadPromise = Promise.all([itemsFetch, loadCustomItems()])
        .then(function (results) {
            const customItems = results[1];
            const customIds = new Set(customItems.map(function (item) {
                return item.itemID;
            }));
            const list = results[0].filter(function (item) {
                return !customIds.has(item.itemID);
            });

            // my items first, then vanilla, then modded, each keeping the file order
            const vanillaItems = list.filter(function (item) {
                return item.itemID.startsWith("minecraft:");
            });
            const moddedItems = list.filter(function (item) {
                return !item.itemID.startsWith("minecraft:");
            });
            ItemSprites.items = customItems.concat(vanillaItems, moddedItems);

            const namespaces = new Set();
            ItemSprites.items.forEach(function (item) {
                ItemSprites.byId.set(item.itemID, item);
                namespaces.add(item.itemID.split(":")[0]);

                (item.tags || []).forEach(function (tagName) {
                    let tag = ItemSprites.tagsByName.get(tagName);
                    if (!tag) {
                        tag = { tag: tagName, members: [], sample: item.itemID };
                        ItemSprites.tagsByName.set(tagName, tag);
                    }
                    tag.members.push(item.itemID);
                });
            });
            ItemSprites.namespaces = Array.from(namespaces);

            // vanilla tags first, like the items
            ItemSprites.tags = Array.from(ItemSprites.tagsByName.values()).sort(function (first, second) {
                const firstVanilla = first.tag.startsWith("minecraft:") ? 0 : 1;
                const secondVanilla = second.tag.startsWith("minecraft:") ? 0 : 1;
                return firstVanilla - secondVanilla || first.tag.localeCompare(second.tag);
            });
            ItemSprites.loaded = true;
            return ItemSprites.items;
        });

    return ItemSprites.loadPromise;
};

ItemSprites.search = function (text) {
    const search = String(text || "").trim().toLowerCase();
    if (search === "") {
        return ItemSprites.items;
    }

    return ItemSprites.items.filter(function (item) {
        const name = item.DisplayName.toLowerCase();
        const id = item.itemID.toLowerCase();
        const tags = (item.tags || []).join(" ").toLowerCase();
        return name.includes(search) || id.includes(search) || tags.includes(search);
    });
};

ItemSprites.createSprite = function (itemId) {
    const image = document.createElement("img");
    image.className = "item-sprite";
    image.src = ItemSprites.spriteUrl(itemId);
    image.alt = ItemSprites.nameOf(itemId);
    image.draggable = false;

    // hide it if the sprite is missing
    image.addEventListener("error", function () {
        image.style.visibility = "hidden";
    });

    return image;
};
