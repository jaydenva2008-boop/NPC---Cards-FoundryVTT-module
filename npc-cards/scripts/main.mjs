import { registerDnd5eNpcCardSheet } from "./dnd5e-npc-sheet.mjs";

Hooks.once("init", () => {
  console.log("NPC Cards | Initializing...");

  registerDnd5eNpcCardSheet();
});