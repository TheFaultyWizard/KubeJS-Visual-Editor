// drop-in dark mode: flips the lightness of every element's colors
// works on most sites, just load it (ideally without defer, in the head, so theres no white flash)
// - starts dark unless light was picked before
// - remembers the choice in its own little indexeddb, so it sticks across reloads, pages and tabs
// - also flips things added to the page later
// call toggleDarkMode() from a button, or give one the id btn-toggle-dark-mode

const darkModeDefault = true;

// elements we changed -> their inline styles from before, so light mode can put them back
const flippedElements = new Map();
const flippedProperties = ["color", "backgroundColor", "borderTopColor", "borderRightColor", "borderBottomColor", "borderLeftColor"];
let darkModeOn = false;
let darkModeObserver = null;

// saving

function openDarkModeDb() {
    return new Promise(function (resolve, reject) {
        const request = indexedDB.open("lightness-inverter", 1);
        request.onupgradeneeded = function () {
            request.result.createObjectStore("settings");
        };
        request.onsuccess = function () {
            resolve(request.result);
        };
        request.onerror = function () {
            reject(request.error);
        };
    });
}

async function loadDarkMode() {
    try {
        const database = await openDarkModeDb();
        return await new Promise(function (resolve) {
            const request = database.transaction("settings").objectStore("settings").get("dark");
            request.onsuccess = function () {
                resolve(request.result === undefined ? darkModeDefault : request.result);
            };
            request.onerror = function () {
                resolve(darkModeDefault);
            };
        });
    } catch (error) {
        return darkModeDefault;
    }
}

async function saveDarkMode(dark) {
    try {
        const database = await openDarkModeDb();
        database.transaction("settings", "readwrite").objectStore("settings").put(dark, "dark");
    } catch (error) {
        console.error("couldn't save dark mode:", error);
    }
}

// colors

function rgbToHsl(red, green, blue) {
    red /= 255; green /= 255; blue /= 255;

    const max = Math.max(red, green, blue);
    const min = Math.min(red, green, blue);
    const lightness = (max + min) / 2;

    let hue, saturation;
    const delta = max - min;

    if (max === min) {
        hue = saturation = 0;
    } else {
        saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
        switch (max) {
            case red: hue = (green - blue) / delta + (green < blue ? 6 : 0); break;
            case green: hue = (blue - red) / delta + 2; break;
            case blue: hue = (red - green) / delta + 4; break;
        }
        hue /= 6;
    }
    return [Math.round(hue * 360), Math.round(saturation * 100), Math.round(lightness * 100)];
}

// gives back null for colors it cant read, those are left alone
function lightnessFlip(colour) {
    // [\d.]+ so an alpha like 0.5 stays one number
    const numbers = String(colour).match(/[\d.]+/g);
    if (!colour.startsWith("rgb") || !numbers || numbers.length < 3) {
        return null;
    }
    const [red, green, blue, alpha] = numbers.map(Number);
    if (alpha === 0) {
        return null;
    }
    const [hue, saturation, lightness] = rgbToHsl(red, green, blue);
    return (alpha !== undefined) ? `hsla(${hue} ${saturation}% ${100 - lightness}% / ${alpha})` : `hsl(${hue} ${saturation}% ${100 - lightness}%)`;
}

// flipping

// reads everything first and writes after, so the browser doesnt redo styles per element
// elements have to come parents first, like querySelectorAll gives them
function flipElements(elements) {
    const changes = [];
    // element -> its new text color, or null if it keeps following its parent
    const newColors = new Map();

    elements.forEach(function (element) {
        if (flippedElements.has(element) || !element.style) {
            return;
        }
        const style = getComputedStyle(element);
        const parent = element.parentElement;
        const newValues = {};

        // same color as the parent: take whatever the parent gets
        // (an already flipped parent gets nothing, its color is already right)
        if (parent && getComputedStyle(parent).color === style.color) {
            newValues.color = newColors.has(parent) ? newColors.get(parent) : null;
        } else {
            newValues.color = lightnessFlip(style.color);
        }
        newColors.set(element, newValues.color);

        newValues.backgroundColor = lightnessFlip(style.backgroundColor);
        ["Top", "Right", "Bottom", "Left"].forEach(function (side) {
            if (style["border" + side + "Style"] === "none") {
                return;
            }
            const borderColor = style["border" + side + "Color"];
            // borders that use the text color follow it
            newValues["border" + side + "Color"] = borderColor === style.color ? newValues.color : lightnessFlip(borderColor);
        });
        changes.push([element, newValues]);
    });

    changes.forEach(function (change) {
        const element = change[0];
        const oldValues = {};
        flippedProperties.forEach(function (property) {
            oldValues[property] = element.style[property];
            if (change[1][property]) {
                element.style[property] = change[1][property];
            }
        });
        flippedElements.set(element, oldValues);
    });
}

function flipWholePage() {
    flipElements([document.documentElement].concat(Array.from(document.querySelectorAll("*"))));
}

function unflipWholePage() {
    flippedElements.forEach(function (oldValues, element) {
        flippedProperties.forEach(function (property) {
            element.style[property] = oldValues[property];
        });
    });
    flippedElements.clear();
}

// flips whatever the page adds after the first flip
function watchNewElements() {
    darkModeObserver = new MutationObserver(function (mutations) {
        if (!darkModeOn) {
            return;
        }
        const added = [];
        mutations.forEach(function (mutation) {
            mutation.addedNodes.forEach(function (node) {
                if (node.nodeType !== 1) {
                    return;
                }
                added.push(node);
                node.querySelectorAll("*").forEach(function (child) {
                    added.push(child);
                });
            });
        });
        if (added.length > 0) {
            flipElements(added);
        }
    });
    darkModeObserver.observe(document.documentElement, { childList: true, subtree: true });
}

function setDarkMode(dark) {
    if (dark === darkModeOn) {
        return;
    }
    darkModeOn = dark;
    if (dark) {
        flipWholePage();
    } else {
        unflipWholePage();
    }
}

function toggleDarkMode() {
    setDarkMode(!darkModeOn);
    saveDarkMode(darkModeOn);
}

// startup

// hide the page until we know which mode, so it doesnt flash white first
const darkModeHider = document.createElement("style");
darkModeHider.textContent = "html { visibility: hidden !important; }";
(document.head || document.documentElement).appendChild(darkModeHider);

function showPage() {
    darkModeHider.remove();
}
// never leave the page hidden if something goes wrong
setTimeout(showPage, 1500);

async function startDarkMode() {
    const dark = await loadDarkMode();
    setDarkMode(dark);
    watchNewElements();
    showPage();

    const button = document.getElementById("btn-toggle-dark-mode");
    if (button) {
        button.addEventListener("click", toggleDarkMode);
    }
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startDarkMode);
} else {
    startDarkMode();
}

// another tab might have switched it, check when this one comes back
document.addEventListener("visibilitychange", async function () {
    if (document.visibilityState === "visible") {
        setDarkMode(await loadDarkMode());
    }
});
