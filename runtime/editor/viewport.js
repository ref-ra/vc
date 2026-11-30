/* Reuses the engine's renderer, resource disposal and runtime class registry. */
class EditorViewport {
  constructor(editor, host) {
    this.editor = editor;
    this.host = host;
    this.nodes = new Map();
    this.instances = [];
    this.textures = [];
    this.helpers = [];
    this.pointers = new Map();
    this.keys = new Set();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.05, 2000);
    this.target = new THREE.Vector3(0, 1, 0);
    this.yaw = 0.7;
    this.pitch = 0.55;
    this.distance = 24;
    this.scene.add(new THREE.HemisphereLight(0xe2f5ff, 0x526059, 1));
    const sun = new THREE.DirectionalLight(0xffffff, 0.9);
    sun.position.set(10, 25, 15);
    this.scene.add(sun);
    this.grid = new THREE.GridHelper(100, 100, 0x567d89, 0x304751);
    this.scene.add(this.grid);
    this.content = new THREE.Group();
    this.scene.add(this.content);
    this.gizmo = new THREE.Group();
    this.scene.add(this.gizmo);
    this.ray = new THREE.Raycaster();
    this.ray.params.Line.threshold = 0.2;
    this.savedCanvas = {
      parent: Game.canvas.parentNode,
      next: Game.canvas.nextSibling,
    };
    host.prepend(Game.canvas);
    this.events = [];
    const on = (el, type, fn, options) => {
      el.addEventListener(type, fn, options);
      this.events.push(() => el.removeEventListener(type, fn, options));
    };
    on(host, "pointerdown", (e) => this.down(e));
    on(host, "pointermove", (e) => this.move(e));
    on(host, "pointerup", (e) => this.up(e));
    on(host, "pointercancel", (e) => this.cancel(e));
    on(
      host,
      "wheel",
      (e) => {
        if (e.target !== Game.canvas) return;
        e.preventDefault();
        this.distance = Math.max(
          1,
          Math.min(500, this.distance * Math.exp(e.deltaY * 0.001)),
        );
      },
      { passive: false },
    );
    on(host, "contextmenu", (e) => {
      e.preventDefault();
      editor.context(e.clientX, e.clientY);
    });
    on(window, "keydown", (e) => {
      if (editor.active && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))
        this.keys.add(e.code);
    });
    on(window, "keyup", (e) => this.keys.delete(e.code));
    on(window, "blur", () => {
      this.keys.clear();
      this.pointers.clear();
    });
    this.rebuild();
  }
  clearContent() {
    for (const instance of this.instances.splice(0))
      VoxelRuntime.classes.release(instance, true);
    for (const child of [...this.content.children])
      Resources.disposeTree(child);
    for (const tex of this.textures.splice(0)) tex.dispose();
    this.nodes.clear();
    this.clearHelpers();
  }
  clearHelpers() {
    for (const h of this.helpers.splice(0)) Resources.disposeTree(h);
    for (const h of [...this.gizmo.children]) Resources.disposeTree(h);
  }
  rebuild() {
    this.clearContent();
    const s = this.editor.simulation || this.editor.doc.scene;
    this.scene.background = new THREE.Color(s.settings.background);
    for (const o of s.objects) {
      let node;
      const r = VoxelRuntime.classes.records.get(o.type);
      try {
        if (o.type === "Group") node = new THREE.Group();
        else if (o.type === "Light")
          node = new THREE.PointLight(
            o.properties.color || "#ffffff",
            Number(o.properties.intensity ?? 2),
            Number(o.properties.distance ?? 20),
          );
        else if (
          r &&
          !r.abstract &&
          VoxelRuntime.classes.isA(o.type, "engine:RuntimeEntity")
        ) {
          const instance = VoxelRuntime.classes.create(o.type, {
            ...EditorData.clone(o.properties),
            x: o.position[0],
            y: o.position[1],
            z: o.position[2],
          });
          this.instances.push(instance);
          node = instance.mesh || new THREE.Group();
          node.userData.editorInstance = instance;
        } else if (o.type === "Model" && o.properties.asset) {
          const asset = this.editor.doc.data.assets.find(
            (a) => a.id === o.properties.asset,
          );
          if (!asset) throw Error("Missing model asset");
          const raw = JSON.parse(this.editor.assetText(asset));
          node = new THREE.ObjectLoader().parse(raw);
          node.traverse((child) => {
            for (const mat of child.material
              ? Array.isArray(child.material)
                ? child.material
                : [child.material]
              : [])
              for (const value of Object.values(mat))
                if (value?.isTexture && !this.textures.includes(value))
                  this.textures.push(value);
          });
        } else {
          const geo =
            o.type === "Sphere"
              ? new THREE.SphereGeometry(0.5, 20, 12)
              : new THREE.BoxGeometry(1, 1, 1);
          const mat = new THREE.MeshLambertMaterial({
            color: o.properties.color || "#68c7b0",
            transparent: Number(o.properties.opacity ?? 1) < 1,
            opacity: Number(o.properties.opacity ?? 1),
          });
          if (o.properties.texture) {
            const a = this.editor.doc.data.assets.find(
              (a) => a.id === o.properties.texture,
            );
            if (a?.kind === "texture") {
              mat.map = new THREE.TextureLoader().load(a.data);
              this.textures.push(mat.map);
            }
          }
          node = new THREE.Mesh(geo, mat);
        }
      } catch (e) {
        this.editor.log(o.name + ": " + e.message, "error");
        node = new THREE.Mesh(
          new THREE.BoxGeometry(1, 1, 1),
          new THREE.MeshBasicMaterial({ color: 0xff507a, wireframe: true }),
        );
      }
      node.userData.editorId = o.id;
      node.position.fromArray(o.position);
      node.rotation.set(...o.rotation.map((v) => (v * Math.PI) / 180));
      node.scale.fromArray(o.scale);
      node.visible = o.visible;
      this.nodes.set(o.id, node);
    }
    for (const o of s.objects)
      (this.nodes.get(o.parent) || this.content).add(this.nodes.get(o.id));
    this.content.updateMatrixWorld(true);
    this.selection();
  }
  selection() {
    this.clearHelpers();
    if (this.editor.state !== "edit") return;
    for (const id of this.editor.doc.selection) {
      const node = this.nodes.get(id);
      if (!node) continue;
      const helper = new THREE.BoxHelper(node, 0x71e9d0);
      this.scene.add(helper);
      this.helpers.push(helper);
    }
    const roots = this.editor.doc.roots();
    if (!roots.length || this.editor.tool === "select") return;
    const node = this.nodes.get(roots[0].id);
    node.getWorldPosition(this.gizmo.position);
    ["x", "y", "z"].forEach((axis, i) => {
      const direction = new THREE.Vector3();
      direction.setComponent(i, 1);
      const arrow = new THREE.ArrowHelper(
        direction,
        new THREE.Vector3(),
        2.5,
        [0xff6b80, 0x8bdd8b, 0x70a9ff][i],
        0.45,
        0.3,
      );
      arrow.traverse((n) => (n.userData.axis = axis));
      this.gizmo.add(arrow);
    });
  }
  pointer(e) {
    const r = this.host.getBoundingClientRect();
    return new THREE.Vector2(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      (-(e.clientY - r.top) / r.height) * 2 + 1,
    );
  }
  hit(e, root = this.content) {
    this.ray.setFromCamera(this.pointer(e), this.camera);
    return this.ray.intersectObjects(root.children, true);
  }
  select(e) {
    const hit = this.hit(e).find((h) => {
      for (let n = h.object; n; n = n.parent) if (!n.visible) return false;
      return true;
    });
    let node = hit?.object;
    while (node && !node.userData.editorId) node = node.parent;
    const id = node?.userData.editorId;
    this.editor.select(id, e.shiftKey || this.editor.multi);
  }
  down(e) {
    if (e.target !== Game.canvas) return;
    e.preventDefault();
    this.host.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size > 1) {
      clearTimeout(this.longpress);
      if (this.drag?.origin) {
        this.editor.doc.scene.objects = this.drag.origin;
        this.rebuild();
      }
      this.drag = null;
      return;
    }
    const axis =
      this.editor.state === "edit" &&
      this.hit(e, this.gizmo).find((h) => h.object.userData.axis)?.object
        .userData.axis;
    this.drag = {
      x: e.clientX,
      y: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
      axis,
      button: e.button,
      shift: e.shiftKey,
      origin: axis ? EditorData.clone(this.editor.doc.scene.objects) : null,
    };
    if (axis) this.clearHelpers();
    else
      this.longpress = setTimeout(() => {
        if (this.drag && !this.drag.moved) {
          this.select(e);
          this.editor.context(e.clientX, e.clientY);
          this.drag = null;
        }
      }, 600);
  }
  move(e) {
    if (!this.pointers.has(e.pointerId)) return;
    e.preventDefault();
    const old = this.pointers.get(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()],
        other = [...this.pointers].find(([id]) => id !== e.pointerId)[1];
      const before = Math.hypot(old.x - other.x, old.y - other.y),
        after = Math.hypot(a.x - b.x, a.y - b.y);
      if (after > 1)
        this.distance = Math.max(
          1,
          Math.min(500, (this.distance * before) / after),
        );
      this.pan((e.clientX - old.x) / 2, (e.clientY - old.y) / 2);
      return;
    }
    const d = this.drag;
    if (!d) return;
    const dx = e.clientX - d.lastX,
      dy = e.clientY - d.lastY;
    d.lastX = e.clientX;
    d.lastY = e.clientY;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) {
      d.moved = true;
      clearTimeout(this.longpress);
    }
    if (!d.moved) return;
    if (d.axis) {
      const axis = ["x", "y", "z"].indexOf(d.axis);
      const origin = this.gizmo.position.clone(),
        end = origin.clone();
      end.setComponent(axis, end.getComponent(axis) + 1);
      origin.project(this.camera);
      end.project(this.camera);
      const r = this.host.getBoundingClientRect(),
        vx = ((end.x - origin.x) * r.width) / 2,
        vy = (-(end.y - origin.y) * r.height) / 2;
      const amount =
        ((e.clientX - d.x) * vx + (e.clientY - d.y) * vy) /
        Math.max(10, vx * vx + vy * vy);
      const tool = this.editor.tool,
        field = { move: "position", rotate: "rotation", scale: "scale" }[tool];
      if (!field) return;
      const snap =
        tool === "rotate"
          ? this.editor.doc.data.settings.angleSnap
          : this.editor.doc.data.settings.snap;
      const delta = tool === "rotate" ? amount * 30 : amount;
      const value = snap ? Math.round(delta / snap) * snap : delta;
      for (const root of this.editor.doc.roots()) {
        const initial = d.origin.find((o) => o.id === root.id);
        root[field][axis] =
          tool === "scale"
            ? Math.max(0.01, initial[field][axis] + value)
            : initial[field][axis] + value;
        const node = this.nodes.get(root.id);
        if (field === "rotation")
          node.rotation.set(...root.rotation.map((v) => (v * Math.PI) / 180));
        else node[field].fromArray(root[field]);
      }
    } else if (d.button === 2 || d.shift || this.editor.cameraMode === "pan")
      this.pan(dx, dy);
    else {
      this.yaw -= dx * 0.007;
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch + dy * 0.007));
    }
  }
  pan(dx, dy) {
    const right = new THREE.Vector3().setFromMatrixColumn(
        this.camera.matrix,
        0,
      ),
      up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 1);
    this.target
      .addScaledVector(right, -dx * this.distance * 0.0015)
      .addScaledVector(up, dy * this.distance * 0.0015);
  }
  up(e) {
    clearTimeout(this.longpress);
    const d = this.drag;
    this.pointers.delete(e.pointerId);
    this.drag = null;
    if (!d) return;
    if (d.axis) {
      const after = EditorData.clone(this.editor.doc.scene.objects);
      this.editor.doc.scene.objects = d.origin;
      if (d.moved)
        this.editor.doc.change("Transform", (_, s) => (s.objects = after));
      else this.selection();
    } else if (!d.moved && e.button !== 2) this.select(e);
  }
  cancel(e) {
    clearTimeout(this.longpress);
    if (this.drag?.origin) {
      this.editor.doc.scene.objects = this.drag.origin;
      this.rebuild();
    }
    this.pointers.delete(e.pointerId);
    this.drag = null;
  }
  focus() {
    const id = [...this.editor.doc.selection][0];
    if (id && this.nodes.has(id)) {
      const box = new THREE.Box3().setFromObject(this.nodes.get(id));
      if (!box.isEmpty()) {
        box.getCenter(this.target);
        this.distance = Math.max(
          4,
          box.getSize(new THREE.Vector3()).length() * 1.8,
        );
      } else this.nodes.get(id).getWorldPosition(this.target);
    } else {
      this.target.set(0, 1, 0);
      this.distance = 24;
    }
  }
  frame(dt) {
    const r = this.host.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    const renderer = Game.renderer;
    const size = renderer.getSize(new THREE.Vector2());
    if (size.x !== Math.round(r.width) || size.y !== Math.round(r.height)) {
      renderer.setSize(Math.round(r.width), Math.round(r.height), false);
      this.camera.aspect = r.width / r.height;
      this.camera.updateProjectionMatrix();
    }
    if (this.editor.state === "play") {
      const direction = new THREE.Vector3(
        -Math.sin(this.yaw),
        0,
        -Math.cos(this.yaw),
      );
      const right = new THREE.Vector3(
        Math.cos(this.yaw),
        0,
        -Math.sin(this.yaw),
      );
      const speed = dt * 8;
      if (this.keys.has("KeyW") || this.keys.has("ArrowUp"))
        this.target.addScaledVector(direction, speed);
      if (this.keys.has("KeyS") || this.keys.has("ArrowDown"))
        this.target.addScaledVector(direction, -speed);
      if (this.keys.has("KeyA") || this.keys.has("ArrowLeft"))
        this.target.addScaledVector(right, -speed);
      if (this.keys.has("KeyD") || this.keys.has("ArrowRight"))
        this.target.addScaledVector(right, speed);
      this.editor.updateSimulation(dt);
    }
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * Math.cos(this.pitch) * this.distance,
      this.target.y + Math.sin(this.pitch) * this.distance,
      this.target.z + Math.cos(this.yaw) * Math.cos(this.pitch) * this.distance,
    );
    this.camera.lookAt(this.target);
    renderer.setRenderTarget(null);
    renderer.setScissorTest(false);
    renderer.render(this.scene, this.camera);
  }
  dispose() {
    clearTimeout(this.longpress);
    this.events.forEach((off) => off());
    this.clearContent();
    Resources.disposeTree(this.grid);
    this.savedCanvas.parent.insertBefore(Game.canvas, this.savedCanvas.next);
    Viewport.update();
    Game.lastRender = 0;
  }
}
