"use strict";
const xs = "http://www.w3.org/2001/XMLSchema-instance";
const byId = id => document.getElementById(id);
const parser = new DOMParser();
const serializer = new XMLSerializer();

const itemsById = new Map(catalogData.map(item => [item.id, item]));
const qualityCategories = new Set(["-79", "-75", "-80", "-81", "-4", "-5", "-6", "-17", "-18", "-23", "-26"]);
const qualityNames = { 0: "Normal", 1: "Prata", 2: "Ouro", 4: "Irídio" };
const catalogOrder = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });
const wikiIconUses = new Map();
for (const item of catalogData) {
  wikiIconUses.set(item.icon, (wikiIconUses.get(item.icon) || 0) + 1);
}
const categoryNames = new Map([
  ["-79", "Frutas"], ["-75", "Vegetais"], ["-74", "Sementes e mudas"],
  ["-80", "Flores"], ["-81", "Itens de coleta"], ["-7", "Pratos preparados"],
  ["-26", "Produtos artesanais"], ["-5", "Ovos"], ["-6", "Leites"],
  ["-18", "Produtos animais"], ["-17", "Outros produtos da fazenda"],
  ["-4", "Peixes"], ["-21", "Iscas"], ["-22", "Anzóis e acessórios de pesca"],
  ["-23", "Conchas e corais"], ["-2", "Gemas"], ["-12", "Minerais"],
  ["-15", "Minérios, carvão e barras"], ["-16", "Recursos de construção"],
  ["-27", "Produtos de árvores"], ["-28", "Itens de monstros"],
  ["-19", "Fertilizantes"], ["-24", "Caminhos"], ["-8", "Equipamentos de fazenda"],
  ["-20", "Recicláveis"], ["-999", "Objetos diversos"]
]);
for (const [index, sheet] of Object.values(sheets).entries()) {
  if (!sheet) continue;
  sheet.css = "--item-sheet-" + index;
  document.documentElement.style.setProperty(sheet.css, 'url("data:image/png;base64,' + sheet.data + '")');
}
let active = null;
let loadNumber = 0;
let selected = "613";
let selectedSlot = -1;
let manualDestination = false;
let destination = -1;

function child(node, name) {
  return Array.from(node?.children || []).find(element => element.localName === name);
}

function field(node, name) {
  return child(node, name)?.textContent || "";
}

function showSaveSummary(save) {
  const root = save.xml.documentElement;
  const season = new Map([["spring", "Primavera"], ["summer", "Verão"], ["fall", "Outono"], ["winter", "Inverno"]])
    .get((field(root, "currentSeason") || field(save.player, "seasonForSaveGame")).toLowerCase());
  const day = field(root, "dayOfMonth") || field(save.player, "dayOfMonthForSaveGame");
  const year = field(root, "year") || field(save.player, "yearForSaveGame");
  const money = field(save.player, "money");
  const date = [day && "Dia " + day, season, year && "Ano " + year].filter(Boolean).join(" · ");
  const facts = [
    ["Jogador", field(save.player, "name")],
    ["Fazenda", field(save.player, "farmName")],
    ["Data no jogo", date],
    ["Dinheiro", /^\d+$/.test(money) ? new Intl.NumberFormat("pt-BR").format(BigInt(money)) + " ouros" : ""]
  ];
  byId("save-facts").replaceChildren(...facts.map(([label, value]) => {
    const row = document.createElement("div");
    const term = document.createElement("dt");
    const description = document.createElement("dd");
    term.textContent = label;
    description.textContent = value || "—";
    row.append(term, description);
    return row;
  }));
  byId("save-summary").hidden = false;
}

function countQuestItems(items) {
  const counts = new Map();
  for (const item of items) {
    const type = item.getAttributeNS(xs, "type");
    const id = field(item, "itemId");
    const quantity = Number(field(item, "stack"));
    if (!["Object", "ColoredObject"].includes(type) || !id ||
        field(item, "isRecipe") === "true" || field(item, "bigCraftable") === "true" ||
        !Number.isSafeInteger(quantity) || quantity < 1) continue;
    const key = id.startsWith("(O)") ? id : "(O)" + id;
    counts.set(key, (counts.get(key) || 0) + quantity);
  }
  return counts;
}

function farmQuestStorage(save) {
  const locations = Array.from(child(save.xml.documentElement, "locations")?.children || []);
  const farm = locations.find(location => field(location, "name") === "Farm");
  const areas = locations.filter(location => ["Farm", "FarmHouse", "Greenhouse"].includes(field(location, "name")));
  for (const building of Array.from(child(farm, "buildings")?.children || [])) {
    const interior = child(building, "indoors");
    if (interior && !empty(interior)) areas.push(interior);
  }
  const chests = [];
  for (const area of areas) {
    for (const entry of Array.from(child(area, "objects")?.children || [])) {
      const object = child(entry, "value")?.firstElementChild;
      if (object?.getAttributeNS(xs, "type") !== "Chest" || field(object, "giftbox") === "true" ||
          field(object, "playerChest") === "false" || field(object, "fridge") === "true") continue;
      const items = child(object, "items");
      if (!items) continue;
      const tile = child(child(entry, "key"), "Vector2");
      const caption = area === farm ? "Fazenda" : field(area, "name") || "Construção";
      const position = field(tile, "X") && field(tile, "Y") ? " (" + field(tile, "X") + ", " + field(tile, "Y") + ")" : "";
      chests.push({ label: caption + position, counts: countQuestItems(items.children) });
    }
  }
  return chests;
}

function questAvailability(quest, backpack, chests) {
  if (quest.getAttributeNS(xs, "type") !== "ItemDeliveryQuest" || field(quest, "completed") === "true") return null;
  const item = field(quest, "item");
  if (!item || (item.startsWith("(") && !item.startsWith("(O)"))) return null;
  const key = item.startsWith("(O)") ? item : "(O)" + item;
  const required = Number(field(quest, "number"));
  if (!Number.isSafeInteger(required) || required < 1) return null;
  const carried = backpack.get(key) || 0;
  const sources = chests.filter(chest => chest.counts.has(key));
  const stored = sources.reduce((sum, chest) => sum + chest.counts.get(key), 0);
  return { required, carried, stored, ready: carried + stored >= required,
    locations: sources.map(chest => chest.label + " ×" + chest.counts.get(key)).join(" · ") };
}

function showQuestLog(save) {
  const quests = Array.from(child(save.player, "questLog")?.children || [])
    .filter(quest => quest.localName === "Quest" && field(quest, "destroy") !== "true");
  const backpack = countQuestItems(slots(save));
  const chests = farmQuestStorage(save);
  byId("quest-count").textContent = quests.length
    ? quests.filter(quest => field(quest, "completed") !== "true").length + " de " + quests.length + " missões no diário por concluir."
    : "O diário deste save está vazio.";
  byId("quest-list").replaceChildren(...quests.map(quest => {
    const entry = document.createElement("details");
    entry.className = "quest-entry";
    const title = document.createElement("summary");
    title.textContent = field(quest, "questTitle") || field(quest, "_questTitle") ||
      (field(quest, "id") ? "Missão " + field(quest, "id") : "Missão sem título");
    const availability = questAvailability(quest, backpack, chests);
    if (availability?.ready) {
      const badge = document.createElement("span");
      badge.className = "quest-ready";
      badge.textContent = availability.carried >= availability.required ? "Na mochila" : "Separe nos baús";
      title.append(badge);
    }
    const content = document.createElement("div");
    content.className = "quest-detail";
    const facts = document.createElement("dl");
    const reward = Number(field(quest, "moneyReward"));
    const days = Number(field(quest, "daysLeft"));
    for (const [label, value] of [
      ["Descrição", field(quest, "_questDescription") || field(quest, "questDescription")],
      ["Objetivo", field(quest, "_currentObjective") || field(quest, "currentObjective")],
      ["Itens disponíveis", availability ? (availability.carried + availability.stored) + " de " +
        availability.required + " · Mochila: " + availability.carried + " · Baús: " + availability.stored : ""],
      ["Baús com o item", availability?.locations || ""],
      ["Estado", field(quest, "completed") === "true" ? "Concluída" : "Pendente"],
      ["Destinatário", field(quest, "target")],
      ["Prazo", days > 0 ? days + (days === 1 ? " dia restante" : " dias restantes") : ""],
      ["Recompensa", reward > 0 ? new Intl.NumberFormat("pt-BR").format(reward) + " ouros" : ""]
    ]) {
      if (!value) continue;
      const term = document.createElement("dt");
      const detail = document.createElement("dd");
      term.textContent = label;
      detail.textContent = value;
      facts.append(term, detail);
    }
    content.append(facts);
    entry.append(title, content);
    return entry;
  }));
}

const editorTabs = [byId("inventory-tab"), byId("quest-tab")];
function selectEditorTab(index, focus = false) {
  if (index === 1 && active) showQuestLog(active);
  editorTabs.forEach((tab, position) => {
    const selectedTab = index === position;
    tab.setAttribute("aria-selected", String(selectedTab));
    tab.tabIndex = selectedTab ? 0 : -1;
    byId(tab.getAttribute("aria-controls")).hidden = !selectedTab;
    if (selectedTab && focus) tab.focus();
  });
}
editorTabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectEditorTab(index));
  tab.addEventListener("keydown", event => {
    let next;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = editorTabs.length - 1;
    else if (event.key === "ArrowLeft" || event.key === "ArrowRight") next = 1 - index;
    else return;
    event.preventDefault();
    selectEditorTab(next, true);
  });
});

function empty(slot) {
  return slot.getAttributeNS(xs, "nil") === "true";
}

function parseSave(raw) {
  const xml = parser.parseFromString(raw, "application/xml");
  if (xml.doctype || xml.documentElement.localName !== "SaveGame" || xml.getElementsByTagName("parsererror").length) {
    throw new Error("Abra um save principal válido do Stardew Valley.");
  }
  const player = child(xml.documentElement, "player");
  const items = child(player, "items");
  const unlocked = Number(field(player, "maxItems"));
  if (!items || !Number.isInteger(unlocked) || unlocked < 1 ||
      unlocked > items.children.length || Array.from(items.children).some(slot => slot.localName !== "Item")) {
    throw new Error("O formato da mochila deste save não foi reconhecido.");
  }
  return { xml, player, items, unlocked };
}

function slots(save = active) {
  return Array.from(save.items.children).slice(0, save.unlocked);
}

function stackable(slot) {
  return slot.getAttributeNS(xs, "type") === "Object" &&
    field(slot, "bigCraftable") === "false" && field(slot, "isRecipe") === "false" &&
    /^[0-9]+$/.test(field(slot, "itemId")) && Number(field(slot, "stack")) > 1;
}

function currentChoice() {
  return active.catalog.get(selected);
}

function itemIcon(item, useWiki = false, size = 24) {
  const icon = document.createElement("span");
  icon.className = "icon";
  icon.style.width = icon.style.height = icon.style.flexBasis = size + "px";
  icon.setAttribute("aria-hidden", "true");
  const sheet = sheets[item?.texture];
  if (sheet && item.rect) {
    const { x, y, width, height } = item.rect;
    const scale = size / Math.max(width, height);
    const tile = document.createElement("span");
    tile.style.display = "block";
    tile.style.width = width * scale + "px";
    tile.style.height = height * scale + "px";
    tile.style.backgroundImage = "var(" + sheet.css + ")";
    tile.style.backgroundSize = sheet.width * scale + "px " + sheet.height * scale + "px";
    tile.style.backgroundPosition = -x * scale + "px " + -y * scale + "px";
    tile.style.backgroundRepeat = "no-repeat";
    icon.style.display = "inline-grid";
    icon.style.placeItems = "center";
    icon.append(tile);
    return icon;
  }
  if (sheet && Number.isInteger(item.sprite) && item.sprite >= 0) {
    const columns = Math.floor(sheet.width / 16);
    const x = item.sprite % columns;
    const y = Math.floor(item.sprite / columns);
    if ((y + 1) * 16 <= sheet.height) {
      icon.style.backgroundImage = "var(" + sheet.css + ")";
      icon.style.backgroundSize = sheet.width * size / 16 + "px " + sheet.height * size / 16 + "px";
      icon.style.backgroundPosition = -x * size + "px " + -y * size + "px";
    }
  }
  if (useWiki && navigator.onLine && item?.icon && wikiIconUses.get(item.icon) === 1) {
    const wiki = new Image(size, size);
    wiki.alt = "";
    wiki.referrerPolicy = "no-referrer";
    wiki.onload = () => { icon.style.backgroundImage = "none"; icon.replaceChildren(wiki); };
    wiki.src = "https://stardewvalleywiki.com/mediawiki/images/en/" + item.icon;
  }
  return icon;
}

function normalize(value) {
  return value.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

function renderCatalog() {
  const query = normalize(byId("search").value.trim());
  const entries = Array.from(active.catalog).filter(([key, item]) =>
    !query || normalize(item.label + " " + (item.name || "") + " " + (item.id || key)).includes(query));
  const groups = new Map();
  for (const [key, item] of entries) {
    const category = categoryNames.get(item.category) || (item.type === "Arch" ? "Artefatos" : "Outros itens");
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push([key, item]);
  }
  function makeRow([key, item]) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "result";
    button.setAttribute("aria-pressed", String(key === selected));
    const id = document.createElement("small");
    id.className = "id-badge";
    id.textContent = "ID " + item.id;
    button.append(itemIcon(item), document.createTextNode(item.label));
    if (item.id) button.append(id);
    button.addEventListener("click", () => {
      if (selected !== key) {
        byId("add-quality").value = "0";
        destination = -1;
      }
      selected = key;
      byId("quantity").value = item.suggested || 1;
      for (const row of byId("catalog").querySelectorAll(".result")) row.setAttribute("aria-pressed", String(row === button));
      showSelection();
      refreshPreview();
    });
    return button;
  }
  const catalog = byId("catalog");
  const sections = Array.from(groups).sort(([a], [b]) => {
    if (a === "Frutas") return -1;
    if (b === "Frutas") return 1;
    return a.localeCompare(b, "pt-BR");
  }).map(([category, items]) => {
    const section = document.createElement("details");
    const heading = document.createElement("summary");
    const count = document.createElement("small");
    count.textContent = items.length;
    heading.append(category, count);
    section.open = Boolean(query) || category === "Frutas" || items.some(([key]) => key === selected);
    items.sort(([keyA, a], [keyB, b]) =>
      catalogOrder.compare(a.label, b.label) || catalogOrder.compare(keyA, keyB));
    section.append(heading, ...items.map(makeRow));
    return section;
  });
  catalog.replaceChildren(...sections);
  byId("result-count").textContent = !entries.length ? "Nenhum item encontrado." :
    entries.length + (entries.length === 1 ? " item" : " itens") + " em " + groups.size +
    (groups.size === 1 ? " categoria." : " categorias.");
}

function showSelection() {
  const item = currentChoice();
  const quality = byId("add-quality");
  quality.disabled = !item.basic || !qualityCategories.has(item.category);
  if (quality.disabled) {
    quality.value = item.template ? field(item.template, "quality") : "0";
    if (!quality.value) quality.value = "0";
  }
  const preview = byId("selected-item");
  preview.replaceChildren(itemIcon(item, true, 40), document.createTextNode(item.label));
  if (item.id) {
    const badge = document.createElement("small");
    badge.className = "id-badge";
    badge.textContent = "ID " + item.id;
    preview.append(badge);
  }
}

function compatibleStack(slot, choice, quality) {
  if (!choice.basic) return slot === choice.template;
  return slot.getAttributeNS(xs, "type") === "Object" &&
    field(slot, "itemId") === choice.id && field(slot, "quality") === quality &&
    field(slot, "bigCraftable") === "false" && field(slot, "isRecipe") === "false" &&
    field(slot, "questItem") !== "true";
}

function destinationCapacity(slot, choice, quality) {
  if (empty(slot)) return 999;
  if (!compatibleStack(slot, choice, quality)) return 0;
  const quantity = Number(field(slot, "stack"));
  return Number.isInteger(quantity) && quantity > 0 ? Math.max(0, 999 - quantity) : 0;
}

function planAddition(choice, amount, quality = "0") {
  if (!choice || !Number.isInteger(amount) || amount < 1 || amount > 35964) {
    throw new Error("Informe uma quantidade inteira de 1 a 35.964.");
  }
  const available = slots();
  if (manualDestination) {
    if (destination < 0) throw new Error("Clique em um slot vazio ou em uma pilha compatível.");
    const slot = available[destination];
    const capacity = destinationCapacity(slot, choice, quality);
    if (!capacity) throw new Error("Este slot não aceita o item ou a qualidade selecionada.");
    if (amount > capacity) throw new Error("Este slot comporta mais " + capacity + " unidade(s).");
    const create = empty(slot);
    return [{ index: destination, quantity: create ? amount : Number(field(slot, "stack")) + amount, create }];
  }
  const changes = [];
  let left = amount;
  // Only merge stacks of the same simple item and quality.
  if (choice.basic) {
    available.forEach((slot, index) => {
      const quantity = Number(field(slot, "stack"));
      if (left && compatibleStack(slot, choice, quality) &&
          Number.isInteger(quantity) && quantity > 0 && quantity < 999) {
        const add = Math.min(left, 999 - quantity);
        changes.push({ index, quantity: quantity + add, create: false });
        left -= add;
      }
    });
  } else {
    const index = available.indexOf(choice.template);
    const quantity = Number(field(choice.template, "stack"));
    const add = Math.min(left, Math.max(0, 999 - quantity));
    if (index >= 0 && add) {
      changes.push({ index, quantity: quantity + add, create: false });
      left -= add;
    }
  }
  available.forEach((slot, index) => {
    if (!left || !empty(slot)) return;
    const add = Math.min(left, 999);
    changes.push({ index, quantity: add, create: true });
    left -= add;
  });
  if (left) throw new Error("Faltam espaços livres para essa quantidade.");
  return changes;
}

function makeBasic(choice, quality) {
  const node = active.xml.createElement("Item");
  node.setAttributeNS(xs, "xsi:type", "Object");
  const fields = {
    isLostItem: false, category: choice.category, hasBeenInInventory: true, name: choice.name,
    parentSheetIndex: choice.id, itemId: choice.id, specialItem: false, isRecipe: false,
    quality, stack: 1, SpecialVariable: 0, owner: 0, type: choice.type, canBeSetDown: true,
    canBeGrabbed: true, isSpawnedObject: false, questItem: false, isOn: true, fragility: 0,
    price: choice.price, edibility: choice.edibility, bigCraftable: false, setOutdoors: false,
    setIndoors: false, readyForHarvest: false, showNextIndex: false, flipped: false, isLamp: false,
    minutesUntilReady: 0, uses: 0, destroyOvernight: false
  };
  for (const [name, value] of Object.entries(fields)) {
    const element = active.xml.createElement(name);
    element.textContent = String(value);
    node.append(element);
  }
  return node;
}

function applyEdits(edits) {
  for (const { before, after } of edits) active.items.replaceChild(after, before);
  active.history.push(edits);
  render();
}

function canAddToSlot(slot) {
  return slot?.getAttributeNS(xs, "type") === "Object" &&
    field(slot, "bigCraftable") === "false" && field(slot, "isRecipe") === "false" &&
    field(slot, "questItem") !== "true" && field(slot, "specialItem") !== "true" &&
    /^\d+$/.test(field(slot, "stack")) && Number(field(slot, "stack")) >= 1 &&
    (Number(field(slot, "stack")) > 1 || itemsById.has(field(slot, "itemId")));
}

function refreshSlotActions() {
  const slot = slots()[selectedSlot];
  byId("slot-form").hidden = !slot || empty(slot);
  const canAdd = canAddToSlot(slot);
  byId("slot-add").hidden = byId("slot-quantity-label").hidden = !canAdd;
  byId("slot-quantity").disabled = !canAdd;
  if (canAdd) byId("slot-quantity").value = field(slot, "stack");
}

function decorativeFloor(slot) {
  const texture = "Maps/walls_and_floors";
  const sheet = sheets[texture];
  const source = child(slot, "sourceRect");
  const rect = { x: Number(field(source, "X")), y: Number(field(source, "Y")),
    width: Number(field(source, "Width")), height: Number(field(source, "Height")) };
  const valid = sheet && Object.values(rect).every(Number.isInteger) && rect.x >= 0 && rect.y >= 0 &&
    rect.width > 0 && rect.height > 0 && rect.x + rect.width <= sheet.width && rect.y + rect.height <= sheet.height;
  return {
    label: "Piso",
    texture,
    rect: valid ? rect : { x: 224, y: 464, width: 28, height: 26 },
    illustrative: !valid
  };
}

function describeSlot(slot) {
  const type = slot.getAttributeNS(xs, "type");
  const id = field(slot, "itemId");
  const isFloor = type === "Wallpaper" && (field(slot, "isFloor") === "true" || field(slot, "name") === "Flooring");
  const data = isFloor ? decorativeFloor(slot) :
    type === "Object" ? itemsById.get(id) :
    equipment[type === "MeleeWeapon" ? "(W)" + id : "(T)" + id];
  const name = data?.label || field(slot, "name") || id || "Item";
  const quantity = Number(field(slot, "stack")) || 1;
  const quality = Number(field(slot, "quality")) ? qualityNames[field(slot, "quality")] : "";
  return { data, id, name, quantity, quality, type, isFloor };
}

function slotIcon(data, name, size) {
  if (data) return itemIcon(data, false, size);
  const fallback = document.createElement("span");
  fallback.className = "slot-fallback";
  fallback.textContent = name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("").toUpperCase();
  return fallback;
}

function showSlotDetails(slot) {
  const details = byId("slot-details");
  if (!slot || empty(slot)) {
    details.textContent = slot ? "Slot " + (selectedSlot + 1) + " · Vazio" : "Selecione um slot para ver os detalhes.";
    return;
  }
  const { data, id, name, quantity, quality, type, isFloor } = describeSlot(slot);
  const head = document.createElement("div");
  head.className = "detail-head";
  const icon = document.createElement("div");
  icon.className = "detail-icon";
  icon.append(slotIcon(data, name, 48));
  const text = document.createElement("div");
  const slotLabel = document.createElement("span");
  slotLabel.className = "detail-slot";
  slotLabel.textContent = "Slot " + (selectedSlot + 1);
  const nameLabel = document.createElement("h3");
  nameLabel.className = "detail-name";
  nameLabel.textContent = name;
  text.append(slotLabel, nameLabel);
  head.append(icon, text);
  const facts = document.createElement("dl");
  facts.className = "detail-facts";
  for (const [label, value] of [
    ["Quantidade", quantity], ["ID", id],
    ["Qualidade", type === "Object" && field(slot, "quality") ? quality || "Normal" : ""],
    ["Categoria", isFloor ? "Pisos decorativos" : categoryNames.get(data?.category) || (type === "MeleeWeapon" ? "Arma" : data && type !== "Object" ? "Ferramenta" : "")],
    ["Ícone", data?.illustrative ? "Ilustrativo" : ""]
  ]) {
    if (!value) continue;
    const fact = document.createElement("div");
    const term = document.createElement("dt");
    const definition = document.createElement("dd");
    term.textContent = label;
    definition.textContent = value;
    fact.append(term, definition);
    facts.append(fact);
  }
  details.replaceChildren(head, facts);
}

function showStatus(message, error = false) {
  const status = byId("status");
  status.textContent = message;
  status.toggleAttribute("data-error", error);
}

function refreshPreview() {
  const inventory = byId("inventory");
  inventory.toggleAttribute("data-picking", manualDestination);
  const toggle = byId("choose-slot");
  toggle.setAttribute("aria-pressed", String(manualDestination));
  toggle.textContent = manualDestination ? "Usar destino automático" : "Escolher slot";
  const choice = currentChoice();
  const quality = byId("add-quality").value;
  const buttons = inventory.querySelectorAll(".bag-slot");
  const available = slots();
  buttons.forEach((button, index) => {
    button.removeAttribute("data-destination");
    button.toggleAttribute("data-eligible", manualDestination && destinationCapacity(available[index], choice, quality) > 0);
  });
  try {
    const changes = planAddition(choice, byId("quantity").valueAsNumber, quality);
    for (const change of changes) buttons[change.index]?.setAttribute("data-destination", "");
    byId("preview").textContent = (manualDestination ? "Destino escolhido: " : "Destino automático: ") +
      changes.map(change => "slot " + (change.index + 1)).join(", ") + ".";
    byId("add").disabled = false;
  } catch (error) {
    byId("preview").textContent = error.message;
    byId("add").disabled = true;
  }
}

function renderInventory(available) {
  const grid = byId("inventory");
  const keys = Array.from("1234567890-=").map(key => {
    const label = document.createElement("span");
    label.className = "bag-key";
    label.textContent = key;
    label.setAttribute("aria-hidden", "true");
    return label;
  });
  const buttons = available.map((slot, index) => {
    const { data, name, quantity, quality } = describeSlot(slot);
    const used = !empty(slot);
    const description = "Slot " + (index + 1) + " · " + (used ? quantity + " × " + name +
      (quality ? " · qualidade " + quality : "") : "Vazio");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "bag-slot";
    button.title = description;
    button.setAttribute("aria-label", description);
    button.setAttribute("aria-pressed", String(index === selectedSlot));
    if (used) {
      button.dataset.used = "";
      button.append(slotIcon(data, name, 32));
      for (const [className, value] of [["quality", quality ? "★" : ""], ["stack", quantity > 1 ? quantity : ""]]) {
        if (!value) continue;
        const marker = document.createElement("span");
        marker.className = className;
        marker.textContent = value;
        marker.setAttribute("aria-hidden", "true");
        button.append(marker);
      }
    }
    button.addEventListener("click", () => {
      if (manualDestination) {
        destination = index;
        refreshPreview();
        return;
      }
      selectedSlot = index;
      for (const [i, entry] of buttons.entries()) entry.setAttribute("aria-pressed", String(i === index));
      showSlotDetails(slot);
      refreshSlotActions();
    });
    return button;
  });
  grid.replaceChildren(...keys, ...buttons);
  showSlotDetails(available[selectedSlot]);
  refreshSlotActions();
}

function render() {
  active.catalog = new Map(catalogData.map(item => [item.id, { ...item, basic: true }]));
  const available = slots();
  for (const [index, slot] of available.entries()) {
    if (!stackable(slot) || field(slot, "questItem") === "true" ||
        itemsById.has(field(slot, "itemId"))) continue;
    active.catalog.set("slot-" + index, {
      label: (field(slot, "name") || field(slot, "itemId")) + " · slot " + (index + 1),
      template: slot, suggested: 1
    });
  }
  if (!active.catalog.has(selected)) selected = "613";
  renderCatalog();
  showSelection();
  renderInventory(available);
  byId("capacity").textContent = available.filter(empty).length + " livres de " + available.length + " slots desbloqueados";
  byId("download").disabled = byId("undo").disabled = !active.history.length;
  refreshPreview();
}

byId("file").addEventListener("change", async event => {
  const request = ++loadNumber;
  const file = event.target.files[0];
  active = null;
  byId("editor").hidden = true;
  byId("quest-panel").hidden = true;
  byId("editor-tabs").hidden = true;
  byId("save-summary").hidden = true;
  byId("save-facts").replaceChildren();
  if (!file) { showStatus(""); return; }
  showStatus("Lendo o save…");
  try {
    if (file.name === "SaveGameInfo" || file.name.endsWith("_old")) {
      throw new Error("Selecione o arquivo principal, com o mesmo nome da pasta.");
    }
    const raw = await file.text();
    if (request !== loadNumber) return;
    active = { ...parseSave(raw), name: file.name, history: [] };
    selected = "613";
    selectedSlot = -1;
    manualDestination = false;
    destination = -1;
    byId("add-quality").value = "0";
    byId("search").value = "";
    byId("quantity").value = 3;
    render();
    showSaveSummary(active);
    byId("editor-tabs").hidden = false;
    selectEditorTab(0);
    showStatus("Save aberto: " + file.name);
  } catch (error) {
    if (request === loadNumber) showStatus(error.message, true);
  }
});

byId("search").addEventListener("input", renderCatalog);
byId("quantity").addEventListener("input", refreshPreview);
byId("add-quality").addEventListener("change", refreshPreview);
byId("choose-slot").addEventListener("click", () => {
  manualDestination = !manualDestination;
  destination = -1;
  refreshPreview();
});
byId("form").addEventListener("submit", event => {
  event.preventDefault();
  const choice = currentChoice();
  const amount = byId("quantity").valueAsNumber;
  const quality = byId("add-quality").value;
  try {
    const changes = planAddition(choice, amount, quality);
    const available = slots();
    const edits = changes.map(({ index, quantity, create }) => {
      const before = available[index];
      const after = create
        ? choice.basic ? makeBasic(choice, quality) : choice.template.cloneNode(true)
        : before.cloneNode(true);
      child(after, "stack").textContent = String(quantity);
      return { index, before, after };
    });
    applyEdits(edits);
    showStatus(amount + " × " + choice.label + " adicionado(s) à cópia.");
  } catch (error) {
    showStatus(error.message, true);
  }
});

byId("slot-form").addEventListener("submit", event => {
  event.preventDefault();
  const source = slots()[selectedSlot];
  const amount = byId("slot-quantity").valueAsNumber;
  if (!canAddToSlot(source) || !Number.isInteger(amount) || amount < 1 || amount > 999) return;
  if (amount === Number(field(source, "stack"))) {
    showStatus("O slot já tem essa quantidade.");
    return;
  }
  const after = source.cloneNode(true);
  child(after, "stack").textContent = String(amount);
  applyEdits([{ before: source, after }]);
  showStatus("Slot " + (selectedSlot + 1) + " atualizado para " + amount + " unidade(s).");
});

byId("slot-remove").addEventListener("click", () => {
  const before = slots()[selectedSlot];
  if (!before || empty(before)) return;
  const after = active.xml.createElement("Item");
  after.setAttributeNS(xs, "xsi:nil", "true");
  applyEdits([{ before, after }]);
  showStatus("Item do slot " + (selectedSlot + 1) + " excluído da cópia. Você pode desfazer.");
});

byId("undo").addEventListener("click", () => {
  const edits = active.history.pop();
  if (!edits) return;
  for (const { before, after } of edits) active.items.replaceChild(before, after);
  render();
  showStatus("Última alteração desfeita.");
});

byId("download").addEventListener("click", () => {
  try {
    const xml = serializer.serializeToString(active.xml);
    const verification = parseSave(xml);
    if (verification.items.children.length !== active.items.children.length ||
        verification.unlocked !== active.unlocked) throw new Error("A validação do save falhou.");
    const url = URL.createObjectURL(new Blob([xml], { type: "application/octet-stream" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = active.name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    showStatus("Cópia gerada. Faça backup do original antes de substituir o save na pasta do jogo.");
  } catch (error) {
    showStatus(error.message, true);
  }
});
