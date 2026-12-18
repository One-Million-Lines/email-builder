# Changelog

All notable changes to this package are documented here.
This project adheres to [Semantic Versioning](https://semver.org/) and the
[Keep a Changelog](https://keepachangelog.com/) format.

## [0.19.1] — 2026-12-18

### Fixed
- Keep generated TypeScript caches out of version control.

## [0.19.0] — 2026-12-18

### Added

- Global block search across built-in and custom categories.
- Tiny package version indicator beneath the Themes button.
- Plain-text inline editing for text inside custom HTML blocks.

### Fixed

- Prevented `npm run dev:lib` from continuously rebuilding in watch mode.

## [0.18.4] — 2026-12-18

### Changed
- Updated dependencies: lucide-react, TypeScript 7.x, Vite 8.x, eslint, jsdom, `@types/react`.

## [0.18.3] — 2026-11-26

### Changed

- Updated runtime and build dependencies to current stable releases.

## [0.18.2] — 2026-11-26

### Fixed

- Prevented AI image modal prompts from being cleared on every toolbar re-render.

## [0.18.1] — 2026-11-26

### Fixed

- Restored typing in AI image modal inputs opened from the inline rich-text toolbar.

## [0.18.0] — 2026-11-25

### Added — Theme token resolution for `htmlOverride` blocks

Custom blocks using `htmlOverride` now **respond to theme colour/font changes** in the
right sidebar, just like standard built-in blocks.

**How it works:**

- New `applyThemeTokens(html, theme)` utility replaces `{colors.X}`, `{fonts.X}`,
  `{spacing.X}` and `{radius.X}` token references in raw HTML strings with their
  resolved values from the active theme.

**Tenant theme updates:**

All HTML templates in `actordo-blocks.ts`, `campmor-blocks.ts`, `feroshop-blocks.ts`
and `hamangiu-blocks.ts` now use token refs (e.g. `{colors.primary}`,
`{colors.text}`, `{fonts.body}`) 

**New export:** `applyThemeTokens`.

### Fixed

- Links in the builder canvas no longer navigate (all `<a href>` clicks are
  intercepted with `preventDefault` in the capture phase).
- The rich text toolbar now hides correctly when clicking a different block
  (`setActiveEl(null)` on every selection change).
- Standard `<img>` elements show a pointer cursor, confirming they are selectable.


### Added — `editableSlots`: content editing inside `htmlOverride` blocks

Custom blocks can now keep their pixel-perfect `htmlOverride` HTML design while
exposing named content slots that are **fully editable** in the builder's right
sidebar.

**How it works:**
- Mark editable nodes in the HTML with `data-slot="key"` attributes.
- Declare the slot values in `editableSlots` on the `EmailModule`.
- The engine substitutes slot values at render time (canvas preview + HTML export).
- The right sidebar shows a "Content" panel when a module has `editableSlots`.

**Four slot types:** `"text"` (plain text), `"html"` (innerHTML with inline markup),
`"image"` (src + alt on `<img>`), `"href"` (href attribute on any element).

**New exports:** `EditableSlot`, `SlotType`, `EmailModule`, `applyEditableSlots`.

**New store action:** `updateSlot(moduleId, key, patch)`.

See `examples/tenant-themes/TENANT_THEMING_GUIDE.md` for the full authoring
contract and AI agent instructions.


Three new optional token groups extend `ThemeTokens` beyond colors. They are
backwards-compatible: omitting them leaves all existing behavior unchanged.

#### `tokens.button` — global button defaults
Applies to every `button` element and to product-grid buttons. Per-element
explicit style values still take priority.

| Field | Type | Default | Notes |
|---|---|---|---|
| `borderRadius` | `number` (px) | `6` | Renders in CSS + Outlook VML (`arcsize`). |
| `borderWidth` | `number` (px) | `0` | Set > 0 to show a border. |
| `borderColor` | `string` | `"transparent"` | Hex or token ref (`{colors.primary}`). Outlook VML: `strokecolor` / `strokeweight`. |

#### `tokens.text` — text behaviour
| Field | Type | Default | Notes |
|---|---|---|---|
| `linkUnderline` | `boolean` | `true` | Controls `text-decoration` on links within text elements in the HTML output. |

#### `tokens.heading` — headline/title defaults
Applied to `TextElement` nodes with `role === "headline"` **only when the
element's own value is a theme-token reference (`{…}`) or unset** — explicit
concrete values always win.

| Field | Type | Default | Notes |
|---|---|---|---|
| `fontSize` | `number` (px) | — (inherit) | |
| `color` | `string` | — (inherit) | Hex or token ref (`{colors.primary}`). |
| `fontWeight` | `string` | `"bold"` | `"bold"`, `"normal"`, `"600"`, … |

#### Theme editor UI
All three sections are now editable in the right sidebar Themes panel, each
with a per-section **Reset** button that restores the preset values.

#### Authoring new themes
Spread the exported defaults and override what you need:

```ts
import {
  DEFAULT_BUTTON_TOKENS,
  DEFAULT_TEXT_TOKENS,
  DEFAULT_HEADING_TOKENS,
} from "@one-million-lines/email-builder";

const myTheme: Theme = {
  id: "my-brand",
  name: "My Brand",
  tokens: {
    colors: { background: "#FFF", surface: "#FFF", primary: "#E00", text: "#111",
              muted: "#888", buttonBackground: "#E00", buttonText: "#FFF" },
    fonts:   { heading: "Georgia, serif", body: "Arial, sans-serif", button: "Arial, sans-serif" },
    spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 40 },
    radius:  { sm: 2, md: 4, lg: 8 },
    // --- new groups ---
    button:  { ...DEFAULT_BUTTON_TOKENS, borderRadius: 0, borderColor: "{colors.primary}", borderWidth: 2 },
    text:    { ...DEFAULT_TEXT_TOKENS },
    heading: { ...DEFAULT_HEADING_TOKENS, fontSize: 32, color: "{colors.primary}" },
  },
};
```

### Changed
- `defaultThemes.ts`: All 5 built-in themes now include `button`, `text`, and
  `heading` token groups. Notable opinionated defaults:
  - **Luxury Black**: button has 1px gold border + 0 radius; heading color =
    `{colors.primary}` (gold).
  - **Ecommerce Promo**: button `borderRadius: 24` (pill shape).
  - **Newsletter Editorial**: button `borderRadius: 2`; heading `fontSize: 24`.
- `ThemeTokens` and `DEFAULT_*` constants are now exported from the package
  public API.

## [0.15.3] — 2026-11-18

### Fixed
- **Edit link — cursor inside `<a>` with no selection**: clicking "Edit link"
  while the cursor was placed inside an existing link (without selecting text)
  now correctly shows the link's visible text in the dialog and replaces the
  entire link on "Update link". Previously, clicking "Update link" would
  insert the URL as literal text next to the existing link text.
- **Edit link — text field always populated**: the "Text:" preview in the
  Edit link dialog now always shows the full anchor text, even when nothing
  was selected before opening the dialog.

## [0.15.2] — 2026-11-17

### Changed
- Updated dev dependencies: eslint 10.14 → 10.15, jsdom 31.0.0 → 31.0.1, vite 8.3.6 → 8.3.8
- Updated lucide-react 1.70 → 1.74 (runtime dependency)
- Resolved 3 moderate `minimatch` vulnerabilities inherited from older eslint
- cleaned some blocks
- added images for previews, not in use yet.

## [0.15.0] — 2026-11-15
- allow for directly HTML editing of the entire email
- allow for show-hide buttons using input configuration toggles

## [0.10.0] — 2026-10-20

### Added

- **Core AI assistant** — the chat-driven assistant is now part of the **core**
  builder (no longer only a plugin), **disabled by default**. Enable it with a
  first-class config:

  ```tsx
  <EmailBuilder ai={{ enabled: true, endpoint: `${API}/ai/email/generate` }} />
  ```

  When enabled, an **AI** tab appears in the left sidebar and the assistant can
  build and edit the email change-by-change via structured actions. The legacy
  `aiProvider` / `aiEndpoint` props and `aiAssistantPlugin` still work.

- **Full capability sharing** (`buildCapabilities`) — every request now carries
  the complete editor surface so the AI can act like a human editor: all module
  blocks (with samples), element types and their editable fields, available
  themes, email settings (width, background colours), merge tags, special links,
  recommendation algorithms/fallbacks, and product feeds.

- **Product feeds** (`DEFAULT_PRODUCT_FEEDS`, `setProductFeeds`, `ai.productFeeds`)
  — named, backend-resolved product sources (top purchased, most viewed,
  bestsellers, new arrivals, best discounts, abandoned cart). The AI inserts a
  `productGrid` filled with **real** products — exactly like inserting products
  from the editor — instead of inventing placeholders.

- **New AI actions** — `move_module`, `duplicate_module`, and
  `set_recommendations` join the existing insert/delete/update actions, plus the
  `edit_email` / `insert_products` tasks.

- **MCP-ready contract** (`AI_MCP_TOOLS`, `buildMcpManifest`) — the same backend
  can be driven by other AI agents over the Model Context Protocol. The manifest
  embeds the live capability surface alongside the tool list.

## [0.9.7] — 2026-10-02

### Added

- **AI Image Generate plugin** (`aiImagePlugin`) — adds a ✨ button next to
  the Image URL field in the right sidebar. Clicking it opens a conversational
  image-generation modal where users describe an image, see the AI result,
  iterate with follow-up prompts, and insert the final image (saved to S3)
  directly into their email.

## [0.9.5] — 2026-10-01

### Fixed

- Recommendation grid layout in rendered emails.

## [0.9.3] — 2026-10-01

### Changed

- Recommendations panel `SuggestListModal` — live product/category search,
  pill preview, working X remove, manual ID fallback.

- Left sidebar defaults to **collapsed** on viewports < 1280 px.

- Algorithm dropdown rendered via `createPortal` (fixes `overflow-hidden` clipping).

- Source feed rendered as `<select>` when >1 feed registered via `setRecommendationFeeds`.

### Fixed

- **Invalid hook call** (dual React via `npm link`) — host Vite config aliases
  `react` / `react-dom` to force a single instance.

- **Currency symbols** — `transformResponse` wraps prices with `currency_before`
  / `currency_after` read from account settings via `useRef`.

## [0.9.1] — 2026-09-14
- ** Using markers to detect various elements.

## [0.8.6] — 2026-09-11

- ** Empty Editor - when a new template is requested for creation
- ** Rename local constants

## [0.8.5] — 2026-09-11

### Fixed

- **CSS cascade isolation — toggles and buttons now render correctly when
  embedded in a Tailwind/ShadCN host application.**

  Root cause (two-part bug):

  1. **`lib.css` layer order** — `@layer base` (scoped element resets) was
     declared **after** `@import "tailwindcss/utilities"`. In CSS, a layer
     declared later has higher cascade priority, so the scoped reset
     `.oml-email-builder button { background-color: transparent }` was
     overriding the utility classes (`bg-blue-600`, `bg-gray-300`, etc.)
     used to colour toggles and buttons. Fix: moved `@layer base` to **before**
     the utilities import so `utilities > base` within the builder's own CSS.

  2. **Host-app layer order** — the consuming app was declaring
     `@layer external-editors` first (lowest priority) so that the host
     Tailwind Preflight `button { background-color: transparent }` in
     `@layer base` (higher priority) overrode all builder Tailwind utilities.
     Fix: the host app must now declare
     `@layer base, external-editors, utilities` so the builder's utilities
     sit between host `base` and host `utilities`:
     - `external-editors` > `base` → builder buttons/toggles use their
       correct colours (not transparent)
     - `utilities` > `external-editors` → host colour overrides still win

  The builder's styles remain scoped to `.oml-email-builder` and do not
  affect any host-app elements regardless of layer position.



### Changed

- **`ProductSearchModal` redesigned** — the product-search modal now:
  - Is centered on screen (`items-center justify-center` on the backdrop).
  - Returns and displays **all** matching products as a scrollable list instead
    of previewing a single result. Each row shows the product title and price.
  - Each list row is an **accordion**: clicking the title row expands a full
    product preview (image, price, description, external link) inline.
  - An **Insert** button sits on the right of every row and immediately applies
    that product to the target slot — no separate "Save" step.
  - The "Save product" footer button is removed; cancel is the only footer action.

- **Multi-product grid support** — per-product search was already available via
  the `🔍` icon on each product card in the `ProductGridElement` sidebar panel;
  this release makes it clearly visible by keeping the icon and adding the
  revamped modal that lets you pick any of the returned results.

- **`ProductProvider.search()` now accepts array responses** — `provider.search()`
  may now return `ProductSearchResult[]` in addition to the previous
  `ProductSearchResult | null`. The modal handles both shapes, so existing
  providers that return a single result continue to work without change.



### Fix

- **`dev/` Fixed loading Zustand component
- fix problem with recommendations logic generating infinite loop

## [0.8.0] — 2026-09-10

### Added

- **`dev/` — development demo suite** — interactive HTML pages and a zero-dependency
  mock backend server for developing and testing each plugin locally.
  Start with `node dev/mock-server.mjs` (or `npm run dev:mock`) then open
  `http://localhost:3001/dev/`.

  | File | Purpose |
  |------|---------|
  | `dev/mock-server.mjs` | Node.js HTTP server (no deps) — serves static files + all mock API endpoints |
  | `dev/index.html` | Landing page with links to all demos and server health check |
  | `dev/01-plain.html` | Base editor, no plugins |
  | `dev/02-image-uploader.html` | Image uploader → `POST /api/upload` |
  | `dev/03-product-search.html` | Product search → `GET /api/products/search?q=` |
  | `dev/04-voucher-select.html` | Voucher select → `GET /api/vouchers` |
  | `dev/05-recommendations.html` | Recommendations plugin + live JSON inspector |
  | `dev/06-ai-assistant.html` | AI assistant → `POST /api/ai/generate` |
  | `dev/07-all-plugins.html` | All plugins together + JSON / HTML / recs export panel |

- **`npm run dev:mock`** — convenience script alias for `node dev/mock-server.mjs`.

- **Mock API endpoints** (implemented in `mock-server.mjs`):
  - `POST /api/upload` — accepts any multipart body; returns a `placehold.co` URL.
  - `GET|POST /api/products/search` — keyword-scored 8-item in-memory catalog
    (try "mug", "lamp", "tote", "skillet", "candle"…).
  - `GET /api/vouchers` — 5 demo codes including a merge-tag VIP code.
  - `POST /api/ai/generate` — smart mock: `create_email` picks modules from the
    live catalog; `generate_subject`/`generate_preview` rotate canned lines;
    `rewrite_text` echoes the instruction with a mock prefix.

## [0.7.0] — 2026-09-10

### Added

- **Plugin slot registry (`core/pluginSlots.ts`)** — a new Zustand store that
  holds lazy-loaded UI component registrations for plugins. Editor components
  (right sidebar) read from this registry at runtime rather than statically
  importing plugin files, so plugin code is never bundled or executed unless the
  plugin is actually registered by the host application.

### Changed

- **Plugin UI components are now lazy-loaded** — `RecommendationsPanel`,
  `VoucherPanel`, and `ProductSearchModal` are loaded as separate async chunks
  only when their respective plugin is registered:
  - Calling `builder.registerRecommendationsPlugin()` registers the
    `RecommendationsPanel` lazy slot.
  - Calling `builder.registerVoucherProvider()` registers the `VoucherPanel`
    lazy slot.
  - Calling `builder.registerProductProvider()` registers the
    `ProductSearchModal` lazy slot.
  - If any plugin file is absent (e.g. in a trimmed build), the lazy import
    silently resolves to nothing — the editor continues to work.
- **`RightSidebar` no longer imports any plugin files** — module panel extras
  are rendered by iterating `usePluginSlotStore().modulePanels`; each slot's
  `shouldShow` gate replaces the old `isProductAware` / `isVoucherAware` static
  calls; wrapped in `<Suspense fallback={null}>`.
- **Core bundle size reduced** — plugin UI code moved to separate async chunks.
  ESM core bundle: 288 kB → 276 kB (gzip 81 kB → 68 kB). Plugin chunks load
  on demand only.
- **`ProductSearchModal` and `VoucherPanel` removed from plugin `index.ts`
  exports** — these are internal editor components, not public API surface.

### Added (Recommendations plugin consolidation from 0.6.3)

- **`src/recommendations/` removed** — all recommendations logic and UI have
  been consolidated into `src/plugins/recommendations/`. The plugin is now
  fully self-contained.
- **`vtproduct` position identifier** — each product-grid module with
  recommendations configured is automatically assigned a unique position ID
  (e.g. `"pos01"`, `"pos02"`). Stored in `module.data.vtproduct` and shown as
  a badge in the Recommendations panel header.
- **Backend HTML attributes** — the renderer now emits `reccs-editable
  vtproduct="posXX"` on the module `<td>` and `reccs-item` on each product card
  `<td>` when a module has both `data.vtproduct` and `data.recommendations`
  set, making the position identifiable by the Python backend processor.
- **Duplicate-safe vtproduct** — `duplicateModule` strips `vtproduct` from the
  clone's data; the clone gets a fresh unique ID when its recommendations panel
  is first opened.
- **`isProductAware` added to public API** — now exported from
  `@one-million-lines/email-builder`.
- **`nextVtproduct(modules, excludeId)` utility** — exported from the
  recommendations plugin for host-side use.

## [0.6.2] — 2026-09-03

### Changed

- **Link popover — complete UX overhaul**
  - **Shows linked text preview** — a "Text:" row displays the selected text so
    users know exactly what will become clickable.
  - **URL ↔ special link are now two-way synced** — selecting a special link type
    (Unsubscribe, View in browser, etc.) auto-fills the URL field with the
    corresponding placeholder (`{{unsubscribe_url}}`). Typing a placeholder URL
    in the field auto-selects the matching link type. Selecting "— Custom URL —"
    clears the placeholder.
  - **Placeholder appears in the URL field** — the href that will be written into
    the `<a>` tag is always visible and editable in the URL input, so users
    understand that the placeholder IS the href value.
  - **"Insert link" / "Update link" primary CTA** — replaced the small "Apply"
    button with a full-width blue primary button. The label changes to
    "Update link" when re-opening an existing link.
  - **Detects existing links on re-open** — when the cursor is inside or a
    selection spans an existing `<a>` tag, the popover pre-fills the href and
    auto-selects the special link type (if the href matches a known placeholder).
  - **Enter key** confirms the link; **Escape** closes without applying.
  - Link type select now shows the placeholder inline in each option for
    clarity: `Unsubscribe — {{unsubscribe_url}}`.

## [0.6.1] — 2026-09-03

### Fixed

- **Rich-text toolbar position** — removed incorrect `window.scrollY` / `scrollX`
  offsets from the `position: fixed` toolbar. `getBoundingClientRect()` already
  returns viewport-relative coordinates; adding scroll offsets pushed the toolbar
  far off-screen when the canvas was scrolled. Also: toolbar is now clamped to
  the viewport on all four edges; all popovers (link, colour, emoji, merge-tag)
  now open **upward** (`bottom-full`) instead of downward, preventing them from
  falling off-screen when the toolbar is near the bottom of the visible area.
- **Color inputs show resolved hex** — `ColorInput` in the right sidebar now
  displays the resolved hex value (e.g., `#FFFFFF`) in the text field instead of
  the raw theme token string (e.g., `{colors.buttonText}`). The token is still
  preserved in the document until the user types a custom value. The **Reset to
  theme token** button tooltip was updated to show the token path.

### Changed

- **Recommendations → opt-in plugin** — the Recommendations panel in the right
  sidebar is now hidden by default and only appears when explicitly enabled.
  This decouples the feature from the core editor for hosts that do not use
  personalised recommendations.
  - New React prop: `<EmailBuilder enableRecommendations />`.
  - New plugin object: `recommendationsPlugin` (pass to `registerPlugin()`).
  - New `BuilderHandle` method: `builder.registerRecommendationsPlugin()`.
  - New reactive store export: `useRecommendationsStore`.
  - New documentation: `src/recommendations/README.md` — covers the data
    schema, algorithm catalog, activation, backend processor integration, and
    the legacy Vibetrace interop shape.
  - **No breaking change for existing documents** — any `module.data.recommendations`
    already in saved JSON is preserved; the panel just won't be visible until
    the plugin is registered.

## [0.6.0] — 2026-09-03

### Added

- **8 new email templates** covering core ecommerce lifecycle flows:
  - `back-in-stock` — urgency-first product return notification
  - `price-drop-alert` — 3-product grid with old/new price comparison
  - `post-purchase-follow-up` — warm thank-you, usage tips, soft review request
  - `review-request` — ⭐ prompt with founder personal note and CTA
  - `replenishment-reminder` — "Running low?" reorder with subscription nudge
  - `vip-early-access` — exclusive luxury-themed 24h early access
  - `birthday-reward` — personalised (uses `{user.firstname}` merge tag) birthday voucher
  - `win-back` — re-engagement with "what's new" grid and best offer
- **HTML preview files** for all 16 templates generated via new script
  (`scripts/generate-previews.mjs`) to `examples/previews/<id>.html`.
  Each preview wraps the email HTML in a minimal browser shell with a sticky
  info bar (template name, category, description).
- `"generate:previews"` npm script: `npm run build && node scripts/generate-previews.mjs`.

### Fixed

- **Text selection loss** — `TextRender` in `Canvas.tsx` no longer uses
  `dangerouslySetInnerHTML`. innerHTML is now synced from the store **only
  when the element is not focused**, preventing React from clobbering
  in-progress text selections or cursor positions during parent re-renders.
  This was the root cause of "cursor jumps to start of block" when editing.
- **Bold button missing** in the rich-text toolbar — replaced lucide `Bold`,
  `Italic`, `Underline` icons with styled `<b>B</b>`, `<i>I</i>`, `<u>U</u>`
  text to avoid icon availability issues and to match toolbar conventions.
- **Link insertion** (`LinkPopover`) now correctly focuses the contenteditable
  element and restores the saved selection range before calling `insertHTML`,
  so links are inserted at the correct position.

### Changed

- **Right sidebar** — added an **expand/narrow** toggle button (◁▷) next to
  the existing collapse button. The sidebar now has three states:
  - **Collapsed**: 6px strip with re-open button
  - **Normal**: 288px (w-72) — default
  - **Expanded**: 576px (w-[576px]) — double width, useful for complex panels
  Smooth CSS transition between states.

## [0.5.0] — 2026-09-03

### Added

- **Inline rich-text toolbar** — a floating, selection-aware formatting bar
  appears whenever the cursor is inside a text element in the canvas.
  - **Formatting**: Bold, Italic, Underline — toggle buttons that reflect the
    current selection state via `queryCommandState`.
  - **Font family** — email-safe font stacks: Arial, Georgia, Tahoma, Trebuchet
    MS, Verdana, Courier New, Times New Roman. Wraps the selection in
    `<span style="font-family:...">`.
  - **Font size** — 10–48 px presets. Wraps the selection in
    `<span style="font-size:...px">`.
  - **Text colour** — 21 preset swatches plus a custom hex/name input. Uses
    `styleWithCSS` + `execCommand('foreColor')` to produce
    `<span style="color:...">`.
  - **Insert link** — inline popover with a URL input and a special-link role
    dropdown (Unsubscribe, View in browser, Manage preferences, User profile).
    Wraps the selection in `<a href="..." data-link-type="...">` or inserts a
    standalone linked anchor when nothing is selected.
  - **Emoji picker** — 44 curated emojis in a compact grid; inserts at cursor.
  - **Merge-tag inserter** — when `mergeTags` are configured, a tag dropdown
    appears in the toolbar; selecting a tag inserts `{attribute}` at the cursor.
  - The toolbar uses `onMouseDown + preventDefault` on all buttons so the
    contenteditable never loses focus during formatting.
  - New files: `src/editor/RichTextToolbar.tsx`, `src/editor/richTextState.ts`.

### Changed

- **Right sidebar — Text element panel** simplified. Removed per-selection
  properties (font family, font size, font weight, colour, link URL, link role,
  merge-tag inserter) which are now handled by the inline toolbar. The sidebar
  now only shows block-level settings: default alignment, line height, letter
  spacing, padding, and visibility (hide on mobile / desktop).
- `TextRender` in `Canvas.tsx` now registers/unregisters itself with
  `useRichTextStore` on focus/blur, supplies a `data-email-text` attribute for
  toolbar targeting, and prevents click events from bubbling when the element is
  actively being edited (so caret repositioning clicks don't deselect the element).

## [0.4.0] — 2026-09-03

### Added

- **Special link types** — links can now be tagged with a semantic `linkType`
  (`"unsubscribe"`, `"view_in_browser"`, `"manage_preferences"`, `"user_profile"`).
  The rendered HTML carries both a `data-link-type` attribute on the anchor element
  **and** a placeholder href value (e.g. `{{unsubscribe_url}}`), giving backend
  processors two independent ways to locate and replace per-recipient URLs.
  - New `SpecialLinkType` union type and `SPECIAL_LINK_PLACEHOLDERS` map exported
    from `core/types`.
  - `linkType` field added to `ButtonElement` and `ImageElement` (top-level), and
    to `TextElement.style` (alongside the existing `link`).
  - `text()`, `button()`, and `muted()` helpers accept a `linkType` option.
  - New `footerLinks(links, opts?)` helper creates a text element with multiple
    inline `<a>` tags, each carrying `data-link-type` — ideal for footer lines
    that combine "Unsubscribe · View in browser".
  - All built-in footer modules updated to use `footerLinks()` and proper
    `linkType` values instead of plain text.
  - Right sidebar: **Link role** dropdown added below the Link URL field for
    Text, Image, and Button elements. Selecting a role auto-fills the placeholder
    URL.
  - `safeUrl()` updated to pass through `{{...}}` placeholder URLs without
    stripping them.
  - Validation schema updated to accept `linkType` on image and button elements.

- **Merge tags / personalisation tokens** — dynamic content placeholders can
  now be configured and inserted directly from the editor sidebar.
  - New `MergeTag` interface: `{ attribute: string; title: string }`.
  - New `mergeTags` prop on `<EmailBuilder>` (React) and `createEmailBuilder`
    (vanilla) accepts an array of merge tag definitions.
  - New `builder.registerMergeTags(tags)` method on `BuilderHandle` for plugin
    authors.
  - New `useMergeTagsStore` reactive store (`src/plugins/mergeTags/state.ts`).
  - Right sidebar: **Insert merge tag** dropdown appears in the Text element
    panel when merge tags are configured. Selecting one appends
    `{attribute}` to the text content.
  - `MergeTag` exported from the public API.

- **Template & block authoring guide** (`src/templates/TEMPLATE_GUIDE.md`) —
  comprehensive, AI-agent-ready reference documenting:
  - The full `EmailDocument` JSON schema
  - All element types and their style options
  - Module structure, categories, and naming conventions
  - Theme tokens and how to reference them
  - All helper functions with options tables
  - Special link types and merge tags
  - Step-by-step instructions for creating new templates and module definitions
  - A complete template code example
  - A commit checklist and AI agent prompt template

## [Unreleased]

### Added
- **AI assistant module** (`src/ai/`) — optional chat-driven editing. When an AI
  provider is configured an **AI** tab appears in the left sidebar. The client
  sends a catalog of real modules so the assistant only ever assembles valid,
  renderable emails; every response is validated with `documentSchema` and gets
  fresh ids before being applied. New exports: `aiAssistantPlugin`,
  `createHttpAIProvider`, `buildCatalog`, `applyAIResponse`, `mockAIProvider`,
  `applyAIActions`, `validateAIDocument`, and the related types. New `aiEndpoint`
  prop on `<EmailBuilder>`. See `src/ai/README.md`.
- **Python AI backend** (`backend/`) — a small Flask service (`app.py`,
  `ai_service.py`) exposing `GET /health` and `POST /ai/generate`. Works with any
  OpenAI-compatible endpoint and falls back to a deterministic offline planner
  when no API key is set. See `backend/README.md`.
- **Feature module additions** — five new blocks added to the Feature category:
  `feature.gradient_hero` (launch CTA hero), `feature.pull_quote`,
  `feature.stat_row`, `feature.single_product_spotlight`, `feature.pill_nav`.


## [0.1.4] — 2026-07-02

### Changed
- **Dependencies upgraded to latest releases** (no public API changes):
  - `@dnd-kit/core` `^6.1.0` → `^6.3.1`
  - `@dnd-kit/sortable` `^8.0.0` → `^10.0.0`
  - `lucide-react` `^0.460.0` → `^1.23.0`
  - `zod` `^3.23.8` → `^4.4.3` (v4 is API-compatible for the schemas used here)
  - `zustand` `^5.0.2` → `^5.0.14`
- **Dev dependencies upgraded to latest releases**:
  - `react` / `react-dom` (dev) `^19.0.0` → `^19.2.7`
  - `@types/react` `^19.0.0` → `^19.2.17`
  - `@types/react-dom` `^19.0.0` → `^19.2.3`
  - `@tailwindcss/vite` `^4.1.0` → `^4.3.2`
  - `tailwindcss` `^4.1.0` → `^4.3.2`
  - `@vitejs/plugin-react-swc` `^3.5.0` → `^4.3.1`
  - `typescript` `^5.5.3` → `^6.0.3`
  - `vite-plugin-dts` `^4.0.0` → `^5.0.3`
  - `jsdom` `^25.0.1` → `^29.1.1`
  - `eslint` `^9.x` → `^10.6.0`
- `engines.node` bumped to `>=22` in line with supported LTS range.

## [0.1.2] — 2026-06-30

### Added
- npm library build (`dist/email-builder.js` ESM, `dist/email-builder.cjs` CommonJS).
- Generated TypeScript declarations (`dist/index.d.ts` + per-module `.d.ts`).
- Compiled stylesheet at `dist/styles.css`, imported via `@one-million-lines/email-builder/styles.css`.
- `exports` map, `files` allowlist, and publishing metadata in `package.json`.
- Library-only stylesheet (`src/lib.css`) that omits app `html/body/#root` globals.

### Fixed
- **CSS isolation** — `src/lib.css` no longer imports Tailwind Preflight
  (`@import "tailwindcss"` → `@import "tailwindcss/theme"` + `@import
  "tailwindcss/utilities"`). The global CSS reset no longer leaks into the host
  application.
- Added `.oml-email-builder` as the root class on the `<App>` element. All
  builder styles are now nested under this class in the DOM.
- Scoped minimal reset (`box-sizing`, `button`, `input`, `img` defaults) applied
  only inside `.oml-email-builder` via `@layer base`, replacing the Preflight
  rules that were previously global.
- `[contenteditable="true"]:focus` selector is now scoped to
  `.oml-email-builder` and no longer affects host page content.
- Replaced `h-screen w-screen` on the builder root with `h-full w-full` so the
  builder fills its container rather than always taking up the full viewport. The
  host is responsible for sizing the container (e.g., `height: 100vh`).

### Changed
- `react` and `react-dom` are now **peer dependencies** (no longer bundled).
- Runtime dependencies (`@dnd-kit/*`, `lucide-react`, `zod`, `zustand`) are
  externalized from the bundle and declared as `dependencies`.

## [0.1.0]

### Added
- Initial visual email builder: JSON document model, modules, templates, themes,
  table-based HTML renderer, plugin hooks, React component, and vanilla factory.
