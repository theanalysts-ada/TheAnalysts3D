// The objects of the second half of the night, made in code. Each one shows a result of the story
// in the room before its dossier opens; every number comes from the site's data (web/data).
//   window     the sky and the city follow the story clock (dusk at 16:00, night, dawn at 09:30)
//   wall clock the story time
//   case file  06:59, the interrogations folder closes and gets stamped
//   phone      06:30, the confused-ticker experiment (a call for one ticker reaching another)
//   line-up    07:00, each suspect is as tall as its share of the gap divided by its share of the nights
//   calendar   07:30, the night − day gap before and after 2008, when the anomaly was made public
//   witness    08:00, the chair under the lamp, and the two cards of the (optional) game
//   safe       08:30, the night's dollar vanishes as the cost per round trip rises
//   board      exhibit cards pinned as they are found, and stamps on the suspects
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const DESK_Y = 0.966;
const BACK_Z = -3.045;      // in front of the back wall
const RIGHT_X = 3.325;      // in front of the right wall
const TINT = "#b9ae9c";     // light level of objects near the desk lamp
const DIM = "#8f8a80";      // further from the lamp
const NIGHT = "#2b4c9a", DAY = "#8a4f00", STAMP = "#a8281e";
const SERIF = "'DM Serif Display', Georgia, serif";
const MONO = "'IBM Plex Mono', Menlo, monospace";
const SANS = "Inter, system-ui, sans-serif";

const ease = t => t * t * (3 - 2 * t);
const sound = name => document.dispatchEvent(new CustomEvent("story:sound", { detail: name }));
const lerp = (a, b, t) => a + (b - a) * t;

function canvasTexture(width, height, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.repaint = (...args) => { paint(canvas.getContext("2d"), width, height, ...args); texture.needsUpdate = true; };
  texture.repaint();
  return texture;
}
const basic = (options) => new THREE.MeshBasicMaterial(options);
const plane = (w, h, material) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
function box(w, h, d, color, tint = TINT) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), basic({ color: new THREE.Color(color).multiply(new THREE.Color(tint)) }));
}
function grain(ctx, w, h, alpha = .05, n = 1400) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = `rgba(60, 40, 20, ${Math.random() * alpha})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
  }
}
function stampText(ctx, text, x, y, size, angle = -.1, color = STAMP) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.font = `600 ${size}px ${MONO}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const w = ctx.measureText(text).width + size * 1.1;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = size * .12;
  ctx.globalAlpha = .9;
  ctx.strokeRect(-w / 2, -size * .85, w, size * 1.7);
  ctx.fillText(text, 0, size * .06);
  ctx.restore();
}
// Story clock "HH:MM" → minutes after 16:00 (the night goes on past midnight).
export function storyMinutes(clock) {
  const [h, m] = clock.split(":").map(Number);
  return (h < 16 ? h + 24 : h) * 60 + m - 960;
}
function seeded(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}

// ---------------------------------------------------------------- the window
// Sky colours at story times (minutes after 16:00): top of the sky, horizon, buildings, share of lit windows.
const SKY = [
  [0, "#34558c", "#f0a46a", "#2c3048", .2],       // 16:00, sunset over the city
  [120, "#15224a", "#6c4c7a", "#171c30", .55],    // 18:00, blue hour
  [300, "#060b1a", "#1d2748", "#0c1020", .75],    // 21:00
  [600, "#03060e", "#111a33", "#0a0d19", .45],    // 02:00
  [840, "#0d1330", "#4b3b63", "#10142a", .5],     // 06:00, first light
  [930, "#2b3d6e", "#d0805e", "#1d2238", .3],     // 07:30
  [1050, "#79a9de", "#f7d6a2", "#4b5269", .04],   // 09:30, the market opens
];
function skyAt(minutes) {
  let i = 0;
  while (i < SKY.length - 2 && SKY[i + 1][0] <= minutes) i++;
  const [m0, ...a] = SKY[i];
  const [m1, ...b] = SKY[i + 1];
  const t = Math.min(1, Math.max(0, (minutes - m0) / (m1 - m0)));
  const mix = (x, y) => "#" + new THREE.Color(x).lerp(new THREE.Color(y), t).getHexString();
  return { top: mix(a[0], b[0]), horizon: mix(a[1], b[1]), buildings: mix(a[2], b[2]), lit: lerp(a[3], b[3], t), minutes };
}

function makeSky() {
  // One plane in front of the old backdrop, seen through the window (left wall, x = -3.3).
  const W = 30, H = 18, Y0 = -6;
  const random = seeded(7);
  const towers = [];
  for (let z = -15; z < 15;) {
    const width = .6 + random() * 1.6;
    const top = .2 + random() ** 1.8 * 4.2;
    towers.push({ z, width, top, shade: random() * .12, windows: [] });
    z += width + random() * .25;
  }
  for (const t of towers) {
    for (let y = t.top - .35; y > -1; y -= .32) {
      for (let z = t.z + .12; z < t.z + t.width - .15; z += .24) t.windows.push({ z, y, r: random() });
    }
  }
  const stars = Array.from({ length: 160 }, () => [random(), random() * .55, random()]);
  const toX = (z, w) => ((z + W / 2) / W) * w;
  const toY = (y, h) => h - ((y - Y0) / H) * h;
  const texture = canvasTexture(2048, 1228, (ctx, w, h, sky = skyAt(0)) => {
    const g = ctx.createLinearGradient(0, toY(4.5, h), 0, toY(0, h));   // the part seen through the window
    g.addColorStop(0, sky.top);
    g.addColorStop(1, sky.horizon);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const night = Math.max(0, 1 - Math.abs(sky.minutes - 480) / 420);
    ctx.fillStyle = "#fff";
    for (const [x, y, r] of stars) { ctx.globalAlpha = night * (.3 + r * .6); ctx.fillRect(x * w, y * h, 2, 2); }
    ctx.globalAlpha = 1;
    // The sun sets at 16:00 and rises after 07:00; the moon in between.
    const sun = sky.minutes < 100 ? 1 - sky.minutes / 100 : sky.minutes > 900 ? Math.min(1, (sky.minutes - 900) / 150) : 0;
    if (sun > 0) {
      const sy = toY(sky.minutes < 100 ? 2.2 - sky.minutes / 60 : 1 + (sky.minutes - 900) / 40, h);
      const halo = ctx.createRadialGradient(w * .38, sy, 10, w * .38, sy, 300);
      halo.addColorStop(0, `rgba(255, 226, 170, ${.9 * sun})`);
      halo.addColorStop(1, "rgba(255, 200, 140, 0)");
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);
    }
    if (night > .2) {
      ctx.fillStyle = `rgba(243, 231, 196, ${night})`;
      ctx.beginPath();
      ctx.arc(w * .43, toY(6.6, h), 26, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const t of towers) {
      const c = new THREE.Color(sky.buildings).offsetHSL(0, 0, t.shade - .05);
      ctx.fillStyle = "#" + c.getHexString();
      ctx.fillRect(toX(t.z, w), toY(t.top, h), toX(t.width, w) - toX(0, w), h);
      for (const win of t.windows) {
        const lit = win.r < sky.lit;
        ctx.fillStyle = lit ? `rgba(255, 212, 140, ${.55 + win.r * .4})` : `rgba(255, 255, 255, ${.03 + .1 * (1 - night)})`;
        ctx.fillRect(toX(win.z, w), toY(win.y, h), 9, 12);
      }
    }
  });
  const mesh = plane(W, H, basic({ map: texture, fog: false }));
  mesh.position.set(-11.75, Y0 + H / 2, 0);
  mesh.rotation.y = Math.PI / 2;
  return { mesh, texture };
}

// ---------------------------------------------------------------- the wall clock
function makeClock() {
  const group = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(.19, .19, .045, 48), basic({ color: "#2a2622" }));
  rim.rotation.x = Math.PI / 2;
  const face = plane(.34, .34, basic({
    color: TINT, transparent: true, map: canvasTexture(512, 512, (ctx, w) => {
      ctx.fillStyle = "#efe7d6";
      ctx.beginPath(); ctx.arc(w / 2, w / 2, w / 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#2b2620";
      for (let i = 0; i < 60; i++) {
        ctx.save(); ctx.translate(w / 2, w / 2); ctx.rotate(i * Math.PI / 30);
        ctx.fillRect(-(i % 5 ? 2 : 5), -w * .46, i % 5 ? 4 : 10, i % 5 ? 14 : 34);
        ctx.restore();
      }
      ctx.font = `400 64px ${SERIF}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      [[12, 0, -.33], [3, .33, 0], [6, 0, .33], [9, -.33, 0]].forEach(([n, x, y]) => ctx.fillText(n, w * (.5 + x), w * (.5 + y)));
      ctx.font = `500 20px ${MONO}`; ctx.fillText("NEW YORK", w / 2, w * .66);
    }),
  }));
  face.position.z = .024;
  const hand = (length, width, color) => {
    const pivot = new THREE.Group();
    const mesh = box(width, length, .004, color, "#ffffff");
    mesh.position.y = length / 2 - .02;
    pivot.add(mesh);
    pivot.position.z = .03;
    return pivot;
  };
  const hour = hand(.095, .012, "#1d1a17");
  const minute = hand(.14, .008, "#1d1a17");
  minute.position.z = .034;
  group.add(rim, face, hour, minute);
  group.position.set(-2.35, 2.32, BACK_Z + .02);
  const set = minutes => {
    const clock = 16 * 60 + minutes;
    minute.rotation.z = -(clock % 60) / 60 * Math.PI * 2;
    hour.rotation.z = -((clock / 60) % 12) / 12 * Math.PI * 2;
  };
  return { group, set };
}

// ---------------------------------------------------------------- before and after 2008
// Exhibit L on the wall: the night − day gap of each book, 1998–2008 against 2009–2020.
const BOOKS = { "SPY": "SPY", "Stocks, weighted by traded value": "Most traded stocks", "ETFs, weighted by traded value": "Most traded ETFs", "Stocks, equal-weighted": "Average stock" };
function makeCalendar() {
  const group = new THREE.Group();
  const W = .64, H = .6;
  const back = box(W + .03, H + .03, .012, "#3d3a36", DIM);
  let rows = [];
  // step: { stamp: 0–1, after: one 0–1 per row, marks: shown or not }
  const sheet = canvasTexture(1092, 1024, (ctx, w, h, step = { stamp: 0, after: [], marks: false }) => {
    ctx.fillStyle = "#f2ede2"; ctx.fillRect(0, 0, w, h);
    grain(ctx, w, h, .04, 900);
    ctx.fillStyle = "#7d241c"; ctx.fillRect(0, 0, w, 120);
    ctx.fillStyle = "#f3ead8"; ctx.font = `500 46px ${MONO}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("HAS THE CRIME STOPPED?", w / 2, 62);
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#5a544a"; ctx.font = `400 32px ${SANS}`;
    ctx.fillText("Night − day gap, % a year", w / 2, 178);
    // Two columns of bars, before and after, around the year the anomaly was made public.
    const mid = w * .6, colW = 190, zero = { before: mid - 40 - colW, after: mid + 40 };
    ctx.font = `600 38px ${SANS}`; ctx.fillStyle = "#26221d";
    ctx.fillText("1998–2008", zero.before + colW / 2, 250);
    ctx.fillText("2009–2020", zero.after + colW / 2, 250);
    ctx.strokeStyle = "rgba(28, 26, 23, .35)"; ctx.setLineDash([10, 10]); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(mid, 215); ctx.lineTo(mid, h - 70); ctx.stroke(); ctx.setLineDash([]);
    const scale = colW / 45;   // 45 % a year fills a column, with room for the value
    rows.forEach((row, i) => {
      const y = 330 + i * 160;
      ctx.textAlign = "left"; ctx.fillStyle = "#26221d"; ctx.font = `500 32px ${SANS}`;
      ctx.fillText(BOOKS[row.book] || row.book, 30, y + 10);
      const bar = (x, value, color, t) => {
        const len = Math.max(value, 0) * scale * t;
        ctx.fillStyle = color; ctx.fillRect(x, y - 22, len, 40);
        if (value < 0 && t > 0) { ctx.fillStyle = color; ctx.fillRect(x, y - 22, 4, 40); }
        if (t > .98) { ctx.fillStyle = "#26221d"; ctx.font = `600 32px ${MONO}`; ctx.fillText(`${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toFixed(1)}%`, x + Math.max(len, 4) + 12, y + 10); }
      };
      bar(zero.before, row.before, "#8a8478", 1);
      bar(zero.after, row.after, NIGHT, step.after[i] || 0);
      if (step.marks) {
        // Faded when the whole 95 % interval of the change is below zero; otherwise within the noise.
        const faded = row.high < 0;
        ctx.font = `600 26px ${MONO}`; ctx.fillStyle = faded ? STAMP : "#5a544a";
        ctx.fillText(faded ? "FADED" : "WITHIN THE NOISE", zero.after, y + 60);
      }
    });
    if (step.stamp > 0) {
      ctx.globalAlpha = step.stamp;
      stampText(ctx, "MADE PUBLIC · 2008", mid, h - 52, 30, -.04);
      ctx.globalAlpha = 1;
    }
  });
  const face = plane(W, H, basic({ color: TINT, map: sheet }));
  face.position.z = .008;
  group.add(back, face);
  group.position.set(-1.78, 2.17, BACK_Z + .006);   // above the shelf, next to the clock
  const all = () => rows.map(() => 1);
  return {
    group,
    setData(stopped) { rows = stopped; sheet.repaint(); },
    show(done) { sheet.repaint(done ? { stamp: 1, after: all(), marks: true } : undefined); },
    // Before 2008 is on the wall; the stamp falls on 2008, then each book's after bar grows.
    async flip(tween, wait) {
      sheet.repaint();
      await wait(1200);
      sound("stamp");
      await tween(500, t => sheet.repaint({ stamp: t, after: [], marks: false }));
      await wait(1000);
      const after = rows.map(() => 0);
      for (let i = 0; i < rows.length; i++) {
        await tween(1100, t => { after[i] = ease(t); sheet.repaint({ stamp: 1, after, marks: false }); });
        await wait(500);
      }
      sound("paper");
      sheet.repaint({ stamp: 1, after, marks: true });
    },
  };
}

// ---------------------------------------------------------------- the phone and its note
function makePhone() {
  const group = new THREE.Group();
  const black = "#1c1b1d";
  const base = box(.17, .06, .2, black);
  base.position.y = .03;
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .008, 40), basic({ color: TINT, map: canvasTexture(256, 256, (ctx, w) => {
    ctx.fillStyle = "#26252a"; ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = "#efe7d6"; ctx.beginPath(); ctx.arc(w / 2, w / 2, w * .18, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI * .35 + i * Math.PI * .14;
      ctx.beginPath(); ctx.arc(w / 2 + Math.cos(a) * w * .34, w / 2 + Math.sin(a) * w * .34, w * .07, 0, Math.PI * 2); ctx.fillStyle = "#0c0c0e"; ctx.fill();
    }
  }) }));
  dial.position.set(0, .064, .045);
  const handset = new THREE.Group();
  const grip = box(.2, .026, .034, black);
  const ear = new THREE.Mesh(new THREE.CylinderGeometry(.03, .026, .035, 20), basic({ color: new THREE.Color(black).multiply(new THREE.Color(TINT)) }));
  ear.position.set(-.09, -.015, 0);
  const mouth = ear.clone();
  mouth.position.x = .09;
  handset.add(grip, ear, mouth);
  handset.position.set(0, .095, -.045);
  const cradle = box(.12, .02, .04, black);
  cradle.position.set(0, .075, -.045);
  const cord = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(.085, .02, .02), new THREE.Vector3(.14, .005, .06), new THREE.Vector3(.16, .005, -.04), new THREE.Vector3(.12, .03, -.08), new THREE.Vector3(.1, .08, -.05),
  ]), 40, .004, 6), basic({ color: "#151416" }));
  group.add(base, dial, cradle, handset, cord);
  // Off the hook: the handset is lifted and laid on the desk beside the phone.
  const offHook = t => {
    handset.position.set(.19 * t, lerp(.095, .017, t) + Math.sin(t * Math.PI) * .08, -.045 + .08 * t);
    handset.rotation.set(0, .5 * t, 0);
  };
  return { group, handset, offHook };
}
function makeNote(pairs) {
  const texture = canvasTexture(420, 300, (ctx, w, h) => {
    ctx.fillStyle = "#f4eed8"; ctx.fillRect(0, 0, w, h);
    grain(ctx, w, h, .05, 500);
    ctx.fillStyle = "#26221d"; ctx.font = `500 26px ${MONO}`;
    ctx.fillText("WRONG NUMBER?", 28, 50);
    ctx.font = `400 30px ${SERIF}`;
    pairs.slice(0, 4).forEach((p, i) => {
      const [a, b] = p.label.split(" / ");
      ctx.fillStyle = NIGHT; ctx.fillText(a, 28, 104 + i * 48);
      ctx.fillStyle = "#26221d"; ctx.fillText("→", 150, 104 + i * 48);
      ctx.fillStyle = DAY; ctx.fillText(b, 200, 104 + i * 48);
    });
  });
  const note = plane(.13, .093, basic({ color: TINT, map: texture }));
  note.rotation.x = -Math.PI / 2;
  return note;
}

// ---------------------------------------------------------------- the case file of the interrogations
function makeCaseFile() {
  const W = .3, D = .22;
  const group = new THREE.Group();
  const edge = basic({ color: "#7d5d39" });
  const inside = canvasTexture(320, 235, (ctx, w, h) => {
    ctx.fillStyle = "#d9b986"; ctx.fillRect(0, 0, w, h);
    ["RISK", "NEWS", "CROWD"].forEach((name, i) => {
      ctx.save(); ctx.translate(w * (.22 + i * .28), h * .52); ctx.rotate((i - 1) * .06);
      ctx.fillStyle = "#f4efe3"; ctx.fillRect(-42, -80, 84, 160);
      ctx.fillStyle = "#26221d"; ctx.font = `600 15px ${MONO}`; ctx.textAlign = "center"; ctx.fillText(name, 0, -56);
      ctx.fillStyle = "rgba(40,36,30,.5)"; for (let k = 0; k < 7; k++) ctx.fillRect(-30, -36 + k * 15, k % 3 ? 60 : 44, 3);
      ctx.restore();
    });
  });
  const back = new THREE.Mesh(new THREE.BoxGeometry(W, .006, D), [edge, edge, basic({ map: inside, color: TINT }), edge, edge, edge]);
  back.position.y = .003;
  const cover = canvasTexture(640, 470, (ctx, w, h, stamped = false) => {
    ctx.fillStyle = "#c29a66"; ctx.fillRect(0, 0, w, h);
    grain(ctx, w, h, .08);
    ctx.fillStyle = "#efe6d2"; ctx.fillRect(w * .08, h * .12, w * .62, h * .24);
    ctx.fillStyle = "#3a3026"; ctx.font = `500 28px ${MONO}`;
    ctx.fillText("INTERROGATIONS 1–3", w * .11, h * .22);
    ctx.font = `400 22px ${MONO}`; ctx.fillText("RISK · NEWS · THE CROWD", w * .11, h * .3);
    if (stamped) stampText(ctx, "INTERROGATIONS CLOSED", w * .5, h * .66, 40, -.12);
  });
  const lid = new THREE.Mesh(new THREE.BoxGeometry(W, .003, D), [edge, edge, basic({ map: cover, color: TINT }), edge, edge, edge]);
  lid.position.set(-W / 2, .0015, 0);
  const hinge = new THREE.Group();
  hinge.position.set(W / 2, .0062, 0);
  hinge.add(lid);
  hinge.rotation.z = -Math.PI * .92;
  // The rubber stamp that comes down on the closed folder.
  const rubber = new THREE.Group();
  const block = box(.12, .03, .05, "#3b2a20");
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(.018, .022, .07, 16), basic({ color: new THREE.Color("#5a3d29").multiply(new THREE.Color(TINT)) }));
  handle.position.y = .05;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(.026, 16, 12), handle.material);
  knob.position.y = .095;
  rubber.add(block, handle, knob);
  rubber.position.set(0, .45, 0);
  rubber.visible = false;
  group.add(back, hinge, rubber);
  return { group, hinge, cover, rubber };
}

// ---------------------------------------------------------------- the line-up
// A suspect in 3D: a body 1 m tall (legs, coat, arms) and a head with a hat, 1 m wide units.
// The room has no lights, so each part is shaded once by the angle of its faces to a fixed light.
const LIGHT = new THREE.Vector3(.45, .7, .6).normalize();
function shaded(geometry, color, dark = 1) {
  const base = new THREE.Color(color).multiplyScalar(dark);
  const g = geometry.toNonIndexed();
  const n = g.attributes.normal, colors = [];
  for (let i = 0; i < n.count; i++) {
    const k = .5 + .55 * Math.max(0, n.getX(i) * LIGHT.x + n.getY(i) * LIGHT.y + n.getZ(i) * LIGHT.z);
    colors.push(base.r * k, base.g * k, base.b * k);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.deleteAttribute("uv");
  return g;
}
const part = (geometry, x, y, z = 0, rz = 0) => { geometry.rotateZ(rz); geometry.translate(x, y, z); return geometry; };
function suspectBody(color) {
  const coat = part(new THREE.CylinderGeometry(.17, .14, .6, 20), 0, .7);
  coat.scale(1, 1, .6);
  return mergeGeometries([
    shaded(part(new THREE.CylinderGeometry(.045, .04, .45, 10), -.065, .225), color, .55),
    shaded(part(new THREE.CylinderGeometry(.045, .04, .45, 10), .065, .225), color, .55),
    shaded(coat, color),
    shaded(part(new THREE.CylinderGeometry(.04, .035, .52, 10), -.21, .72, 0, -.12), color, .85),
    shaded(part(new THREE.CylinderGeometry(.04, .035, .52, 10), .21, .72, 0, .12), color, .85),
  ]);
}
function suspectHead(color) {
  return mergeGeometries([
    shaded(part(new THREE.CylinderGeometry(.04, .04, .04, 10), 0, .02), "#d8c8b0", .8),
    shaded(part(new THREE.SphereGeometry(.085, 20, 14), 0, .1), "#d8c8b0"),
    shaded(part(new THREE.CylinderGeometry(.13, .13, .012, 24), 0, .17), color, .45),
    shaded(part(new THREE.CylinderGeometry(.07, .08, .08, 20), 0, .215), color, .45),
  ]);
}
const HEAD = .24;   // height of head and hat, for a figure 1 m wide
const PARADE = [["Crowd", "Crowd", "#c9524a"], ["Crowd, no 8-K", "Crowd, no 8-K", "#c9524a"], ["News", "News", "#c98a2c"],
  ["Risk", "Risk", "#a9a49a"], ["Macro", "Macro (news)", "#c98a2c"], ["No suspect", "No suspect", "#a9a49a"]];
function makeLineup() {
  const group = new THREE.Group();
  const Z0 = -2.2, Z1 = 1, TOP = 2.2, UNIT = TOP / 8;   // ×8 at 2.2 m, as the site's height chart
  const columns = PARADE.map((_, i) => Z0 + (i + .5) * (Z1 - Z0) / PARADE.length);
  const wall = canvasTexture(2048, 1560, (ctx, w, h, rows = []) => {
    const yPx = y => h - (y / 2.45) * h;
    const zPx = z => ((z - Z0) / (Z1 - Z0)) * w;
    const g = ctx.createRadialGradient(w / 2, h * .55, 80, w / 2, h * .5, w * .75);
    g.addColorStop(0, "#5d6470");
    g.addColorStop(1, "#22262f");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    for (let k = 1; k <= 8; k++) {
      const y = yPx(k * UNIT);
      ctx.fillStyle = k === 1 ? "#F2A93B" : "rgba(235, 232, 225, .55)";
      if (k === 1) { for (let x = 0; x < w; x += 36) ctx.fillRect(x, y - 3, 22, 6); } else ctx.fillRect(0, y - 1.5, w, 3);
      ctx.font = `500 40px ${MONO}`;
      ctx.fillText(`×${k}`, 14, y - 12);
    }
    ctx.fillStyle = "rgba(235, 232, 225, .8)";
    ctx.font = `500 40px ${MONO}`;
    ctx.textAlign = "center";
    ctx.fillText("HEIGHT = SHARE OF THE GAP ÷ SHARE OF THE NIGHTS", w / 2, 52);
    rows.forEach(({ label, ratio }, i) => {
      const x = zPx(columns[i]);
      // Above each suspect: its name and its height.
      const top = yPx(Math.max(Math.min(ratio, 8), .56) * UNIT);
      ctx.fillStyle = "#f1ece2";
      ctx.font = `600 54px ${SANS}`;
      ctx.fillText(`×${ratio.toFixed(1)}`, x, top - 28);
      ctx.font = `500 36px ${MONO}`;
      ctx.fillText(label.toUpperCase(), x, top - 92);
    });
    ctx.textAlign = "left";
  });
  const back = plane(Z1 - Z0, 2.45, basic({ map: wall }));
  back.rotation.y = -Math.PI / 2;
  back.position.set(RIGHT_X - .14, 2.45 / 2, (Z0 + Z1) / 2);   // in front of the wainscot
  group.add(back);
  // One 3D suspect per column, standing 12 cm in front of the wall, facing the room.
  const figures = PARADE.map(([, , color], i) => {
    const material = basic({ vertexColors: true });
    const body = new THREE.Mesh(suspectBody(color), material);
    const head = new THREE.Mesh(suspectHead(color), material);
    const pivot = new THREE.Group();
    pivot.add(body, head);
    pivot.userData = { body, head };
    pivot.rotation.y = -Math.PI / 2;
    pivot.position.set(RIGHT_X - .25, 0, columns[i]);
    pivot.visible = false;
    group.add(pivot);
    return pivot;
  });
  let heights = figures.map(() => 0);
  // Only the height carries the data; the width stops growing so the suspects do not overlap.
  // The head keeps its shape: only the body stretches.
  const size = (f, h) => {
    const s = Math.max(h, .001), w = Math.min(s * .72, .98), { body, head } = f.userData;
    body.scale.set(w, s - HEAD * w, w);
    head.scale.setScalar(w);
    head.position.y = s - HEAD * w;
  };
  return {
    group, wall,
    setData(lineup) {
      const rows = PARADE.map(([key, label]) => ({ label, ratio: lineup.find(s => s.suspect === key)?.ratio ?? 0 }));
      heights = rows.map(r => Math.max(Math.min(r.ratio, 8) / 8, .07) * TOP);
      wall.repaint(rows);
    },
    // Each suspect steps in and grows to its height, one after the other.
    async parade(tween, wait) {
      figures.forEach(f => { f.visible = true; size(f, 0); });
      for (const [i, f] of figures.entries()) {
        tween(1400, t => size(f, heights[i] * ease(t)));
        await wait(850);
      }
      await wait(1200);
    },
    show(on) {
      figures.forEach((f, i) => { f.visible = on; size(f, on ? heights[i] : 0); });
    },
  };
}

// ---------------------------------------------------------------- the witness
function makeWitness() {
  const group = new THREE.Group();
  const wood = "#5b4130";
  const chair = new THREE.Group();
  const seat = box(.46, .04, .44, wood, DIM);
  seat.position.y = .46;
  chair.add(seat);
  for (const [x, z] of [[-.2, -.19], [.2, -.19], [-.2, .19], [.2, .19]]) {
    const leg = box(.035, .46, .035, wood, DIM);
    leg.position.set(x, .23, z);
    chair.add(leg);
  }
  const backrest = box(.46, .42, .03, wood, DIM);
  backrest.position.set(0, .7, -.205);
  chair.add(backrest);
  const card = plane(.2, .13, basic({ color: DIM, map: canvasTexture(400, 260, (ctx, w, h) => {
    ctx.fillStyle = "#f2ede2"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#26221d"; ctx.font = `400 50px ${SERIF}`; ctx.textAlign = "center"; ctx.fillText("The witness", w / 2, 110);
    ctx.font = `500 22px ${MONO}`; ctx.fillStyle = "#5a544a"; ctx.fillText("SEEN AT THE CLOSE, 16:00", w / 2, 175);
  }) }));
  card.rotation.x = -Math.PI / 2;
  card.position.set(0, .482, .04);
  chair.add(card);
  chair.rotation.y = -Math.PI / 2;   // facing the room
  // The two face-down cards of the game, on a small table: which stock beats the average tonight?
  const table = new THREE.Group();
  const top = box(.5, .03, .4, "#3e2e24", DIM);
  top.position.y = .62;
  table.add(top);
  for (const [x, z] of [[-.22, -.17], [.22, -.17], [-.22, .17], [.22, .17]]) {
    const leg = box(.03, .62, .03, "#3e2e24", DIM);
    leg.position.set(x, .31, z);
    table.add(leg);
  }
  ["A", "B"].forEach((letter, i) => {
    const c = plane(.11, .16, basic({ color: DIM, map: canvasTexture(220, 320, (ctx, w, h) => {
      ctx.fillStyle = "#e9e2d2"; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#7d241c"; ctx.lineWidth = 8; ctx.strokeRect(14, 14, w - 28, h - 28);
      ctx.fillStyle = "#26221d"; ctx.font = `400 120px ${SERIF}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(letter, w / 2, h / 2);
    }) }));
    c.rotation.set(-Math.PI / 2, 0, (i ? -.12 : .1));
    c.position.set(i ? .09 : -.09, .637, 0);
    table.add(c);
  });
  table.position.set(-.05, 0, -.7);
  table.rotation.y = .1;
  // The hanging lamp: cord, shade, bulb, a cone of light and its pool on the floor.
  const lamp = new THREE.Group();
  const cord = box(.008, 1.05, .008, "#111");
  cord.position.y = .52;
  const shade = new THREE.Mesh(new THREE.ConeGeometry(.2, .17, 32, 1, true), basic({ color: "#2d3b2f", side: THREE.DoubleSide }));
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.035, 16, 12), basic({ color: "#5a5446" }));
  bulb.position.y = -.07;
  const beam = new THREE.Mesh(new THREE.ConeGeometry(.75, 2.1, 40, 1, true), basic({ color: "#ffdf9e", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  beam.position.y = -1.13;
  lamp.add(cord, shade, bulb, beam);
  lamp.position.set(0, 2.32, 0);
  const pool = plane(1.7, 1.7, basic({ transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, map: canvasTexture(256, 256, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, "rgba(255, 220, 150, .55)"); g.addColorStop(1, "rgba(255, 220, 150, 0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
  }) }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = .004;
  group.add(chair, table, lamp, pool);
  group.position.set(2.6, 0, 1.75);
  const setLight = on => {
    beam.material.opacity = on * .11;
    pool.material.opacity = on;
    bulb.material.color.set(on > .5 ? "#fff3cf" : "#5a5446");
  };
  setLight(0);
  return { group, lamp, setLight };
}

// ---------------------------------------------------------------- the safe
function makeSafe() {
  const group = new THREE.Group();
  const steel = "#5d656e";
  const W = .62, H = .86, D = .55, TOP = .17;   // along the wall (z), height, depth (x), the strip above the door
  const body = new THREE.Group();
  const walls = [[D, .04, W, 0, .02, 0], [D, .04, W, 0, H - .02, 0], [D, H, .04, 0, H / 2, -W / 2 + .02], [D, H, .04, 0, H / 2, W / 2 - .02], [.04, H, W, -D / 2 + .02, H / 2, 0], [.04, TOP, W, D / 2 - .02, H - TOP / 2, 0]];
  for (const [w, h, d, x, y, z] of walls) { const m = box(w, h, d, steel, TINT); m.position.set(x, y, z); body.add(m); }
  const inside = box(.01, H - .08, W - .08, "#2a2d31", "#fff");
  inside.position.set(-D / 2 + .045, H / 2, 0);
  body.add(inside);
  const shelf = box(D - .08, .015, W - .08, "#3a3e43", TINT);
  shelf.position.set(0, .3, 0);
  body.add(shelf);
  // The loot: bricks of banknotes, one for each dollar the night made.
  const bills = [];
  const note = basic({ color: "#9fb38c", map: canvasTexture(128, 64, (ctx, w, h) => {
    ctx.fillStyle = "#8ea27c"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#c9b98a"; ctx.fillRect(w * .42, 0, w * .16, h);
    ctx.strokeStyle = "rgba(30,50,30,.4)"; ctx.strokeRect(4, 4, w - 8, h - 8);
  }) });
  // The first brick is the dollar put in, marked, and far from the door so it stays in sight.
  const stake = basic({ color: "#9fb38c", map: canvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = "#8ea27c"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#efe6cf"; ctx.fillRect(0, h * .28, w, h * .44);
    ctx.fillStyle = "#2b2110"; ctx.textAlign = "center"; ctx.font = `700 34px ${MONO}`; ctx.fillText("YOUR $1", w / 2, h / 2 + 12);
  }) });
  for (let i = 0; i < 5; i++) {
    const brick = new THREE.Mesh(new THREE.BoxGeometry(.14, .07, .1), i ? note : stake);
    brick.geometry.translate(0, .035, 0);
    brick.position.set(.02, .315, .21 - i * .09);
    bills.push(brick);
    body.add(brick);
  }
  // Above the door: the brass plate with what is left of the dollar, and the dial that sets the cost.
  // What one dollar held only at night in SPY (1998–2020) is worth once each night pays the cost on the dial.
  const plate = canvasTexture(512, 192, (ctx, w, h, cost = 0, value = 0, even = false) => {
    ctx.fillStyle = "#b08d4a"; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#5e4920"; ctx.lineWidth = 8; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = "#2b2110"; ctx.textAlign = "center";
    ctx.font = `600 28px ${MONO}`; ctx.fillText(`COST PER NIGHT: ${cost.toFixed(1)} BP`, w / 2, 56);
    ctx.font = `400 62px ${SERIF}`; ctx.fillText(`$1 → $${value.toFixed(2)}`, w / 2, 124);
    // In words: does the night still pay at this cost?
    if (even) stampText(ctx, "BREAK-EVEN: YOUR $1 BACK", w / 2, 164, 25, -.03);
    else {
      ctx.font = `700 26px ${MONO}`;
      ctx.fillStyle = value > 1 ? "#1f5a2e" : "#8e1f16";
      ctx.fillText(value > 1 ? "THE NIGHT STILL PAYS" : "THE NIGHT LOSES MONEY", w / 2, 168);
    }
  });
  const brass = plane(.36, .135, basic({ map: plate, color: "#e8e1d2" }));
  brass.rotation.y = Math.PI / 2;
  brass.position.set(D / 2 + .002, H - TOP / 2, -.08);
  const dial = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(.058, .058, .025, 40), basic({ color: "#e0dbce", map: canvasTexture(256, 256, (ctx, w) => {
    ctx.fillStyle = "#d4cfc2"; ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = "#222"; ctx.textAlign = "center"; ctx.font = `600 22px ${MONO}`;
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; ctx.fillText(String(k), w / 2 + Math.sin(a) * w * .36, w / 2 - Math.cos(a) * w * .36 + 8); }
    for (let k = 0; k < 40; k++) { ctx.save(); ctx.translate(w / 2, w / 2); ctx.rotate(k / 40 * Math.PI * 2); ctx.fillRect(-1.5, -w * .48, 3, k % 2 ? 10 : 18); ctx.restore(); }
  }) }));
  disc.rotation.z = Math.PI / 2;
  dial.add(disc);
  dial.position.set(D / 2 + .012, H - TOP / 2, .21);
  body.add(brass, dial);
  // The door below the strip, hinged on the far edge: it opens away from the visitor.
  const door = new THREE.Group();
  const panel = box(.04, H - TOP - .03, W - .02, "#6a737c", TINT);
  panel.position.set(0, 0, -(W - .02) / 2);
  const handle = box(.03, .03, .16, "#b0b0b0", TINT);
  handle.position.set(.04, 0, -(W - .12));
  door.add(panel, handle);
  door.position.set(D / 2, (H - TOP) / 2 + .01, W / 2 - .01);
  group.add(body, door);
  group.position.set(-2.95, 0, 2.3);
  group.rotation.y = 0;   // the door faces the room (+x)
  return { group, door, dial, bills, plate };
}

// ---------------------------------------------------------------- the board
const CARD_SPOTS = { "exhibit-l": [.22, 1.84, -.05], "exhibit-m": [.67, 1.86, .04], "exhibit-o": [.24, 1.36, .03], "exhibit-k": [.68, 1.38, -.04] };
function makeCard(label, text) {
  const texture = canvasTexture(600, 400, (ctx, w, h) => {
    ctx.fillStyle = "#efe9dc"; ctx.fillRect(0, 0, w, h);
    grain(ctx, w, h, .05, 700);
    ctx.fillStyle = "rgba(160, 40, 30, .35)"; ctx.fillRect(0, 84, w, 3);
    ctx.fillStyle = "#5a544a"; ctx.font = `500 30px ${MONO}`; ctx.fillText(label.toUpperCase(), 30, 60);
    ctx.fillStyle = "#1f1c18"; ctx.font = `400 44px ${SERIF}`;
    const words = text.split(" ");
    let line = "", y = 150;
    for (const word of words) {
      if (ctx.measureText(`${line} ${word}`).width > w - 60 && line) { ctx.fillText(line, 30, y); line = word; y += 54; } else line = line ? `${line} ${word}` : word;
    }
    ctx.fillText(line, 30, y);
  });
  const card = plane(.28, .187, basic({ map: texture, color: "#d4cbbd" }));
  const pin = new THREE.Mesh(new THREE.SphereGeometry(.0085, 12, 8), basic({ color: "#c0392b" }));
  pin.position.set(0, .075, .006);
  const group = new THREE.Group();
  group.add(card, pin);
  return group;
}
function makeStamp(text) {
  const texture = canvasTexture(640, 200, (ctx, w, h, words = text) => {
    ctx.clearRect(0, 0, w, h);
    // A strip of paper under the ink, so the verdict reads over the dark photo.
    ctx.fillStyle = "rgba(242, 234, 220, .92)";
    ctx.fillRect(14, 22, w - 28, h - 44);
    // The largest ink that fits on the strip.
    let size = 54;
    do { size -= 2; ctx.font = `600 ${size}px ${MONO}`; } while (ctx.measureText(words.toUpperCase()).width + size * 1.1 > w - 60);
    stampText(ctx, words.toUpperCase(), w / 2, h / 2, size, 0);
  });
  const mesh = plane(.4, .125, basic({ map: texture, transparent: true, depthWrite: false, color: "#e0d6cc" }));
  mesh.userData.texture = texture;
  return mesh;
}

// ---------------------------------------------------------------- everything together
export function createStoryObjects(scene, { reduceMotion, polaroids, board }) {
  const tweens = [];
  const tween = (ms, apply) => {
    if (reduceMotion.matches || !ms) { apply(1); return Promise.resolve(); }
    return new Promise(resolve => tweens.push({ start: performance.now(), ms, apply, resolve }));
  };
  const wait = ms => (reduceMotion.matches ? Promise.resolve() : new Promise(resolve => setTimeout(resolve, ms)));

  const sky = makeSky();
  const clock = makeClock();
  const calendar = makeCalendar();
  const phone = makePhone();
  phone.group.position.set(.4, DESK_Y, .74);
  phone.group.rotation.y = -.2;
  const caseFile = makeCaseFile();
  caseFile.group.position.set(-.76, DESK_Y + .001, 1.42);   // in front of the risk folder, not on it
  caseFile.group.rotation.y = .08;
  const lineup = makeLineup();
  const witness = makeWitness();
  const safe = makeSafe();
  scene.add(sky.mesh, clock.group, calendar.group, phone.group, caseFile.group, lineup.group, witness.group, safe.group);

  const cards = {};
  const stamps = {};
  let minutes = 0;
  let wealth = null;

  // One brick of banknotes per dollar left; the plate says how much.
  const setLoot = (cost, even = false) => {
    const value = wealth ? wealth.night * (1 - cost / 1e4) ** wealth.nights : 0;
    safe.plate.repaint(cost, value, even);
    safe.bills.forEach((brick, i) => { const left = Math.min(1, Math.max(0, value - i)); brick.visible = left > .02; brick.scale.y = Math.max(left, .02); });
  };

  // Data from the site (scripts/sync-site.mjs copies it into web/data).
  const json = path => fetch(`data/${path}`, { cache: "no-cache" }).then(r => r.json());
  const loaded = Promise.all([json("verdict/verdict.json"), json("experiment/exhibits.json")]).then(([verdict, experiment]) => {
    lineup.setData(verdict.lineup);
    calendar.setData(verdict.stopped);
    wealth = verdict.wealth.SPY;
    setLoot(0);
    const note = makeNote(experiment.pairs);
    note.position.set(.08, DESK_Y + .002, .74);
    note.rotation.z = .12;
    scene.add(note);
  }).catch(error => console.error(error));

  const objects = {
    // Story time: the sky, the wall clock and the light in the room.
    setClock(clock, animate = true) {
      const target = storyMinutes(clock);
      const from = minutes;
      minutes = target;
      return tween(animate ? 1600 : 0, t => {
        const m = lerp(from, target, ease(t));
        sky.texture.repaint(skyAt(m));
        objects.clockMinutes(m);
      });
    },
    clockMinutes: m => clock.set(m),
    // Daylight in the room, 0 (night) to 1 (morning): used for the warm overlay.
    daylight: m => (m < 120 ? .35 * (1 - m / 120) : m < 840 ? 0 : Math.min(1, (m - 840) / 210)),
    minutes: () => minutes,

    // Where each object stands, for the camera and the hotspots.
    targets: {
      phone: { view: "desk", center: [.24, DESK_Y + .06, .74], size: [.56, .14, .26] },
      caseFile: { view: "desk", center: [-.62, DESK_Y + .01, 1.42], size: [.62, .03, .26] },
      calendar: { view: "seat", center: [-1.78, 2.17, BACK_Z], size: [.67, .63, .02] },
      clock: { view: "seat", center: [-2.35, 2.32, BACK_Z], size: [.4, .4, .05] },
    },
    poses: {
      lineup: { position: [-1.1, 1.3, -.6], focus: [3.3, .82, -.6], vfov: 52 },
      witness: { position: [.35, 1.62, 1.15], focus: [2.6, .8, 1.75], vfov: 50 },
      safe: { position: [-1.55, 1.12, 1.75], focus: [-2.8, .5, 2.3], vfov: 46 },
    },

    // What happens in the room when a stop is reached (before its dossier opens).
    async arrive(stop, forward) {
      await loaded;
      const play = forward && !reduceMotion.matches;
      if (stop.ring && play) {
        sound("ring");
        await tween(2600, t => { phone.handset.rotation.z = Math.sin(t * 60) * .05 * (1 - t); phone.handset.position.y = .095 + Math.abs(Math.sin(t * 60)) * .006; });
        await tween(700, t => phone.offHook(ease(t)));
      }
      if (stop.closeFile) await objects.closeFile(play);
      if (stop.id === "lineup") play ? await lineup.parade(tween, wait) : lineup.show(true);
      if (stop.calendar) play ? await calendar.flip(tween, wait) : calendar.show(true);
      if (stop.id === "witness") {
        if (play) {
          for (const on of [1, 0, 1, .4, 1]) { witness.setLight(on); await wait(90); }
          await tween(1600, t => { witness.lamp.rotation.z = Math.sin(t * 9) * .1 * (1 - t); });
        } else witness.setLight(1);
      }
      if (stop.safe) await objects.openSafe(play);
      if (stop.card) objects.pinCard(stop.card, play);
    },
    // The state of the room at any stop, also when jumping backwards or from a link.
    settle(index, stops) {
      const at = id => stops.findIndex(s => s.id === id);
      const past = id => at(id) >= 0 && index >= at(id);
      phone.offHook(past("experiment") ? 1 : 0);
      // The case file lies open on the desk all night and is closed at 06:59.
      caseFile.hinge.rotation.z = past("act") ? 0 : -Math.PI * .92;
      caseFile.cover.repaint(past("act"));
      lineup.show(past("lineup"));
      calendar.show(past("stopped"));
      witness.setLight(past("witness") ? 1 : 0);
      safe.door.rotation.y = past("costs") ? -Math.PI * .6 : 0;
      setLoot(past("costs") ? 5 : 0);
      for (const id of Object.keys(CARD_SPOTS)) {
        const stop = stops.find(s => s.card === id);
        if (stop && index >= stops.indexOf(stop)) objects.pinCard(id, false); else if (cards[id]) cards[id].visible = false;
      }
    },
    async closeFile(play) {
      if (play) await wait(700);
      await tween(play ? 700 : 0, t => { caseFile.hinge.rotation.z = -Math.PI * .92 * (1 - ease(t)); });
      if (!play) { caseFile.cover.repaint(true); return; }
      caseFile.rubber.visible = true;
      await tween(380, t => { caseFile.rubber.position.y = lerp(.45, .03, t * t); });
      caseFile.cover.repaint(true);
      sound("stamp");
      await wait(160);
      await tween(420, t => { caseFile.rubber.position.y = lerp(.03, .5, ease(t)); });
      caseFile.rubber.visible = false;
    },
    async openSafe(play) {
      // The door swings out: $4.74 of loot when trading is free.
      await loaded;
      setLoot(0);
      await tween(play ? 1300 : 0, t => { safe.door.rotation.y = -Math.PI * .6 * ease(t); });
      await wait(play ? 1200 : 0);
      // The dial raises the cost of each night. At the break-even cost the loot is back to $1.
      const even = (1 - wealth.night ** (-1 / wealth.nights)) * 1e4;
      const turn = (from, to, ms) => tween(play ? ms : 0, t => {
        const cost = from + (to - from) * t;
        safe.dial.rotation.x = -cost / 5 * Math.PI * 2;
        setLoot(cost);
      });
      sound("click");
      await turn(0, even, 4000);
      setLoot(even, true);
      sound("stamp");
      await wait(play ? 3000 : 0);
      sound("click");
      await turn(even, 5, 3000);
    },
    pinCard(id, play) {
      if (!cards[id]) {
        const pinned = board?.querySelector(`[data-card="${id}"]`);
        const label = pinned?.querySelector(".paper-label")?.textContent || id;
        const text = pinned ? pinned.textContent.replace(label, "").trim() : "";
        const card = makeCard(label, text);
        const [x, y, angle] = CARD_SPOTS[id];
        card.position.set(x, y, -3.031);
        card.rotation.z = angle;
        scene.add(card);
        cards[id] = card;
      }
      const card = cards[id];
      if (card.visible && card.userData.pinned) return;
      card.visible = true;
      card.userData.pinned = true;
      if (play) sound("paper");
      tween(play ? 600 : 0, t => { card.position.z = -3.031 + .25 * (1 - ease(t)); card.scale.setScalar(1 + .15 * (1 - ease(t))); });
    },
    // A stamp on a suspect polaroid: the end of its interrogation, then the final verdict.
    stamp(key, text, play) {
      const spot = polaroids[key];
      if (!spot) return;
      if (!stamps[key]) {
        stamps[key] = makeStamp(text);
        stamps[key].position.set(spot.min[0] + .26, spot.min[1] + .3, -3.029);
        stamps[key].rotation.z = .12;
        scene.add(stamps[key]);
      }
      const mesh = stamps[key];
      if (mesh.userData.text === text && mesh.visible) return;
      mesh.userData.text = text;
      mesh.userData.texture.repaint(text);
      mesh.visible = true;
      if (play) sound("stamp");
      tween(play ? 260 : 0, t => { mesh.scale.setScalar(1.8 - .8 * t * t); mesh.material.opacity = t; });
    },
    unstamp(key) { if (stamps[key]) stamps[key].visible = false; },
    cardPin: id => { const [x, y] = CARD_SPOTS[id]; return [x, y + .075]; },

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
  sky.texture.repaint(skyAt(0));
  clock.set(0);
  return objects;
}
