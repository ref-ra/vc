/* Built-in development environment. Embedded unchanged; no browser build step. */
const VoxelEditor = {
  active: false,
  state: "edit",
  tool: "select",
  multi: false,
  cameraMode: "orbit",
  store: new EditorData.Store(),
  logs: [],
  sessions: [],
  assetKeys: [],
  collapsed: new Set(),
  busy: false,
  init() {
    this.root = document.createElement("section");
    this.root.id = "vc-editor";
    this.root.hidden = true;
    this.root.setAttribute("aria-label", "VoxelCraft Editor");
    this.root.innerHTML = `<header class="ed-header"><div class="ed-brand"><span class="ed-mark">◇</span> VoxelCraft <small>EDITOR</small></div><span id="ed-project-name"></span><span class="ed-spacer"></span><span id="ed-status" role="status"></span><div class="ed-row"><button id="ed-save" class="ed-primary">Save</button><button id="ed-projects">Projects</button><button id="ed-exit">Exit</button></div></header>
      <main class="ed-hub" id="ed-hub"><div class="ed-hero"><small>YOUR IDEAS. YOUR RULES.</small><h1>Build something<br>worth playing.</h1><p>A workspace for worlds, games, and everything in between. Start with a template or open a local project.</p></div><h2>Create a project</h2><div class="ed-templates"><button class="ed-template" data-template="baseplate">▱<b>Baseplate</b><small>A blank canvas with solid ground.</small></button><button class="ed-template" data-template="platformer">▥<b>Platform course</b><small>A few steps toward your next game.</small></button><button class="ed-template" data-template="empty">◇<b>Empty scene</b><small>Nothing but possibilities.</small></button></div><div class="ed-row"><h2>Recent projects</h2><span class="ed-spacer"></span><button id="ed-import-project">Import project</button></div><div id="ed-project-list" class="ed-cards"></div></main>
      <nav id="ed-tools" class="ed-toolbar" hidden aria-label="Scene tools"><button data-tool="select">↖ Select</button><button data-tool="move">↔ Move</button><button data-tool="rotate">⟳ Rotate</button><button data-tool="scale">⤢ Scale</button><button id="ed-undo" title="Undo · Ctrl Z">↶</button><button id="ed-redo" title="Redo · Ctrl Shift Z">↷</button><button id="ed-multi">Multi</button><select id="ed-create" aria-label="Object type"></select><button id="ed-add">+ Add</button><button id="ed-focus">Focus</button><button id="ed-play" class="ed-primary">▶ Play</button><button id="ed-pause" hidden>Pause</button><button id="ed-restart" hidden>Restart</button><button id="ed-stop" hidden>■ Stop</button><button id="ed-file-menu">Project ▾</button></nav>
      <div class="ed-layout" id="ed-layout" hidden><aside class="ed-panel" id="ed-explorer"><div class="ed-row"><h2>Explorer</h2><button class="ed-mobile-close">Done</button></div><select id="ed-scenes" aria-label="Current scene"></select><div class="ed-row" style="margin:8px 0"><button id="ed-new-scene">+ Scene</button><button id="ed-scene-menu">Scene ▾</button></div><input id="ed-search" type="search" aria-label="Search objects" placeholder="Search objects…"><div id="ed-tree" role="tree" aria-label="Scene hierarchy"></div><div class="ed-section ed-row"><button id="ed-duplicate">Duplicate</button><button id="ed-group">Group</button><button id="ed-delete" class="ed-danger">Delete</button></div><button id="ed-unparent">Move to scene root</button><details><summary>Scene & workspace settings</summary><div id="ed-scene-settings"></div><label>Explorer width<input id="ed-left-size" type="range" min="180" max="380" value="240"></label><label>Inspector width<input id="ed-right-size" type="range" min="220" max="420" value="280"></label><label>Bottom panel height<input id="ed-bottom-size" type="range" min="140" max="480" value="220"></label></details></aside>
      <div id="ed-viewport" tabindex="0" aria-label="3D scene viewport"><span class="ed-view-label" id="ed-view-label">PERSPECTIVE · Drag to orbit · Pinch to zoom · Tap to select</span><div class="ed-view-controls"><button id="ed-grid">Grid</button><button id="ed-camera">Orbit</button><button id="ed-zoom-in" aria-label="Zoom in">＋</button><button id="ed-zoom-out" aria-label="Zoom out">−</button><button id="ed-context-button" aria-label="Object actions">⋯</button></div><div class="ed-view-controls" id="ed-play-controls" style="left:10px;right:auto" hidden><button data-key="ArrowLeft">←</button><button data-key="ArrowUp">↑</button><button data-key="ArrowDown">↓</button><button data-key="ArrowRight">→</button></div></div>
      <aside id="ed-inspector" class="ed-panel"><div class="ed-row"><h2>Properties</h2><button class="ed-mobile-close">Done</button></div><div id="ed-properties"></div></aside><section class="ed-panel" id="ed-bottom"><div class="ed-row"><div class="ed-tabs"><button data-tab="assets" class="active">Assets</button><button data-tab="scripts">Scripts</button><button data-tab="console">Console</button></div><span class="ed-spacer"></span><button class="ed-mobile-close">Done</button></div><div id="ed-assets"></div><div id="ed-scripts" hidden></div><div id="ed-console" hidden><div class="ed-row"><small id="ed-perf">Local simulation · no network clients</small><button id="ed-clear-log">Clear</button></div><pre id="ed-log"></pre></div></section></div>
      <nav id="ed-mobile-tabs" hidden aria-label="Workspace panels"><button data-panel="explorer">Explorer</button><button data-panel="inspector">Properties</button><button data-panel="assets">Assets</button><button data-panel="scripts">Scripts</button><button data-panel="console">Console</button></nav><footer class="ed-footer"><span id="ed-footer-text">Local projects · Export a backup regularly</span><span id="ed-state">EDIT</span></footer><input type="file" id="ed-project-file" accept=".json,.vcproject" hidden><input type="file" id="ed-asset-files" multiple hidden><div id="ed-overlay"></div>`;
    document.body.append(this.root);
    const $ = (id) => this.el(id),
      bind = (id, fn) => ($(id).onclick = () => this.work(fn));
    bind("ed-save", () => this.save());
    bind("ed-projects", () => this.hub());
    bind("ed-exit", () => this.close());
    bind("ed-import-project", () => $("ed-project-file").click());
    $("ed-project-file").onchange = (e) =>
      this.work(async () => {
        const f = e.target.files[0];
        e.target.value = "";
        if (!f) return;
        if (f.size > 32 * 1024 * 1024)
          throw Error("Project file exceeds 32 MiB");
        const p = EditorData.validate(JSON.parse(await f.text()));
        p.id = EditorData.id();
        await this.openProject(p);
        await this.save();
      });
    for (const b of this.root.querySelectorAll("[data-template]"))
      b.onclick = () =>
        this.work(async () => {
          const label = await this.prompt(
            "New project",
            "Project name",
            "My game",
          );
          if (label)
            await this.openProject(
              EditorData.project(label, b.dataset.template),
            );
        });
    for (const b of this.root.querySelectorAll("[data-tool]"))
      b.onclick = () => {
        this.tool = b.dataset.tool;
        this.view?.selection();
        this.renderTools();
      };
    bind("ed-undo", () => this.doc.undo());
    bind("ed-redo", () => this.doc.redo());
    bind("ed-add", () => {
      this.doc.add($("ed-create").value);
      this.render();
    });
    bind("ed-focus", () => this.view.focus());
    bind("ed-multi", () => {
      this.multi = !this.multi;
      this.renderTools();
    });
    bind("ed-duplicate", () => {
      this.doc.duplicate();
      this.render();
    });
    bind("ed-group", () => {
      this.groupSelected();
      this.render();
    });
    bind("ed-delete", () => this.doc.remove());
    bind("ed-unparent", () => this.reparentSelected(null));
    bind("ed-new-scene", () => this.doc.addScene());
    $("ed-scenes").onchange = (e) => this.doc.switchScene(e.target.value);
    $("ed-search").oninput = () => this.renderTree();
    bind("ed-play", () => this.play());
    bind("ed-pause", () => {
      this.state = this.state === "paused" ? "play" : "paused";
      this.renderTools();
    });
    bind("ed-stop", () => this.stop());
    bind("ed-restart", async () => {
      await this.stop();
      await this.play();
    });
    bind("ed-file-menu", () =>
      this.menu([
        [
          "Rename project",
          async () => {
            const n = await this.prompt(
              "Rename project",
              "Name",
              this.doc.data.name,
            );
            if (n)
              this.doc.change(
                "Rename project",
                (p) => (p.name = EditorData.name(n)),
              );
          },
        ],
        ["Export source project", () => this.exportProject()],
        ["Build browser game ZIP", () => this.build()],
        ["Save locally", () => this.save()],
      ]),
    );
    bind("ed-scene-menu", () =>
      this.menu([
        [
          "Rename scene",
          async () => {
            const n = await this.prompt(
              "Rename scene",
              "Name",
              this.doc.scene.name,
            );
            if (n)
              this.doc.change(
                "Rename scene",
                (_, s) => (s.name = EditorData.name(n)),
              );
          },
        ],
        ["Duplicate scene", () => this.doc.duplicateScene()],
        [
          "Set as start scene",
          () =>
            this.doc.change(
              "Set start scene",
              (p) => (p.config.startScene = this.doc.scene.id),
            ),
        ],
        [
          "Delete scene",
          async () => {
            if (await this.confirm("Delete scene?", this.doc.scene.name))
              this.doc.deleteScene();
          },
        ],
      ]),
    );
    bind("ed-grid", () => {
      this.view.grid.visible = !this.view.grid.visible;
      $("ed-grid").classList.toggle("active", this.view.grid.visible);
    });
    bind("ed-camera", () => {
      this.cameraMode = this.cameraMode === "orbit" ? "pan" : "orbit";
      $("ed-camera").textContent =
        this.cameraMode === "orbit" ? "Orbit" : "Pan";
    });
    bind(
      "ed-zoom-in",
      () => (this.view.distance = Math.max(1, this.view.distance * 0.8)),
    );
    bind(
      "ed-zoom-out",
      () => (this.view.distance = Math.min(500, this.view.distance * 1.2)),
    );
    bind("ed-context-button", () => this.context());
    bind("ed-clear-log", () => {
      this.logs = [];
      this.renderLog();
    });
    for (const b of this.root.querySelectorAll("[data-tab]"))
      b.onclick = () => this.tab(b.dataset.tab);
    for (const b of this.root.querySelectorAll("[data-panel]"))
      b.onclick = () => this.panel(b.dataset.panel);
    for (const b of this.root.querySelectorAll(".ed-mobile-close"))
      b.onclick = () =>
        this.root
          .querySelectorAll(".ed-panel")
          .forEach((p) => p.classList.remove("ed-open"));
    for (const [id, css] of [
      ["left", "--left-width"],
      ["right", "--right-width"],
      ["bottom", "--bottom-height"],
    ])
      $("ed-" + id + "-size").oninput = (e) =>
        $("ed-layout").style.setProperty(css, e.target.value + "px");
    for (const b of this.root.querySelectorAll("[data-key]")) {
      b.onpointerdown = (e) => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        this.view.keys.add(b.dataset.key);
      };
      for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
        b.addEventListener(event, () => this.view?.keys.delete(b.dataset.key));
    }
    $("ed-asset-files").onchange = (e) => {
      const files = [...e.target.files];
      e.target.value = "";
      this.work(() => this.importAssets(files));
    };
    this.root.addEventListener("pointerdown", (e) => {
      if (!e.target.closest(".ed-context"))
        this.root.querySelector(".ed-context")?.remove();
    });
    window.addEventListener("keydown", (e) => this.shortcut(e), true);
    window.addEventListener("beforeunload", (e) => {
      if (this.doc?.dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (
        document.hidden &&
        this.doc?.dirty &&
        !this.busy &&
        this.state === "edit"
      )
        void this.save().catch((e) =>
          this.message("Autosave failed: " + e.message),
        );
    });
    VoxelRuntime.events.on("class:registered", () => {
      if (this.doc && this.active) this.render();
    });
    VoxelRuntime.events.on("class:unregistered", () => {
      if (this.doc && this.active) this.render();
    });
    const button = document.createElement("button");
    button.id = "btn-title-editor";
    button.className = "btn";
    button.textContent = "◇ VoxelCraft Editor";
    button.onclick = () => this.work(() => this.open());
    document.querySelector(".library-actions").append(button);
    this.ready = this.store.open().catch((e) => {
      this.storageError = e;
      this.message(
        "Local storage unavailable. Use project export: " + e.message,
      );
    });
  },
  el(id) {
    return this.root.querySelector("#" + id);
  },
  async work(fn) {
    try {
      return await fn();
    } catch (e) {
      this.message(e.message);
      this.log(e.stack || e.message, "error");
    }
  },
  message(text) {
    this.el("ed-status").textContent = text;
    this.el("ed-footer-text").textContent = text;
  },
  log(text, level = "info") {
    this.logs.push({
      text: String(text).slice(0, 4000),
      level,
      time: new Date().toLocaleTimeString(),
    });
    if (this.logs.length > 200) this.logs.shift();
    this.renderLog();
  },
  renderLog() {
    const root = this.el("ed-log");
    root.replaceChildren();
    for (const l of this.logs) {
      const span = document.createElement("span");
      span.textContent = l.time + " " + l.text + "\n";
      if (l.level === "error") span.className = "ed-error";
      root.append(span);
    }
  },
  async open() {
    if (Game.running)
      throw Error("Return to the main menu before opening Editor.");
    await this.ready;
    this.active = true;
    Input.reset();
    Input.unlock();
    this.root.hidden = false;
    await this.hub();
  },
  async close() {
    if (
      this.doc?.dirty &&
      !(await this.confirm(
        "Leave unsaved project?",
        "Save or export first to keep your latest changes.",
      ))
    )
      return;
    await this.stop();
    this.view?.dispose();
    this.view = null;
    this.releaseAssets();
    this.doc = null;
    this.active = false;
    this.root.hidden = true;
    Input.reset();
    Viewport.update();
  },
  async hub() {
    if (
      this.doc?.dirty &&
      !(await this.confirm(
        "Close unsaved project?",
        "Save or export first to keep your latest changes.",
      ))
    )
      return;
    await this.stop();
    this.view?.dispose();
    this.view = null;
    this.releaseAssets();
    this.doc = null;
    this.showWorkspace(false);
    await this.renderProjects();
  },
  showWorkspace(show) {
    for (const id of ["ed-layout", "ed-tools", "ed-mobile-tabs"])
      this.el(id).hidden = !show;
    this.el("ed-hub").hidden = show;
    this.el("ed-save").hidden = !show;
    this.el("ed-projects").hidden = !show;
    this.el("ed-project-name").textContent = show ? this.doc.data.name : "";
  },
  async renderProjects() {
    const root = this.el("ed-project-list");
    root.replaceChildren();
    if (this.storageError) {
      this.node(
        root,
        "p",
        "Storage unavailable. Projects can still be created and exported as files.",
      );
      return;
    }
    const list = await this.store.list();
    if (!list.length)
      this.node(
        root,
        "p",
        "Your next project starts here. Choose a template above.",
      );
    for (const p of list) {
      const card = this.node(root, "article", null, "ed-card");
      this.node(card, "h2", p.name);
      this.node(
        card,
        "small",
        p.scenes.length + " scenes · " + new Date(p.updated).toLocaleString(),
      );
      const row = this.node(card, "div", null, "ed-row");
      this.button(row, "Open", async () => {
        await this.store.touch(p.id);
        await this.openProject(p, true);
      });
      this.button(row, "Rename", async () => {
        const n = await this.prompt("Rename project", "Name", p.name);
        if (n) {
          p.name = EditorData.name(n);
          await this.store.save(p);
          await this.renderProjects();
        }
      });
      this.button(row, "Copy", async () => {
        await this.store.duplicate(p.id);
        await this.renderProjects();
      });
      this.button(row, "Delete", async () => {
        if (
          await this.confirm(
            "Delete project?",
            p.name + " will be removed from this browser.",
          )
        ) {
          await this.store.remove(p.id);
          await this.renderProjects();
        }
      });
    }
  },
  async openProject(p, saved = false) {
    await this.stop();
    this.view?.dispose();
    this.releaseAssets();
    this.doc = new EditorData.Document(p);
    if (!saved) this.doc.revision = 1;
    this.doc.canEdit = () => this.state === "edit";
    this.doc.onchange = (label) => {
      this.registerAssets();
      this.render();
      this.view?.rebuild();
      this.message(label + " · unsaved");
    };
    this.state = "edit";
    this.showWorkspace(true);
    this.view = new EditorViewport(this, this.el("ed-viewport"));
    this.registerAssets();
    this.render();
    this.message("Project opened · Save locally or export a backup");
  },
  async save() {
    if (!this.doc) return;
    const doc = this.doc,
      revision = doc.revision;
    await this.store.save(doc.data);
    if (this.doc === doc) {
      doc.savedRevision = revision;
      this.message(
        doc.dirty
          ? "Saved snapshot · newer changes not yet saved"
          : "Saved locally · " + new Date().toLocaleTimeString(),
      );
      this.renderTools();
    }
  },
  exportProject() {
    this.download(
      new Blob([JSON.stringify(this.doc.data, null, 2)], {
        type: "application/json",
      }),
      this.doc.data.name + ".vcproject.json",
    );
    this.message("Source project exported. Local save status unchanged.");
  },
  download(blob, name) {
    const a = document.createElement("a"),
      url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  },
  node(parent, tag, text, cls) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (cls) el.className = cls;
    parent.append(el);
    return el;
  },
  button(parent, text, fn) {
    const b = this.node(parent, "button", text);
    b.type = "button";
    b.onclick = () => this.work(fn);
    return b;
  },
  field(parent, label, value, change, type = "text", options) {
    const l = this.node(parent, "label", label);
    let input;
    if (options) {
      input = this.node(l, "select");
      for (const [v, text] of options) {
        const o = this.node(input, "option", text);
        o.value = v;
      }
      input.value = value;
    } else {
      input = this.node(l, "input");
      input.type = type;
      if (type === "checkbox") input.checked = !!value;
      else input.value = value ?? "";
      if (type === "number") {
        input.step = "any";
        input.inputMode = "decimal";
      }
    }
    input.onchange = () =>
      this.work(() =>
        change(
          type === "checkbox"
            ? input.checked
            : type === "number"
              ? Number(input.value)
              : input.value,
        ),
      );
    return input;
  },
  select(id, multi = false) {
    if (this.state !== "edit") return;
    if (!multi) this.doc.selection.clear();
    if (id) {
      if (multi && this.doc.selection.has(id)) this.doc.selection.delete(id);
      else this.doc.selection.add(id);
    }
    this.renderTree();
    this.renderInspector();
    this.view.selection();
  },
  render() {
    if (!this.doc) return;
    this.el("ed-project-name").textContent = this.doc.data.name;
    this.renderTools();
    this.renderTree();
    this.renderInspector();
    this.renderScenes();
    this.renderAssets();
    this.renderScripts();
    this.view?.selection();
  },
  renderTools() {
    if (!this.doc) return;
    const editing = this.state === "edit";
    for (const b of this.root.querySelectorAll("[data-tool]")) {
      b.classList.toggle("active", b.dataset.tool === this.tool);
      b.disabled = !editing;
    }
    this.el("ed-multi").classList.toggle("active", this.multi);
    this.el("ed-undo").disabled = !editing || !this.doc.past.length;
    this.el("ed-redo").disabled = !editing || !this.doc.future.length;
    for (const id of [
      "ed-create",
      "ed-add",
      "ed-multi",
      "ed-new-scene",
      "ed-scenes",
      "ed-scene-menu",
      "ed-duplicate",
      "ed-group",
      "ed-delete",
      "ed-unparent",
    ])
      this.el(id).disabled = !editing;
    for (const id of ["ed-pause", "ed-stop", "ed-restart"])
      this.el(id).hidden = editing;
    this.el("ed-play").hidden = !editing;
    this.el("ed-pause").textContent =
      this.state === "paused" ? "Resume" : "Pause";
    this.el("ed-play-controls").hidden = editing;
    this.el("ed-state").textContent =
      this.state.toUpperCase() + (this.doc.dirty ? " · UNSAVED" : "");
    const create = this.el("ed-create"),
      value = create.value;
    create.replaceChildren();
    for (const type of [
      "Part",
      "Sphere",
      "Group",
      "Light",
      "Model",
      ...VoxelRuntime.classes
        .list({ extends: "engine:RuntimeEntity" })
        .filter((c) => !c.abstract)
        .map((c) => c.id),
    ]) {
      const o = this.node(create, "option", type);
      o.value = type;
    }
    if ([...create.options].some((o) => o.value === value))
      create.value = value;
    this.el("ed-scene-settings")
      .querySelectorAll("input,select,button")
      .forEach((e) => (e.disabled = !editing));
    this.el("ed-properties").inert = !editing;
    this.el("ed-assets").inert = !editing;
    this.el("ed-scripts").inert = !editing; // Buttons also guarded by document mutation boundary below.
  },
  renderScenes() {
    const root = this.el("ed-scenes");
    root.replaceChildren();
    for (const s of this.doc.data.scenes) {
      const o = this.node(
        root,
        "option",
        (s.id === this.doc.data.config.startScene ? "★ " : "") + s.name,
      );
      o.value = s.id;
    }
    root.value = this.doc.scene.id;
    const form = this.el("ed-scene-settings");
    form.replaceChildren();
    this.field(
      form,
      "Background",
      this.doc.scene.settings.background,
      (v) =>
        this.doc.change(
          "Scene background",
          (_, s) => (s.settings.background = v),
        ),
      "color",
    );
    this.field(
      form,
      "Gravity (available to behaviors)",
      this.doc.scene.settings.gravity,
      (v) => this.doc.change("Gravity", (_, s) => (s.settings.gravity = v)),
      "number",
    );
    this.field(
      form,
      "Position / scale snap (0 = off)",
      this.doc.data.settings.snap,
      (v) => this.doc.change("Snapping", (p) => (p.settings.snap = v)),
      "number",
    );
    this.field(
      form,
      "Angle snap in degrees (0 = off)",
      this.doc.data.settings.angleSnap,
      (v) =>
        this.doc.change("Angle snapping", (p) => (p.settings.angleSnap = v)),
      "number",
    );
  },
  renderTree() {
    const root = this.el("ed-tree");
    root.replaceChildren();
    const search = this.el("ed-search").value.toLowerCase(),
      objects = this.doc.scene.objects;
    const visit = (parent, depth) => {
      for (const o of objects.filter((o) => o.parent === parent)) {
        const match =
          !search || (o.name + " " + o.type).toLowerCase().includes(search);
        if (match) {
          const row = this.node(
            root,
            "div",
            null,
            "ed-tree-row" + (this.doc.selection.has(o.id) ? " selected" : ""),
          );
          row.setAttribute("role", "treeitem");
          row.setAttribute("aria-selected", this.doc.selection.has(o.id));
          row.style.paddingLeft = Math.min(depth, 8) * 12 + "px";
          row.draggable = true;
          row.ondragstart = (e) => {
            e.dataTransfer.setData("text/x-vc-object", o.id);
            e.stopPropagation();
          };
          row.ondragover = (e) => {
            e.preventDefault();
            row.classList.add("over");
          };
          row.ondragleave = () => row.classList.remove("over");
          row.ondrop = (e) => {
            e.preventDefault();
            e.stopPropagation();
            row.classList.remove("over");
            const child = e.dataTransfer.getData("text/x-vc-object");
            if (child) this.work(() => this.reparent(child, o.id));
          };
          const children = objects.some((c) => c.parent === o.id);
          const toggle = this.button(
            row,
            children ? (this.collapsed.has(o.id) ? "▸" : "▾") : "·",
            () => {
              if (this.collapsed.has(o.id)) this.collapsed.delete(o.id);
              else this.collapsed.add(o.id);
              this.renderTree();
            },
          );
          toggle.setAttribute("aria-label", "Expand " + o.name);
          const b = this.button(
            row,
            (o.type === "Group" ? "▱ " : o.type === "Light" ? "☼ " : "◇ ") +
              o.name,
            () => this.select(o.id, this.multi),
          );
          b.className = "ed-object";
          b.ondblclick = () => {
            this.select(o.id);
            this.view.focus();
          };
        }
        if (search || !this.collapsed.has(o.id)) visit(o.id, depth + 1);
      }
    };
    visit(null, 0);
    if (!objects.length)
      this.node(root, "small", "Create an object with + Add.");
  },
  reparent(child, parent) {
    const node = this.view.nodes.get(child),
      newParent = this.view.nodes.get(parent) || this.view.content;
    if (!node) throw Error("Missing scene object");
    for (let p = newParent; p; p = p.parent)
      if (p === node) throw Error("Cannot create a hierarchy cycle");
    this.view.content.updateMatrixWorld(true);
    const local = new THREE.Matrix4()
      .copy(newParent.matrixWorld)
      .invert()
      .multiply(node.matrixWorld);
    const pos = new THREE.Vector3(),
      rot = new THREE.Quaternion(),
      scale = new THREE.Vector3();
    local.decompose(pos, rot, scale);
    const euler = new THREE.Euler().setFromQuaternion(rot);
    this.doc.change("Reparent", (_, s) => {
      const o = s.objects.find((o) => o.id === child);
      o.parent = parent;
      o.position = pos.toArray();
      o.rotation = [euler.x, euler.y, euler.z].map((v) => (v * 180) / Math.PI);
      o.scale = scale.toArray();
    });
  },
  groupSelected() {
    const roots = this.doc.roots();
    if (!roots.length) return;
    this.view.content.updateMatrixWorld(true);
    const transforms = new Map(
      roots.map((o) => [o.id, this.view.nodes.get(o.id).matrixWorld.clone()]),
    );
    const group = EditorData.object("Group");
    group.position = [0, 0, 0];
    this.doc.change("Group", (_, s) => {
      s.objects.push(group);
      for (const o of s.objects.filter((o) => transforms.has(o.id))) {
        const position = new THREE.Vector3(),
          quaternion = new THREE.Quaternion(),
          scale = new THREE.Vector3();
        transforms.get(o.id).decompose(position, quaternion, scale);
        const rotation = new THREE.Euler().setFromQuaternion(quaternion);
        o.parent = group.id;
        o.position = position.toArray();
        o.rotation = [rotation.x, rotation.y, rotation.z].map(
          (v) => (v * 180) / Math.PI,
        );
        o.scale = scale.toArray();
      }
    });
    this.doc.selection = new Set([group.id]);
    this.view.selection();
  },
  reparentSelected(parent) {
    for (const o of this.doc.roots()) this.reparent(o.id, parent);
  },
  renderInspector() {
    const root = this.el("ed-properties");
    root.replaceChildren();
    const selected = this.doc.scene.objects.filter((o) =>
      this.doc.selection.has(o.id),
    );
    if (!selected.length) {
      this.node(root, "p", "Select an object to edit its properties.");
      this.node(
        root,
        "small",
        "Tap the viewport or choose an object in Explorer. Enable Multi to select several objects on touch.",
      );
      return;
    }
    const first = selected[0],
      change = (label, fn) => {
        if (this.state !== "edit") return;
        this.doc.change(label, (_, s) => {
          for (const o of s.objects.filter((o) => this.doc.selection.has(o.id)))
            fn(o);
        });
      };
    this.node(
      root,
      "small",
      selected.length > 1
        ? selected.length + " objects · edits apply to all"
        : first.type,
    );
    this.field(root, "Name", first.name, (v) =>
      change("Rename", (o) => (o.name = EditorData.name(v))),
    );
    this.field(
      root,
      "Visible",
      first.visible,
      (v) => change("Visibility", (o) => (o.visible = v)),
      "checkbox",
    );
    for (const field of ["position", "rotation", "scale"]) {
      this.node(
        root,
        "h3",
        field[0].toUpperCase() +
          field.slice(1) +
          (field === "rotation" ? " · degrees" : ""),
      );
      const row = this.node(root, "div", null, "ed-vector");
      ["X", "Y", "Z"].forEach((axis, i) =>
        this.field(
          row,
          axis,
          first[field][i],
          (v) => change(field, (o) => (o[field][i] = v)),
          "number",
        ),
      );
    }
    const section = this.node(root, "div", null, "ed-section");
    this.node(section, "h3", "Rendering & collision");
    this.field(
      section,
      "Color",
      first.properties.color || "#68c7b0",
      (v) => change("Color", (o) => (o.properties.color = v)),
      "color",
    );
    this.field(
      section,
      "Opacity",
      first.properties.opacity ?? 1,
      (v) => {
        if (!Number.isFinite(v) || v < 0 || v > 1)
          throw Error("Opacity must be between 0 and 1");
        change("Opacity", (o) => (o.properties.opacity = v));
      },
      "number",
    );
    this.field(
      section,
      "Solid (behavior collision flag)",
      first.properties.solid,
      (v) => change("Solid", (o) => (o.properties.solid = v)),
      "checkbox",
    );
    const textures = [
      ["", "None"],
      ...this.doc.data.assets
        .filter((a) => a.kind === "texture")
        .map((a) => [a.id, a.name]),
    ];
    this.field(
      section,
      "Texture",
      first.properties.texture || "",
      (v) => change("Texture", (o) => (o.properties.texture = v)),
      "text",
      textures,
    );
    if (first.type === "Light")
      for (const [key, def] of [
        ["intensity", 2],
        ["distance", 20],
      ])
        this.field(
          section,
          key,
          first.properties[key] ?? def,
          (v) => change(key, (o) => (o.properties[key] = v)),
          "number",
        );
    if (first.type === "Model")
      this.field(
        section,
        "Model asset",
        first.properties.asset || "",
        (v) => change("Model asset", (o) => (o.properties.asset = v)),
        "text",
        [
          ["", "None"],
          ...this.doc.data.assets
            .filter((a) => a.kind === "model")
            .map((a) => [a.id, a.name]),
        ],
      );
    const meta = VoxelRuntime.classes.records.get(first.type)?.metadata?.editor;
    for (const [key, schema] of Object.entries(meta?.properties || {}))
      this.propertyField(
        section,
        key,
        schema,
        first.properties[key] ?? schema.default,
        (v) => change(key, (o) => (o.properties[key] = v)),
      );
    this.node(root, "h3", "Components");
    for (const [id, values] of Object.entries(first.components)) {
      const box = this.node(root, "div", null, "ed-section");
      this.node(box, "b", id);
      const schema =
        VoxelRuntime.classes.records.get(id)?.metadata?.editor?.properties ||
        {};
      for (const [key, rule] of Object.entries(schema))
        this.propertyField(box, key, rule, values[key] ?? rule.default, (v) =>
          change(key, (o) => {
            if (o.components[id]) o.components[id][key] = v;
          }),
        );
      this.button(box, "Remove component", () =>
        change("Remove component", (o) => delete o.components[id]),
      );
    }
    const components = VoxelRuntime.classes.list({ kind: "component" });
    if (components.length) {
      const select = this.node(root, "select");
      select.setAttribute("aria-label", "Component type");
      for (const c of components) {
        const opt = this.node(select, "option", c.id);
        opt.value = c.id;
      }
      this.button(root, "+ Add component", () =>
        change("Add component", (o) => {
          const id = select.value,
            props =
              VoxelRuntime.classes.record(id).metadata.editor?.properties || {};
          o.components[id] = Object.fromEntries(
            Object.entries(props).map(([k, r]) => [
              k,
              r.default ??
                (r.type === "number" ? 0 : r.type === "boolean" ? false : ""),
            ]),
          );
        }),
      );
    }
    this.node(root, "h3", "Custom properties");
    const custom = this.node(root, "textarea");
    custom.rows = 5;
    custom.value = JSON.stringify(first.properties, null, 2);
    custom.setAttribute("aria-label", "Custom properties JSON");
    custom.onchange = () =>
      this.work(() => {
        const values = JSON.parse(custom.value);
        if (!values || Array.isArray(values) || typeof values !== "object")
          throw Error("Properties must be a JSON object");
        change(
          "Custom properties",
          (o) => (o.properties = EditorData.clone(values)),
        );
      });
    this.node(root, "h3", "Parent");
    this.field(
      root,
      "Move to parent",
      first.parent || "",
      (v) => {
        for (const o of selected) this.reparent(o.id, v || null);
      },
      "text",
      [
        ["", "Scene root"],
        ...this.doc.scene.objects
          .filter(
            (o) =>
              !this.doc.selection.has(o.id) &&
              !this.doc.ancestors(o).some((a) => this.doc.selection.has(a.id)),
          )
          .map((o) => [o.id, o.name]),
      ],
    );
    if (this.state !== "edit")
      root
        .querySelectorAll("input,select,textarea,button")
        .forEach((e) => (e.disabled = true));
  },
  propertyField(root, key, schema, value, change) {
    this.field(
      root,
      schema.label || key,
      value,
      (v) => {
        if (
          schema.type === "number" &&
          (!Number.isFinite(v) ||
            (schema.min !== undefined && v < schema.min) ||
            (schema.max !== undefined && v > schema.max))
        )
          throw Error("Out of range: " + key);
        change(v);
      },
      schema.type === "boolean"
        ? "checkbox"
        : schema.type === "number"
          ? "number"
          : schema.type === "color"
            ? "color"
            : "text",
      schema.options?.map((v) => [v, v]),
    );
  },
  tab(name) {
    for (const id of ["assets", "scripts", "console"]) {
      this.el("ed-" + id).hidden = id !== name;
      this.root
        .querySelector("[data-tab=" + id + "]")
        .classList.toggle("active", id === name);
    }
  },
  panel(name) {
    const id =
      name === "explorer" || name === "inspector" ? "ed-" + name : "ed-bottom";
    const was = this.el(id).classList.contains("ed-open"),
      same = id !== "ed-bottom" || !this.el("ed-" + name).hidden;
    this.root
      .querySelectorAll(".ed-panel")
      .forEach((p) => p.classList.remove("ed-open"));
    if (!was || !same) this.el(id).classList.add("ed-open");
    if (id === "ed-bottom") this.tab(name);
  },
  context(x, y) {
    this.menu(
      [
        ["Focus selection", () => this.view.focus()],
        [
          "Duplicate",
          () => {
            this.doc.duplicate();
            this.render();
          },
        ],
        [
          "Group",
          () => {
            this.groupSelected();
            this.render();
          },
        ],
        ["Delete", () => this.doc.remove()],
        [
          "Add part",
          () => {
            this.doc.add();
            this.render();
          },
        ],
        ["Properties", () => this.panel("inspector")],
      ],
      x,
      y,
    );
  },
  menu(items, x, y) {
    this.root.querySelector(".ed-context")?.remove();
    const menu = this.node(this.root, "div", null, "ed-context");
    menu.setAttribute("role", "menu");
    for (const [text, fn] of items)
      this.button(menu, text, async () => {
        menu.remove();
        if (
          this.state !== "edit" &&
          !["Focus selection", "Properties"].includes(text)
        )
          throw Error("Stop playtesting before editing");
        await fn();
      });
    const r = this.root.getBoundingClientRect();
    menu.style.left =
      Math.max(8, Math.min(x ?? r.width - 230, r.width - 230)) + "px";
    menu.style.top =
      Math.max(8, Math.min(y ?? 100, r.height - menu.offsetHeight - 12)) + "px";
    menu.querySelector("button")?.focus();
  },
  async dialog(title, text, value, confirm = false) {
    if (this.dialogResolve) this.dialogResolve(null);
    return new Promise((resolve) => {
      const overlay = this.el("ed-overlay");
      overlay.replaceChildren();
      const back = this.node(overlay, "div", null, "ed-dialog-back"),
        box = this.node(back, "form", null, "ed-dialog");
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-modal", "true");
      this.node(box, "h2", title);
      this.node(box, "p", text);
      let input;
      if (!confirm) {
        input = this.node(box, "input");
        input.value = value || "";
        input.maxLength = 120;
        input.setAttribute("aria-label", text);
      }
      const row = this.node(box, "div", null, "ed-row");
      row.style.marginTop = "16px";
      const done = (result) => {
        overlay.replaceChildren();
        this.dialogResolve = null;
        resolve(result);
      };
      this.dialogResolve = done;
      this.button(row, "Cancel", () => done(null));
      const ok = this.node(
        row,
        "button",
        confirm ? "Confirm" : "Save",
        "ed-primary",
      );
      ok.type = "submit";
      box.onsubmit = (e) => {
        e.preventDefault();
        done(confirm ? true : input.value);
      };
      box.onkeydown = (e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          done(null);
        }
        if (e.key === "Tab") {
          const els = [...box.querySelectorAll("button,input")],
            first = els[0],
            last = els[els.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      };
      setTimeout(() => {
        (input || ok).focus();
        input?.select();
      }, 0);
    });
  },
  prompt(title, label, value) {
    return this.dialog(title, label, value);
  },
  confirm(title, text) {
    return this.dialog(title, text, null, true);
  },
  shortcut(e) {
    if (!this.active || this.dialogResolve) return;
    const editing =
      /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) ||
      e.target.isContentEditable;
    if (editing) return;
    const mod = e.ctrlKey || e.metaKey;
    let fn;
    if (mod && e.code === "KeyS") fn = () => this.save();
    else if (this.doc && this.state === "edit") {
      if (mod && e.code === "KeyZ")
        fn = () => (e.shiftKey ? this.doc.redo() : this.doc.undo());
      else if (mod && e.code === "KeyY") fn = () => this.doc.redo();
      else if (mod && e.code === "KeyD")
        fn = () => {
          this.doc.duplicate();
          this.render();
        };
      else if (e.code === "Delete" || e.code === "Backspace")
        fn = () => this.doc.remove();
      else if (e.code === "KeyF") fn = () => this.view.focus();
      else if (e.code === "Escape") fn = () => this.select();
      else if (["KeyQ", "KeyW", "KeyE", "KeyR"].includes(e.code))
        fn = () => {
          this.tool = {
            KeyQ: "select",
            KeyW: "move",
            KeyE: "rotate",
            KeyR: "scale",
          }[e.code];
          this.view.selection();
          this.renderTools();
        };
    }
    if (fn) {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.work(fn);
    }
  },
  releaseAssets() {
    for (const key of this.assetKeys.splice(0))
      VoxelRuntime.resources.delete(key);
  },
  registerAssets() {
    this.releaseAssets();
    if (!this.doc) return;
    for (const a of this.doc.data.assets) {
      const key = "engine:editor." + this.doc.data.id + "." + a.id;
      VoxelRuntime.resources.set(key, {
        owner: "engine",
        value: Object.freeze({ ...EditorData.clone(a), resourceId: key }),
      });
      this.assetKeys.push(key);
    }
  },
  async importAssets(files) {
    if (this.state !== "edit") throw Error("Stop playtesting before importing");
    const assets = [];
    for (const file of files) {
      if (file.size > 8 * 1024 * 1024)
        throw Error(file.name + " exceeds 8 MiB per-file limit");
      const ext = file.name.split(".").pop().toLowerCase();
      let kind = file.type.startsWith("image/")
        ? "texture"
        : file.type.startsWith("audio/")
          ? "audio"
          : ext === "json"
            ? "resource"
            : ext === "wasm"
              ? "binary"
              : ext === "js"
                ? "script"
                : "resource";
      if (ext === "json") {
        try {
          const data = JSON.parse(await file.text());
          if (data.metadata?.type === "Object") kind = "model";
          else if (data.color) kind = "material";
        } catch {
          throw Error("Invalid JSON: " + file.name);
        }
      }
      const data = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = () => reject(r.error);
        r.readAsDataURL(file);
      });
      assets.push({
        id: EditorData.id(),
        name: EditorData.name(file.name),
        kind,
        folder: "",
        mime: file.type,
        data,
      });
    }
    this.doc.change("Import assets", (p) => p.assets.push(...assets));
    this.registerAssets();
    this.renderAssets();
  },
  assetText(a) {
    const data = a.data.split(",").slice(1).join(",");
    return a.data.slice(0, a.data.indexOf(",")).endsWith(";base64")
      ? new TextDecoder().decode(
          Uint8Array.from(atob(data), (c) => c.charCodeAt(0)),
        )
      : decodeURIComponent(data);
  },
  assetBytes(a) {
    const data = a.data.split(",").slice(1).join(",");
    return a.data.slice(0, a.data.indexOf(",")).endsWith(";base64")
      ? Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
      : new TextEncoder().encode(decodeURIComponent(data));
  },
  renderAssets() {
    const root = this.el("ed-assets");
    root.replaceChildren();
    const row = this.node(root, "div", null, "ed-row");
    this.button(row, "+ Import assets", () =>
      this.el("ed-asset-files").click(),
    );
    const filter = this.node(row, "input");
    filter.type = "search";
    filter.placeholder = "Search assets or folders…";
    filter.setAttribute("aria-label", "Search assets");
    const list = this.node(root, "div", null, "ed-asset-list");
    const render = () => {
      list.replaceChildren();
      for (const a of this.doc.data.assets.filter((a) =>
        (a.name + " " + a.folder + " " + a.kind)
          .toLowerCase()
          .includes(filter.value.toLowerCase()),
      )) {
        const card = this.node(list, "article", null, "ed-asset");
        if (a.kind === "texture") {
          const img = this.node(card, "img");
          img.src = a.data;
          img.alt = a.name;
        }
        this.node(card, "b", a.name);
        this.node(card, "small", (a.folder ? a.folder + " / " : "") + a.kind);
        const actions = this.node(card, "div", null, "ed-row");
        this.button(actions, "Use", () => this.useAsset(a));
        this.button(actions, "⋯", () =>
          this.menu([
            ["Preview", () => this.previewAsset(a)],
            [
              "Rename",
              async () => {
                const n = await this.prompt("Rename asset", "Name", a.name);
                if (n)
                  this.doc.change(
                    "Rename asset",
                    (p) =>
                      (p.assets.find((x) => x.id === a.id).name =
                        EditorData.name(n)),
                  );
              },
            ],
            [
              "Move to folder",
              async () => {
                const folder = await this.prompt(
                  "Organize asset",
                  "Folder path (use / for root)",
                  a.folder || "/",
                );
                if (folder !== null)
                  this.doc.change(
                    "Move asset",
                    (p) =>
                      (p.assets.find((x) => x.id === a.id).folder =
                        folder === "/" ? "" : folder),
                  );
              },
            ],
            [
              "Delete asset",
              async () => {
                if (
                  await this.confirm(
                    "Delete asset?",
                    a.name + " references will be cleared.",
                  )
                ) {
                  this.doc.change("Delete asset", (p) => {
                    p.assets = p.assets.filter((x) => x.id !== a.id);
                    p.scripts = p.scripts.filter((s) => s.asset !== a.id);
                    for (const s of p.scenes)
                      for (const o of s.objects)
                        for (const key of ["texture", "asset"])
                          if (o.properties[key] === a.id)
                            delete o.properties[key];
                  });
                  this.registerAssets();
                }
              },
            ],
          ]),
        );
      }
      if (!this.doc.data.assets.length)
        this.node(
          list,
          "small",
          "Import images, audio, Three.js JSON models, material JSON, scripts or other resources. Files remain in this project.",
        );
    };
    filter.oninput = render;
    render();
  },
  async previewAsset(a) {
    const overlay = this.el("ed-overlay");
    overlay.replaceChildren();
    const back = this.node(overlay, "div", null, "ed-dialog-back"),
      box = this.node(back, "div", null, "ed-dialog");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", a.name);
    this.node(box, "h2", a.name);
    if (a.kind === "texture") {
      const img = this.node(box, "img");
      img.src = a.data;
      img.alt = a.name;
      img.style.maxWidth = "100%";
    } else if (a.kind === "audio") {
      const audio = this.node(box, "audio");
      audio.controls = true;
      audio.src = a.data;
      audio.style.width = "100%";
    } else {
      const text = this.node(box, "pre");
      text.style.cssText =
        "white-space:pre-wrap;overflow-wrap:anywhere;max-height:300px;overflow:auto;user-select:text";
      text.textContent =
        a.kind === "binary"
          ? "Binary module · " + this.assetBytes(a).byteLength + " bytes"
          : this.assetText(a).slice(0, 32000);
    }
    this.button(box, "Download original", () =>
      this.download(
        new Blob([this.assetBytes(a)], {
          type: a.mime || "application/octet-stream",
        }),
        a.name,
      ),
    );
    const close = this.button(box, "Close", () => overlay.replaceChildren());
    close.focus();
  },
  useAsset(a) {
    if (this.state !== "edit") throw Error("Stop playtesting first");
    if (a.kind === "script" || a.name.endsWith(".wasm")) {
      const runtime = a.name.endsWith(".wasm") ? "wasm" : "javascript";
      this.doc.change("Create script from asset", (p) =>
        p.scripts.push({
          id: EditorData.id(),
          name: a.name,
          runtime,
          source: runtime === "javascript" ? this.assetText(a) : "",
          asset: a.id,
          enabled: true,
        }),
      );
      this.tab("scripts");
      return;
    }
    if (a.kind === "model") {
      const o = EditorData.object("Model", a.name);
      o.properties.asset = a.id;
      this.doc.change("Place model", (_, s) => s.objects.push(o));
      this.select(o.id);
      return;
    }
    if (a.kind === "texture" || a.kind === "material") {
      if (!this.doc.selection.size) throw Error("Select an object first");
      const material =
        a.kind === "material" ? JSON.parse(this.assetText(a)) : null;
      this.doc.change("Apply " + a.kind, (_, s) => {
        for (const o of s.objects.filter((o) => this.doc.selection.has(o.id))) {
          if (a.kind === "texture") o.properties.texture = a.id;
          else {
            if (typeof material.color === "string")
              o.properties.color = material.color;
            if (typeof material.opacity === "number")
              o.properties.opacity = material.opacity;
          }
        }
      });
      return;
    }
    return this.previewAsset(a);
  },
  runtimeEditor(id) {
    const adapter = VoxelRuntime.extensions.adapters.get(id);
    if (!adapter) throw Error("Runtime adapter is not installed: " + id);
    return adapter.editor;
  },
  highlight(source, runtime) {
    const escape = (s) =>
      s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const provider = this.runtimeEditor(runtime);
    if (provider?.highlight) return provider.highlight(source, escape);
    if (runtime !== "javascript") return escape(source);
    return escape(source).replace(
      /(&quot;[^\n]*?&quot;|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\/\/[^\n]*|\b(?:const|let|var|if|else|return|function|async|await|for|while|class|new|throw|true|false|null|exports)\b)/g,
      (token) =>
        '<span class="' +
        (token.startsWith("//")
          ? "ed-comment"
          : token.startsWith('"') || token.startsWith("'")
            ? "ed-string"
            : "ed-token") +
        '">' +
        token +
        "</span>",
    );
  },
  renderScripts() {
    const root = this.el("ed-scripts");
    if (document.activeElement?.matches("#ed-scripts .ed-code textarea"))
      return;
    root.replaceChildren();
    const row = this.node(root, "div", null, "ed-row"),
      select = this.node(row, "select");
    select.setAttribute("aria-label", "Script");
    for (const s of this.doc.data.scripts) {
      const o = this.node(select, "option", s.name);
      o.value = s.id;
    }
    if (
      this.scriptId &&
      this.doc.data.scripts.some((s) => s.id === this.scriptId)
    )
      select.value = this.scriptId;
    this.button(row, "+ Script", async () => {
      const name = await this.prompt(
        "New script",
        "Script name",
        "Behavior.js",
      );
      if (name) {
        const s = {
          id: EditorData.id(),
          name: EditorData.name(name),
          runtime: "javascript",
          enabled: true,
          source:
            '// api.scene, api.nodes, api.input, api.log, api.resource(id)\n// Changes here belong only to the playtest.\nexports.start = () => api.log("Game started");\nexports.update = (dt) => {\n  // api.nodes.get(objectId).rotation.y += dt;\n};\n',
        };
        this.scriptId = s.id;
        this.doc.change("Create script", (p) => p.scripts.push(s));
        this.renderScripts();
      }
    });
    select.onchange = () => {
      this.scriptId = select.value;
      this.renderScripts();
    };
    const s = this.doc.data.scripts.find((s) => s.id === select.value);
    if (!s) {
      this.node(
        root,
        "p",
        "Create a script, or import a compiled WASM module in Assets and choose Use.",
      );
      return;
    }
    this.scriptId = s.id;
    const form = this.node(root, "div", null, "ed-row");
    this.field(
      form,
      "Name",
      s.name,
      (v) => {
        this.doc.change(
          "Rename script",
          (p) =>
            (p.scripts.find((x) => x.id === s.id).name = EditorData.name(v)),
        );
      },
      "text",
    );
    const adapters = VoxelRuntime.extensions.capabilities().adapters;
    this.field(
      form,
      "Runtime adapter",
      s.runtime,
      (v) => {
        this.doc.change(
          "Script runtime",
          (p) => (p.scripts.find((x) => x.id === s.id).runtime = v),
        );
        this.renderScripts();
      },
      "text",
      adapters.map((a) => [a.id, a.id + (a.supported ? "" : " (unavailable)")]),
    );
    this.field(
      form,
      "Run on play",
      s.enabled,
      (v) =>
        this.doc.change(
          "Enable script",
          (p) => (p.scripts.find((x) => x.id === s.id).enabled = v),
        ),
      "checkbox",
    );
    this.button(form, "Check", () => {
      const provider = this.runtimeEditor(s.runtime);
      if (!provider?.validate)
        throw Error("No source validator installed for " + s.runtime);
      provider.validate(
        this.doc.data.scripts.find((x) => x.id === s.id),
        this,
      );
      this.log(s.name + ": validation passed");
      this.message(s.name + ": validation passed");
    });
    this.button(form, "Delete", async () => {
      if (await this.confirm("Delete script?", s.name))
        this.doc.change(
          "Delete script",
          (p) => (p.scripts = p.scripts.filter((x) => x.id !== s.id)),
        );
    });
    this.node(
      root,
      "small",
      this.runtimeEditor(s.runtime)?.help ||
        "Runtime adapter installed; source editing needs an adapter.editor integration. Unsupported sources are never silently executed as JavaScript.",
    );
    if (s.runtime === "wasm") {
      this.node(
        root,
        "p",
        "Compiled module: " +
          (this.doc.data.assets.find((a) => a.id === s.asset)?.name ||
            "None. Import a .wasm asset, then choose Use."),
      );
      return;
    }
    const code = this.node(root, "div", null, "ed-code"),
      pre = this.node(code, "pre"),
      input = this.node(code, "textarea");
    input.spellcheck = false;
    input.autocapitalize = "off";
    input.autocomplete = "off";
    input.setAttribute("autocorrect", "off");
    input.setAttribute("aria-label", "Script source");
    input.value = s.source;
    pre.innerHTML = this.highlight(s.source + "\n", s.runtime);
    input.oninput = () => {
      pre.innerHTML = this.highlight(input.value + "\n", s.runtime);
    };
    input.onscroll = () => {
      pre.scrollTop = input.scrollTop;
      pre.scrollLeft = input.scrollLeft;
    };
    input.onchange = () =>
      this.work(() => {
        const value = input.value;
        this.doc.change(
          "Edit script",
          (p) => (p.scripts.find((x) => x.id === s.id).source = value),
        );
      });
    input.onkeydown = (e) => {
      if (e.key === "Tab") {
        e.preventDefault();
        const start = input.selectionStart,
          end = input.selectionEnd;
        input.setRangeText("  ", start, end, "end");
        input.dispatchEvent(new Event("input"));
      }
    };
  },
  async play(approved = false) {
    if (this.busy || this.state !== "edit") return;
    const enabled = this.doc.data.scripts.filter((s) => s.enabled);
    if (
      enabled.length &&
      !approved &&
      !(await this.confirm(
        "Run project scripts?",
        "Scripts execute trusted code with access to this page and browser storage. Only play projects whose code you trust. Playtest scene data is copied, but arbitrary trusted code is not sandboxed.",
      ))
    )
      return;
    this.busy = true;
    const epoch = (this.playEpoch = (this.playEpoch || 0) + 1);
    this.state = "starting";
    this.simulation = this.doc.simulate();
    this.sessions = [];
    this.componentStates = [];
    this.savedCamera = {
      target: this.view.target.clone(),
      yaw: this.view.yaw,
      pitch: this.view.pitch,
      distance: this.view.distance,
    };
    this.renderTools();
    try {
      this.view.rebuild();
      const api = Object.freeze({
        scene: this.simulation,
        nodes: this.view.nodes,
        input: this.view.keys,
        log: (...args) =>
          this.log(
            args
              .map((a) => (typeof a === "string" ? a : JSON.stringify(a)))
              .join(" "),
          ),
        resource: (id) => {
          const key = "engine:editor." + this.doc.data.id + "." + id,
            entry = VoxelRuntime.resources.get(key);
          if (!entry) throw Error("Missing project resource: " + id);
          return entry.value;
        },
      });
      for (const script of enabled) {
        const provider = this.runtimeEditor(script.runtime);
        if (!provider?.options)
          throw Error(
            "No editor execution integration for runtime " + script.runtime,
          );
        provider.validate?.(script, this);
        const asset =
            script.asset &&
            this.doc.data.assets.find((a) => a.id === script.asset),
          entry = script.runtime === "wasm" ? "main.wasm" : "main.txt",
          assets = {
            [entry]:
              asset && script.runtime === "wasm"
                ? this.assetBytes(asset)
                : new TextEncoder().encode(script.source),
          };
        const manifest = {
          format: "voxelcraft-extension",
          formatVersion: 1,
          id: "editor_" + EditorData.id().replace(/-/g, "").toLowerCase(),
          version: "1.0.0",
          api: "^1.0.0",
          runtime: script.runtime,
          entry,
          modules: [],
          capabilities: ["resources"],
          resources: {
            memoryPages: 32,
            bufferBytes: 1024 * 1024,
            moduleBytes: 8 * 1024 * 1024,
          },
          execution: { thread: "main", fallback: "main", timeoutMs: 10000 },
          dependencies: {},
        };
        const options = await provider.options({
          script: EditorData.clone(script),
          api,
          editor: this,
          manifest,
          assets,
        });
        const session = await VoxelRuntime.extensions.load(manifest, {
          ...options,
          trusted: true,
          grants: manifest.capabilities,
          assets,
        });
        if (this.playEpoch !== epoch) {
          await session.unload();
          return;
        }
        this.sessions.push({ session, name: script.name, pending: false });
        if (session.exports.includes("start")) await session.call("start");
        this.log(script.name + " loaded with " + script.runtime);
      }
      if (this.playEpoch !== epoch) return;
      for (const o of this.simulation.objects) {
        const node = this.view.nodes.get(o.id);
        for (const [id, values] of Object.entries(o.components)) {
          const r = VoxelRuntime.classes.records.get(id);
          if (!r || r.kind !== "component") {
            this.log("Missing component " + id, "error");
            continue;
          }
          const behavior = Object.assign(
              Object.create(r.ctor.prototype),
              EditorData.clone(values),
            ),
            context = {
              object: o,
              node,
              scene: this.simulation,
              input: this.view.keys,
              log: api.log,
            };
          behavior.editorStart?.(context);
          this.componentStates.push({ behavior, context });
        }
      }
      this.state = "play";
      this.log("Play started · local client · scene isolated from source");
      this.el("ed-view-label").textContent =
        "PLAY · WASD / arrows to explore · Drag to look · Scripts drive gameplay";
    } catch (e) {
      this.log(e.stack || e.message, "error");
      await this.stop();
      throw e;
    } finally {
      this.busy = false;
      this.renderTools();
      this.renderInspector();
    }
  },
  updateSimulation(dt) {
    for (const instance of this.view.instances) {
      const r = VoxelRuntime.classes.instances.get(instance);
      if (!r) continue;
      const result = VoxelRuntime.call(r.owner, "editor:update", () => {
        instance.update?.(dt);
        instance.animate?.(dt);
        if (instance.mesh)
          instance.mesh.position.set(instance.x, instance.y, instance.z);
      });
      if (!result.ok) {
        this.log(result.error.message, "error");
        this.state = "paused";
        this.renderTools();
      }
    }
    for (const state of this.componentStates || []) {
      try {
        state.behavior.editorUpdate?.(dt, state.context);
      } catch (e) {
        this.log(e.message, "error");
        this.state = "paused";
        this.renderTools();
      }
    }
    for (const record of this.sessions) {
      if (record.pending || !record.session.exports.includes("update"))
        continue;
      record.pending = true;
      record.session
        .call("update", [dt])
        .catch((e) => {
          this.log(record.name + ": " + e.message, "error");
          this.state = "paused";
          this.renderTools();
        })
        .finally(() => (record.pending = false));
    }
  },
  async stop() {
    if (this.state === "edit" && !this.simulation) return;
    this.playEpoch = (this.playEpoch || 0) + 1;
    this.state = "stopping";
    for (const { behavior, context } of this.componentStates || []) {
      try {
        behavior.editorStop?.(context);
      } catch (e) {
        this.log(e.message, "error");
      }
    }
    this.componentStates = [];
    await Promise.all(
      this.sessions
        .splice(0)
        .map((r) =>
          r.session.unload().catch((e) => this.log(e.message, "error")),
        ),
    );
    this.simulation = null;
    this.state = "edit";
    if (this.view) {
      this.view.keys.clear();
      if (this.savedCamera) {
        this.view.target.copy(this.savedCamera.target);
        Object.assign(this.view, {
          yaw: this.savedCamera.yaw,
          pitch: this.savedCamera.pitch,
          distance: this.savedCamera.distance,
        });
      }
      this.view.rebuild();
    }
    this.savedCamera = null;
    if (this.doc) {
      this.render();
      this.el("ed-view-label").textContent =
        "PERSPECTIVE · Drag to orbit · Pinch to zoom · Tap to select";
    }
    this.log("Play stopped · temporary scene discarded");
  },
  frame(now) {
    this.frameMs = now - (this.lastFrame || now);
    const dt = Math.min(
      0.05,
      Math.max(0, (now - (this.lastFrame || now)) / 1000),
    );
    this.lastFrame = now;
    if (!this.view || document.hidden) return;
    try {
      this.view.frame(dt);
    } catch (e) {
      this.log(e.message, "error");
      if (this.state === "play") {
        this.state = "paused";
        this.renderTools();
      }
    }
    if (now - (this.lastStats || 0) > 500) {
      this.lastStats = now;
      this.el("ed-perf").textContent =
        `Local client · ${Math.round(1000 / (this.frameMs || 16.7))} FPS · ${Game.renderer.info.render.calls} draw calls · ${this.view.nodes.size} objects`;
    }
  },
  async build() {
    if (
      !(await this.confirm(
        "Build browser game?",
        "Creates build/index.html and source/project.vcproject.json. The game uses the same CDN libraries as VoxelCraft unless building from the offline engine. Extension code must be installed on the target; it is not silently bundled.",
      ))
    )
      return;
    const p = EditorData.validate(this.doc.data),
      types = new Set(
        p.scenes.flatMap((s) =>
          s.objects.flatMap((o) => [o.type, ...Object.keys(o.components)]),
        ),
      );
    const custom = [...types].filter(
      (t) => t.includes(":") && !t.startsWith("engine:"),
    );
    if (custom.length || p.extensions.length)
      throw Error(
        "This project needs external extensions (" +
          custom.join(", ") +
          "). Bundle those reviewed dependencies explicitly before distribution. Source export is available.",
      );
    let html = await (await fetch(location.href.split("#")[0])).text();
    if (!html.includes("/* VOXEL_EDITOR_BEGIN */"))
      throw Error("Could not retrieve the current engine shell");
    const payload = JSON.stringify(p).replace(/</g, "\\u003c");
    const script =
      '<script id="vc-published-project" type="application/json">' +
      payload +
      "</script>";
    const bodyEnd = html.lastIndexOf("</body>");
    if (bodyEnd < 0) throw Error("Engine shell has no body");
    html = html.slice(0, bodyEnd) + script + "\n" + html.slice(bodyEnd);
    const zip = new JSZip();
    zip.file("build/index.html", html);
    zip.file("source/project.vcproject.json", JSON.stringify(p, null, 2));
    zip.file(
      "README.txt",
      "VoxelCraft browser game\nServe build/ with a static HTTP server. Opening file:// depends on browser policy.\nThe two existing CDN libraries require network unless built from the offline engine.\nProject source is separate in source/. Runtime scripts require player approval.\nControls: drag to look, two fingers to pan/zoom, WASD/arrows or touch arrows to explore.\nThis foundation has no built-in character controller or multiplayer server. Scripts/components define game rules.\n",
    );
    this.download(
      await zip.generateAsync({ type: "blob" }),
      p.name + "-browser.zip",
    );
    this.message(
      "Browser build exported · source and build folders kept separate",
    );
  },
  async launchPublished(p) {
    await this.ready;
    this.active = true;
    Input.reset();
    this.root.hidden = false;
    this.root.classList.add("ed-published");
    await this.openProject(p);
    await this.play();
    if (this.state !== "play") {
      const b = this.button(
        this.el("ed-viewport"),
        "▶ Start game",
        async () => {
          await this.play();
          if (this.state === "play") b.remove();
        },
      );
      b.style.cssText = "position:absolute;left:40%;top:40%;z-index:4";
    }
  },
};
// Existing runtime adapters own language execution. Editors optionally supply source tooling.
VoxelRuntime.extensions.adapters.get("javascript").editor = {
  help: "JavaScript API: exports.start(), exports.update(dt), exports.stop(); api.scene, api.nodes (Three.js), api.input (Set), api.log(...), api.resource(assetId).",
  validate(script) {
    new Function("api", "exports", '"use strict";\n' + script.source);
  },
  options: async ({ script, api }) => ({
    factory: async () => {
      const exports = {};
      new Function("api", "exports", '"use strict";\n' + script.source)(
        api,
        exports,
      );
      return {
        exports: Object.keys(exports).filter(
          (k) => typeof exports[k] === "function",
        ),
        execute(request) {
          return exports[request.export]?.(...request.args);
        },
        dispose() {
          exports.stop?.();
        },
      };
    },
  }),
};
VoxelRuntime.extensions.adapters.get("wasm").editor = {
  help: "Import a compiled .wasm asset and choose Use. Optional numeric start() and update(dt) exports run through the engine WASM adapter. No compiler is bundled.",
  validate(script, editor) {
    const asset = editor.doc.data.assets.find((a) => a.id === script.asset);
    if (!asset) throw Error("Missing compiled WASM asset");
    if (!WebAssembly.validate(editor.assetBytes(asset)))
      throw Error("Invalid WASM binary");
  },
  options: async () => ({}),
};
VoxelRuntime.classes.component(
  "engine:EditorSpin",
  {
    editorUpdate(dt, { node }) {
      node.rotation.y += (Number(this.speed) * dt * Math.PI) / 180;
    },
  },
  {
    metadata: {
      editor: {
        properties: {
          speed: { type: "number", default: 45, label: "Degrees / second" },
        },
      },
    },
  },
);
Object.defineProperty(window, "VoxelEditor", { value: VoxelEditor });
VoxelRuntime.registerSystem("engine:editor", VoxelEditor, {
  metadata: { kind: "project-editor", formatVersion: 1 },
});
window.addEventListener("load", () => {
  VoxelEditor.init();
  const published = document.getElementById("vc-published-project");
  if (published)
    void VoxelEditor.work(() =>
      VoxelEditor.launchPublished(JSON.parse(published.textContent)),
    );
});
