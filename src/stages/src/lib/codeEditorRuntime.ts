import { basicSetup } from "codemirror";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { indentWithTab } from "@codemirror/commands";
import { StreamLanguage } from "@codemirror/language";
import { openSearchPanel } from "@codemirror/search";
import { lua } from "@codemirror/legacy-modes/mode/lua";
import { shader } from "@codemirror/legacy-modes/mode/clike";
import { oneDark } from "@codemirror/theme-one-dark";

export interface CodeEditorHandle {
  destroy(): void;
  getValue(): string;
  setWrap(value: boolean): void;
  setFontSize(size: number): void;
  search(): void;
  focus(): void;
}
interface CodeEditorOptions {
  parent: HTMLElement;
  initial: string;
  language: "lua" | "glsl";
  onUpdate(value: string, position: string): void;
}
declare global {
  interface Window {
    FunkLabCodeEditor: { create(options: CodeEditorOptions): CodeEditorHandle };
  }
}
window.FunkLabCodeEditor = {
  create({ parent, initial, language, onUpdate }) {
    const wrapping = new Compartment();
    const view = new EditorView({
      parent,
      state: EditorState.create({
        doc: initial,
        extensions: [
          basicSetup,
          EditorState.phrases.of({
            Find: "Buscar",
            Replace: "Reemplazar",
            next: "siguiente",
            previous: "anterior",
            all: "todos",
            "match case": "distinguir mayúsculas",
            "by word": "palabra completa",
            regexp: "expresión regular",
            replace: "reemplazar",
            "replace all": "reemplazar todo",
            close: "cerrar",
            "Go to line": "Ir a línea",
            go: "ir",
          }),
          oneDark,
          wrapping.of([]),
          StreamLanguage.define(language === "lua" ? lua : shader),
          keymap.of([indentWithTab]),
          EditorView.contentAttributes.of({
            "aria-label": `Código ${language === "lua" ? "Lua" : "GLSL"}`,
            spellcheck: "false",
          }),
          EditorView.theme(
            {
              "&": {
                height: "100%",
                backgroundColor: "#202327",
                color: "#e5edf4",
              },
              ".cm-scroller": {
                overflow: "auto",
                fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace",
                lineHeight: "1.7",
              },
              ".cm-content": { padding: "14px 0", caretColor: "#9bdcff" },
              ".cm-line": { padding: "0 12px" },
              ".cm-gutters": {
                backgroundColor: "#272c32",
                color: "#9ba9b6",
                borderRight: "1px solid #424b54",
              },
              ".cm-activeLine, .cm-activeLineGutter": {
                backgroundColor: "#9bdcff12",
              },
              "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection":
                { backgroundColor: "#39749a66 !important" },
              ".cm-panels": { backgroundColor: "#30363d", color: "#e5edf4" },
              ".cm-cursor": { borderLeftColor: "#9bdcff" },
              ".cm-foldPlaceholder": {
                backgroundColor: "#354653",
                color: "#9bdcff",
                border: "none",
              },
            },
            { dark: true },
          ),
          EditorView.updateListener.of((update) => {
            if (update.selectionSet || update.docChanged) {
              const cursor = update.state.selection.main.head;
              const line = update.state.doc.lineAt(cursor);
              onUpdate(
                update.state.doc.toString(),
                `Línea ${line.number} · Columna ${cursor - line.from + 1}`,
              );
            }
          }),
        ],
      }),
    });
    return {
      destroy: () => view.destroy(),
      getValue: () => view.state.doc.toString(),
      setWrap: (value) =>
        view.dispatch({
          effects: wrapping.reconfigure(value ? EditorView.lineWrapping : []),
        }),
      setFontSize: (size) => {
        view.dom.style.fontSize = `${size}px`;
        view.requestMeasure();
      },
      search: () => {
        openSearchPanel(view);
      },
      focus: () => view.focus(),
    };
  },
};
