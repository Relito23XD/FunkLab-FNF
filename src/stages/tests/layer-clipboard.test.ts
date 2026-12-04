import assert from "node:assert/strict";
import test from "node:test";
import { useEditor } from "../src/store";
import {
  emptyProject,
  newExtraChar,
  newLayer,
  newBehavior,
} from "../src/lib/defaults";
import { copyLayer, deleteLayer, pasteLayer } from "../src/lib/actions";

function fresh() {
  useEditor.setState({
    project: emptyProject(),
    assets: [],
    past: [],
    future: [],
    selectedId: null,
    mergeKey: null,
    mergeTime: 0,
    toast: () => {},
  });
}
test("layer clipboard is a detached value; cut, repeated paste and undo keep unique ids", () => {
  fresh();
  const layer = newLayer("square", {
    name: "copiable",
    x: 12,
    y: 34,
    behaviors: [newBehavior("rain")],
  });
  useEditor.getState().commit((p) => {
    p.layers.push(layer);
  });
  assert.equal(copyLayer(layer.id), true);
  deleteLayer(layer.id);
  pasteLayer();
  pasteLayer();
  let copies = useEditor
    .getState()
    .project.layers.filter((l) => l.name.startsWith("copiable"));
  assert.equal(copies.length, 2);
  assert.equal(new Set(copies.map((l) => l.id)).size, 2);
  assert.equal(new Set(copies.map((l) => l.name)).size, 2);
  assert.deepEqual(
    copies.map((l) => l.x),
    [52, 92],
  ); // repeated paste offsets each independent copy
  assert.notEqual(copies[0].behaviors[0].id, copies[1].behaviors[0].id);
  useEditor.getState().undo();
  copies = useEditor
    .getState()
    .project.layers.filter((l) => l.name.startsWith("copiable"));
  assert.equal(copies.length, 1);
  useEditor.getState().redo();
  assert.equal(
    useEditor
      .getState()
      .project.layers.filter((l) => l.name.startsWith("copiable")).length,
    2,
  );
});

test("extra character clipboard survives deletion and cannot replace a base character", () => {
  fresh();
  const extra = newExtraChar({ id: "guest", name: "guest", x: 123, y: 456 });
  const layer = newLayer("extra", { id: "xchar_guest", name: "guest" });
  useEditor.getState().commit((p) => {
    p.extraChars.push(extra);
    p.layers.push(layer);
  });
  assert.equal(copyLayer(layer.id), true);
  deleteLayer(layer.id);
  pasteLayer();
  const st = useEditor.getState();
  assert.equal(st.project.extraChars.length, 1);
  const pasted = st.project.extraChars[0];
  assert.notEqual(pasted.id, "guest");
  assert.equal(pasted.x, 163);
  assert.equal(pasted.y, 496);
  assert(st.project.layers.some((l) => l.id === `xchar_${pasted.id}`));
  const base = st.project.layers.find((l) => l.kind === "boyfriend")!;
  assert.equal(copyLayer(base.id), false);
  assert.equal(
    st.project.characters.boyfriend,
    useEditor.getState().project.characters.boyfriend,
  );
});
