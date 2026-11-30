const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  D = require("../runtime/editor/model.js");
test("editor documents, hierarchy, history and runtime copies", () => {
  const d = new D.Document(D.project("Game", "platformer")),
    original = JSON.stringify(d.data);
  assert.equal(d.scene.objects.length, 6);
  const a = d.add(),
    b = d.add();
  d.selection = new Set([a.id, b.id]);
  d.group();
  const group = d.roots()[0];
  assert.equal(group.type, "Group");
  assert.equal(d.scene.objects.filter((o) => o.parent === group.id).length, 2);
  d.duplicate();
  assert.equal(d.scene.objects.filter((o) => o.type === "Group").length, 2);
  d.undo();
  assert.equal(d.scene.objects.filter((o) => o.type === "Group").length, 1);
  d.redo();
  assert.equal(d.scene.objects.filter((o) => o.type === "Group").length, 2);
  const sim = d.simulate();
  sim.objects[0].position[0] = 999;
  assert.notEqual(d.scene.objects[0].position[0], 999);
  const before = JSON.stringify(d.data);
  assert.throws(() => d.reparent(group.id, a.id), /cyclic/);
  assert.equal(JSON.stringify(d.data), before);
  d.selection = new Set([group.id]);
  d.remove();
  assert.ok(!d.scene.objects.some((o) => o.parent === group.id));
  d.undo();
  assert.ok(d.scene.objects.some((o) => o.parent === group.id));
  assert.notEqual(JSON.stringify(d.data), original);
});
test("scene operations and untrusted imports are transactional", () => {
  const d = new D.Document(D.project());
  const start = d.scene.id;
  d.addScene();
  const second = d.scene.id;
  d.duplicateScene();
  assert.equal(d.data.scenes.length, 3);
  d.deleteScene();
  assert.equal(d.data.scenes.length, 2);
  d.switchScene(second);
  d.deleteScene();
  assert.equal(d.scene.id, start);
  assert.throws(() => d.deleteScene(), /at least one/);
  const before = JSON.stringify(d.data);
  assert.throws(
    () => d.change("invalid", (_, s) => (s.objects[0].scale[0] = NaN)),
    /transform/,
  );
  assert.equal(JSON.stringify(d.data), before);
  const bad = D.clone(d.data);
  bad.scenes[0].objects[0].parent = "missing";
  assert.throws(() => D.validate(bad), /parent/);
  assert.throws(
    () =>
      D.validate(
        JSON.parse(
          JSON.stringify(d.data).replace(
            '"resources":{}',
            '"resources":{"__proto__":{}}',
          ),
        ),
      ),
    /Reserved/,
  );
});
