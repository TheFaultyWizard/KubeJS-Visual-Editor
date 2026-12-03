document.addEventListener("DOMContentLoaded", () => {

    var db = new Dexie("StorageDatabase");

    db.version(1).stores({
        values: "id, kubejs, simple"
    });

    // has to match main-frontend/shared.js or the database wont open
    db.version(2).stores({
        values: "id, kubejs, simple",
        items: "name"
    });
    db.version(3).stores({
        values: "id, kubejs, simple",
        items: "name",
        fluids: "name"
    });

    db.open()
        .then(() => console.log("[DB] Opened successfully"))
        .catch(err => console.error("[DB] Open failed:", err));

    document.getElementById("kubejs-text").addEventListener("input", async (event) => {
        const old = await db.values.get(1) || {};
        
        await db.values.put({
            ...old,
            id: 1,
            kubejs: event.target.value
        });
    });

    document.getElementById("simple-text").addEventListener("input", async (event) => {
        const old = await db.values.get(1) || {};

        await db.values.put({
            ...old,
            id: 1,
            simple: event.target.value
        }); 
    });

    db.values.get(1).then(data => {
        if (data) {
            document.getElementById("kubejs-text").value = data.kubejs || "";
            document.getElementById("simple-text").value = data.simple || "";
        }
    });

});