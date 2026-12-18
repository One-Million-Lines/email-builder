import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const distEsm = resolve(here, "../dist/email-builder.js");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Installs the browser globals before React and the built editor are imported. */
function installDom() {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "https://example.test/",
    pretendToBeVisual: true,
  });
  const { window } = dom;
  Object.defineProperty(window, "innerWidth", { value: 1400, configurable: true });

  globalThis.window = window;
  globalThis.document = window.document;
  globalThis.HTMLElement = window.HTMLElement;
  globalThis.HTMLInputElement = window.HTMLInputElement;
  globalThis.Node = window.Node;
  globalThis.Event = window.Event;
  globalThis.getComputedStyle = window.getComputedStyle.bind(window);
  globalThis.requestAnimationFrame = (callback) =>
    setTimeout(() => callback(Date.now()), 0);
  globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
  globalThis.localStorage = window.localStorage;
  Object.defineProperty(globalThis, "navigator", {
    value: window.navigator,
    configurable: true,
  });
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  globalThis.ResizeObserver = window.ResizeObserver;
  globalThis.matchMedia = window.matchMedia = () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  });
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
  return dom;
}

test("block search filters across every module category", async () => {
  installDom();
  const { createEmailBuilder, templateRegistry } = await import(distEsm);
  const container = document.createElement("div");
  document.body.appendChild(container);
  const instance = createEmailBuilder({
    container,
    initialDocument: templateRegistry.list()[0].build(),
  });
  await sleep(250);

  const input = container.querySelector('input[aria-label="Search all blocks"]');
  assert.ok(input, "global block search is visible");
  const setInputValue = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value"
  ).set;
  setInputValue.call(input, "logo");
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
  await sleep(100);

  const results = Array.from(container.querySelectorAll('button[title^="Add "]'));
  assert.ok(results.length > 1, "search returns multiple matching blocks");
  assert.ok(results.some((button) => button.textContent.includes("Header")));
  assert.ok(results.some((button) => button.textContent.includes("Feature")));
  assert.match(container.textContent, /results across all sections/);

  const before = instance.getDocument().modules.length;
  results[0].click();
  await sleep(0);
  assert.equal(instance.getDocument().modules.length, before + 1, "a result can be added");

  setInputValue.call(input, "no-such-block-12345");
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
  await sleep(100);
  assert.match(container.textContent, /No matching blocks found/);

  instance.destroy();
  await sleep(80);
});
