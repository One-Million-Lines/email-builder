// Package-consumption tests for the BUILT library (dist/), not the source.
// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const distEsm = resolve(here, "../dist/email-builder.js");
const distCjs = resolve(here, "../dist/email-builder.cjs");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function installDom() {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "https://example.test/",
    pretendToBeVisual: true,
  });
  const w = dom.window;
  globalThis.window = w;
  globalThis.document = w.document;
  globalThis.HTMLElement = w.HTMLElement;
  globalThis.Node = w.Node;
  globalThis.Event = w.Event;
  globalThis.DOMParser = w.DOMParser;
  globalThis.InputEvent = w.InputEvent;
  globalThis.FocusEvent = w.FocusEvent;
  globalThis.CustomEvent = w.CustomEvent;
  globalThis.getComputedStyle = w.getComputedStyle.bind(w);
  globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 0);
  globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
  // localStorage (used by the store's autosave).
  Object.defineProperty(globalThis, "navigator", { value: w.navigator, configurable: true });
  globalThis.localStorage = w.localStorage;
  // jsdom lacks these; dnd-kit / responsive code may reference them.
  if (!w.ResizeObserver) {
    w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    globalThis.ResizeObserver = w.ResizeObserver;
  }
  if (!w.matchMedia) {
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  }
  globalThis.matchMedia = w.matchMedia;
  return dom;
}

test("ESM build exposes the public API", async () => {
  const mod = await import(distEsm);
  for (const name of [
    "EmailBuilder",
    "createEmailBuilder",
    "renderEmailHtml",
    "documentSchema",
    "templateRegistry",
    "registerPlugin",
    "imageUploaderPlugin",
    "aiAssistantPlugin",
    "buildCatalog",
    "applyAIResponse",
    "suggesterPlugin",
    "createSuggesterProvider",
    "voucherPlugin",
    "createVoucherProvider",
    "isVoucherAware",
  ]) {
    assert.ok(mod[name], `missing export: ${name}`);
  }
});

test("CommonJS build is requireable", () => {
  const require = createRequire(import.meta.url);
  const mod = require(distCjs);
  assert.equal(typeof mod.EmailBuilder, "function");
  assert.equal(typeof mod.createEmailBuilder, "function");
});

test("importing the package does not require browser globals (SSR-safe)", () => {
  // The builds were imported above with NO window/document defined. Reaching
  // this assertion proves module evaluation did not touch browser globals.
  assert.equal(typeof globalThis.window, "undefined");
});

test("renderEmailHtml turns a template document into HTML (pure, no DOM)", async () => {
  const { renderEmailHtml, templateRegistry, documentSchema } = await import(distEsm);
  assert.equal(typeof documentSchema.safeParse, "function", "documentSchema is a usable Zod schema");
  const tpl = templateRegistry.list()[0];
  assert.ok(tpl, "at least one template registered on import");
  const doc = tpl.build();
  const html = renderEmailHtml(doc);
  assert.equal(typeof html, "string");
  assert.match(html, /<table|<html|<!doctype/i);
});

test("renderEmailHtml handles legacy page fields and rejects malformed documents", async () => {
  const { renderEmailHtml, templateRegistry } = await import(distEsm);
  const doc = templateRegistry.list()[0].build();
  delete doc.version;
  delete doc.meta;
  delete doc.settings;

  const html = renderEmailHtml(doc);
  assert.match(html, /<title>Untitled email<\/title>/);
  assert.match(html, /class="email-container" width="600"/);
  assert.equal(doc.settings, undefined, "rendering does not mutate the source document");

  assert.match(renderEmailHtml(null), /^Invalid email template: expected a document object/);
  assert.match(renderEmailHtml({ modules: [] }), /^Invalid email template: theme/);
  assert.match(renderEmailHtml({ ...doc, settings: { width: -10 } }), /^Invalid email template: settings\.width/);
  doc.modules[0].children[0].style.link = { invalid: true };
  assert.match(renderEmailHtml(doc), /^Invalid email template: document contains unsupported field values/);
});

test("createEmailBuilder mounts a React editor and unmounts cleanly", async () => {
  installDom();
  const { createEmailBuilder, templateRegistry } = await import(distEsm);
  const container = document.createElement("div");
  document.body.appendChild(container);

  const doc = templateRegistry.list()[0].build();
  let changed = 0;
  const instance = createEmailBuilder({
    container,
    initialDocument: doc,
    onChange: () => changed++,
  });
  await sleep(250);

  assert.ok(container.children.length > 0, "editor rendered DOM into container");
  const live = instance.getDocument();
  assert.equal(typeof live.version, "string");
  assert.equal(typeof instance.exportHtml(), "string");
  assert.match(instance.exportJson(), /\{/);

  instance.destroy();
  await sleep(80);
  assert.equal(container.children.length, 0, "destroy() unmounts and clears the container");
});

test("plain custom HTML exposes only text for inline editing", async () => {
  installDom();
  const { createEmailBuilder, templateRegistry } = await import(distEsm);
  const container = document.createElement("div");
  document.body.appendChild(container);

  const doc = templateRegistry.list()[0].build();
  doc.modules[0] = {
    ...doc.modules[0],
    children: [],
    htmlOverride:
      '<table data-layout="kept"><tr><td><h2 style="color:#fff">Old heading</h2><a href="https://example.test/" onclick="window.hacked=true"><strong>Old link</strong></a></td></tr></table>',
  };
  delete doc.modules[0].editableSlots;
  doc.modules = [doc.modules[0]];

  const instance = createEmailBuilder({ container, initialDocument: doc });
  await sleep(250);

  const editors = container.querySelectorAll("[data-vt-custom-html-text]");
  assert.equal(editors.length, 2, "each meaningful text node becomes editable");
  assert.equal(editors[0].getAttribute("contenteditable"), "plaintext-only");
  assert.equal(
    container.querySelector("a")?.hasAttribute("onclick"),
    false,
    "event handlers are removed from the interactive preview"
  );

  editors[0].focus();
  editors[0].textContent = "New heading";
  editors[0].dispatchEvent(new window.InputEvent("input", { bubbles: true }));
  editors[0].dispatchEvent(new window.FocusEvent("blur"));
  await sleep(0);

  const changed = instance.getDocument().modules[0].htmlOverride;
  assert.match(changed, /<h2 style="color:#fff">New heading<\/h2>/);
  assert.match(changed, /data-layout="kept"/);
  assert.match(changed, /href="https:\/\/example\.test\/"/);
  assert.match(changed, /onclick="window\.hacked=true"/, "export source remains intact");
  assert.doesNotMatch(changed, /data-vt-custom-html-text/);

  instance.destroy();
  await sleep(80);
});

test("multiple instances coexist and clean up independently", async () => {
  installDom();
  const { createEmailBuilder } = await import(distEsm);
  const a = document.createElement("div");
  const b = document.createElement("div");
  document.body.append(a, b);

  const i1 = createEmailBuilder({ container: a });
  const i2 = createEmailBuilder({ container: b });
  await sleep(250);
  assert.ok(a.children.length > 0);
  assert.ok(b.children.length > 0);

  i1.destroy();
  await sleep(80);
  assert.equal(a.children.length, 0, "first instance cleaned up");
  assert.ok(b.children.length > 0, "second instance still mounted");
  i2.destroy();
});

test("shipped stylesheet is non-empty and includes utilities", () => {
  const css = readFileSync(resolve(here, "../dist/styles.css"), "utf8");
  assert.ok(css.length > 0);
  assert.match(css, /\.flex|\.grid|contenteditable/);
});

test("buildCatalog includes all registered modules with renderable samples", async () => {
  const { buildCatalog } = await import(distEsm);
  const catalog = buildCatalog();
  assert.ok(catalog.length > 0, "catalog has entries");
  // Every entry ships a concrete, renderable sample.
  for (const e of catalog) assert.ok(Array.isArray(e.sample.children), "sample has children");
  // Feature modules should be present.
  const feature = catalog.filter((e) => e.category === "feature");
  assert.ok(feature.length > 0, "feature modules present in catalog");
});

test("applyAIResponse validates, regenerates ids, and applies actions", async () => {
  const { templateRegistry, applyAIResponse, documentSchema } = await import(distEsm);
  const doc = templateRegistry.list()[0].build();
  const before = doc.modules.length;
  const sample = doc.modules[0];
  const res = {
    actions: [{ type: "insert_module", index: 0, module: sample }],
    text: "added a block",
  };
  const out = applyAIResponse(doc, res);
  assert.ok(out.ok, "response applied");
  assert.equal(out.result.document.modules.length, before + 1, "module inserted");
  // Inserted module gets a fresh id (no collision with the source module).
  assert.notEqual(out.result.document.modules[0].id, sample.id);
  assert.ok(documentSchema.safeParse(out.result.document).success, "result is valid");
});

test("applyAIResponse rejects an invalid document", async () => {
  const { applyAIResponse, templateRegistry } = await import(distEsm);
  const doc = templateRegistry.list()[0].build();
  const bad = applyAIResponse(doc, { document: { version: "1.0" } });
  assert.equal(bad.ok, false, "invalid document is rejected");
});

test("suggester provider maps a backend response to products", async () => {
  const { createSuggesterProvider } = await import(distEsm);

  const captured = {};
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    captured.url = String(url);
    return {
      ok: true,
      status: 200,
      text: async () =>
        // Wrap in array — the default transform handles bare arrays and {data:[]}
        JSON.stringify([{
          title: "Linen Tote Bag",
          final_price: "$39.00",
          old_price: "$59.00",
          description: "Heavyweight natural linen.",
          image: "https://img.test/tote.png",
          url: "https://shop.test/tote",
          rating: 4.5,
          idInShop: "TOTE-01",
        }]),
    };
  };

  try {
    const provider = createSuggesterProvider({ endpoint: "https://api.test/products/search" });
    const results = await provider.search("linen tote", "item");
    assert.ok(Array.isArray(results) && results.length === 1, "returns an array of results");
    const result = results[0];
    assert.equal(result.name, "Linen Tote Bag");
    assert.equal(result.finalPrice, "$39.00");
    assert.equal(result.oldPrice, "$59.00");
    assert.equal(result.image, "https://img.test/tote.png");
    assert.equal(result.link, "https://shop.test/tote");
    assert.equal(result.stars, 4.5);
    assert.match(captured.url, /[?&]q=linen(\+|%20)tote/, "query sent as ?q=");

    // Empty query short-circuits without a request.
    const empty = await provider.search("   ", "item");
    assert.ok(Array.isArray(empty) && empty.length === 0, "empty query returns empty array");
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("renderEmailHtml renders star glyphs when a grid shows stars", async () => {
  const { renderEmailHtml, templateRegistry } = await import(distEsm);
  // Find a template that contains a product grid.
  let doc, grid;
  for (const tpl of templateRegistry.list()) {
    const d = tpl.build();
    for (const m of d.modules) {
      const g = m.children.find((c) => c.type === "productGrid");
      if (g) {
        doc = d;
        grid = g;
        break;
      }
    }
    if (grid) break;
  }
  assert.ok(grid, "found a product grid template");
  grid.showStars = true;
  grid.products[0].stars = 4;
  const html = renderEmailHtml(doc);
  assert.match(html, /★/, "rendered HTML contains filled star glyphs");
});

test("recommendation markers wrap the product grid on a table row", async () => {
  const { renderEmailHtml, templateRegistry } = await import(distEsm);
  const doc = templateRegistry.list().map((tpl) => tpl.build()).find((candidate) =>
    candidate.modules.some((m) => m.children.some((c) => c.type === "productGrid"))
  );
  assert.ok(doc, "found a product grid template");
  const module = doc.modules.find((m) => m.children.some((c) => c.type === "productGrid"));
  const grid = module.children.find((c) => c.type === "productGrid");
  grid.columns = 2;
  grid.products = [grid.products[0], grid.products[0], grid.products[0]];
  module.data = { ...module.data, recommendations: { mode: "recommender" }, vtproduct: "vtpos01" };

  const dom = new JSDOM(renderEmailHtml(doc));
  const rows = dom.window.document.querySelectorAll("tr[reccs-editable]");
  assert.equal(rows.length, 2, "each product row carries the recommendation position");
  for (const row of rows) {
    assert.equal(row.getAttribute("vtproduct"), "vtpos01");
    assert.ok(row.children.length > 0);
    assert.ok([...row.children].every((cell) => cell.tagName === "TD" && cell.hasAttribute("reccs-item")));
  }
  assert.equal(dom.window.document.querySelectorAll("td[reccs-item]").length, 3);
  assert.equal(dom.window.document.querySelectorAll("td[reccs-editable]").length, 0);
  const emailTable = dom.window.document.querySelector("table.email-container");
  assert.ok(emailTable);
  assert.ok([...emailTable.tBodies[0].rows].every((row) => row.cells.length === 1),
    "product columns stay inside their own table, leaving other modules full width");
  assert.ok([...rows].every((row) => row.closest("table") !== emailTable));
});

test("new seasonal templates are registered and render VT markers", async () => {
  const { renderEmailHtml, templateRegistry } = await import(distEsm);
  const laborDay = templateRegistry.get("labor-day");
  const kidsLand = templateRegistry.get("kids-land");
  assert.ok(laborDay, "labor-day template registered");
  assert.ok(kidsLand, "kids-land template registered");

  const html = renderEmailHtml(laborDay.build());
  assert.match(html, /id="vt-preheader"/, "preheader id is rendered");
  assert.match(html, /vtw-info/, "shop info marker rendered");
  assert.match(html, /class="vtw-url"/, "shop url VT class rendered");
  assert.match(html, /<div vtproduct/, "product grid marker rendered");
  assert.match(html, /class="item-image"/, "product image marker rendered");
  assert.match(html, /class="item-title"/, "product title marker rendered");
  assert.match(html, /class="item-final_price final_price"/, "final price markers rendered");
  assert.match(html, /class="item-url"/, "product link marker rendered");
});

test("voucher provider maps a backend list to vouchers", async () => {
  const { createVoucherProvider } = await import(distEsm);
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    text: async () =>
      JSON.stringify({
        vouchers: [
          { id: "v1", title: "Welcome 10%", voucher_code: "WELCOME10" },
          { name: "Free shipping", code: "FREESHIP" },
          { coupon: "SAVE20" }, // title + id fall back to the code
        ],
      }),
  });
  try {
    const provider = createVoucherProvider({ endpoint: "https://api.test/vouchers" });
    const list = await provider.list();
    assert.equal(list.length, 3);
    assert.equal(list[0].code, "WELCOME10");
    assert.equal(list[0].title, "Welcome 10%");
    assert.equal(list[1].code, "FREESHIP");
    assert.equal(list[1].title, "Free shipping");
    assert.equal(list[2].code, "SAVE20");
    assert.equal(list[2].title, "SAVE20");
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("ecom.voucher module is registered and voucher-aware", async () => {
  const { buildCatalog, isVoucherAware } = await import(distEsm);
  const entry = buildCatalog().find((e) => e.type === "ecom.voucher");
  assert.ok(entry, "voucher module registered");
  assert.ok(isVoucherAware(entry.sample), "voucher module is voucher-aware");
  const code = entry.sample.children.find((c) => c.role === "voucherCode");
  assert.ok(code, "has a voucherCode text element");
});
