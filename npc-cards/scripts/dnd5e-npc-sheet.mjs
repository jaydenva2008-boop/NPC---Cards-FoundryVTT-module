 
const MODULE_ID = "npc-cards";
const PRIVATE_STORE_NAME = "NPC Cards | GM Private Data";
 
/* =====================================================
   DESIGNS
   id      = value stored on the card (never rename these, or
             cards saved with that design fall back to classic)
   label   = name shown in the editor's design picker
   blurb   = one-line description in the picker
   window  = default size of the player card window
===================================================== */
 
const DESIGN_META = [
  {
    id: "classic",
    label: "Classic",
    blurb: "Manuscript page with a red-rule stat strip",
    window: { width: 1000, height: 760 }
  },
  {
    id: "statblock",
    label: "Stat Block",
    blurb: "The familiar monster-manual stat block",
    window: { width: 600, height: "auto" }
  },
  {
    id: "sheet",
    label: "dnd5e Sheet",
    blurb: "Matches the Foundry dnd5e sheet, light or dark",
    window: { width: 880, height: "auto" }
  },
  {
    id: "modern",
    label: "Index Card",
    blurb: "Lined card with badges and a portrait ring",
    window: { width: 600, height: "auto" }
  },
  {
    id: "book",
    label: "Gilded Book",
    blurb: "Two-page spread with navy tabs and hex stats",
    window: { width: 1100, height: 780 }
  },
  {
    id: "scroll",
    label: "Scroll",
    blurb: "Unrolled parchment between wooden rollers",
    window: { width: 680, height: "auto" }
  },
  {
    id: "tablet",
    label: "Stone Tablet",
    blurb: "Carved stele with gold-lit inscriptions",
    window: { width: 720, height: "auto" }
  },
  {
    id: "guild",
    label: "Guild Card",
    blurb: "Compact leather and brass registry card",
    window: { width: 680, height: "auto" }
  },
  {
    id: "dossier",
    label: "Secret Dossier",
    blurb: "Informant's file with a pinned sketch and wax seal",
    window: { width: 800, height: "auto" }
  },
  {
    id: "wanted",
    label: "Wanted",
    blurb: "Weathered poster for villains and rogues",
    window: { width: 640, height: "auto" }
  }
];
 
const DESIGNS = DESIGN_META.map(design => design.id);
const DEFAULT_DESIGN = "classic";
 
// Designs that were replaced: cards saved with one of these open as its successor.
const LEGACY_DESIGNS = {
  storybook: "scroll",
  tarot: "tablet",
  arcane: "sheet"
};
 
// { isClassic: true, isStatblock: false, ... } for the Handlebars template
function designFlags(design) {
  return Object.fromEntries(
    DESIGN_META.map(meta => [
      `is${meta.id.charAt(0).toUpperCase()}${meta.id.slice(1)}`,
      meta.id === design
    ])
  );
}
 
function resolveDesign(design) {
  const mapped = LEGACY_DESIGNS[design] ?? design;
  return DESIGNS.includes(mapped) ? mapped : DEFAULT_DESIGN;
}
 
 
const STAT_KEYS = [
  "str", "dex", "con", "int", "wis", "cha", "ac", "hp", "prof"
];
 
const ABILITIES = [
  { key: "str", label: "STR" },
  { key: "dex", label: "DEX" },
  { key: "con", label: "CON" },
  { key: "int", label: "INT" },
  { key: "wis", label: "WIS" },
  { key: "cha", label: "CHA" }
];
 
const DEFAULT_STATS = {
  str: true,
  dex: true,
  con: true,
  int: true,
  wis: true,
  cha: true,
  ac: true,
  hp: true,
  prof: true
};
 
const DEFAULT_SECTIONS = [
  { id: "personality", title: "Personality", text: "", public: true },
  { id: "strengths", title: "Strengths", text: "", public: true },
  { id: "features", title: "Distinguishing Features", text: "", public: true },
  { id: "background", title: "Background", text: "", public: true }
];
 
 
/* =====================================================
   HELPERS
===================================================== */
 
function formatModifier(score) {
  const value = Number(score);
  if (!Number.isFinite(value)) return "";
 
  const mod = Math.floor((value - 10) / 2);
  return mod >= 0 ? `+${mod}` : `${mod}`;
}
 
// Splits a section into paragraphs. A paragraph that opens with a quote
// mark is flagged so designs can set it as italic "read-aloud" text.
function toParagraphs(text = "") {
  return String(text)
    .split(/\n\s*\n/)
    .map(part => part.trim())
    .filter(Boolean)
    .map(part => ({
      text: part,
      quote: /^["\u201C\u201E\u00AB]/.test(part)
    }));
}
 
// Finds an open instance of one of this module's windows for an actor.
function findOpenApp(AppClass, actor) {
  const instances = foundry.applications?.instances;
  if (!instances) return null;
 
  for (const app of instances.values()) {
    if (app instanceof AppClass && app.actor?.id === actor.id) return app;
  }
 
  return null;
}
 
// Opens a window, or brings the existing one for this actor to the front,
// so the same editor/card can never be opened twice.
function openApp(AppClass, actor) {
  const existing = findOpenApp(AppClass, actor);
 
  if (existing) {
    if (existing.minimized) existing.maximize?.();
    existing.render({ force: true });
    existing.bringToFront?.();
    return existing;
  }
 
  const app = new AppClass(actor);
  app.render({ force: true });
  return app;
}
 
 
/* =====================================================
   PRIVATE GM STORAGE
===================================================== */
 
let storeCreation = null;
 
function findPrivateStore() {
  return game.journal.find(
    entry => entry.getFlag(MODULE_ID, "privateStore") === true
  );
}
 
async function getPrivateStore() {
  if (!game.user.isGM) {
    throw new Error("Only the GM can access private NPC card data.");
  }
 
  const existing = findPrivateStore();
  if (existing) return existing;
 
  // Share one creation between simultaneous callers so we never end up
  // with two stores (and cards split between them).
  storeCreation ??= foundry.documents.JournalEntry.create({
    name: PRIVATE_STORE_NAME,
    ownership: {
      default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE
    },
    pages: [],
    flags: {
      [MODULE_ID]: {
        privateStore: true
      }
    }
  }).finally(() => {
    storeCreation = null;
  });
 
  return await storeCreation;
}
 
/*
  Cards are stored per actor under actor.id.
 
  Older versions used actor.uuid ("Actor.AbC123") as the key. That contains
  a dot, and Foundry treats dots in keys as paths, so the saved card could
  come back nested as { Actor: { AbC123: ... } } and the editor would never
  find it again. We still look for those older shapes so nothing is lost.
*/
function findRecord(records, actor) {
  if (records[actor.id]) return records[actor.id];
  if (records[actor.uuid]) return records[actor.uuid];
 
  const nested = foundry.utils.getProperty(records, actor.uuid);
 
  if (nested && typeof nested === "object" && Array.isArray(nested.sections)) {
    return nested;
  }
 
  return undefined;
}
 
function normalizeSection(section = {}, index = 0) {
  return {
    id: String(section.id ?? `section-${index}`),
    title: String(section.title ?? ""),
    text: String(section.text ?? ""),
    public: section.public !== false
  };
}
 
function normalizeCard(card = {}, oldVisibility = {}) {
  const sections = Array.isArray(card.sections)
    ? card.sections.map(normalizeSection)
    : foundry.utils.deepClone(DEFAULT_SECTIONS);
 
  return {
    displayName: card.displayName ?? "",
    subtitle: card.subtitle ?? "",
    design: resolveDesign(card.design),
 
    sections,
 
    stats: {
      ...DEFAULT_STATS,
      ...(oldVisibility.stats ?? {}),
      ...(card.stats ?? {})
    }
  };
}
 
async function publishCard(actor, card) {
  const publicCard = {
    displayName: card.displayName ?? "",
    subtitle: card.subtitle ?? "",
    design: resolveDesign(card.design),
 
    stats: {
      ...DEFAULT_STATS,
      ...card.stats
    },
 
    sections: (card.sections ?? [])
      .filter(section =>
        section.public === true &&
        typeof section.text === "string" &&
        section.text.trim().length > 0
      )
      .map(section => ({
        id: section.id,
        title: section.title,
        text: section.text
      }))
  };
 
  await actor.setFlag(MODULE_ID, "publicCard", publicCard);
}
 
async function loadPrivateCard(actor) {
  const store = await getPrivateStore();
 
  const records = foundry.utils.deepClone(
    store.getFlag(MODULE_ID, "privateCards") ?? {}
  );
 
  const oldCard = actor.getFlag(MODULE_ID, "card");
  const oldVisibility = actor.getFlag(MODULE_ID, "visibility") ?? {};
 
  const found = findRecord(records, actor);
 
  let card;
  let needsWrite = false;
 
  if (found) {
    card = normalizeCard(found, oldVisibility);
 
    // Found under an older key shape: move it to the current key.
    needsWrite = !records[actor.id];
  } else {
    card = normalizeCard(oldCard ?? {}, oldVisibility);
 
    needsWrite =
      oldCard !== undefined ||
      Object.keys(oldVisibility).length > 0;
  }
 
  if (needsWrite) {
    records[actor.id] = card;
 
    await store.setFlag(
      MODULE_ID,
      "privateCards",
      records
    );
  }
 
  if (oldCard !== undefined) {
    await actor.unsetFlag(MODULE_ID, "card");
  }
 
  if (actor.getFlag(MODULE_ID, "visibility") !== undefined) {
    await actor.unsetFlag(MODULE_ID, "visibility");
  }
 
  await publishCard(actor, card);
 
  return foundry.utils.deepClone(card);
}
 
async function savePrivateCard(actor, card) {
  const store = await getPrivateStore();
 
  const records = foundry.utils.deepClone(
    store.getFlag(MODULE_ID, "privateCards") ?? {}
  );
 
  const normalized = normalizeCard(card);
 
  records[actor.id] = normalized;
 
  await store.setFlag(
    MODULE_ID,
    "privateCards",
    records
  );
 
  // Read it straight back: if the card did not persist, say so instead of
  // closing the editor as if everything was fine.
  const saved = findRecord(
    store.getFlag(MODULE_ID, "privateCards") ?? {},
    actor
  );
 
  if (
    !saved ||
    saved.design !== normalized.design ||
    saved.sections?.length !== normalized.sections.length
  ) {
    throw new Error("The card was written but could not be read back.");
  }
 
  await publishCard(actor, normalized);
}
 
async function migrateLegacyNPCs() {
  if (!game.user.isGM) return;
 
  let migrated = 0;
 
  for (const actor of game.actors) {
    if (actor.type !== "npc") continue;
 
    const hasOldCard =
      actor.getFlag(MODULE_ID, "card") !== undefined;
 
    const hasOldVisibility =
      actor.getFlag(MODULE_ID, "visibility") !== undefined;
 
    if (!hasOldCard && !hasOldVisibility) continue;
 
    try {
      await loadPrivateCard(actor);
      migrated++;
    } catch (error) {
      console.error(
        `NPC Cards | Could not migrate ${actor.name}`,
        error
      );
    }
  }
 
  if (migrated > 0) {
    ui.notifications.info(
      `${migrated} NPC card(s) migrated.`
    );
  }
}
 
 
/* =====================================================
   SAVE EDITOR FORM
===================================================== */
 
async function saveEditorForm(app, form) {
  if (!form) {
    throw new Error("Could not find the NPC Card editor form.");
  }
 
  const read = (root, selector) => root.querySelector(selector);
 
  const sections = [
    ...form.querySelectorAll("[data-section-id]")
  ].map(element => ({
    id: element.dataset.sectionId,
    title: read(element, '[name="section-title"]')?.value ?? "",
    text: read(element, '[name="section-text"]')?.value ?? "",
    public: read(element, '[name="section-public"]')?.checked ?? true
  }));
 
  const stats = Object.fromEntries(
    STAT_KEYS.map(key => [
      key,
      read(form, `[name="showStat-${key}"]`)?.checked ?? true
    ])
  );
 
  const card = {
    displayName: (read(form, '[name="displayName"]')?.value ?? "").trim(),
    subtitle: (read(form, '[name="subtitle"]')?.value ?? "").trim(),
    design: resolveDesign(read(form, 'input[name="design"]:checked')?.value),
 
    sections,
    stats
  };
 
  await savePrivateCard(app.actor, card);
}
 
 
/* =====================================================
   DM NPC CARD EDITOR
===================================================== */
 
class NpcCardEditorApp extends foundry.applications.api.HandlebarsApplicationMixin(
  foundry.applications.api.ApplicationV2
) {
  constructor(actor, options = {}) {
    super({ id: `npc-card-editor-${actor.id}`, ...options });
    this.actor = actor;
  }
 
  static DEFAULT_OPTIONS = {
    classes: ["npc-cards", "npc-card-editor-app"],
    tag: "form",
 
    window: {
      icon: "fa-solid fa-id-card",
      title: "NPC Card Editor",
      resizable: true
    },
 
    position: {
      width: 640,
      height: 800
    },
 
    actions: {
      saveChanges: NpcCardEditorApp.saveChanges,
      previewCard: NpcCardEditorApp.previewCard
    }
  };
 
  static PARTS = {
    form: {
      template: `modules/${MODULE_ID}/templates/npc-card-visibility.hbs`
    }
  };
 
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const card = await loadPrivateCard(this.actor);
 
    return {
      ...context,
 
      card: {
        displayName: card.displayName,
        subtitle: card.subtitle
      },
 
      designs: DESIGN_META.map(design => ({
        id: design.id,
        label: design.label,
        blurb: design.blurb,
        checked: design.id === card.design
      })),
 
      sections: card.sections,
 
      visibility: {
        stats: Object.fromEntries(
          STAT_KEYS.map(key => [
            key,
            card.stats[key] !== false
          ])
        )
      }
    };
  }
 
  // Save and close.
  static async saveChanges(event, target) {
    event.preventDefault();
 
    try {
      await saveEditorForm(this, target.closest("form"));
 
      ui.notifications.info("NPC Card saved.");
      await this.close();
 
    } catch (error) {
      console.error("NPC Cards | Save failed", error);
      ui.notifications.error("Could not save the NPC Card.");
    }
  }
 
  // Save, keep the editor open, and show the card the way players see it.
  static async previewCard(event, target) {
    event.preventDefault();
 
    try {
      await saveEditorForm(this, target.closest("form"));
 
      ui.notifications.info("NPC Card saved.");
      openApp(NpcPlayerCardApp, this.actor);
 
    } catch (error) {
      console.error("NPC Cards | Preview failed", error);
      ui.notifications.error("Could not save the NPC Card.");
    }
  }
}
 
 
/* =====================================================
   PLAYER NPC CARD
===================================================== */
 
class NpcPlayerCardApp extends foundry.applications.api.HandlebarsApplicationMixin(
  foundry.applications.api.ApplicationV2
) {
  constructor(actor, options = {}) {
    super({ id: `npc-card-player-${actor.id}`, ...options });
    this.actor = actor;
  }
 
  static DEFAULT_OPTIONS = {
    classes: ["npc-cards", "npc-card-player-app"],
 
    window: {
      icon: "fa-solid fa-id-card",
      title: "NPC Card",
      resizable: true,
      controls: [
        {
          action: "editCard",
          icon: "fa-solid fa-pen-to-square",
          label: "Edit NPC Card",
          visible: () => game.user.isGM
        }
      ]
    },
 
    position: {
      width: 1000,
      height: 760
    },
 
    actions: {
      editCard: NpcPlayerCardApp.editCard
    }
  };
 
  static PARTS = {
    card: {
      template: `modules/${MODULE_ID}/templates/npc-card-player.hbs`
    }
  };
 
  get title() {
    const card = this.actor.getFlag(MODULE_ID, "publicCard") ?? {};
    return card.displayName?.trim() || this.actor.name;
  }
 
  static async editCard() {
    if (!game.user.isGM) return;
    openApp(NpcCardEditorApp, this.actor);
  }
 
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
 
    const actor = this.actor;
    const card = actor.getFlag(MODULE_ID, "publicCard") ?? {};
 
    const statVisibility = {
      ...DEFAULT_STATS,
      ...(card.stats ?? {})
    };
 
    const abilities = actor.system?.abilities ?? {};
 
    const stats = ABILITIES
      .filter(stat => statVisibility[stat.key] !== false)
      .map(stat => {
        const value = abilities[stat.key]?.value ?? "—";
 
        return {
          key: stat.key,
          label: stat.label,
          value,
          mod: formatModifier(value)
        };
      });
 
    const hp = actor.system?.attributes?.hp ?? {};
    const ac = actor.system?.attributes?.ac ?? {};
 
    const prof = actor.system?.attributes?.prof;
 
    const hpValue = Number(hp.value);
    const hpMax = Number(hp.max);
 
    const hpPercent =
      Number.isFinite(hpValue) && Number.isFinite(hpMax) && hpMax > 0
        ? Math.max(0, Math.min(100, Math.round((hpValue / hpMax) * 100)))
        : 100;
 
    const sections = (card.sections ?? [])
      .filter(section => section.text?.trim())
      .map(section => ({
        ...section,
        paragraphs: toParagraphs(section.text)
      }));
 
    const design = resolveDesign(card.design);
 
    const showAC = statVisibility.ac !== false;
    const showHP = statVisibility.hp !== false;
    const showProf = statVisibility.prof !== false;
 
    return {
      ...context,
 
      actorName: card.displayName?.trim() || actor.name,
      subtitle: card.subtitle?.trim() ?? "",
      portrait: actor.img,
 
      design,
      ...designFlags(design),
 
      stats,
 
      showAC,
      showHP,
      showProf,
 
      showAnyDefense: showAC || showHP,
      showAnyStat: stats.length > 0 || showAC || showHP || showProf,
      showAnyBadge: showProf || showAC || showHP,
 
      hasSections: sections.length > 0,
 
      proficiency:
        prof === undefined || prof === null
          ? "—"
          : `+${prof}`,
 
      armorClass: ac.value ?? "—",
      hitPoints: hp.value ?? "—",
      maxHitPoints: hp.max ?? "—",
      hpPercent,
 
      sections,
 
      classicLeftSections: sections.slice(0, 1),
      classicRightSections: sections.slice(1),
 
      modernSections: sections,
 
      bookSections: sections
    };
  }
 
  _onRender(context, options) {
    super._onRender?.(context, options);
 
    // Lets the stylesheet tint the window itself (dark designs, etc.).
    this.element.dataset.npcDesign = context.design;
 
    // Give each design a sensible window size the first time it shows up,
    // but never fight the user's own resizing afterwards.
    if (this._appliedDesign !== context.design) {
      this._appliedDesign = context.design;
 
      const size = DESIGN_META.find(
        meta => meta.id === context.design
      )?.window;
 
      if (size) this.setPosition(size);
    }
  }
}
 
 
/* =====================================================
   LIVE REFRESH
   Open player cards update the moment the GM saves the card,
   or an actor's stats / portrait / name change.
===================================================== */
 
function registerLiveRefresh() {
  Hooks.on("updateActor", (actor, changes) => {
    const relevant =
      changes.system ||
      changes.img ||
      changes.name ||
      changes.flags?.[MODULE_ID];
 
    if (!relevant) return;
 
    const app = findOpenApp(NpcPlayerCardApp, actor);
    if (app) app.render();
  });
}
 
 
/* =====================================================
   PLAYER CARD REDIRECT
===================================================== */
 
function registerPlayerCardRedirect(OfficialNPCSheet) {
  const redirectingSheets = new WeakSet();
 
  Hooks.on("renderApplicationV2", app => {
    if (game.user.isGM) return;
    if (!(app instanceof OfficialNPCSheet)) return;
    if (app.actor?.type !== "npc") return;
    if (redirectingSheets.has(app)) return;
 
    redirectingSheets.add(app);
 
    const actor = app.actor;
 
    Promise.resolve(app.close())
      .then(() => {
        return openApp(NpcPlayerCardApp, actor);
      })
      .catch(error => {
        console.error(
          "NPC Cards | Could not open player card",
          error
        );
      })
      .finally(() => {
        redirectingSheets.delete(app);
      });
  });
}
 
 
/* =====================================================
   REGISTER NPC CARD SHEET
===================================================== */
 
export function registerDnd5eNpcCardSheet() {
  console.log("NPC Cards | Starting registration");
 
  const OfficialNPCSheet =
    game.dnd5e.applications.actor.NPCActorSheet;
 
  class NpcCardIntegratedSheet extends OfficialNPCSheet {
 
    static DEFAULT_OPTIONS = foundry.utils.mergeObject(
      OfficialNPCSheet.DEFAULT_OPTIONS,
      {
        actions: {
          openCardEditor:
            NpcCardIntegratedSheet.openCardEditor,
          openCardPreview:
            NpcCardIntegratedSheet.openCardPreview
        }
      },
      { inplace: false }
    );
 
    static async openCardEditor(event, target) {
      openApp(NpcCardEditorApp, this.actor);
    }
 
    static async openCardPreview(event, target) {
      openApp(NpcPlayerCardApp, this.actor);
    }
 
    async _preparePartContext(partId, context, options) {
      const partContext = await super._preparePartContext(
        partId,
        context,
        options
      );
 
      if (partId === "npcCard") {
        return {
          ...partContext,
          isGM: game.user.isGM
        };
      }
 
      return partContext;
    }
  }
 
  NpcCardIntegratedSheet.PARTS = {
    ...OfficialNPCSheet.PARTS,
 
    npcCard: {
      container: {
        classes: ["tab-body"],
        id: "tabs"
      },
 
      template:
        `modules/${MODULE_ID}/templates/npc-card-tab.hbs`,
 
      scrollable: [""]
    }
  };
 
  NpcCardIntegratedSheet.TABS = [
    ...OfficialNPCSheet.TABS,
    {
      tab: "npcCard",
      label: "NPC CARD",
      icon: "fas fa-id-card"
    }
  ];
 
  foundry.applications.apps.DocumentSheetConfig.registerSheet(
    foundry.documents.Actor,
    MODULE_ID,
    NpcCardIntegratedSheet,
    {
      types: ["npc"],
      makeDefault: false,
      label: "D&D 5e NPC Sheet + NPC Card"
    }
  );
 
  registerPlayerCardRedirect(OfficialNPCSheet);
  registerLiveRefresh();
 
  Hooks.once("ready", () => {
    migrateLegacyNPCs().catch(error => {
      console.error(
        "NPC Cards | Migration failed",
        error
      );
    });
  });
 
  console.log("NPC Cards | Integrated sheet registered!");
}
 