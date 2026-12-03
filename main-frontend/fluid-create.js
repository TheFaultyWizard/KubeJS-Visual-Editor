// fluid side of the item creation page, builds a custom fluid and saves it to my items
// fluids use kubejs's built in thin/thick textures with a tint, so no sprite upload
// needs shared.js and item-create.js (for the switcher, title and url)

const fluidNameInput = document.getElementById("fluid-name");
const fluidDisplayNameInput = document.getElementById("fluid-display-name");
const fluidLookInput = document.getElementById("fluid-look");
const fluidVersionInput = document.getElementById("fluid-version");
const fluidColorInput = document.getElementById("fluid-color");
const fluidLightInput = document.getElementById("fluid-light");
const fluidDensityInput = document.getElementById("fluid-density");
const fluidTemperatureInput = document.getElementById("fluid-temperature");
const fluidViscosityInput = document.getElementById("fluid-viscosity");
const fluidRarityInput = document.getElementById("fluid-rarity");
const fluidTranslucentInput = document.getElementById("fluid-translucent");
const fluidNoBucketInput = document.getElementById("fluid-no-bucket");
const fluidNoBlockInput = document.getElementById("fluid-no-block");
const fluidTagsInput = document.getElementById("fluid-tags");
const fluidPanel = document.getElementById("fluid-panel");
const fluidStatus = document.getElementById("fluid-save-status");

let fluidEditingName = null;
let fluidNameTouched = false;

function setFluidStatus(text) {
    fluidStatus.textContent = text;
}

// any whole number, negatives too (temperature can be below 0)
function readFluidNumber(input) {
    const number = Number(input.value);
    if (input.value.trim() === "" || !Number.isInteger(number)) {
        return null;
    }
    return number;
}

function readFluidForm() {
    return {
        name: fluidNameInput.value.trim(),
        displayName: fluidDisplayNameInput.value.trim(),
        version: fluidVersionInput.value,
        look: fluidLookInput.value,
        color: fluidColorInput.value,
        lightLevel: readFluidNumber(fluidLightInput),
        density: readFluidNumber(fluidDensityInput),
        temperature: readFluidNumber(fluidTemperatureInput),
        viscosity: readFluidNumber(fluidViscosityInput),
        rarity: fluidRarityInput.value,
        translucent: fluidTranslucentInput.checked,
        noBucket: fluidNoBucketInput.checked,
        noBlock: fluidNoBlockInput.checked,
        tags: splitList(fluidTagsInput.value, ",").map(function (tag) {
            return tag.replace(/^#/, "");
        })
    };
}

function fillFluidForm(fluid) {
    fluidNameInput.value = fluid.name || "";
    fluidDisplayNameInput.value = fluid.displayName || "";
    fluidVersionInput.value = fluid.version || "1.21";
    fluidLookInput.value = fluid.look || "thin";
    fluidColorInput.value = fluid.color || "#3f76e4";
    [[fluidLightInput, fluid.lightLevel], [fluidDensityInput, fluid.density],
        [fluidTemperatureInput, fluid.temperature], [fluidViscosityInput, fluid.viscosity]].forEach(function (pair) {
        pair[0].value = pair[1] === null || pair[1] === undefined ? "" : pair[1];
    });
    fluidRarityInput.value = fluid.rarity || "common";
    fluidTranslucentInput.checked = Boolean(fluid.translucent);
    fluidNoBucketInput.checked = Boolean(fluid.noBucket);
    fluidNoBlockInput.checked = Boolean(fluid.noBlock);
    fluidTagsInput.value = (fluid.tags || []).join(", ");
    fluidNameTouched = Boolean(fluid.name);
    drawFluid();
}

function findFluidProblem(fluid) {
    if (fluid.name === "") {
        return "Give the fluid an id.";
    }
    if (!/^[a-z0-9_]+$/.test(fluid.name)) {
        return "The id can only have lowercase letters, numbers and _.";
    }
    if (fluid.lightLevel !== null && (fluid.lightLevel < 0 || fluid.lightLevel > 15)) {
        return "Light level has to be 0-15.";
    }
    if (fluid.viscosity !== null && fluid.viscosity < 0) {
        return "Viscosity can't be negative.";
    }
    const badTag = fluid.tags.find(function (tag) {
        return !/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(tag);
    });
    if (badTag) {
        return "\"" + badTag + "\" isn't a tag id, it should look like c:oil.";
    }
    return null;
}

// icon, the 1.21 only fields and the script preview
function drawFluid() {
    const fluid = readFluidForm();
    document.getElementById("fluid-icon").src = makeFluidIcon(fluid.color);

    fluidPanel.querySelectorAll(".new-only").forEach(function (element) {
        element.hidden = fluid.version === "1.20";
    });

    if (fluid.name === "") {
        fluid.name = "your_fluid";
    }
    document.getElementById("fluid-script-preview").textContent = buildFluidScript([fluid]);
}

async function saveFluid() {
    const fluid = readFluidForm();
    const problem = findFluidProblem(fluid);
    if (problem) {
        setFluidStatus(problem);
        return;
    }

    // 1.21 only things dont get saved on a 1.20 fluid
    if (fluid.version === "1.20") {
        fluid.rarity = "common";
        fluid.translucent = false;
        fluid.noBucket = false;
        fluid.noBlock = false;
    }

    try {
        if (await db.items.get(fluid.name)) {
            setFluidStatus("An item already uses kubejs:" + fluid.name + ", pick another id.");
            return;
        }
        if (fluid.name !== fluidEditingName && await db.fluids.get(fluid.name)) {
            if (!confirm("kubejs:" + fluid.name + " already exists. Replace it?")) {
                return;
            }
        }

        await db.transaction("rw", db.fluids, async function () {
            // renamed, so drop the old one
            if (fluidEditingName && fluidEditingName !== fluid.name) {
                await db.fluids.delete(fluidEditingName);
            }
            await db.fluids.put(fluid);
        });

        fluidEditingName = fluid.name;
        updateUrl();
        drawTitle();
        setFluidStatus("Saved kubejs:" + fluid.name + " to My Items.");
    } catch (error) {
        console.error(error);
        setFluidStatus("Couldn't save the fluid: " + error.message);
    }
}

function newFluid() {
    fluidEditingName = null;
    fillFluidForm({});
    updateUrl();
    drawTitle();
    setFluidStatus("");
}

document.getElementById("save-fluid").addEventListener("click", saveFluid);
document.getElementById("new-fluid").addEventListener("click", newFluid);

fluidDisplayNameInput.addEventListener("input", function () {
    if (!fluidNameTouched) {
        fluidNameInput.value = nameFromDisplayName(fluidDisplayNameInput.value);
    }
});
fluidNameInput.addEventListener("input", function () {
    fluidNameTouched = fluidNameInput.value !== "";
});
fluidPanel.addEventListener("input", drawFluid);
fluidPanel.addEventListener("change", drawFluid);

async function startFluidPage() {
    if (typeof buildFluidScript !== "function" || !db.fluids) {
        setFluidStatus("The page loaded old cached files, press Ctrl+F5 to reload them.");
        return;
    }

    const params = new URLSearchParams(location.search);
    const editName = params.get("edit");
    if (editName && params.get("kind") === "fluid") {
        try {
            const fluid = await db.fluids.get(editName);
            if (fluid) {
                fluidEditingName = fluid.name;
                fillFluidForm(fluid);
                drawTitle();
                return;
            }
            setFluidStatus("kubejs:" + editName + " isn't in My Items anymore.");
            updateUrl();
        } catch (error) {
            console.error(error);
            setFluidStatus("Couldn't load the fluid: " + error.message);
        }
    }
    drawFluid();
}

window.addEventListener("DOMContentLoaded", startFluidPage);
