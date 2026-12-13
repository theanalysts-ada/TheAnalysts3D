// Objects of the story placed on the desk, made in code: the two envelopes of the bet (16:00)
// and the verdict folder that appears at dawn (09:30). Their look is painted on canvas
// textures, with the light coming from the desk lamp on the left, to sit with the baked room.
import * as THREE from "three";

const DESK_Y = 0.966;   // top of the desk mat
const NIGHT = "#2b4c9a";
const TINT = "#b9ae9c";   // overall light level of the props in the room
const DAY = "#8a4f00";

function canvasTexture(width, height, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// Light from the lamp (left) fading to the right, like the baked folders next to them.
function lampLight(ctx, w, h, strength = .22) {
  const light = ctx.createLinearGradient(0, 0, w, h * .4);
  light.addColorStop(0, `rgba(255, 244, 220, ${strength})`);
  light.addColorStop(1, `rgba(0, 0, 0, ${strength * .9})`);
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, w, h);
}

function paperGrain(ctx, w, h, alpha = .05) {
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = `rgba(60, 40, 20, ${Math.random() * alpha})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
  }
}

function softShadow(width, depth) {
  const texture = canvasTexture(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, w * .18, w / 2, h / 2, w * .5);
    g.addColorStop(0, "rgba(0, 0, 0, .55)");
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(width * 1.35, depth * 1.5),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(.012, .0008, .01);
  return shadow;
}

function envelopeFace(choice) {
  return canvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = "#e4d3b0";
    ctx.fillRect(0, 0, w, h);
    paperGrain(ctx, w, h);
    ctx.strokeStyle = "rgba(90, 64, 30, .28)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(w * .5, h * .42);
    ctx.lineTo(w, h);
    ctx.stroke();
    ctx.fillStyle = choice === "night" ? NIGHT : DAY;
    ctx.font = "400 78px 'DM Serif Display', Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(choice === "night" ? "Night" : "Day", w / 2, h * .38);
    lampLight(ctx, w, h);
  });
}

function flapFace() {
  return canvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = "#dcc89f";
    ctx.fillRect(0, 0, w, h);
    paperGrain(ctx, w, h);
    lampLight(ctx, w, h, .18);
  });
}

function makeEnvelope(choice) {
  const W = .22, D = .11;
  const group = new THREE.Group();
  const paper = new THREE.MeshBasicMaterial({ color: "#6a5c45" });
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, .003, D),
    [paper, paper, new THREE.MeshBasicMaterial({ map: envelopeFace(choice), color: TINT }), paper, paper, paper]);
  body.position.y = .0015;
  // The flap is a triangle hinged on the back edge; it lies on the envelope until opened.
  const shape = new THREE.Shape();
  shape.moveTo(-W / 2, 0);
  shape.lineTo(W / 2, 0);
  shape.lineTo(0, D * .62);
  shape.closePath();
  const flapGeometry = new THREE.ShapeGeometry(shape);
  flapGeometry.rotateX(Math.PI / 2);
  const uv = flapGeometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / W + .5, uv.getY(i) / (D * .62));
  const flap = new THREE.Mesh(flapGeometry, new THREE.MeshBasicMaterial({ map: flapFace(), color: TINT, side: THREE.DoubleSide }));
  const hinge = new THREE.Group();
  hinge.position.set(0, .0032, -D / 2);
  hinge.add(flap);
  group.add(softShadow(W, D), body, hinge);
  group.userData = { hinge, open: 0 };
  return group;
}

function folderCover() {
  return canvasTexture(640, 470, (ctx, w, h) => {
    ctx.fillStyle = "#c9a06b";
    ctx.fillRect(0, 0, w, h);
    paperGrain(ctx, w, h, .08);
    ctx.fillStyle = "#efe6d2";
    ctx.fillRect(w * .1, h * .14, w * .5, h * .2);
    ctx.fillStyle = "#3a3026";
    ctx.font = "500 26px 'IBM Plex Mono', Menlo, monospace";
    ctx.fillText("CASE 1998–2020", w * .13, h * .23);
    ctx.font = "400 20px 'IBM Plex Mono', Menlo, monospace";
    ctx.fillText("WHO MAKES MONEY", w * .13, h * .29);
    ctx.save();
    ctx.translate(w * .55, h * .66);
    ctx.rotate(-.12);
    ctx.strokeStyle = "#a8281e";
    ctx.fillStyle = "#a8281e";
    ctx.lineWidth = 9;
    ctx.strokeRect(-190, -58, 380, 116);
    ctx.font = "600 84px 'IBM Plex Mono', Menlo, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("VERDICT", 0, 4);
    ctx.restore();
    lampLight(ctx, w, h, .2);
  });
}

function folderInside() {
  return canvasTexture(320, 235, (ctx, w, h) => {
    ctx.fillStyle = "#d9b986";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#f4efe3";
    ctx.fillRect(w * .08, h * .07, w * .84, h * .86);
    ctx.fillStyle = "rgba(40, 36, 30, .55)";
    for (let i = 0; i < 9; i++) ctx.fillRect(w * .16, h * (.2 + i * .075), w * (i % 3 ? .62 : .45), 3);
    lampLight(ctx, w, h, .15);
  });
}

function makeFolder() {
  const W = .32, D = .235;
  const group = new THREE.Group();
  const edge = new THREE.MeshBasicMaterial({ color: "#8c6a42" });
  const back = new THREE.Mesh(new THREE.BoxGeometry(W, .006, D),
    [edge, edge, new THREE.MeshBasicMaterial({ map: folderInside(), color: TINT }), edge, edge, edge]);
  back.position.y = .003;
  // The cover opens to the right, hinged on its right edge.
  const cover = new THREE.Mesh(new THREE.BoxGeometry(W, .003, D),
    [edge, edge, new THREE.MeshBasicMaterial({ map: folderCover(), color: TINT }), edge, edge, edge]);
  cover.position.set(-W / 2, .0015, 0);
  const hinge = new THREE.Group();
  hinge.position.set(W / 2, .0062, 0);
  hinge.add(cover);
  group.add(softShadow(W, D), back, hinge);
  group.userData = { hinge };
  return group;
}

export function createDeskProps(scene, reduceMotion) {
  const envelopes = { night: makeEnvelope("night"), day: makeEnvelope("day") };
  envelopes.night.position.set(-.07, DESK_Y, 1.44);
  envelopes.night.rotation.y = .07;
  envelopes.day.position.set(.21, DESK_Y + .0004, 1.45);
  envelopes.day.rotation.y = -.05;
  const folder = makeFolder();
  folder.position.set(.02, DESK_Y + .001, 1.45);
  folder.rotation.y = .04;
  folder.visible = false;
  scene.add(envelopes.night, envelopes.day, folder);

  const tweens = [];
  function tween(ms, apply) {
    if (reduceMotion.matches || !ms) { apply(1); return Promise.resolve(); }
    return new Promise(resolve => tweens.push({ start: performance.now(), ms, apply, resolve }));
  }
  const ease = t => t * t * (3 - 2 * t);

  function openEnvelope(envelope, open, ms = 650) {
    const hinge = envelope.userData.hinge;
    const from = hinge.rotation.x;
    const to = open ? -Math.PI * .86 : 0;
    return tween(ms, t => { hinge.rotation.x = from + (to - from) * ease(t); });
  }

  return {
    // The chosen envelope opens; the other one stays sealed.
    setBet(choice, animate = true) {
      for (const [key, envelope] of Object.entries(envelopes)) openEnvelope(envelope, key === choice, animate ? 650 : 0);
    },
    // At dawn the verdict folder lies on the desk, next to the envelope the reader opened.
    setVerdict(on, choice) {
      folder.visible = on;
      folder.userData.hinge.rotation.z = 0;
      for (const [key, envelope] of Object.entries(envelopes)) {
        envelope.visible = !on || key === choice;
        if (on) {
          envelope.position.set(-.27, DESK_Y + .0004, 1.355);
          envelope.rotation.y = .12;
        } else {
          envelope.position.set(key === "night" ? -.07 : .21, DESK_Y + (key === "night" ? 0 : .0004), key === "night" ? 1.44 : 1.45);
          envelope.rotation.y = key === "night" ? .07 : -.05;
        }
      }
    },
    openFolder() {
      const hinge = folder.userData.hinge;
      return tween(700, t => { hinge.rotation.z = -Math.PI * .92 * ease(t); });
    },
    folderTarget: { center: [.02, DESK_Y + .01, 1.45], size: [.34, .02, .25] },
    // Called every frame; returns true while something moves.
    tick(now) {
      for (let i = tweens.length - 1; i >= 0; i--) {
        const tw = tweens[i];
        const t = Math.min(1, (now - tw.start) / tw.ms);
        tw.apply(t);
        if (t === 1) { tweens.splice(i, 1); tw.resolve(); }
      }
      return tweens.length > 0;
    },
  };
}
