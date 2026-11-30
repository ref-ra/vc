/* Serializable editor documents. No renderer, DOM, game world or runtime state. */
const EditorData = (() => {
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const id = () =>
    "e" +
    (globalThis.crypto?.randomUUID?.() ||
      Date.now().toString(36) + Math.random().toString(36).slice(2));
  const name = (value) => {
    if (typeof value !== "string" || !value.trim() || value.length > 120)
      throw Error("Name must contain 1–120 characters");
    return value.trim();
  };
  function object(type = "Part", label = type) {
    return {
      id: id(),
      name: name(label),
      type,
      parent: null,
      position: [0, 0.5, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      visible: true,
      properties: { color: "#68c7b0", opacity: 1, solid: true },
      components: {},
    };
  }
  const scene = (label = "Scene") => ({
    id: id(),
    name: name(label),
    objects: [],
    settings: { background: "#182b37", gravity: -9.8 },
  });
  function project(label = "Untitled game", template = "baseplate") {
    const s = scene("Main scene");
    if (template !== "empty") {
      const p = object("Part", "Baseplate");
      p.position = [0, -0.5, 0];
      p.scale = [20, 1, 20];
      p.properties.color = "#506c66";
      s.objects.push(p);
    }
    if (template === "platformer")
      for (let i = 0; i < 5; i++) {
        const p = object("Part", "Platform " + (i + 1));
        p.position = [i * 3, 1 + i, 0];
        p.scale = [2, 0.5, 2];
        s.objects.push(p);
      }
    return {
      format: "voxelcraft-project",
      version: 1,
      id: id(),
      name: name(label),
      created: Date.now(),
      updated: Date.now(),
      config: { startScene: s.id },
      settings: { snap: 1, angleSnap: 15 },
      scenes: [s],
      assets: [],
      scripts: [],
      resources: {},
      extensions: [],
    };
  }
  function validate(input) {
    const text = JSON.stringify(input);
    if (text.length > 32 * 1024 * 1024)
      throw Error("Project exceeds 32 MiB document limit");
    // Reject prototype keys before this document reaches any extension adapter.
    const p = JSON.parse(text, (k, v) => {
      if (["__proto__", "prototype", "constructor"].includes(k))
        throw Error("Reserved property: " + k);
      return v;
    });
    const check = (ok, msg) => {
      if (!ok) throw Error("Invalid project: " + msg);
    };
    check(
      p?.format === "voxelcraft-project" && p.version === 1,
      "format/version",
    );
    name(p.name);
    const record = (x) => !!x && typeof x === "object" && !Array.isArray(x);
    const validId = (x) =>
      typeof x === "string" && /^[-a-zA-Z0-9_.:]{1,100}$/.test(x);
    check(validId(p.id), "id");
    check(
      Array.isArray(p.scenes) && p.scenes.length > 0 && p.scenes.length <= 64,
      "scenes",
    );
    check(
      record(p.config) &&
        record(p.settings) &&
        record(p.resources) &&
        Array.isArray(p.extensions),
      "configuration",
    );
    check(
      Number.isFinite(p.settings.snap) &&
        p.settings.snap >= 0 &&
        p.settings.snap <= 100,
      "snap",
    );
    check(
      Number.isFinite(p.settings.angleSnap) &&
        p.settings.angleSnap >= 0 &&
        p.settings.angleSnap <= 180,
      "angle snap",
    );
    const ids = new Set(),
      unique = (x) => {
        check(validId(x) && !ids.has(x), "duplicate/invalid ID");
        ids.add(x);
      };
    unique(p.id);
    for (const s of p.scenes) {
      unique(s.id);
      name(s.name);
      check(Array.isArray(s.objects) && s.objects.length <= 2000, "objects");
      check(
        /^#[0-9a-f]{6}$/i.test(s.settings?.background) &&
          Number.isFinite(s.settings.gravity),
        "scene settings",
      );
      const byId = new Map();
      for (const o of s.objects) {
        unique(o.id);
        name(o.name);
        check(
          typeof o.type === "string" && o.type.length <= 120,
          "object type",
        );
        check(
          typeof o.visible === "boolean" &&
            record(o.properties) &&
            record(o.components),
          "object fields",
        );
        for (const field of ["position", "rotation", "scale"])
          check(
            Array.isArray(o[field]) &&
              o[field].length === 3 &&
              o[field].every(
                (v) =>
                  Number.isFinite(v) &&
                  Math.abs(v) <= 100000 &&
                  (field !== "scale" || v >= 0.001),
              ),
            "transform",
          );
        byId.set(o.id, o);
      }
      for (const o of s.objects) {
        const seen = new Set([o.id]);
        let parent = o.parent;
        while (parent !== null) {
          check(byId.has(parent) && !seen.has(parent), "missing/cyclic parent");
          seen.add(parent);
          parent = byId.get(parent).parent;
        }
      }
    }
    check(
      p.scenes.some((s) => s.id === p.config.startScene),
      "start scene",
    );
    for (const key of ["assets", "scripts"]) {
      check(Array.isArray(p[key]) && p[key].length <= 1024, key);
      for (const a of p[key]) {
        unique(a.id);
        name(a.name);
        if (key === "assets")
          check(
            typeof a.data === "string" &&
              a.data.startsWith("data:") &&
              typeof a.kind === "string" &&
              typeof a.folder === "string",
            "asset",
          );
        else
          check(
            typeof a.source === "string" &&
              a.source.length <= 1024 * 1024 &&
              typeof a.runtime === "string" &&
              typeof a.enabled === "boolean",
            "script",
          );
      }
    }
    return p;
  }
  class Document {
    constructor(p) {
      this.data = validate(p);
      this.sceneId = this.data.config.startScene;
      this.selection = new Set();
      this.past = [];
      this.future = [];
      this.revision = 0;
      this.savedRevision = 0;
      this.onchange = () => {};
      this.canEdit = () => true;
    }
    get scene() {
      return (
        this.data.scenes.find((s) => s.id === this.sceneId) ||
        this.data.scenes[0]
      );
    }
    get dirty() {
      return this.revision !== this.savedRevision;
    }
    change(label, fn) {
      if (!this.canEdit()) throw Error("Stop playtesting before editing");
      const before = clone(this.data);
      try {
        fn(this.data, this.scene);
        this.data = validate(this.data);
      } catch (e) {
        this.data = before;
        throw e;
      }
      this.past.push({ label, data: before });
      this.future = [];
      this.trimHistory();
      this.revision++;
      this.cleanSelection();
      this.onchange(label);
    }
    cleanSelection() {
      if (!this.data.scenes.some((s) => s.id === this.sceneId))
        this.sceneId = this.data.scenes[0].id;
      const ids = new Set(this.scene.objects.map((o) => o.id));
      for (const id of this.selection)
        if (!ids.has(id)) this.selection.delete(id);
    }
    trimHistory() {
      let bytes = 0;
      for (let i = this.past.length - 1; i >= 0; i--) {
        bytes += JSON.stringify(this.past[i].data).length * 2;
        if (
          (bytes > 16 * 1024 * 1024 && i < this.past.length - 1) ||
          this.past.length - i > 60
        ) {
          this.past.splice(0, i + 1);
          break;
        }
      }
    }
    undo() {
      if (!this.canEdit()) throw Error("Stop playtesting before editing");
      if (!this.past.length) return;
      const h = this.past.pop();
      this.future.push({ label: h.label, data: clone(this.data) });
      this.data = h.data;
      this.revision++;
      this.cleanSelection();
      this.onchange("Undo " + h.label);
    }
    redo() {
      if (!this.canEdit()) throw Error("Stop playtesting before editing");
      if (!this.future.length) return;
      const h = this.future.pop();
      this.past.push({ label: h.label, data: clone(this.data) });
      this.data = h.data;
      this.revision++;
      this.cleanSelection();
      this.onchange("Redo " + h.label);
    }
    add(type = "Part") {
      const o = object(type);
      this.change("Create " + type, (_, s) => s.objects.push(o));
      this.selection = new Set([o.id]);
      return o;
    }
    roots() {
      return this.scene.objects.filter(
        (o) =>
          this.selection.has(o.id) &&
          !this.ancestors(o).some((p) => this.selection.has(p.id)),
      );
    }
    ancestors(o) {
      const out = [];
      while (o.parent) {
        o = this.scene.objects.find((p) => p.id === o.parent);
        if (!o) break;
        out.push(o);
      }
      return out;
    }
    remove() {
      const remove = new Set(
        this.scene.objects
          .filter(
            (o) =>
              this.selection.has(o.id) ||
              this.ancestors(o).some((p) => this.selection.has(p.id)),
          )
          .map((o) => o.id),
      );
      if (!remove.size) return;
      this.change(
        "Delete objects",
        (_, s) => (s.objects = s.objects.filter((o) => !remove.has(o.id))),
      );
    }
    duplicate() {
      const source = this.scene.objects.filter(
        (o) =>
          this.selection.has(o.id) ||
          this.ancestors(o).some((p) => this.selection.has(p.id)),
      );
      if (!source.length) return;
      const mapping = new Map(source.map((o) => [o.id, id()]));
      this.change("Duplicate objects", (_, s) => {
        for (const o of source) {
          const c = clone(o);
          c.id = mapping.get(o.id);
          c.name += " copy";
          c.parent = mapping.get(o.parent) || o.parent;
          if (!mapping.has(o.parent)) c.position[0] += 1;
          s.objects.push(c);
        }
      });
      this.selection = new Set(
        source
          .filter((o) => this.selection.has(o.id))
          .map((o) => mapping.get(o.id)),
      );
    }
    reparent(child, parent) {
      if (child === parent) throw Error("An object cannot parent itself");
      this.change("Reparent", (_, s) => {
        const o = s.objects.find((o) => o.id === child);
        if (!o) throw Error("Missing object");
        o.parent = parent;
      });
    }
    group() {
      const roots = this.roots();
      if (!roots.length) return;
      const g = object("Group");
      g.position = [0, 0, 0];
      g.parent = roots.every((o) => o.parent === roots[0].parent)
        ? roots[0].parent
        : null;
      this.change("Group", (_, s) => {
        s.objects.push(g);
        for (const o of roots) o.parent = g.id;
      });
      this.selection = new Set([g.id]);
    }
    switchScene(id) {
      if (!this.canEdit())
        throw Error("Stop playtesting before switching scenes");
      if (!this.data.scenes.some((s) => s.id === id))
        throw Error("Missing scene");
      this.sceneId = id;
      this.selection.clear();
      this.onchange("Switch scene");
    }
    addScene() {
      const s = scene();
      this.change("Create scene", (p) => p.scenes.push(s));
      this.switchScene(s.id);
    }
    duplicateScene() {
      const s = clone(this.scene),
        map = new Map(s.objects.map((o) => [o.id, id()]));
      s.id = id();
      s.name += " copy";
      for (const o of s.objects) {
        o.id = map.get(o.id);
        o.parent = map.get(o.parent) || null;
      }
      this.change("Duplicate scene", (p) => p.scenes.push(s));
      this.switchScene(s.id);
    }
    deleteScene() {
      if (this.data.scenes.length === 1)
        throw Error("A project needs at least one scene");
      const id = this.scene.id;
      this.change("Delete scene", (p) => {
        p.scenes = p.scenes.filter((s) => s.id !== id);
        if (p.config.startScene === id) p.config.startScene = p.scenes[0].id;
      });
      this.switchScene(this.data.scenes[0].id);
    }
    simulate() {
      return clone(this.scene);
    }
  }
  class Store {
    async open() {
      this.db = await new Promise((resolve, reject) => {
        const r = indexedDB.open("voxelcraft-editor", 1);
        r.onupgradeneeded = () =>
          r.result.createObjectStore("projects", { keyPath: "id" });
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
        r.onblocked = () =>
          reject(Error("Close other editor tabs to upgrade storage"));
      });
      this.db.onversionchange = () => this.db.close();
      return this;
    }
    async request(mode, fn) {
      if (!this.db)
        throw Error(
          "Local storage unavailable; export your project to keep it",
        );
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction("projects", mode);
        let request;
        try {
          request = fn(tx.objectStore("projects"));
        } catch (e) {
          reject(e);
          return;
        }
        tx.oncomplete = () => resolve(request.result);
        tx.onerror = tx.onabort = () =>
          reject(tx.error || Error("Storage transaction failed"));
      });
    }
    async save(p) {
      const copy = validate(p);
      copy.updated = Date.now();
      copy.lastOpened = Date.now();
      await this.request("readwrite", (s) => s.put(copy));
      return copy;
    }
    async get(id) {
      const p = await this.request("readonly", (s) => s.get(id));
      if (!p) throw Error("Project no longer exists");
      return validate(p);
    }
    async list() {
      return (await this.request("readonly", (s) => s.getAll())).sort(
        (a, b) => (b.lastOpened || b.updated) - (a.lastOpened || a.updated),
      );
    }
    async touch(id) {
      const p = await this.get(id);
      p.lastOpened = Date.now();
      await this.request("readwrite", (s) => s.put(p));
    }
    async remove(id) {
      await this.request("readwrite", (s) => s.delete(id));
    }
    async duplicate(id) {
      const p = await this.get(id);
      p.id = EditorData.id();
      p.name += " copy";
      p.created = Date.now();
      return this.save(p);
    }
  }
  return { clone, id, name, object, scene, project, validate, Document, Store };
})();
if (typeof module === "object" && module.exports) module.exports = EditorData;
