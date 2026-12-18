import { useEmailStore } from "../store/emailStore";
import type {
  EmailModule,
  EmailElement,
  TextElement,
  ImageElement,
  ButtonElement,
  SpacerElement,
  DividerElement,
  ProductGridElement,
  Theme,
} from "../core/types";
import { resolveStyle, resolveToken } from "../core/theme";
import { STAR_COLOR, starGlyphs, applyEditableSlots, applyThemeTokens } from "../core/utils";
import { Copy, Trash2, GripVertical, ArrowUp, ArrowDown, MousePointer2, Code2 } from "lucide-react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useMemo, useRef, useState } from "react";
import { RichTextToolbar } from "./RichTextToolbar";
import { useRichTextStore } from "./richTextState";
import { BlockHtmlEditor } from "./BlockHtmlEditor";

const MOBILE_WIDTH = 375;

/**
 * Returns true when `color` is white or very light (luminance > 0.82).
 * Used by TextRender to add a canvas-only text-shadow so white text remains
 * readable while editing, without affecting the exported HTML.
 */
function isColorLight(color: string): boolean {
  const hex = color.replace("#", "");
  if (hex.length !== 3 && hex.length !== 6) {
    // Named colours: handle the most common ones.
    if (color === "white" || color === "#fff" || color === "#ffffff") return true;
    return false;
  }
  const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  // sRGB relative luminance (approximate)
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.82;
}

function mergeMobile(
  style: Record<string, unknown> | undefined,
  viewMode: "desktop" | "mobile"
): Record<string, unknown> {
  const base = (style ?? {}) as Record<string, unknown>;
  if (viewMode !== "mobile") return base;
  const mobile = (base.mobile as Record<string, unknown> | undefined) ?? {};
  return { ...base, ...mobile };
}

const CUSTOM_HTML_TEXT_ATTRIBUTE = "data-vt-custom-html-text";
const NON_EDITABLE_HTML_SELECTOR = [
  "script",
  "style",
  "template",
  "noscript",
  "title",
  "textarea",
  "select",
  "option",
  "svg",
  "canvas",
  "iframe",
  "object",
  "embed",
].join(",");

/** Returns the visible text nodes that can be safely edited without changing markup. */
function customHtmlTextNodes(body: HTMLElement): Text[] {
  const nodes: Text[] = [];
  const walker = body.ownerDocument.createTreeWalker(body, 4);
  let current = walker.nextNode();

  while (current) {
    const node = current as Text;
    if (
      node.data.trim() &&
      !node.parentElement?.closest(NON_EDITABLE_HTML_SELECTOR)
    ) {
      nodes.push(node);
    }
    current = walker.nextNode();
  }

  return nodes;
}

/**
 * Wraps custom HTML text nodes for canvas-only plain-text editing.
 * The temporary wrappers are never included in the exported email.
 */
function editableCustomHtml(html: string, theme: Theme): string {
  const doc = new DOMParser().parseFromString(html, "text/html");

  // Custom blocks can predate the HTML editor's script validation. Remove active
  // content from the preview so clicking editable text cannot execute it.
  doc.body.querySelectorAll("script,iframe,object,embed,template").forEach((el) => el.remove());
  doc.body.querySelectorAll("*").forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      if (attr.name.toLowerCase().startsWith("on") || attr.name === "srcdoc") {
        el.removeAttribute(attr.name);
      }
    }
  });

  customHtmlTextNodes(doc.body).forEach((node, index) => {
    const editable = doc.createElement("span");
    editable.setAttribute(CUSTOM_HTML_TEXT_ATTRIBUTE, String(index));
    editable.setAttribute("contenteditable", "plaintext-only");
    editable.setAttribute("spellcheck", "true");
    editable.setAttribute("style", "cursor:text;outline:none;");
    editable.textContent = node.data;
    node.replaceWith(editable);
  });

  return applyThemeTokens(doc.body.innerHTML, theme);
}

/**
 * Applies only text-node changes to the original HTML. Untouched custom HTML is
 * returned byte-for-byte, preserving email markup and theme-token placeholders.
 */
function commitCustomHtmlText(
  originalHtml: string,
  container: HTMLElement,
  initialValues: Map<string, string>
): string {
  const doc = new DOMParser().parseFromString(originalHtml, "text/html");
  const textNodes = customHtmlTextNodes(doc.body);
  let changed = false;

  for (const [index, node] of textNodes.entries()) {
    const key = String(index);
    const editor = container.querySelector<HTMLElement>(
      `[${CUSTOM_HTML_TEXT_ATTRIBUTE}="${key}"]`
    );
    if (!editor) continue;

    const nextText = editor.textContent ?? "";
    if (nextText === initialValues.get(key)) continue;

    node.data = nextText;
    changed = true;
  }

  return changed ? doc.body.innerHTML : originalHtml;
}

/** Moves the caret to the end after pasted or rich clipboard content is flattened. */
function moveCaretToEnd(element: HTMLElement): void {
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(element);
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
}

/** Inserts clipboard text without allowing clipboard HTML to alter the email markup. */
function insertPlainText(element: HTMLElement, text: string): void {
  const selection = window.getSelection();
  if (!selection?.rangeCount) {
    element.append(document.createTextNode(text));
    moveCaretToEnd(element);
    return;
  }

  const range = selection.getRangeAt(0);
  if (!element.contains(range.commonAncestorContainer)) {
    element.append(document.createTextNode(text));
    moveCaretToEnd(element);
    return;
  }

  range.deleteContents();
  const textNode = document.createTextNode(text);
  range.insertNode(textNode);
  range.setStartAfter(textNode);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

/**
 * Makes arbitrary custom HTML text nodes editable while keeping every tag and
 * attribute immutable. Existing `data-slot` blocks continue to use the richer
 * slot renderer above this plain custom-HTML fallback.
 */
function CustomHtmlTextRenderer({
  mod,
  theme,
  onSelectModule,
}: {
  mod: EmailModule;
  theme: Theme;
  onSelectModule: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const updateModule = useEmailStore((s) => s.updateModule);
  const initialValuesRef = useRef(new Map<string, string>());
  const renderedHtml = useMemo(
    () => editableCustomHtml(mod.htmlOverride ?? "", theme),
    [mod.htmlOverride, theme]
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialValues = new Map<string, string>();
    const cleanups: (() => void)[] = [];
    const editors = container.querySelectorAll<HTMLElement>(
      `[${CUSTOM_HTML_TEXT_ATTRIBUTE}]`
    );

    for (const editor of editors) {
      const key = editor.getAttribute(CUSTOM_HTML_TEXT_ATTRIBUTE);
      if (!key) continue;
      initialValues.set(key, editor.textContent ?? "");

      const onClick = (event: Event) => {
        event.preventDefault();
        event.stopPropagation();
      };
      const onFocus = () => onSelectModule();
      const onInput = () => {
        if (editor.children.length === 0) return;
        const plainText = editor.innerText || editor.textContent || "";
        editor.textContent = plainText;
        moveCaretToEnd(editor);
      };
      const onPaste = (event: Event) => {
        event.preventDefault();
        event.stopPropagation();
        const clipboard = (event as ClipboardEvent).clipboardData;
        insertPlainText(editor, clipboard?.getData("text/plain") ?? "");
      };
      const onDrop = (event: Event) => {
        event.preventDefault();
        event.stopPropagation();
      };
      const onBlur = () => {
        const nextHtml = commitCustomHtmlText(
          mod.htmlOverride ?? "",
          container,
          initialValuesRef.current
        );
        if (nextHtml !== mod.htmlOverride) {
          updateModule(mod.id, { htmlOverride: nextHtml });
        }
      };

      editor.addEventListener("click", onClick);
      editor.addEventListener("focus", onFocus);
      editor.addEventListener("input", onInput);
      editor.addEventListener("paste", onPaste);
      editor.addEventListener("drop", onDrop);
      editor.addEventListener("blur", onBlur);
      cleanups.push(() => {
        editor.removeEventListener("click", onClick);
        editor.removeEventListener("focus", onFocus);
        editor.removeEventListener("input", onInput);
        editor.removeEventListener("paste", onPaste);
        editor.removeEventListener("drop", onDrop);
        editor.removeEventListener("blur", onBlur);
      });
    }

    initialValuesRef.current = initialValues;
    return () => cleanups.forEach((cleanup) => cleanup());
  }, [mod.htmlOverride, mod.id, onSelectModule, renderedHtml, updateModule]);

  return (
    <div
      ref={containerRef}
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
}

// ── HybridSlotRenderer ─────────────────────────────────────────────────────
// Renders an htmlOverride block that has editableSlots.
// - Text/html slots → contentEditable, wired to the same RichTextToolbar
//   that standard TextRender uses. Click = inline edit, blur = save.
// - Image slots → clickable <img>, click sets slot selection so the right
//   sidebar shows the full image panel (URL, upload, AI, alt, link, width…).
// - Href slots → edited via the sidebar SlotsPanel only (no inline UI).

function HybridSlotRenderer({
  mod,
  theme,
  onSelectModule,
}: {
  mod: EmailModule;
  theme: Theme;
  onSelectModule: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const updateSlot = useEmailStore((s) => s.updateSlot);
  const setSelection = useEmailStore((s) => s.setSelection);
  const setActiveEl = useRichTextStore((s) => s.setActiveEl);

  // Build modified HTML: resolve theme tokens, then replace data-slot="key" with
  // id="vt-slot-{moduleId}-{key}" so we can query them reliably after DOM insertion.
  const modifiedHtml = useMemo(() => {
    if (!mod.htmlOverride || !mod.editableSlots) {
      // Even without slots, still apply theme tokens for display
      return mod.htmlOverride ? applyThemeTokens(mod.htmlOverride, theme) : "";
    }
    // Apply theme tokens first, then process slot placeholders
    const tokenized = applyThemeTokens(mod.htmlOverride, theme);
    const doc = new DOMParser().parseFromString(tokenized, "text/html");
    for (const key of Object.keys(mod.editableSlots)) {
      const el = doc.body.querySelector(`[data-slot="${key}"]`);
      if (!el) continue;
      el.id = `vt-slot-${mod.id}-${key}`;
      el.removeAttribute("data-slot");
    }
    return doc.body.innerHTML;
  }, [mod.htmlOverride, mod.editableSlots, mod.id, theme]);

  // Track which slots are currently being edited to avoid clobbering in-progress edits.
  const focusedSlotRef = useRef<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !mod.editableSlots) return;

    const cleanups: (() => void)[] = [];

    for (const [key, slot] of Object.entries(mod.editableSlots)) {
      if (!slot) continue;
      const el = container.querySelector(`#vt-slot-${mod.id}-${key}`);
      if (!el) continue;

      if (slot.type === "text" || slot.type === "html") {
        const htmlEl = el as HTMLElement;

        // Sync content only when not focused
        if (focusedSlotRef.current !== key) {
          htmlEl.innerHTML =
            slot.type === "html"
              ? slot.value
              : slot.value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        }
        htmlEl.contentEditable = "true";
        htmlEl.style.outline = "none";
        htmlEl.style.cursor = "text";

        const onFocus = () => {
          focusedSlotRef.current = key;
          setActiveEl(htmlEl);
        };
        const onBlur = (e: Event) => {
          focusedSlotRef.current = null;
          const related = (e as FocusEvent).relatedTarget as HTMLElement | null;
          if (!related?.closest("[data-rich-toolbar]")) {
            setActiveEl(null);
          }
          const next = slot.type === "html" ? htmlEl.innerHTML : htmlEl.textContent ?? "";
          if (next !== slot.value) {
            updateSlot(mod.id, key, { value: next });
          }
        };
        const onClick = (e: Event) => { e.stopPropagation(); };

        htmlEl.addEventListener("focus", onFocus);
        htmlEl.addEventListener("blur", onBlur);
        htmlEl.addEventListener("click", onClick);

        cleanups.push(() => {
          htmlEl.removeEventListener("focus", onFocus);
          htmlEl.removeEventListener("blur", onBlur);
          htmlEl.removeEventListener("click", onClick);
          htmlEl.contentEditable = "false";
        });

      } else if (slot.type === "image") {
        const imgEl = el as HTMLImageElement;
        imgEl.src = slot.value;
        if (slot.alt !== undefined) imgEl.alt = slot.alt;
        imgEl.style.cursor = "pointer";

        const onMouseEnter = () => { imgEl.style.outline = "2px solid #f59e0b"; };
        const onMouseLeave = () => { imgEl.style.outline = ""; };
        const onClick = (e: Event) => {
          e.stopPropagation();
          setSelection({ kind: "slot", moduleId: mod.id, slotKey: key });
        };

        imgEl.addEventListener("mouseenter", onMouseEnter);
        imgEl.addEventListener("mouseleave", onMouseLeave);
        imgEl.addEventListener("click", onClick);

        cleanups.push(() => {
          imgEl.removeEventListener("mouseenter", onMouseEnter);
          imgEl.removeEventListener("mouseleave", onMouseLeave);
          imgEl.removeEventListener("click", onClick);
        });
      }
    }

    return () => cleanups.forEach((c) => c());
  });

  return (
    <div
      ref={containerRef}
      dangerouslySetInnerHTML={{ __html: modifiedHtml }}
    />
  );
}

export function Canvas() {
  const {
    doc,
    selection,
    setSelection,
    reorderModules,
    deleteModule,
    duplicateModule,
    deleteElement,
    moveElement,
    viewMode,
    htmlEditMode,
  } = useEmailStore();

  const setActiveEl = useRichTextStore((s) => s.setActiveEl);

  // Hide the rich text toolbar whenever the selection changes (user clicked a different block).
  useEffect(() => {
    setActiveEl(null);
  }, [selection, setActiveEl]);

  const [htmlEditingModuleId, setHtmlEditingModuleId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const from = doc.modules.findIndex((m) => m.id === active.id);
    const to = doc.modules.findIndex((m) => m.id === over.id);
    if (from === -1 || to === -1) return;
    reorderModules(from, to);
  };

  const bg = resolveToken(doc.settings.backgroundColor, doc.theme) as string;
  const cbg = resolveToken(doc.settings.contentBackgroundColor, doc.theme) as string;

  const reorderedIds = doc.modules.map((m) => m.id);
  const canvasWidth = viewMode === "mobile" ? MOBILE_WIDTH : doc.settings.width;

  // Prevent links from navigating while in the builder canvas.
  const blockLinkNavigation = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    const link = target.closest("a");
    if (link) e.preventDefault();
  };

  return (
    <>
      <RichTextToolbar />
      <div
        className="flex-1 overflow-y-auto"
        style={{ background: bg }}
        onClick={() => setSelection({ kind: "email" })}
        onClickCapture={blockLinkNavigation}
      >
        <div className="py-8 flex justify-center">
          <div
            className={`shadow-lg transition-all duration-200 ${viewMode === "mobile" ? "rounded-[28px] border-[10px] border-gray-800" : ""}`}
            style={{ width: canvasWidth, background: cbg, minHeight: 300 }}
            onClick={(e) => e.stopPropagation()}
          >
            {doc.modules.length === 0 && (
              <div className="p-12 text-center text-gray-400 text-sm">
                Add modules from the left sidebar to start building your email.
              </div>
            )}
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={reorderedIds} strategy={verticalListSortingStrategy}>
                {doc.modules.map((m, i) => (
                  <SortableModule
                    key={m.id}
                    mod={m}
                    index={i}
                    viewMode={viewMode}
                    htmlEditMode={htmlEditMode}
                    selected={selection?.kind === "module" && selection.moduleId === m.id}
                    selectionEl={
                      selection?.kind === "element" && selection.moduleId === m.id
                        ? selection.elementId
                        : null
                    }
                    theme={doc.theme}
                    onSelectModule={() => setSelection({ kind: "module", moduleId: m.id })}
                    onSelectElement={(elId) =>
                      setSelection({ kind: "element", moduleId: m.id, elementId: elId })
                    }
                    onDuplicate={() => duplicateModule(m.id)}
                    onDelete={() => deleteModule(m.id)}
                    onEditHtml={() => setHtmlEditingModuleId(m.id)}
                  />
                ))}
              </SortableContext>
            </DndContext>
          </div>
        </div>
      </div>

      {/* Block HTML editor modal */}
      {htmlEditingModuleId && (
        <BlockHtmlEditor
          moduleId={htmlEditingModuleId}
          onClose={() => setHtmlEditingModuleId(null)}
        />
      )}
    </>
  );
}

function SortableModule(props: {
  mod: EmailModule;
  index: number;
  viewMode: "desktop" | "mobile";
  htmlEditMode: boolean;
  selected: boolean;
  selectionEl: string | null;
  theme: Theme;
  onSelectModule: () => void;
  onSelectElement: (id: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onEditHtml: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.mod.id,
  });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    position: "relative",
    // Lift the selected module above its siblings so the selection toolbar
    // (which overflows outside the block bounds) is never obscured.
    zIndex: props.selected ? 10 : "auto",
  };
  return (
    <div ref={setNodeRef} style={style}>
      <ModuleView
        mod={props.mod}
        viewMode={props.viewMode}
        htmlEditMode={props.htmlEditMode}
        selected={props.selected}
        selectionEl={props.selectionEl}
        theme={props.theme}
        onSelectModule={props.onSelectModule}
        onSelectElement={props.onSelectElement}
        onDuplicate={props.onDuplicate}
        onDelete={props.onDelete}
        onEditHtml={props.onEditHtml}
        dragHandle={
          <button
            {...attributes}
            {...listeners}
            className="bg-blue-600 text-white p-1 rounded cursor-grab active:cursor-grabbing"
            title="Drag to reorder"
            onClick={(e) => e.stopPropagation()}
          >
            <GripVertical size={14} />
          </button>
        }
      />
    </div>
  );
}

function ModuleView({
  mod,
  viewMode,
  htmlEditMode,
  selected,
  selectionEl,
  theme,
  onSelectModule,
  onSelectElement,
  onDuplicate,
  onDelete,
  onEditHtml,
  dragHandle,
}: {
  mod: EmailModule;
  viewMode: "desktop" | "mobile";
  htmlEditMode: boolean;
  selected: boolean;
  selectionEl: string | null;
  theme: Theme;
  onSelectModule: () => void;
  onSelectElement: (id: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onEditHtml: () => void;
  dragHandle: React.ReactNode;
}) {
  const rawStyle = (mod.style ?? {}) as Record<string, unknown>;
  const hideOn = rawStyle.hideOn as "mobile" | "desktop" | undefined;
  if (hideOn === viewMode) return null;
  const merged = mergeMobile(rawStyle, viewMode);
  const s = resolveStyle(merged, theme);
  const [hovered, setHovered] = useState(false);
  const moduleStyle: React.CSSProperties = {
    backgroundColor: s.backgroundColor as string,
    paddingTop: (s.paddingTop as number) ?? 0,
    paddingBottom: (s.paddingBottom as number) ?? 0,
    paddingLeft: (s.paddingLeft as number) ?? 0,
    paddingRight: (s.paddingRight as number) ?? 0,
    borderRadius: s.borderRadius as number,
    position: "relative",
    outline: selected
      ? "2px solid #2563eb"
      : hovered
      ? "1px dashed #93c5fd"
      : "1px dashed transparent",
    outlineOffset: -2,
    cursor: "pointer",
  };

  return (
    <div
      style={moduleStyle}
      onClick={(e) => {
        e.stopPropagation();
        onSelectModule();
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Hover label (when not selected and not in html edit mode) */}
      {!selected && !htmlEditMode && hovered && (
        <div className="absolute top-0 right-0 z-10 bg-blue-600 text-white text-[10px] px-1.5 py-0.5 rounded-bl pointer-events-none">
          Click to select: {mod.name}
        </div>
      )}
      {selected && (
        // Toolbar sits INSIDE the block at the top-left so it is never clipped
        // by the scroll container or hidden above the first block in the canvas.
        <div
          className="absolute top-0 left-0 z-20 flex items-center gap-1 p-1 rounded-br bg-blue-600 shadow-md"
          onClick={(e) => e.stopPropagation()}
        >
          {dragHandle}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDuplicate();
            }}
            className="text-white p-1 rounded hover:bg-blue-700"
            title="Duplicate"
          >
            <Copy size={14} />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="text-white p-1 rounded hover:bg-red-600"
            title="Delete"
          >
            <Trash2 size={14} />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onEditHtml();
            }}
            className={`text-white p-1 rounded hover:bg-blue-800 ${mod.htmlOverride ? "bg-orange-500 hover:bg-orange-600" : ""}`}
            title="Edit HTML for this block"
          >
            <Code2 size={14} />
          </button>
          <span className="text-white text-[10px] font-medium px-1.5 py-0.5">
            {mod.name}
          </span>
          {mod.htmlOverride && (
            <span className="text-[10px] font-medium px-1 py-0.5 bg-orange-500 text-white rounded ml-0.5">
              HTML
            </span>
          )}
        </div>
      )}

      {/* HTML edit mode: show edit-code button on unselected blocks too */}
      {htmlEditMode && !selected && (hovered || mod.htmlOverride) && (
        <div
          className="absolute top-0 right-0 z-20 flex items-center gap-1 p-1"
          onClick={(e) => e.stopPropagation()}
        >
          {mod.htmlOverride && (
            <span className="text-[10px] font-medium px-1.5 py-0.5 bg-orange-500 text-white rounded">
              HTML
            </span>
          )}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onEditHtml();
            }}
            className="bg-blue-600 text-white p-1 rounded hover:bg-blue-700 shadow"
            title="Edit HTML for this block"
          >
            <Code2 size={13} />
          </button>
        </div>
      )}

      {/* Render block content */}
      {mod.htmlOverride ? (
        mod.editableSlots && Object.keys(mod.editableSlots).length > 0 ? (
          // Editable-slots mode: inline text editing + image selection via HybridSlotRenderer
          <HybridSlotRenderer mod={mod} theme={theme} onSelectModule={onSelectModule} />
        ) : (
          // Plain custom HTML: only text nodes are editable; markup and links stay immutable.
          <CustomHtmlTextRenderer
            mod={mod}
            theme={theme}
            onSelectModule={onSelectModule}
          />
        )
      ) : (
        mod.children.map((c, i) => (
          <ElementView
            key={c.id}
            el={c}
            index={i}
            totalElements={mod.children.length}
            viewMode={viewMode}
            theme={theme}
            moduleId={mod.id}
            moduleSelected={selected}
            selected={selectionEl === c.id}
            onSelect={() => onSelectElement(c.id)}
            onSelectModule={onSelectModule}
          />
        ))
      )}
    </div>
  );
}

function ElementView({
  el,
  index,
  totalElements,
  viewMode,
  theme,
  moduleId,
  moduleSelected,
  selected,
  onSelect,
  onSelectModule,
}: {
  el: EmailElement;
  index: number;
  totalElements: number;
  viewMode: "desktop" | "mobile";
  theme: Theme;
  moduleId: string;
  moduleSelected: boolean;
  selected: boolean;
  onSelect: () => void;
  onSelectModule: () => void;
}) {
  const moveElement = useEmailStore((s) => s.moveElement);
  const deleteElement = useEmailStore((s) => s.deleteElement);
  const elStyle = (el as { style?: Record<string, unknown> }).style;
  const hideOn = elStyle?.hideOn as "mobile" | "desktop" | undefined;
  if (hideOn === viewMode) return null;
  const wrapStyle: React.CSSProperties = {
    // Amber outline when selected; a faint border otherwise so element
    // boundaries stay visible even when text colour is white or near-white.
    outline: selected ? "2px solid #f59e0b" : "1px dashed rgba(0,0,0,0.08)",
    outlineOffset: -1,
    position: "relative",
  };
  // Two-click drilldown: clicking an element when its module is not selected
  // selects the MODULE first; a second click then drills into the element.
  // This makes module selection intuitive (you don't keep landing on a child).
  const handle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!moduleSelected && !selected) {
      onSelectModule();
      return;
    }
    onSelect();
  };

  const toolbar = selected && (
    <div
      className="absolute top-0 right-0 z-20 flex items-center gap-1 p-1 rounded-bl bg-amber-500 shadow-md"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        onClick={() => onSelectModule()}
        className="text-white p-1 rounded hover:bg-amber-600"
        title="Select parent block"
      >
        <MousePointer2 size={12} />
      </button>
      <button
        disabled={index === 0}
        onClick={() => moveElement(moduleId, el.id, -1)}
        className="text-white p-1 rounded disabled:opacity-40 hover:bg-amber-600"
        title="Move up"
      >
        <ArrowUp size={12} />
      </button>
      <button
        disabled={index === totalElements - 1}
        onClick={() => moveElement(moduleId, el.id, 1)}
        className="text-white p-1 rounded disabled:opacity-40 hover:bg-amber-600"
        title="Move down"
      >
        <ArrowDown size={12} />
      </button>
      <button
        onClick={() => deleteElement(moduleId, el.id)}
        className="text-white p-1 rounded hover:bg-red-600"
        title="Delete element"
      >
        <Trash2 size={12} />
      </button>
      <span className="text-white text-[10px] font-medium px-1 py-0.5">
        {el.type}
      </span>
    </div>
  );

  const wrapWith = (inner: React.ReactNode) => (
    <div style={wrapStyle} onClick={handle}>
      {toolbar}
      {inner}
    </div>
  );

  switch (el.type) {
    case "text":
      return wrapWith(<TextRender el={el} viewMode={viewMode} theme={theme} moduleId={moduleId} />);
    case "image":
      return wrapWith(<ImageRender el={el} viewMode={viewMode} theme={theme} />);
    case "button":
      return wrapWith(<ButtonRender el={el} viewMode={viewMode} theme={theme} />);
    case "spacer":
      return wrapWith(<SpacerRender el={el} />);
    case "divider":
      return wrapWith(<DividerRender el={el} viewMode={viewMode} theme={theme} />);
    case "productGrid":
      return wrapWith(<ProductGridRender el={el} viewMode={viewMode} theme={theme} />);
  }
}

function TextRender({
  el,
  viewMode,
  theme,
  moduleId,
}: {
  el: TextElement;
  viewMode: "desktop" | "mobile";
  theme: Theme;
  moduleId: string;
}) {
  const updateElement = useEmailStore((s) => s.updateElement);
  const setActiveEl = useRichTextStore((s) => s.setActiveEl);

  const divRef = useRef<HTMLDivElement>(null);
  const isFocusedRef = useRef(false);
  const editingRef = useRef(false);
  // Keep latest store content in a ref so the blur handler can compare
  // without needing el.content as a dep that causes re-renders.
  const storeContentRef = useRef(el.content);
  storeContentRef.current = el.content;

  // KEY FIX: sync innerHTML from the store ONLY when the element is NOT focused.
  // This prevents React from clobbering an in-progress text selection or cursor
  // position whenever a parent re-renders (which was the root cause of selection
  // being lost as soon as the user started editing).
  useEffect(() => {
    const div = divRef.current;
    if (!div || isFocusedRef.current) return;
    if (div.innerHTML !== el.content) {
      div.innerHTML = el.content;
    }
  });

  const merged = mergeMobile(el.style as Record<string, unknown>, viewMode);
  const rawStyle = el.style as Record<string, unknown> ?? {};
  const s = resolveStyle(merged, theme);

  // Apply heading theme tokens for headline elements (mirrors renderer.ts logic)
  const h = theme.tokens.heading;
  const isHeadline = el.role === "headline";
  let effectiveColor    = (s.color as string) ?? "#000000";
  let effectiveFontSize = s.fontSize as number | undefined;
  let effectiveFontWeight = s.fontWeight as React.CSSProperties["fontWeight"] | undefined;
  if (isHeadline && h) {
    const isTokenRefOrUnset = (v: unknown) =>
      v === undefined || v === null || (typeof v === "string" && /^\{[\w.]+\}$/.test(v));
    if (h.color && isTokenRefOrUnset(rawStyle.color)) {
      const resolved = resolveToken(h.color, theme);
      if (typeof resolved === "string") effectiveColor = resolved;
    }
    if (h.fontSize !== undefined && isTokenRefOrUnset(rawStyle.fontSize)) effectiveFontSize = h.fontSize;
    if (h.fontWeight && isTokenRefOrUnset(rawStyle.fontWeight)) effectiveFontWeight = h.fontWeight as React.CSSProperties["fontWeight"];
  }

  const isLightColor = isColorLight(effectiveColor);

  const style: React.CSSProperties = {
    fontFamily: s.fontFamily as string,
    fontSize: effectiveFontSize,
    lineHeight: s.lineHeight as number,
    letterSpacing: s.letterSpacing as number,
    fontWeight: effectiveFontWeight,
    color: effectiveColor,
    textAlign: s.align as React.CSSProperties["textAlign"],
    paddingTop: (s.paddingTop as number) ?? 8,
    paddingBottom: (s.paddingBottom as number) ?? 8,
    paddingLeft: (s.paddingLeft as number) ?? 16,
    paddingRight: (s.paddingRight as number) ?? 16,
    margin: 0,
    minHeight: "1.5em",
    outline: "none",
    ...(isLightColor
      ? { textShadow: "0 0 8px rgba(0,0,0,0.55), 0 1px 2px rgba(0,0,0,0.45)" }
      : undefined),
  };

  return (
    <div
      ref={divRef}
      data-email-text="true"
      style={style}
      contentEditable
      suppressContentEditableWarning
      onFocus={(e) => {
        isFocusedRef.current = true;
        editingRef.current = true;
        setActiveEl(e.currentTarget);
      }}
      onBlur={(e) => {
        isFocusedRef.current = false;
        editingRef.current = false;
        const related = e.relatedTarget as HTMLElement | null;
        if (!related?.closest("[data-rich-toolbar]")) {
          setActiveEl(null);
        }
        const next = e.currentTarget.innerHTML;
        if (next !== storeContentRef.current) {
          updateElement(moduleId, el.id, { content: next } as Partial<TextElement>);
        }
      }}
      onClick={(e) => {
        if (editingRef.current) e.stopPropagation();
      }}
    />
  );
}

function ImageRender({ el, viewMode, theme }: { el: ImageElement; viewMode: "desktop" | "mobile"; theme: Theme }) {
  const merged = mergeMobile(el.style as Record<string, unknown>, viewMode);
  const s = resolveStyle(merged, theme);
  const wrap: React.CSSProperties = {
    textAlign: (s.align as React.CSSProperties["textAlign"]) ?? "center",
    paddingTop: (s.paddingTop as number) ?? 0,
    paddingBottom: (s.paddingBottom as number) ?? 0,
    paddingLeft: (s.paddingLeft as number) ?? 0,
    paddingRight: (s.paddingRight as number) ?? 0,
  };
  const img: React.CSSProperties = {
    display: "inline-block",
    maxWidth: "100%",
    width: s.width as number,
    height: (s.height as number) || "auto",
    borderRadius: s.borderRadius as number,
    // Visual affordance: pointer cursor so users know images are clickable/selectable.
    cursor: "pointer",
  };
  return (
    <div style={wrap}>
      <img src={el.src} alt={el.alt ?? ""} style={img} draggable={false} />
    </div>
  );
}

function ButtonRender({ el, viewMode, theme }: { el: ButtonElement; viewMode: "desktop" | "mobile"; theme: Theme }) {
  const merged = mergeMobile(el.style as Record<string, unknown>, viewMode);
  const rawStyle = el.style as Record<string, unknown> ?? {};
  const s = resolveStyle(merged, theme);
  const wrap: React.CSSProperties = {
    textAlign: (s.align as React.CSSProperties["textAlign"]) ?? "center",
    paddingTop: (s.paddingTop as number) ?? 12,
    paddingBottom: (s.paddingBottom as number) ?? 12,
    paddingLeft: (s.paddingLeft as number) ?? 16,
    paddingRight: (s.paddingRight as number) ?? 16,
  };
  const btnTokens = theme.tokens.button;
  const isTokenRefOrUnset = (v: unknown) =>
    v === undefined || v === null || (typeof v === "string" && /^\{[\w.]+\}$/.test(v));
  const radius = isTokenRefOrUnset(rawStyle.borderRadius)
    ? (btnTokens?.borderRadius ?? 6)
    : ((s.borderRadius as number) ?? 6);
  const borderWidth = btnTokens?.borderWidth ?? 0;
  const borderColor = (() => {
    const raw = btnTokens?.borderColor ?? "transparent";
    const resolved = resolveToken(raw, theme);
    return typeof resolved === "string" ? resolved : raw;
  })();
  const hasBorder = borderWidth > 0 && borderColor !== "transparent";
  const btn: React.CSSProperties = {
    display: "inline-block",
    backgroundColor: (s.backgroundColor as string) ?? "#3A7D52",
    color: (s.color as string) ?? "#fff",
    fontFamily: s.fontFamily as string,
    fontSize: (s.fontSize as number) ?? 16,
    fontWeight: (s.fontWeight as React.CSSProperties["fontWeight"]) ?? "bold",
    borderRadius: radius,
    padding: "12px 24px",
    textDecoration: "none",
    ...(hasBorder ? { border: `${borderWidth}px solid ${borderColor}` } : {}),
  };
  return (
    <div style={wrap}>
      <span style={btn}>{el.label}</span>
    </div>
  );
}

function SpacerRender({ el }: { el: SpacerElement }) {
  return <div style={{ height: el.height, background: "rgba(0,0,0,0.02)" }} />;
}

function DividerRender({ el, viewMode, theme }: { el: DividerElement; viewMode: "desktop" | "mobile"; theme: Theme }) {
  const merged = mergeMobile(el.style as Record<string, unknown>, viewMode);
  const s = resolveStyle(merged, theme);
  return (
    <div
      style={{
        paddingTop: (s.paddingTop as number) ?? 8,
        paddingBottom: (s.paddingBottom as number) ?? 8,
      }}
    >
      <hr
        style={{
          border: 0,
          borderTop: `${(s.thickness as number) ?? 1}px solid ${(s.color as string) ?? "#E5E7EB"}`,
          margin: 0,
        }}
      />
    </div>
  );
}

function ProductGridRender({
  el,
  viewMode,
  theme,
}: {
  el: ProductGridElement;
  viewMode: "desktop" | "mobile";
  theme: Theme;
}) {
  const merged = mergeMobile(el.style as Record<string, unknown>, viewMode);
  const s = resolveStyle(merged, theme);
  const isMobile = viewMode === "mobile";
  const cols = el.columns;
  const cardBg =
    (s.cardBackgroundColor as string) ?? (s.backgroundColor as string) ?? "transparent";
  const nameColor = (s.nameColor as string) ?? "#111827";
  const finalColor = (s.finalPriceColor as string) ?? "#3A7D52";
  const oldColor = (s.oldPriceColor as string) ?? "#9CA3AF";
  const btnBg = (s.buttonBackgroundColor as string) ?? "#3A7D52";
  const btnColor = (s.buttonColor as string) ?? "#FFFFFF";
  const radius = (s.borderRadius as number) ?? 0;
  const imageHeight = (s.imageHeight as number) || 0; // 0 = natural height
  const { before: cb, after: ca } = useEmailStore((s) => s.currency);

  // Product grid button tokens — read from theme, same as ButtonRender
  const pgBtnTokens = theme.tokens.button;
  const pgBtnRadius = pgBtnTokens?.borderRadius ?? 6;
  const pgBtnBorderWidth = pgBtnTokens?.borderWidth ?? 0;
  const pgBtnBorderColor = (() => {
    const raw = pgBtnTokens?.borderColor ?? "transparent";
    const resolved = resolveToken(raw, theme);
    return typeof resolved === "string" ? resolved : raw;
  })();
  const pgBtnBorder: React.CSSProperties = pgBtnBorderWidth > 0 && pgBtnBorderColor !== "transparent"
    ? { border: `${pgBtnBorderWidth}px solid ${pgBtnBorderColor}` }
    : {};

  const wrapStyle: React.CSSProperties = {
    paddingTop: (s.paddingTop as number) ?? 16,
    paddingBottom: (s.paddingBottom as number) ?? 16,
    paddingLeft: (s.paddingLeft as number) ?? 16,
    paddingRight: (s.paddingRight as number) ?? 16,
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
  };

  return (
    <div style={wrapStyle}>
      {el.products.map((p) => {
        const cellStyle: React.CSSProperties = {
          width: isMobile ? "100%" : `calc(${100 / cols}% - 8px)`,
          background: cardBg,
          borderRadius: radius,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        };
        return (
          <div key={p.id} style={cellStyle}>
            <img
              src={p.image}
              alt={p.imageAlt ?? p.name}
              style={{
                display: "block",
                width: "100%",
                height: imageHeight ? imageHeight : "auto",
                objectFit: imageHeight ? "cover" : undefined,
                borderRadius: radius,
              }}
            />
            <div
              style={{
                padding: "12px 12px 4px 12px",
                fontFamily: "Arial, Helvetica, sans-serif",
                fontSize: 15,
                fontWeight: "bold",
                color: nameColor,
                lineHeight: 1.3,
              }}
            >
              {p.name}
            </div>
            {el.showStars && p.stars != null && (
              <div
                className="stars"
                style={{
                  padding: "0 12px 4px 12px",
                  color: STAR_COLOR,
                  fontSize: 15,
                  letterSpacing: 1,
                }}
                aria-label={`${p.stars} out of 5 stars`}
              >
                {starGlyphs(p.stars)}
              </div>
            )}
            <div style={{ padding: "0 12px 8px 12px", fontFamily: "Arial, Helvetica, sans-serif" }}>
              {el.showOldPrice && p.oldPrice && (
                <span
                  className="old_price"
                  style={{
                    color: oldColor,
                    textDecoration: "line-through",
                    fontSize: 14,
                    marginRight: 8,
                  }}
                >
                  {cb}{p.oldPrice}{ca}
                </span>
              )}
              <span
                className="final_price"
                style={{ color: finalColor, fontWeight: "bold", fontSize: 18 }}
              >
                {cb}{p.finalPrice}{ca}
              </span>
            </div>
            {el.showDescription && p.description && (
              <div
                style={{
                  padding: "0 12px 8px 12px",
                  fontFamily: "Arial, Helvetica, sans-serif",
                  fontSize: 13,
                  color: "#6B7280",
                  lineHeight: 1.5,
                }}
              >
                {p.description}
              </div>
            )}
            {el.showButton && (
              <div style={{ padding: "4px 12px 12px 12px", textAlign: "center", marginTop: "auto" }}>
                <span
                  style={{
                    display: "inline-block",
                    padding: "10px 18px",
                    fontFamily: "Arial, Helvetica, sans-serif",
                    fontSize: 13,
                    fontWeight: "bold",
                    color: btnColor,
                    backgroundColor: btnBg,
                    borderRadius: pgBtnRadius,
                    textDecoration: "none",
                    ...pgBtnBorder,
                  }}
                >
                  {p.buttonLabel ?? el.buttonLabel ?? "Shop now"}
                </span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
