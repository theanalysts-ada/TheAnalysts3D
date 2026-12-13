// The four suspect polaroids of the board, repainted in code so each one says who it is.
// A plane covers the photo window and the caption strip of the baked polaroid; the pins and
// the red strings of the model stay in front of it. Measured on room.glb (board atlas):
// photo window x +0.040…+0.443, y +0.137…+0.432 from the polaroid's lower-left corner,
// front face at z = -3.0385.
import * as THREE from "three";

const NIGHT = "#2b4c9a";
const DAY = "#8a4f00";
const STAMP = "#b03a2e";
const PAPER = "#f2efe8";
const W = 800, H = 820, PHOTO = 586;   // canvas; the photo takes the top 586 px
const SERIF = "'DM Serif Display', Georgia, serif";
const MONO = "'IBM Plex Mono', Menlo, monospace";

const SUSPECTS = {
  risk: { name: "RISK", line: "the price of holding overnight", photo: riskPhoto },
  news: { name: "NEWS", line: "filings after the close", photo: newsPhoto },
  crowd: { name: "CROWD", line: "abnormal volume", photo: crowdPhoto },
  illuminatis: { name: "ILLUMINATIS", line: "the conspiracy theory", photo: illuminatiPhoto, dismissed: true },
};

// Flash photograph look: a bright centre and dark corners.
function flash(ctx) {
  const g = ctx.createRadialGradient(W * .45, PHOTO * .4, 40, W / 2, PHOTO / 2, W * .62);
  g.addColorStop(0, "rgba(255, 250, 235, .10)");
  g.addColorStop(1, "rgba(0, 0, 0, .55)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, PHOTO);
}

function grain(ctx, x, y, w, h, alpha) {
  for (let i = 0; i < 2200; i++) {
    ctx.fillStyle = `rgba(${Math.random() < .5 ? "255,255,255" : "0,0,0"}, ${Math.random() * alpha})`;
    ctx.fillRect(x + Math.random() * w, y + Math.random() * h, 2, 2);
  }
}

// A price line that holds during the day and falls in the night bands.
function riskPhoto(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, PHOTO);
  sky.addColorStop(0, "#0e1830");
  sky.addColorStop(1, "#1d2c52");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, PHOTO);
  ctx.fillStyle = "rgba(255, 255, 255, .06)";
  for (const [x0, x1] of [[150, 290], [430, 570]]) ctx.fillRect(x0, 0, x1 - x0, PHOTO);
  ctx.fillStyle = "#f3e7c4";
  ctx.beginPath();
  ctx.arc(650, 120, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#14213f";
  ctx.beginPath();
  ctx.arc(678, 100, 50, 0, Math.PI * 2);
  ctx.fill();
  const points = [[40, 250], [150, 240], [290, 420], [430, 400], [570, 520], [700, 505], [760, 500]];
  ctx.strokeStyle = "#e8edf7";
  ctx.lineWidth = 12;
  ctx.lineJoin = "round";
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.fillStyle = "#ff6b5a";
  ctx.font = `600 62px ${MONO}`;
  ctx.fillText("−4.2%", 300, 330);
  ctx.fillStyle = "rgba(232, 237, 247, .7)";
  ctx.font = `500 34px ${MONO}`;
  ctx.fillText("CLOSE", 160, 60);
  ctx.fillText("OPEN", 470, 60);
}

// A wire story pinned at night: an 8-K filed after the close.
function newsPhoto(ctx) {
  ctx.fillStyle = "#2a2520";
  ctx.fillRect(0, 0, W, PHOTO);
  ctx.save();
  ctx.translate(W / 2, PHOTO / 2 + 10);
  ctx.rotate(-.05);
  ctx.fillStyle = "#eee6d3";
  ctx.fillRect(-330, -250, 660, 520);
  ctx.fillStyle = "#1c1a17";
  ctx.font = `400 58px ${SERIF}`;
  ctx.textAlign = "center";
  ctx.fillText("The Evening Wire", 0, -185);
  ctx.fillRect(-300, -160, 600, 5);
  ctx.font = `600 34px ${MONO}`;
  ctx.fillStyle = STAMP;
  ctx.fillText("FILED 17:42 · AFTER THE CLOSE", 0, -110);
  ctx.fillStyle = "#1c1a17";
  ctx.font = `400 82px ${SERIF}`;
  ctx.fillText("Form 8-K", 0, -20);
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(28, 26, 23, .45)";
  for (let col = 0; col < 3; col++) {
    for (let row = 0; row < 8; row++) {
      ctx.fillRect(-300 + col * 205, 30 + row * 27, row % 4 === 3 ? 120 : 180, 9);
    }
  }
  ctx.restore();
}

// Volume bars that stay low, then one night explodes; the crowd watches below.
function crowdPhoto(ctx) {
  const room = ctx.createLinearGradient(0, 0, 0, PHOTO);
  room.addColorStop(0, "#151a1f");
  room.addColorStop(.7, "#3a4550");
  room.addColorStop(1, "#56626d");
  ctx.fillStyle = room;
  ctx.fillRect(0, 0, W, PHOTO);
  const bars = [50, 70, 45, 60, 55, 80, 65, 330, 120, 70];
  bars.forEach((h, i) => {
    ctx.fillStyle = i === 7 ? "#e2a13a" : "#5d6b78";
    ctx.fillRect(70 + i * 68, 400 - h, 46, h);
  });
  ctx.fillStyle = "#e2a13a";
  ctx.font = `600 56px ${MONO}`;
  ctx.textAlign = "right";
  ctx.fillText("×4 volume", 530, 130);
  ctx.textAlign = "left";
  ctx.fillStyle = "#07090b";
  for (let i = 0; i < 11; i++) {
    const x = 10 + i * 72;
    const y = 470 + (i % 3) * 12;
    ctx.beginPath();
    ctx.arc(x + 30, y, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x + 30, y + 80, 44, 56, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// The eye in the pyramid, the way it is printed on the dollar bill.
function illuminatiPhoto(ctx) {
  const bill = ctx.createLinearGradient(0, 0, W, PHOTO);
  bill.addColorStop(0, "#2f4a35");
  bill.addColorStop(1, "#1d3024");
  ctx.fillStyle = bill;
  ctx.fillRect(0, 0, W, PHOTO);
  ctx.strokeStyle = "rgba(220, 230, 200, .18)";
  ctx.lineWidth = 4;
  for (let i = 0; i < 26; i++) {
    const a = -Math.PI / 2 + (i - 12.5) * .11;
    ctx.beginPath();
    ctx.moveTo(400, 170);
    ctx.lineTo(400 + Math.cos(a) * 600, 170 + Math.sin(a) * 600);
    ctx.stroke();
  }
  ctx.fillStyle = "#c9d3b8";
  ctx.beginPath();
  ctx.moveTo(400, 90);
  ctx.lineTo(650, 520);
  ctx.lineTo(150, 520);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#2f4a35";
  ctx.lineWidth = 5;
  for (let y = 300; y < 520; y += 44) {
    const half = (y - 90) / 430 * 250;
    ctx.beginPath();
    ctx.moveTo(400 - half, y);
    ctx.lineTo(400 + half, y);
    ctx.stroke();
  }
  ctx.fillStyle = "#f4f0dc";
  ctx.beginPath();
  ctx.ellipse(400, 215, 70, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1d3024";
  ctx.beginPath();
  ctx.arc(400, 215, 24, 0, Math.PI * 2);
  ctx.fill();
}

function paint(ctx, suspect) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, PHOTO);
  ctx.clip();
  suspect.photo(ctx);
  ctx.restore();
  flash(ctx);
  grain(ctx, 0, 0, W, PHOTO, .08);
  ctx.fillStyle = "#1c1a17";
  ctx.font = `600 64px ${MONO}`;
  ctx.fillText(suspect.name, 10, PHOTO + 92);
  ctx.fillStyle = "#4a443c";
  ctx.font = `400 italic 40px Georgia, serif`;
  ctx.fillText(suspect.line, 12, PHOTO + 160);
  if (suspect.dismissed) {
    ctx.save();
    ctx.translate(610, PHOTO + 150);
    ctx.rotate(-.1);
    ctx.strokeStyle = STAMP;
    ctx.fillStyle = STAMP;
    ctx.lineWidth = 6;
    ctx.strokeRect(-165, -38, 330, 76);
    ctx.font = `700 46px ${MONO}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("DISMISSED", 0, 3);
    ctx.restore();
  } else {
    ctx.fillStyle = "#7a7166";
    ctx.font = `500 28px ${MONO}`;
    ctx.fillText("SUSPECT", 640, PHOTO + 92);
  }
  // Light from the board lamp, above: brighter at the top of the polaroid.
  const light = ctx.createLinearGradient(0, 0, 0, H);
  light.addColorStop(0, "rgba(255, 248, 230, .06)");
  light.addColorStop(1, "rgba(0, 0, 0, .14)");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, W, H);
}

export function addSuspectPhotos(scene, board) {
  const textures = [];
  for (const [key, suspect] of Object.entries(SUSPECTS)) {
    const target = board[key];
    if (!target) continue;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    paint(canvas.getContext("2d"), suspect);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    textures.push({ texture, canvas, suspect });
    const x0 = target.min[0] + .040, x1 = target.min[0] + .443;
    const y0 = target.min[1] + .019, y1 = target.min[1] + .432;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0),
      new THREE.MeshBasicMaterial({ map: texture, color: "#d2cec6", toneMapped: false }));
    plane.name = `Suspect photo - ${key}`;
    plane.position.set((x0 + x1) / 2, (y0 + y1) / 2, -3.0378);
    scene.add(plane);
  }
  // The web fonts may arrive after the first paint: repaint once they are ready.
  return Promise.all([`400 58px ${SERIF}`, `600 64px ${MONO}`].map(font => document.fonts.load(font)))
    .catch(() => {})
    .then(() => {
      for (const { texture, canvas, suspect } of textures) {
        paint(canvas.getContext("2d"), suspect);
        texture.needsUpdate = true;
      }
    });
}
