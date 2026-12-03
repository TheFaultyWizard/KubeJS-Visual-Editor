// my items page, lists the custom items and fluids with edit and delete buttons
// needs dexie, jszip, converter.js and shared.js

const itemList = document.getElementById("item-list");

// sprite urls from the last draw, freed on the next one
let shownSpriteUrls = [];

function makeItemButton(label, onClick) {
    const button = document.createElement("button");
    button.textContent = label;
    button.addEventListener("click", onClick);
    return button;
}

function describeItem(item) {
    const parts = [customItemId(item.name), item.type || "basic"];
    if (item.tier) {
        parts.push(item.tier);
    }
    if (item.maxDamage) {
        parts.push(item.maxDamage + " durability");
    } else if (item.maxStackSize && item.maxStackSize !== 64) {
        parts.push("stacks to " + item.maxStackSize);
    }
    if (item.rarity && item.rarity !== "common") {
        parts.push(item.rarity);
    }
    if (item.tags && item.tags.length > 0) {
        parts.push(item.tags.map(function (tag) {
            return "#" + tag;
        }).join(" "));
    }
    return parts.join(" · ");
}

function describeFluid(fluid) {
    const parts = [customItemId(fluid.name), fluid.look || "thin", fluid.version === "1.20" ? "1.20.1" : "1.21"];
    if (fluid.lightLevel) {
        parts.push("light " + fluid.lightLevel);
    }
    if (fluid.rarity && fluid.rarity !== "common") {
        parts.push(fluid.rarity);
    }
    if (fluid.tags && fluid.tags.length > 0) {
        parts.push(fluid.tags.map(function (tag) {
            return "#" + tag;
        }).join(" "));
    }
    return parts.join(" · ");
}

// kind is "item" or "fluid"
function makeItemCard(item, kind) {
    const card = document.createElement("div");
    card.className = "recipe-card";

    const info = document.createElement("div");
    info.className = "item-card-info";

    const spriteCell = document.createElement("div");
    spriteCell.className = "mini-cell big-cell";
    let url = null;
    if (kind === "fluid") {
        url = makeFluidIcon(item.color);
    } else if (item.sprite) {
        url = URL.createObjectURL(item.sprite);
        shownSpriteUrls.push(url);
    }
    if (url) {
        const sprite = document.createElement("img");
        sprite.className = "item-sprite";
        sprite.src = url;
        sprite.alt = item.displayName || item.name;
        spriteCell.appendChild(sprite);
    }
    info.appendChild(spriteCell);

    const text = document.createElement("div");
    const title = document.createElement("div");
    title.className = "item-card-name";
    title.textContent = item.displayName || item.name;
    const details = document.createElement("div");
    details.className = "card-details";
    details.textContent = kind === "fluid" ? describeFluid(item) : describeItem(item);
    text.appendChild(title);
    text.appendChild(details);
    info.appendChild(text);

    const buttons = document.createElement("div");
    buttons.className = "card-buttons";
    buttons.appendChild(makeItemButton("Edit", function () {
        const kindPart = kind === "fluid" ? "kind=fluid&" : "";
        location.href = "item-create.html?" + kindPart + "edit=" + encodeURIComponent(item.name);
    }));
    buttons.appendChild(makeItemButton("Delete", function () {
        deleteItem(item.name, kind);
    }));

    card.appendChild(info);
    card.appendChild(buttons);
    return card;
}

async function deleteItem(name, kind) {
    const itemId = customItemId(name);
    let question = "Delete " + itemId + "?";

    // recipes keep the id, it just wont exist in game anymore
    const recipesText = await getSimpleText();
    if (recipesText.includes("\"" + itemId + "\"")) {
        question += "\n\nSome of your recipes use it, they'll stop working in game.";
    }
    if (!confirm(question)) {
        return;
    }

    if (kind === "fluid") {
        await db.fluids.delete(name);
    } else {
        await db.items.delete(name);
    }
    drawItems();
}

function showMessage(text) {
    itemList.innerHTML = "";
    const message = document.createElement("p");
    message.className = "page-note list-message";
    message.textContent = text;
    itemList.appendChild(message);
}

async function drawItems() {
    shownSpriteUrls.forEach(function (url) {
        URL.revokeObjectURL(url);
    });
    shownSpriteUrls = [];

    let items;
    let fluids;
    try {
        items = await getCustomItems();
        fluids = await getCustomFluids();
    } catch (error) {
        console.error(error);
        showMessage("My items couldn't be read.");
        return;
    }
    if (items.length === 0 && fluids.length === 0) {
        showMessage("No items or fluids yet. Make one in Item Creation.");
        return;
    }

    itemList.innerHTML = "";
    [["Items", items, "item"], ["Fluids", fluids, "fluid"]].forEach(function (section) {
        if (section[1].length === 0) {
            return;
        }
        const heading = document.createElement("h2");
        heading.className = "list-heading";
        heading.textContent = section[0];
        itemList.appendChild(heading);
        section[1].forEach(function (entry) {
            itemList.appendChild(makeItemCard(entry, section[2]));
        });
    });
}

window.addEventListener("DOMContentLoaded", drawItems);
