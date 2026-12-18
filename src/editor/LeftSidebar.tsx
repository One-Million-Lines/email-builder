import { useState, Suspense, useMemo } from "react";
import type React from "react";
import { useEmailStore } from "../store/emailStore";
import { moduleRegistry, CATEGORY_LABELS, type ModuleCategory, type ModuleDefinition } from "../modules/registry";
import { AIChatPanel, useAIAvailable } from "../ai/AIChatPanel";
import { usePluginSlotStore } from "../core/pluginSlots";
import { version as EMAIL_BUILDER_VERSION } from "../../package.json";
import {
  Square,
  Menu,
  LayoutTemplate,
  Type,
  Star,
  MousePointerClick,
  ShoppingCart,
  Receipt,
  Share2,
  AlignVerticalJustifyEnd,
  Palette,
  Layers,
  Sparkles,
  Wand2,
  Puzzle,
  ArrowUp,
  ArrowDown,
  Trash2,
  Copy,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
} from "lucide-react";

const BASE_CATEGORIES: { id: ModuleCategory; icon: React.ComponentType<{ size?: number }> }[] = [
  { id: "basic", icon: Square },
  { id: "menu", icon: Menu },
  { id: "header", icon: LayoutTemplate },
  { id: "content", icon: Type },
  { id: "feature", icon: Star },
  { id: "call_to_action", icon: MousePointerClick },
  { id: "ecommerce", icon: ShoppingCart },
  { id: "transactional", icon: Receipt },
  { id: "social", icon: Share2 },
  { id: "footer", icon: AlignVerticalJustifyEnd },
];

export function LeftSidebar() {
  const [active, setActive] = useState<ModuleCategory | "themes" | "layers" | "ai" | string>("layers");
  const [blockSearch, setBlockSearch] = useState("");
  // Start collapsed when the viewport is narrower than 1280 px so the canvas
  // isn't squashed when the editor is embedded in a panel at ~1280 px or less.
  const [panelOpen, setPanelOpen] = useState(
    () => typeof window !== "undefined" ? window.innerWidth >= 1280 : true
  );
  const { addModule, themes, applyTheme, doc, customModulesRevision, setSelection } = useEmailStore();
  const aiAvailable = useAIAvailable();
  const leftSidebarPanels = usePluginSlotStore((s) => s.leftSidebarPanels);

  // Build category list dynamically: append "Custom" only when custom modules
  // have been registered. Recomputes whenever customModulesRevision changes.
  const categories = useMemo(() => {
    const cats = [...BASE_CATEGORIES];
    if (moduleRegistry.byCategory("custom").length > 0) {
      cats.push({ id: "custom" as ModuleCategory, icon: Puzzle });
    }
    return cats;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customModulesRevision]);

  const allModules = useMemo(
    () => moduleRegistry.list(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [customModulesRevision]
  );
  const normalizedSearch = blockSearch.trim().toLowerCase();
  const searchResults = useMemo(() => {
    if (!normalizedSearch) return [];
    return allModules.filter((def) => {
      const searchable = [
        def.name,
        def.description,
        def.type,
        CATEGORY_LABELS[def.category],
        ...(def.tags ?? []),
      ].join(" ").toLowerCase();
      return searchable.includes(normalizedSearch);
    });
  }, [allModules, normalizedSearch]);

  // Clicking a rail button while collapsed auto-expands the panel.
  // When switching to "themes", also deselect any selected block so the right
  // sidebar automatically shows the Theme editor (email settings panel).
  const handleRailClick = (id: typeof active) => {
    setActive(id);
    setPanelOpen(true);
    if (id === "themes") {
      setSelection({ kind: "email" });
    }
  };

  return (
    <div className="flex h-full bg-white border-r border-gray-200 shrink-0">
      {/* Category rail */}
      <div className="w-16 border-r border-gray-200 flex flex-col items-center py-2 gap-0.5 overflow-y-auto">
        {aiAvailable && (
          <>
            <button
              onClick={() => handleRailClick("ai")}
              title="AI Assistant"
              className={`flex flex-col items-center gap-0.5 w-14 py-1.5 rounded text-[10px] transition-colors ${
                active === "ai" && panelOpen ? "bg-blue-50 text-blue-700" : "text-blue-600 hover:bg-blue-50"
              }`}
            >
              <Sparkles size={18} />
              <span>AI</span>
            </button>
            <div className="h-px w-10 bg-gray-200 my-0.5" />
          </>
        )}
        {/* Plugin-registered left sidebar panels (e.g. AI Style) */}
        {leftSidebarPanels.map((p) => {
          const Icon = p.icon === "wand2" ? Wand2 : Sparkles;
          const isActive = active === `plugin:${p.id}` && panelOpen;
          return (
            <button
              key={p.id}
              onClick={() => handleRailClick(`plugin:${p.id}`)}
              title={p.label}
              className={`flex flex-col items-center gap-0.5 w-14 py-1.5 rounded text-[10px] transition-colors ${
                isActive ? "bg-purple-50 text-purple-700" : "text-purple-600 hover:bg-purple-50"
              }`}
            >
              <Icon size={18} />
              <span>{p.label}</span>
            </button>
          );
        })}
        {leftSidebarPanels.length > 0 && <div className="h-px w-10 bg-gray-200 my-0.5" />}
        <button
          onClick={() => handleRailClick("layers")}
          title="Layout overview"
          className={`flex flex-col items-center gap-0.5 w-14 py-1.5 rounded text-[10px] transition-colors ${
            active === "layers" && panelOpen ? "bg-blue-50 text-blue-700" : "text-gray-600 hover:bg-gray-50"
          }`}
        >
          <Layers size={18} />
          <span>Layers</span>
        </button>
        <div className="h-px w-10 bg-gray-200 my-0.5" />
        {categories.map((c) => {
          const Icon = c.icon;
          const isActive = active === c.id && panelOpen;
          // Custom blocks use a purple accent to visually distinguish them.
          const isCustom = c.id === "custom";
          return (
            <button
              key={c.id}
              onClick={() => handleRailClick(c.id)}
              title={CATEGORY_LABELS[c.id]}
              className={`flex flex-col items-center gap-0.5 w-14 py-1.5 rounded text-[10px] transition-colors ${
                isActive
                  ? isCustom ? "bg-purple-50 text-purple-700" : "bg-blue-50 text-blue-700"
                  : isCustom ? "text-purple-600 hover:bg-purple-50" : "text-gray-600 hover:bg-gray-50"
              }`}
            >
              <Icon size={18} />
              <span className="leading-tight text-center">{CATEGORY_LABELS[c.id]}</span>
            </button>
          );
        })}
        <div className="mt-auto flex flex-col items-center">
          <button
            onClick={() => handleRailClick("themes")}
            title="Themes"
            className={`flex flex-col items-center gap-0.5 w-14 py-1.5 rounded text-[10px] transition-colors ${
              active === "themes" && panelOpen ? "bg-blue-50 text-blue-700" : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            <Palette size={18} />
            <span>Themes</span>
          </button>
          <span
            className="select-none text-[6px] leading-none text-gray-300"
            title={`Email Builder v${EMAIL_BUILDER_VERSION}`}
          >
            v{EMAIL_BUILDER_VERSION}
          </span>
        </div>
      </div>

      {/* Collapsible panel */}
      {panelOpen && (
        <div className="w-64 overflow-y-auto p-3 flex flex-col">
          {/* Collapse toggle */}
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
              {normalizedSearch ? "Search blocks"
                : active === "layers" ? "Layout"
                : active === "ai" ? "AI"
                : active === "themes" ? "Themes"
                : active.startsWith("plugin:") ? (leftSidebarPanels.find((p) => `plugin:${p.id}` === active)?.label ?? "Plugin")
                : CATEGORY_LABELS[active as ModuleCategory]}
            </span>
            <button
              onClick={() => setPanelOpen(false)}
              title="Hide panel"
              className="text-gray-400 hover:text-gray-600 rounded p-0.5 hover:bg-gray-100 transition-colors"
            >
              <PanelLeftClose size={15} />
            </button>
          </div>

          <div className="relative mb-3">
            <Search
              size={14}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
            />
            <input
              type="search"
              aria-label="Search all blocks"
              value={blockSearch}
              onChange={(e) => setBlockSearch(e.target.value)}
              placeholder="Search all blocks..."
              className="w-full rounded border border-gray-200 bg-white py-2 pl-8 pr-8 text-xs text-gray-700 placeholder:text-gray-400 focus:border-blue-400 focus:outline-none"
            />
            {blockSearch && (
              <button
                type="button"
                onClick={() => setBlockSearch("")}
                title="Clear block search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {normalizedSearch ? (
            <BlockResults
              definitions={searchResults}
              onAdd={addModule}
              showCategory
            />
          ) : active === "layers" ? (
            <LayersPanel />
          ) : active === "ai" ? (
            <AIChatPanel />
          ) : active === "themes" ? (
            <div className="flex flex-col gap-2">
              {themes.map((t) => {
                const isActive = doc.theme.id === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => applyTheme(t)}
                    className={`text-left p-3 rounded border transition-colors ${
                      isActive
                        ? "border-blue-500 bg-blue-50"
                        : "border-gray-200 hover:border-gray-300 bg-white"
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <div
                        className="w-4 h-4 rounded"
                        style={{ background: t.tokens.colors.primary }}
                      />
                      <div
                        className="w-4 h-4 rounded border border-gray-200"
                        style={{ background: t.tokens.colors.surface }}
                      />
                      <div
                        className="w-4 h-4 rounded"
                        style={{ background: t.tokens.colors.text }}
                      />
                    </div>
                    <div className="text-sm font-medium">{t.name}</div>
                  </button>
                );
              })}
            </div>
          ) : active.startsWith("plugin:") ? (
            // Render the registered plugin's lazy panel component
            (() => {
              const pluginId = active.slice("plugin:".length);
              const slot = leftSidebarPanels.find((p) => p.id === pluginId);
              if (!slot) return <p className="text-xs text-gray-400 italic">Panel not available.</p>;
              const { Component } = slot;
              return (
                <Suspense fallback={<div className="text-xs text-gray-400">Loading…</div>}>
                  <Component />
                </Suspense>
              );
            })()
          ) : (
            <>
              {active === "custom" && <CustomBlockPresets />}
              <BlockResults
                definitions={moduleRegistry.byCategory(active as ModuleCategory)}
                onAdd={addModule}
              />
            </>
          )}
        </div>
      )}

      {/* Collapsed: show re-open affordance */}
      {!panelOpen && (
        <button
          onClick={() => setPanelOpen(true)}
          title="Show panel"
          className="flex items-center justify-center w-5 h-full text-blue-400 hover:text-blue-600 hover:bg-gray-50 transition-colors border-r border-gray-200"
        >
          <PanelLeftOpen size={14} />
        </button>
      )}
    </div>
  );
}

/** Renders available blocks or a flattened cross-category search result. */
function BlockResults({
  definitions,
  onAdd,
  showCategory = false,
}: {
  definitions: ModuleDefinition[];
  onAdd: ReturnType<typeof useEmailStore.getState>["addModule"];
  showCategory?: boolean;
}) {
  if (definitions.length === 0) {
    return (
      <div className="text-xs text-gray-400 italic py-4 text-center">
        No matching blocks found.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-2">
      {showCategory && (
        <p className="text-[10px] text-gray-400">
          {definitions.length} result{definitions.length === 1 ? "" : "s"} across all sections
        </p>
      )}
      {definitions.map((def) => (
        <button
          key={def.type}
          type="button"
          title={`Add ${def.name} block`}
          onClick={() => onAdd(def.create())}
          className="text-left p-3 rounded border border-gray-200 bg-white hover:border-blue-400 hover:shadow-sm transition-all"
        >
          <div className="h-12 bg-gray-50 rounded mb-2 flex items-center justify-center text-xs text-gray-400">
            {def.name}
          </div>
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 text-xs font-medium text-gray-700">{def.name}</span>
            {showCategory && (
              <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-[9px] text-gray-500">
                {CATEGORY_LABELS[def.category]}
              </span>
            )}
          </div>
        </button>
      ))}
    </div>
  );
}

// ---------- Custom block presets selector ----------

function CustomBlockPresets() {
  const [selected, setSelected] = useState("");
  const { blockPresets, doc, applyDoc } = useEmailStore();

  if (!blockPresets || blockPresets.length === 0) return null;

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const title = e.target.value;
    if (!title) return;
    const preset = blockPresets.find((p) => p.title === title);
    if (!preset) return;

    const confirmed = window.confirm(
      `Replace all email content with the "${preset.title}" preset?\n\nThis will clear the current content.`
    );
    setSelected("");
    if (!confirmed) return;

    const modules = preset.blocks_list
      .flatMap((type) => {
        const def = moduleRegistry.get(type);
        if (!def) {
          console.warn(`[email-builder] preset "${preset.title}": unknown block type "${type}" — skipping.`);
          return [];
        }
        return [def.create()];
      });

    applyDoc({ ...doc, modules });
  };

  return (
    <div className="mb-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 mb-1">
        Presets
      </p>
      <select
        value={selected}
        onChange={handleChange}
        className="w-full text-xs border border-gray-200 rounded px-2 py-1.5 bg-white text-gray-700 focus:outline-none focus:border-purple-400 cursor-pointer"
      >
        <option value="">— Apply a preset —</option>
        {blockPresets.map((p) => (
          <option key={p.title} value={p.title}>
            {p.title}
          </option>
        ))}
      </select>
    </div>
  );
}

// ---------- Layers (layout overview) panel ----------

function LayersPanel() {
  const { doc, selection, setSelection, reorderModules, deleteModule, duplicateModule } =
    useEmailStore();

  if (doc.modules.length === 0) {
    return (
      <p className="text-xs text-gray-400 italic">
        No blocks yet. Pick a category from the rail to add modules.
      </p>
    );
  }

  return (
    <>
      <p className="text-[10px] text-gray-400 mb-3">
        {doc.modules.length} block{doc.modules.length === 1 ? "" : "s"} · click to select
      </p>
      <ul className="flex flex-col gap-1">
        {doc.modules.map((m, i) => {
          const active = selection?.kind !== "email" && selection?.moduleId === m.id;
          return (
            <li
              key={m.id}
              className={`flex items-center gap-1 rounded border px-2 py-1.5 text-xs cursor-pointer transition-colors ${
                active
                  ? "border-blue-500 bg-blue-50 text-blue-900"
                  : "border-gray-200 bg-white hover:border-gray-300"
              }`}
              onClick={() => setSelection({ kind: "module", moduleId: m.id })}
            >
              <span className="text-[10px] text-gray-400 w-4 shrink-0">{i + 1}</span>
              <span className="flex-1 truncate">
                {m.name}
                <span className="text-[10px] text-gray-400 ml-1">
                  ({m.children.length})
                </span>
              </span>
              <button
                disabled={i === 0}
                onClick={(e) => {
                  e.stopPropagation();
                  reorderModules(i, i - 1);
                }}
                className="p-0.5 text-gray-500 hover:text-blue-600 disabled:opacity-30"
                title="Move up"
              >
                <ArrowUp size={12} />
              </button>
              <button
                disabled={i === doc.modules.length - 1}
                onClick={(e) => {
                  e.stopPropagation();
                  reorderModules(i, i + 1);
                }}
                className="p-0.5 text-gray-500 hover:text-blue-600 disabled:opacity-30"
                title="Move down"
              >
                <ArrowDown size={12} />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  duplicateModule(m.id);
                }}
                className="p-0.5 text-gray-500 hover:text-blue-600"
                title="Duplicate"
              >
                <Copy size={12} />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  deleteModule(m.id);
                }}
                className="p-0.5 text-gray-500 hover:text-red-600"
                title="Delete"
              >
                <Trash2 size={12} />
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
