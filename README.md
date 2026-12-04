# KubeJS Visual Editor
<br />
To run application, either open create-recipe.html with https, or install caddy and execute "run.bat"
<br />
<ul>
<li>When using this application, you will start on the recipe create page, here you can search items and drag them into the recipe layout to create a recipe.</li> <br />
<li> You can change the recipe type from a secondary sidebar, and change input/output amounts via number inputs if they are supported. </li> <br />
  
<li> You can click the save button, which will save the recipe to the "My Recipes" page, accessed through the right sidebar, where you can edit and delete recipes. </li> <br />
  
<li> From the sidebar, you can also access the "Game Recipes" page, which has cards for every base recipe registered (from <code>Resources/Recipes.json</code>). Each card can be copied to your project, removed or modified. </li> <br />

<li> Removed recipes are listed on the "Removed Recipes" page as removal rules (<code>event.remove</code>). You can also add your own rules there, filtering by recipe id, output, input, mod or type, with "not" and "or" conditions. </li> <br />

<li> Modified recipes are listed on the "Modified Recipes" page as <code>event.replaceInput</code> / <code>event.replaceOutput</code> rules. </li> <br />

<li> Right clicking an item in an input slot opens a small menu: "Match tag" swaps it for one of the tags that item has, and "Add alternative item" (Create recipes only) lets the slot accept several items you pick by hand. Tags can also be dragged straight out of the item browser, which has an Items / Fluids / Tags selector. </li> <br />

<li> Create machine recipes (crushing, milling, mixing, sequenced assembly and so on) can have up to 16 results. Use "add secondary result" to add one, each with its own count, chance or fluid amount, and the small x to remove it again. </li> <br />

<li> Besides the vanilla recipe types, the Create types (mechanical crafting, crushing, milling, cutting, splashing, haunting, pressing, compacting, mixing, filling, emptying, deploying, item application, sandpaper polishing and sequenced assembly) can be built on the creation page, in either the 1.21 (NeoForge) or the 1.20.1 (Forge) format. Anything the editor can't show as slots opens as raw JSON under "Custom json". </li> <br />
  
<li> The "Item Creation" page lets you make custom items (<code>kubejs:your_item</code>) by uploading a 32x32 png sprite and giving their properties. They are saved to the "My Items" page, where you can edit and delete them, and show up everywhere else in the editor (pick "My Items" in the item browser dropdown). Download Scripts adds them as <code>kubejs/startup_scripts/kubejs-items.js</code> with their sprites in <code>kubejs/assets/kubejs/textures/item/</code>. The Item / Fluid switcher at the top of the page makes custom fluids instead, using the built in thin or thick fluid textures with a tint color (exported to <code>kubejs/startup_scripts/kubejs-fluids.js</code>). </li> <br />
<li> The editor starts in dark mode. "Toggle Dark Mode" switches it, and the choice is remembered between pages and reloads. </li> <br />
<li> The left sidebar is where you can export the scripts, to be placed in the "instance/KubeJS/server-scripts" folder of your minecraft instance. </li> <br />
</ul>
