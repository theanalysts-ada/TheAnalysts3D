import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { FontLoader } from "three/addons/loaders/FontLoader.js";
import { TextGeometry } from "three/addons/geometries/TextGeometry.js";
import digitFont from "./dossier-digits.json";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { loadDossier, renderPage } from "./dossier/reader.js";
import { unmount } from "./dossier/site.js";
import { state as storyState } from "./story/state.js";
import { createDeskProps } from "./objects/desk-props.js";
import { addSuspectPhotos } from "./objects/suspect-photos.js";
import { createStoryObjects, storyMinutes } from "./objects/story-objects.js";
import { playSound, setSound, soundOn } from "./story/sound.js";

const room = document.querySelector("#room");
const viewport = document.querySelector("#viewport");
const canvas = document.querySelector("#room-canvas");
const hotspots = document.querySelector("#hotspots");
const status = document.querySelector("#view-status");
const dialog = document.querySelector("#file");
const reading = document.querySelector("#reading");
const pages = document.querySelector("#pages");
const prevPage = document.querySelector("#prev-page");
const nextPage = document.querySelector("#next-page");
const pagePosition = document.querySelector("#page-position");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const labels = { board:"Inspect the evidence board", desk:"Look down at the desk files", crime:"Open The Crime", data:"Open The Data",
  risk:"Open Risk", news:"Open News", crowd:"Open The Crowd", illuminatis:"Open Illuminatis", investigators:"Open Investigators", verdict:"Open The verdict",
  phone:"Answer the phone: the mix-up", caseFile:"Open the case file", calendar:"Read the calendar: has the crime stopped?",
  lineup:"Walk to the line-up", parade:"Open The line-up", witness:"Walk to the witness", witnessChair:"Question the witness",
  safe:"Walk to the safe", vault:"Open The price tag", envelopes:"Open The bet",
  deskLamp:"Desk lamp", boardLamp:"Board lamp" };
const headers = { seat:"Seated view", board:"Evidence board", desk:"Desk files", lineup:"The line-up", witness:"The witness", safe:"The safe" };
// Objects that open a dossier: [dossier, exhibit to scroll to]. Others open the dossier of the same name.
const files = { envelopes:["bet"], phone:["experiment"], caseFile:["act"], calendar:["stopped"], parade:["lineup"], witnessChair:["witness"], vault:["costs"] };
const geometry = window.ROOM_GEOMETRY;
const YAW = THREE.MathUtils.degToRad(11);
const PITCH = THREE.MathUtils.degToRad(7);
const base = { position:new THREE.Vector3(), focus:new THREE.Vector3(), vfov:42 };
const pointer = new THREE.Vector2();
const look = new THREE.Vector2();
const readyButtons = new Map();
const scene = new THREE.Scene();
scene.background = new THREE.Color("#121a20");
const camera = new THREE.PerspectiveCamera(42,1,.06,65);
const offset = new THREE.Euler(0,0,0,"YXZ");
const pickingRay = new THREE.Raycaster();
const point = new THREE.Vector3();
const right = new THREE.Vector3();
const up = new THREE.Vector3();
let renderer;
let ready = false;
let dirty = true;
let view = "seat";
let flight = null;
let framing = false;
let navigation = 0;
let dossier = null;
let pageNumber = 1;
let wantedPage = 1;
let pageVersion = 0;
let lampOn = true;
let lampLoading = false;
let lampMaterials = [];
let boardLampOn = true;
let boardSince = performance.now();
const boardLights=[];
let bulbMaterial;
let boardIntensity = -1;
let dossierVersion = 0;
let closeFocus = null;
let previousTime = performance.now();
let deskProps = null;

function vec(arr) { return new THREE.Vector3(...arr); }
function poseFor(target) {
  const {position,focus,vfov} = geometry.poses[target];
  return { position:vec(position), focus:vec(focus), vfov };
}
function getTargets(target) {
  return Object.entries(geometry.targets[target]).map(([key,item]) => {
    const a = vec(item.min), b = vec(item.max);
    const size = target === "seat" && key === "desk" ? .32 : .06;
    const box = new THREE.Box3(a.clone().min(b),a.clone().max(b)).expandByScalar(size);
    return {key,box,point:vec(item.point),center:vec(item.center),extent:b.clone().sub(a).set(Math.abs(b.x-a.x),Math.abs(b.y-a.y),Math.abs(b.z-a.z))};
  });
}
const targets = Object.fromEntries(["seat","board","desk"].map(key=>[key,getTargets(key)]));
for (const key of ["lineup","witness","safe"]) targets[key]=[];
function lampTarget(view,key,center,size,stay=false) {
  const position=vec(center);
  const dimensions=vec(size);
  targets[view].push({
    key, center:position, point:position.clone().add(vec([0,0,.053])), stay,
    extent:dimensions, box:new THREE.Box3().setFromCenterAndSize(position,dimensions)
  });
}
lampTarget("seat","deskLamp",[-.8182,1.3958,.8647],[.19,.16,.18]);
lampTarget("board","boardLamp",[.65,3.005,-3.153],[1.51,.108,.13]);

// The old city behind the window is replaced by the story sky (objects/story-objects.js):
// triangles entirely outside the left wall are dropped.
function dropOutside(g) {
  if (!g.index) return g;
  const x = g.attributes.position.array, i = g.index.array, kept = [];
  for (let k = 0; k < i.length; k += 3) {
    if (x[3*i[k]] < -3.6 && x[3*i[k+1]] < -3.6 && x[3*i[k+2]] < -3.6) continue;
    kept.push(i[k], i[k+1], i[k+2]);
  }
  g.setIndex(kept);
  return g;
}

function mergeStatic(world) {
  const pool = new Map();
  world.updateMatrixWorld(true);
  world.traverse(mesh => {
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const g = dropOutside(mesh.geometry.clone().applyMatrix4(mesh.matrixWorld));
    for (const name of Object.keys(g.attributes)) {
      if (!["position","normal","uv"].includes(name)) g.deleteAttribute(name);
    }
    const key = mesh.material.uuid + Object.keys(g.attributes).sort().join() + Boolean(g.index);
    if (!pool.has(key)) pool.set(key,{material:mesh.material, parts:[]});
    pool.get(key).parts.push(g);
  });
  const optimized = new THREE.Group();
  for (const {material,parts} of pool.values()) {
    const compact = mergeGeometries(parts);
    if (compact) {
      compact.computeBoundingSphere();
      optimized.add(new THREE.Mesh(compact,material));
      parts.forEach(g=>g.dispose());
    } else {
      parts.forEach(g=>optimized.add(new THREE.Mesh(g,material)));
    }
  }
  return optimized.children.length ? optimized : world;
}

function resetLook() { pointer.set(0,0); dirty = true; }
viewport.addEventListener("pointermove",event => {
  if (event.pointerType !== "mouse" || reduceMotion.matches || flight || framing || dialog.open) return;
  if (event.target.closest(".hotspot")) {
    pointer.copy(look);
    return;
  }
  const b = viewport.getBoundingClientRect();
  pointer.set(
    THREE.MathUtils.clamp(2*(event.clientX-b.left)/b.width-1,-1,1),
    THREE.MathUtils.clamp(2*(event.clientY-b.top)/b.height-1,-1,1)
  );
  dirty = true;
});
viewport.addEventListener("pointerleave",resetLook);
reduceMotion.addEventListener("change",resetLook);

function projectTargets() {
  for (const {key,point:anchor} of targets[view]) {
    const button = readyButtons.get(key);
    if (!button) continue;
    point.copy(anchor).project(camera);
    button.hidden = !ready || touring || !!flight || framing || point.z > 1 || Math.abs(point.x) > .98 || Math.abs(point.y) > .98;
    button.style.left = `${50+point.x*50}%`;
    button.style.top = `${50-point.y*50}%`;
  }
}
function updateCamera() {
  const ar = viewport.clientWidth / Math.max(viewport.clientHeight,1);
  const horizontalAtReference = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(base.vfov)/2)*1.6);
  // On a narrow viewport keep the evidence in frame rather than cropping the sides.
  camera.fov = ar < 1.6 ? Math.min(79,THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(horizontalAtReference/2)/Math.max(ar,.64)))) : base.vfov;
  camera.aspect=ar;
  camera.updateProjectionMatrix();
  camera.position.copy(base.position);
  camera.lookAt(base.focus);
  right.set(1,0,0).applyQuaternion(camera.quaternion);
  up.set(0,1,0).applyQuaternion(camera.quaternion);
  // A few millimetres of head movement add parallax while the seat stays fixed.
  camera.position.addScaledVector(right,look.x*.019).addScaledVector(up,-look.y*.012);
  offset.set(-look.y*PITCH,-look.x*YAW,0);
  camera.quaternion.multiply(new THREE.Quaternion().setFromEuler(offset));
  camera.updateMatrixWorld(true);
}
function render(now) {
  requestAnimationFrame(render);
  if (!ready) return;
  const dt = Math.min((now-previousTime)/1000,.05);
  previousTime=now;
  updateBoardLight(now);
  updateThreads(now);
  if (deskProps?.tick(now)) dirty=true;
  if (storyObjects?.tick(now)) dirty=true;
  if (flight) {
    const t = Math.min(1,(now-flight.start)/flight.ms);
    const s = t*t*t*(10+t*(-15+6*t));
    base.position.lerpVectors(flight.from.position,flight.to.position,s);
    base.focus.lerpVectors(flight.from.focus,flight.to.focus,s);
    base.vfov=THREE.MathUtils.lerp(flight.from.vfov,flight.to.vfov,s);
    if (t === 1) {
      const done=flight.resolve;
      flight=null;
      done(true);
    }
    dirty=true;
  }
  if (look.distanceToSquared(pointer)>1e-7) {
    look.lerp(pointer,1-Math.exp(-dt*12));
    dirty=true;
  }
  if (!dirty) return;
  dirty=false;
  updateCamera();
  renderer.render(scene,camera);
  projectTargets();
}
function resize() {
  if (!renderer) return;
  renderer.setSize(viewport.clientWidth,viewport.clientHeight,false);
  dirty=true;
}
new ResizeObserver(resize).observe(viewport);

function move(to, ms) {
  flight?.resolve(false);
  flight=null;
  resetLook();
  if (!ready || reduceMotion.matches) {
    Object.assign(base,to);
    return Promise.resolve(true);
  }
  return new Promise(resolve => {
    flight={from:{position:base.position.clone(),focus:base.focus.clone(),vfov:base.vfov},to,
            start:performance.now(),ms,resolve};
    dirty=true;
  });
}
function renderHotspots() {
  readyButtons.clear();
  for (const {key} of targets[view]) {
    const button = document.createElement("button");
    button.className="hotspot";
    button.type="button";
    button.setAttribute("aria-label",labels[key]);
    button.innerHTML = `<span class="hotspot-marker" aria-hidden="true"></span>`;
    if (key.endsWith("Lamp")) {
      button.dataset.lamp=key;
      button.setAttribute("aria-pressed",String(key==="deskLamp"?lampOn:boardLampOn));
    } else if (geometry.poses[key]) button.dataset.view=key;
    else button.dataset.file=key;
    readyButtons.set(key,button);
  }
  hotspots.replaceChildren(...readyButtons.values());
  dirty=true;
}
function commit(target) {
  view=target;
  room.querySelectorAll(".view-tabs [data-view]").forEach(b=>
    b.setAttribute("aria-pressed",String(b.dataset.view===view)));
  status.textContent=headers[view];
  renderHotspots();
}
async function go(target, prior) {
  const token = ++navigation;
  const wasFraming=framing;
  framing=false;
  if (view===target && !flight && !wasFraming && !prior) return true;
  status.textContent=headers[target];
  const done=await move(poseFor(target),target==="seat"?920:1000);
  if (!done || token!==navigation) return false;
  commit(target);
  return true;
}

canvas.addEventListener("pointermove",event=>{
  if (!ready || touring || flight || framing || dialog.open) return;
  canvas.style.cursor=hit(event)?"pointer":"default";
});
canvas.addEventListener("click",event=>{
  if (!ready || touring || flight || framing || dialog.open) return;
  const key=hit(event);
  if (!key) return;
  if (key.endsWith("Lamp")) activateLamp(key);
  else if (geometry.poses[key]) go(key);
  else selectFile(key,readyButtons.get(key));
});
function hit(event) {
  const b=canvas.getBoundingClientRect();
  pickingRay.setFromCamera({x:(event.clientX-b.left)/b.width*2-1,y:1-(event.clientY-b.top)/b.height*2},camera);
  let hitKey, min=Infinity;
  for (const {key,box} of targets[view]) {
    if (!pickingRay.ray.intersectBox(box,point)) continue;
    const distance=point.distanceToSquared(camera.position);
    if (distance<min) { min=distance; hitKey=key; }
  }
  return hitKey;
}

// With the tour's card open at the bottom of the screen, the object is framed smaller and higher.
function closeUp(target,anchor,card=false) {
  const vfov = 32;
  const normal = target === "desk" ? vec([0,.955,.297]) : vec([0,.015,1]);
  const height = target === "desk" ? anchor.extent.z : anchor.extent.y;
  const width = anchor.extent.x;
  const half = Math.tan(THREE.MathUtils.degToRad(vfov/2));
  const fit = Math.max(height,width/1.6) / (2 * half * (card ? .6 : .83));
  const distance = Math.max(.64,fit);
  const up = vec([0,1,0]).addScaledVector(normal,-normal.y).normalize();
  const shift = card ? -distance*half*.3 : 0;
  const position = anchor.center.clone().addScaledVector(normal,distance).addScaledVector(up,shift);
  return {position,focus:anchor.center.clone().addScaledVector(up,shift),vfov};
}

function updateBookButtons() {
  if (touring) { updateTourButtons(); return; }
  nextLabel.textContent="";
  prevPage.disabled=!dossier || wantedPage<=1;
  nextPage.disabled=!dossier || wantedPage>=dossier.pages.length;
  nextPage.setAttribute("aria-label","Next page");
}

async function turnPage(number, animate=true, focus=null) {
  if (!dossier || !dialog.open || number<1 || number>dossier.pages.length) return;
  const version=++pageVersion;
  const current=()=>version===pageVersion && dialog.open;
  const direction=number>=pageNumber?1:-1;
  wantedPage=number;
  updateBookButtons();
  try {
    const sheet=renderPage(dossier,number);
    const last=pages.firstElementChild;
    const shouldTurn=animate && last?.matches(".paper") && !reduceMotion.matches;
    if (shouldTurn) {
      await last.animate([
        {opacity:1,transform:"translateX(0)"},
        {opacity:0,transform:`translateX(${-direction*24}px)`}
      ],{duration:140,easing:"ease-in"}).finished;
      if (!current()) return;
    }
    unmount(pages);
    pages.replaceChildren(sheet);
    // Bars and other animated blocks start once the sheet is on screen.
    requestAnimationFrame(()=>sheet.classList.add("is-shown"));
    reading.scrollTop=0;
    if (sheet.mount) {
      await sheet.mount();
      if (!current()) return;
    }
    scrollToFocus(focus,false);
    pageNumber=number;
    pagePosition.textContent=`Page ${number} of ${dossier.pages.length}`;
    if (shouldTurn) {
      sheet.animate([
        {opacity:0,transform:`translateX(${direction*24}px)`},
        {opacity:1,transform:"translateX(0)"}
      ],{duration:220,easing:"ease-out"});
    }
  } catch(error) {
    if (current()) { console.error(error); showDossierError(); }
  }
}

// A stop can point at one exhibit of a long chapter (a CSS selector): the dossier scrolls to it.
function scrollToFocus(focus,smooth=true) {
  const target=focus && pages.querySelector(focus);
  if (!target) return;
  const figure=target.closest("figure, .report, .board, .paper-box") || target;
  const top=figure.getBoundingClientRect().top-reading.getBoundingClientRect().top+reading.scrollTop-96;
  reading.scrollTo({top:Math.max(0,top),behavior:smooth && !reduceMotion.matches ? "smooth" : "auto"});
}

function showDossierError() {
  const error=document.createElement("p");
  error.className="dossier-error";
  error.setAttribute("role","alert");
  error.textContent="The dossier could not be opened.";
  pages.replaceChildren(error);
}

function separateCloseUp() {
  if (reduceMotion.matches) return Promise.resolve();
  return new Promise(resolve => setTimeout(resolve,340));
}

// Fly to the object of a dossier: back to its view, then a close-up of the object.
async function frameObject(target,key,card=false) {
  if (ready && (view!==target || flight) && !await go(target,true)) return false;
  const token=++navigation;
  const anchor=key && targets[target].find(t=>t.key===key && !t.stay);
  if (!ready) return true;
  if (!anchor) {
    const pose=poseFor(target);
    // Leaving a close-up of another object in the same view.
    if (base.position.distanceTo(pose.position)>.01 && !await move(pose,760)) return false;
    framing=false;
    return token===navigation;
  }
  framing=true;
  if (!await move(closeUp(target,anchor,card),830) || token!==navigation) return false;
  await separateCloseUp();
  return token===navigation;
}

async function openDossier(id,page,trigger,focus=null) {
  closeFocus=trigger;
  sceneCard.hidden=true;
  pages.replaceChildren();
  pageNumber=wantedPage=page;
  dossier=null;
  updateBookButtons();
  reading.scrollTop=0;
  dialog.setAttribute("aria-label",labels[id] || "Dossier");
  if (!dialog.open) dialog.showModal();
  // The clock bar stays readable above the dossier.
  if (touring) dialog.prepend(hud);
  const version=++dossierVersion;
  const isCurrent=()=>version===dossierVersion && dialog.open;
  try {
    const loaded=await loadDossier(id);
    if (isCurrent()) {
      dossier=loaded;
      dialog.setAttribute("aria-label",loaded.title);
      await turnPage(page,false,focus);
    }
  } catch(error) {
    if (isCurrent()) { console.error(error); showDossierError(); }
  }
}

async function selectFile(key,trigger) {
  if (!labels[key] || dialog.open || touring) return;
  const target=Object.keys(targets).find(v=>targets[v].some(item=>item.key===key)) || "board";
  if (!await frameObject(target,key)) return;
  const [id,focus]=files[key] || [key];
  await openDossier(id,1,trigger,focus);
}

// ---- The guided investigation: an ordered list of stops (web/content/story.json). ----
const hud=document.querySelector("#story-hud");
const hudClock=document.querySelector("#hud-clock");
const hudStop=document.querySelector("#hud-stop");
const hudProgress=document.querySelector("#hud-progress");
const articleLink=document.querySelector("#article-link");
const resumeButton=document.querySelector("#resume");
const nextLabel=document.querySelector("#next-label");
const notebook=document.querySelector("#notebook");
const notebookClues=document.querySelector("#notebook-clues");
let story=null;
let stopIndex=-1;
let touring=false;
let switching=false;
let tourToken=0;
const reached=new Set();

function currentStop() { return story?.stops[stopIndex]; }

function updateHud() {
  const stop=currentStop();
  if (!stop) return;
  hudClock.textContent=stop.clock;
  hudStop.textContent=stop.title;
  articleLink.href=`${story.article}#${stop.anchor}`;
  hudProgress.style.setProperty("--progress",`${(stopIndex/(story.stops.length-1))*100}%`);
  hudProgress.setAttribute("aria-valuenow",String(stopIndex+1));
  hudProgress.setAttribute("aria-valuetext",`${stop.clock}, ${stop.title}, stop ${stopIndex+1} of ${story.stops.length}`);
  document.querySelector("#notebook-count").textContent=String(notebookEntries().length);
}

function notebookEntries() {
  return story.stops.map((stop,index)=>({index,text:reached.has(index) && stop.clue ? (typeof stop.clue==="string" ? stop.clue : stop.clue[storyState.bet]) : null}))
    .filter(entry=>entry.text);
}

function updateTourButtons() {
  const stop=currentStop();
  const following=story.stops[stopIndex+1];
  const morePages=dossier && wantedPage<dossier.pages.length && following?.dossier!==dossier.id;
  const blocked=stop.requires==="bet" && !storyState.bet;
  prevPage.disabled=stopIndex<=0 && wantedPage<=stop.page;
  let text;
  if (blocked) text="Open an envelope first";
  else if (morePages) text="Next page";
  else if (following) text=`Next clue: ${following.title}`;
  else text="Close the case";
  nextLabel.textContent=text;
  nextPage.setAttribute("aria-label",text);
  nextPage.disabled=blocked || !dossier;
}

function tourNext() {
  const stop=currentStop();
  if (!dossier || (stop.requires==="bet" && !storyState.bet)) return;
  const following=story.stops[stopIndex+1];
  if (wantedPage<dossier.pages.length && following?.dossier!==dossier.id) turnPage(wantedPage+1);
  else if (following) goToStop(stopIndex+1);
  else endTour();
}

function tourPrevious() {
  const stop=currentStop();
  if (wantedPage>stop.page) turnPage(wantedPage-1);
  else if (stopIndex>0) goToStop(stopIndex-1);
}

function closeQuietly() {
  if (!dialog.open) return;
  resetDialog();
  switching=true;
  dialog.close();
}

async function goToStop(index) {
  if (!story || index<0 || index>=story.stops.length) return;
  const stop=story.stops[index];
  const token=++tourToken;
  const previousIndex=stopIndex;
  stopIndex=index;
  history.replaceState(null,"",`#${stop.id}`);
  touring=true;
  sceneCard.hidden=true;
  reached.add(index);
  document.body.classList.add("is-touring");
  resumeButton.hidden=true;
  hud.hidden=false;
  updateHud();
  const forward=index>previousIndex;
  storyObjects?.setClock(stop.clock,previousIndex>=0);
  setDaylight(storyObjects ? storyObjects.daylight(storyMinutes(stop.clock)) : (stop.dawn ? 1 : 0));
  deskProps?.setVerdict(!!stop.verdictFolder,storyState.bet);
  // The room as it is at this stop; what happens at the stop itself is played on arrival.
  storyObjects?.settle(forward ? index-1 : index,story.stops);
  setStamps(forward ? index-1 : index,false);
  if (dialog.open && dossier?.id===stop.dossier && !stop.scene) {
    syncThreads(index,false);
    if (pageNumber===stop.page && wantedPage===stop.page) { scrollToFocus(stop.focus); updateBookButtons(); }
    else await turnPage(stop.page,true,stop.focus);
    return;
  }
  closeQuietly();
  const wait=ms=>reduceMotion.matches || !ms ? Promise.resolve() : new Promise(resolve=>setTimeout(resolve,ms));
  // A first look somewhere else before the stop itself (the whole board at dawn, before the verdict).
  if (stop.prelude && forward) {
    if (!await frameObject(stop.prelude.view,null) || token!==tourToken) return;
    syncThreads(index,false);
    await wait(400);
    setStamps(index,true);
    await wait(stop.prelude.linger);
    if (token!==tourToken) return;
  }
  if (!await frameObject(stop.view,stop.target,!!stop.scene) || token!==tourToken) return;
  if (stop.verdictFolder && forward) {
    await deskProps?.openFolder();
    if (token!==tourToken) return;
  }
  setStamps(index,false);
  await storyObjects?.arrive(stop,forward);
  if (token!==tourToken) return;
  // A moment in the room: new threads are drawn, or the board is seen in full, before reading.
  const drawing=syncThreads(index,forward);
  const linger=reduceMotion.matches ? 0 : Math.max(drawing ? drawing+400 : 0,forward ? stop.linger||0 : 0);
  if (linger) await new Promise(resolve=>setTimeout(resolve,linger));
  if (token!==tourToken) return;
  // A step with something to see in the room waits for the reader before opening its file.
  if (stop.scene) showScene(stop);
  else await openDossier(stop.dossier,stop.page,null,stop.focus);
}

const sceneCard=document.querySelector("#scene-card");
function showScene(stop) {
  sceneCard.querySelector("#scene-clock").textContent=`${stop.clock} · New York`;
  sceneCard.querySelector("#scene-title").textContent=stop.title;
  sceneCard.querySelector("#scene-text").textContent=stop.scene;
  sceneCard.querySelector("#scene-open").textContent=stop.action || "Open the file";
  sceneCard.querySelector("#scene-back").disabled=stopIndex<=0;
  sceneCard.querySelector("#scene-replay").hidden=!stop.replay;
  resumeButton.hidden=true;
  sceneCard.hidden=false;
  sceneCard.querySelector("#scene-open").focus({preventScroll:true});
}
sceneCard.querySelector("#scene-open").addEventListener("click",()=>{
  const stop=currentStop();
  sceneCard.hidden=true;
  openDossier(stop.dossier,stop.page,null,stop.focus);
});
sceneCard.querySelector("#scene-back").addEventListener("click",()=>goToStop(stopIndex-1));
// Play the step again: the room goes back to how it was, then the object moves once more.
sceneCard.querySelector("#scene-replay").addEventListener("click",async ()=>{
  const stop=currentStop();
  storyObjects?.settle(stopIndex-1,story.stops);
  setStamps(stopIndex-1,false);
  await new Promise(resolve=>setTimeout(resolve,400));
  setStamps(stopIndex,true);
  await storyObjects?.arrive(stop,true);
});

function endTour() {
  touring=false;
  sceneCard.hidden=true;
  closeQuietly();
  document.body.classList.remove("is-touring");
  resumeButton.hidden=true;
  framing=false;
  go("board",true);
  status.textContent="The case is closed. Walk around the office.";
}

async function startStory() {
  const response=await fetch("content/story.json",{cache:"no-cache"});
  if (!response.ok) throw new Error(`content/story.json: ${response.status}`);
  story=await response.json();
  hudProgress.setAttribute("aria-valuemax",String(story.stops.length));
  // Coming back from the article: #suspects, #risk… start the investigation at that stop.
  const linked=story.stops.findIndex(stop=>`#${stop.id}`===location.hash);
  if (linked>0) for (let i=0;i<linked;i++) reached.add(i);
  await goToStop(Math.max(0,linked));
}

function openNotebook() {
  const entries=notebookEntries();
  // Each clue is a way back to the stop where it was found.
  notebookClues.replaceChildren(...entries.map(({text,index})=>{
    const item=document.createElement("li");
    const back=document.createElement("button");
    back.type="button";
    back.className="notebook-clue";
    back.textContent=text;
    back.addEventListener("click",()=>{ notebook.close(); goToStop(index); });
    item.append(back);
    return item;
  }));
  if (!entries.length) {
    const item=document.createElement("li");
    item.textContent="Nothing yet. Open the first envelope.";
    notebookClues.append(item);
  }
  notebook.showModal();
}

document.addEventListener("story:bet",()=>{
  deskProps?.setBet(storyState.bet);
  dirty=true;
  if (touring) { updateBookButtons(); updateHud(); }
});

// Daylight: a warm light over the room at dusk (16:00) and from first light to the opening bell.
const dawn=document.querySelector("#dawn");
function setDaylight(level) { dawn.style.opacity=String(level); }

// Stamps on the suspect polaroids: each interrogation's own stamp once the case file is closed
// (06:59), then the final verdict at 09:30. Texts come from the site's chapters.
let stampTexts=null;
function setStamps(index,play) {
  if (!storyObjects || !stampTexts || !story) return;
  const at=id=>story.stops.findIndex(s=>s.id===id);
  const texts=index>=at("verdict") ? stampTexts.verdict : index>=at("act") ? stampTexts.chapters : null;
  for (const key of ["risk","news","crowd"]) {
    if (texts?.[key]) storyObjects.stamp(key,texts[key],play); else storyObjects.unstamp(key);
  }
  dirty=true;
}
document.addEventListener("story:sound",event=>playSound(event.detail));
const soundToggle=document.querySelector("#sound-toggle");
function showSound() { soundToggle.setAttribute("aria-pressed",String(soundOn())); soundToggle.textContent=soundOn() ? "Sound on" : "Sound off"; }
soundToggle.addEventListener("click",()=>{ setSound(!soundOn()); showSound(); playSound("paper"); });
showSound();
document.querySelectorAll("[data-open-notebook]").forEach(b=>b.addEventListener("click",openNotebook));
document.querySelector("#close-notebook").addEventListener("click",()=>notebook.close());
notebook.addEventListener("click",event=>{ if (event.target===notebook) notebook.close(); });
resumeButton.addEventListener("click",()=>currentStop()?.scene ? showScene(currentStop()) : goToStop(stopIndex));

room.addEventListener("click",event=>{
  const control=event.target.closest("button");
  if(!control)return;
  if(control.dataset.lamp)activateLamp(control.dataset.lamp);
  else if(control.dataset.view)go(control.dataset.view);
  else if(control.dataset.file)selectFile(control.dataset.file,control);
});
document.querySelector("#close-file").addEventListener("click",()=>dialog.close());
prevPage.addEventListener("click",()=>touring ? tourPrevious() : turnPage(wantedPage-1));
nextPage.addEventListener("click",()=>touring ? tourNext() : turnPage(wantedPage+1));
dialog.addEventListener("keydown",event=>{
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key!=="ArrowLeft" && event.key!=="ArrowRight") return;
  if (event.target.closest("input, select, textarea")) return;
  event.preventDefault();
  if (touring) event.key==="ArrowRight" ? tourNext() : tourPrevious();
  else turnPage(wantedPage+(event.key==="ArrowRight"?1:-1));
});
function resetDialog() {
  room.append(hud);
  ++navigation;
  ++dossierVersion;
  ++pageVersion;
  dossier=null;
  framing=false;
  pages.replaceChildren();
}
dialog.addEventListener("close",()=>{
  // Moving from one stop to the next closes the dossier without flying back.
  if (switching) { switching=false; return; }
  resetDialog();
  updateBookButtons();
  if (touring) {
    // Back in the room: the step's card again, or a way back into the investigation.
    const stop=currentStop();
    if (stop?.scene) { showScene(stop); return; }
    resumeButton.hidden=false;
    move(poseFor(view),760).then(()=>resumeButton.focus({preventScroll:true}));
    return;
  }
  const returnTo=closeFocus;
  closeFocus=null;
  room.querySelector(`.view-tabs [data-view="${view}"]`)?.focus({preventScroll:true});
  move(poseFor(view),760).then(finished=>{
    if (finished && returnTo?.isConnected) returnTo.focus({preventScroll:true});
  });
});
dialog.addEventListener("click",event=>{
  if (event.target===dialog || event.target===reading || event.target===pages) dialog.close();
});

async function switchDeskLamp() {
  if (!ready || view!=="seat" || flight || !lampMaterials.length || lampLoading) return;
  lampLoading=true;
  readyButtons.get("deskLamp")?.setAttribute("aria-busy","true");
  try {
    const next=!lampOn;
    if (!next) {
      const textures=new THREE.TextureLoader();
      await Promise.all(lampMaterials.map(async item=>{
        if (item.dark) return;
        const key=item.material.name.split(" / ").at(-1);
        const texture=await textures.loadAsync("data:image/jpeg;base64,"+window.DESK_LAMP_OFF[key]);
        texture.colorSpace=item.lit.colorSpace;
        texture.flipY=item.lit.flipY;
        texture.anisotropy=item.lit.anisotropy;
        item.dark=texture;
      }));
    }
    for (const item of lampMaterials) {
      item.material.emissiveMap=next?item.lit:item.dark;
      item.material.map=item.material.emissiveMap;
    }
    lampOn=next;
    readyButtons.get("deskLamp")?.setAttribute("aria-pressed",String(lampOn));
    dirty=true;
  } catch(error) {
    console.error(error);
    status.textContent="The desk lamp could not switch.";
  } finally {
    lampLoading=false;
    readyButtons.get("deskLamp")?.removeAttribute("aria-busy");
  }
}

function activateLamp(key) {
  if (key==="deskLamp") { switchDeskLamp(); return; }
  if (view!=="board" || flight || framing || !ready) return;
  boardLampOn=!boardLampOn;
  boardSince=performance.now();
  readyButtons.get("boardLamp")?.setAttribute("aria-pressed",String(boardLampOn));
  dirty=true;
}

function updateBoardLight(now) {
  if (!boardLights.length) return;
  const elapsed=now-boardSince;
  const phase=elapsed%10000;
  let power=boardLampOn?1:0;
  if (power && !reduceMotion.matches && elapsed>=10000 && phase<660) {
    // Two sharp dropouts, with a hesitant recovery on the second one.
    if (phase<93) power=.07;
    else if (phase<169) power=.99;
    else if (phase<316) power=.035;
    else if (phase<418) power=.30;
    else power=THREE.MathUtils.lerp(.63,1,(phase-418)/242);
  }
  const marker=readyButtons.get("boardLamp");
  marker?.toggleAttribute("data-flickering",boardLampOn && power<.995);
  if (Math.abs(power-boardIntensity)<.006) return;
  boardIntensity=power;
  for (const light of boardLights) light.intensity=13*power;
  if (bulbMaterial) bulbMaterial.emissiveIntensity=2.8*power;
  dirty=true;
}

function addBoardFixture(fixture) {
  scene.add(fixture);
  const bakedHousing=[];
  fixture.traverse(obj=>{
    if (!obj.isMesh) return;
    if (!obj.material?.name.endsWith("_glass")) {
      bakedHousing.push(obj);
      return;
    }
    bulbMaterial=obj.material;
    bulbMaterial.emissive.set("#eff5ff");
    // The white glass stays visible while the lamp circuit is off.
    bulbMaterial.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * .72;"
      );
    };
  });
  bakedHousing.forEach(mesh=>mesh.removeFromParent());
  for (const x of [-.06,.65,1.36]) {
    const light=new THREE.SpotLight("#f2f6ff",0,3.1,THREE.MathUtils.degToRad(52),.88,2);
    light.position.set(x,2.976,-2.31);
    light.target.position.set(x,1.55,-3.08);
    boardLights.push(light);
    scene.add(light,light.target);
  }
}

// ---- Red threads on the evidence board, pinned at the top of two cards. ----
const threadMaterial=new THREE.MeshBasicMaterial({color:"#8e1d16"});
const pinMaterial=new THREE.MeshBasicMaterial({color:"#c0392b"});
const pinGeometry=new THREE.SphereGeometry(.0085,12,8);
const threads=new Map();

// Where the strings were pinned in the Blender scene (board surface coordinates).
const pins={ crime:[.53,2.42], data:[-.41,1.6], risk:[1.27,2.04], news:[1.83,2.04], crowd:[1.03,1.3] };
let storyObjects=null;
function pinPoint(key) {
  const [x,y]=pins[key];
  return new THREE.Vector3(x,y,-2.992);
}

// The board model comes with its red strings already in place. Remove the ones that lead to the
// suspects, so the investigation draws them when the evidence points there.
function removeBakedThreads(board) {
  const shape=board.geometry;
  if (!shape.index) return;
  board.updateMatrixWorld(true);
  const position=shape.attributes.position;
  const index=shape.index.array;
  const parent=new Int32Array(position.count).map((_,i)=>i);
  const find=i=>{ while (parent[i]!==i) { parent[i]=parent[parent[i]]; i=parent[i]; } return i; };
  for (let t=0;t<index.length;t+=3) {
    const a=find(index[t]);
    parent[find(index[t+1])]=a;
    parent[find(index[t+2])]=a;
  }
  const boxes=new Map();
  const v=new THREE.Vector3();
  for (let i=0;i<position.count;i++) {
    const root=find(i);
    if (!boxes.has(root)) boxes.set(root,{box:new THREE.Box3(),count:0});
    const item=boxes.get(root);
    item.box.expandByPoint(v.fromBufferAttribute(position,i).applyMatrix4(board.matrixWorld));
    item.count++;
  }
  const illuminatis=geometry.targets.board.illuminatis;
  const insideIlluminatis=box=>box.min.x>=illuminatis.min[0] && box.max.x<=illuminatis.max[0]
    && box.min.y>=illuminatis.min[1] && box.max.y<=illuminatis.max[1];
  const insidePhoto=box=>["risk","news","crowd","illuminatis"].some(key=>{
    const [x,y]=geometry.targets.board[key].min;
    return box.min.x>=x+.035 && box.max.x<=x+.448 && box.min.y>=y+.130 && box.max.y<=y+.440;
  });
  const strings=new Set();
  for (const [root,{box,count}] of boxes) {
    const size=box.getSize(v);
    const isString=count<=20 && box.min.z>=-3.038 && box.min.z<=-3.005 && size.z>=.006 && Math.max(size.x,size.y)>=.08;
    // Kept: the string to Illuminatis (it runs past x = 2) and the one from The Data, which backs
    // the crime from the start rather than pointing to a suspect.
    const toData=box.min.x<-.3;
    if (isString && box.max.x<2 && !toData && !insideIlluminatis(box)) strings.add(root);
    // The old suspect silhouettes: flat pieces lying on a polaroid photo, now repainted
    // (objects/suspect-photos.js). The pins and the strings across Illuminatis are not flat.
    if ((count>20 || !insideIlluminatis(box)) && box.min.z>-3.02 && size.z<.002 && insidePhoto(box)) strings.add(root);
  }
  const kept=[];
  for (let t=0;t<index.length;t+=3) if (!strings.has(find(index[t]))) kept.push(index[t],index[t+1],index[t+2]);
  shape.setIndex(kept);
}

function addThread(from,to,animate) {
  const id=`${from}-${to}`;
  if (threads.has(id) || !pins[from] || !pins[to]) return 0;
  const a=pinPoint(from), b=pinPoint(to);
  // A loose string: it sags below the straight line between the two pins.
  const middle=a.clone().lerp(b,.5);
  middle.y-=.06+a.distanceTo(b)*.12;
  middle.z+=.02;
  const shape=new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a,middle,b),80,.0032,6,false);
  const group=new THREE.Group();
  const string=new THREE.Mesh(shape,threadMaterial);
  const total=shape.index.count;
  const ms=animate && !reduceMotion.matches ? 1300 : 0;
  shape.setDrawRange(0,ms ? 0 : total);
  const ends=[a,b].map(p=>{ const pin=new THREE.Mesh(pinGeometry,pinMaterial); pin.position.copy(p); return pin; });
  ends[1].visible=!ms;
  group.add(string,...ends);
  scene.add(group);
  threads.set(id,{group,shape,total,start:performance.now(),ms,ends});
  dirty=true;
  return ms;
}

function removeThread(id) {
  const thread=threads.get(id);
  if (!thread) return;
  scene.remove(thread.group);
  thread.shape.dispose();
  threads.delete(id);
  dirty=true;
}

function updateThreads(now) {
  for (const thread of threads.values()) {
    if (!thread.ms) continue;
    const t=Math.min(1,(now-thread.start)/thread.ms);
    const eased=1-Math.pow(1-t,3);
    thread.shape.setDrawRange(0,Math.floor(eased*thread.total/3)*3);
    if (t===1) { thread.ms=0; thread.ends[1].visible=true; }
    dirty=true;
  }
}

// Threads present at a stop: every thread found at this stop or before. Returns how long the
// new ones take to draw, so the dossier opens once they are on the board.
function syncThreads(index,animate) {
  const wanted=new Map();
  story.stops.slice(0,index+1).forEach((stop,i)=>(stop.threads||[]).forEach(([from,to])=>wanted.set(`${from}-${to}`,{from,to,fresh:i===index})));
  for (const id of [...threads.keys()]) if (!wanted.has(id)) removeThread(id);
  let longest=0;
  for (const {from,to,fresh} of wanted.values()) longest=Math.max(longest,addThread(from,to,animate && fresh));
  return longest;
}

function addDossierNumbers() {
  const font=new FontLoader().parse(digitFont);
  const face=new THREE.MeshBasicMaterial({color:"#243135",toneMapped:false});
  const edge=new THREE.MeshBasicMaterial({color:"#191f21",toneMapped:false});
  geometry.dossierOrder.forEach((key,index)=>{
    const desk=geometry.targets.desk[key];
    const panel=geometry.targets.board[key];
    const height=desk ? .046 : {crime:.064,data:.061,investigators:.058}[key];
    const shape=new TextGeometry(String(index),{font,size:1,depth:.035,curveSegments:8});
    shape.computeBoundingBox();
    const {min,max}=shape.boundingBox;
    const scale=height/(max.y-min.y);
    shape.translate(-max.x,-min.y,0);
    shape.scale(scale,scale,.10);
    const number=new THREE.Mesh(shape,[face,edge]);
    number.name=`Dossier number - ${key}`;
    if (desk) {
      const [x,,z]=desk.center;
      const angle=THREE.MathUtils.degToRad({risk:-10,news:5,crowd:-7}[key]);
      const local=new THREE.Vector3(.142,.012,.022).applyAxisAngle(new THREE.Vector3(0,1,0),angle);
      number.position.set(x+local.x,desk.center[1]+local.y,z+local.z);
      number.rotation.set(-Math.PI/2,angle,0,"YXZ");
    } else {
      const baseline={crime:2.586,data:1.869,investigators:2.590}[key];
      number.position.set(panel.max[0]-.055,baseline,panel.min[2]+.006);
    }
    scene.add(number);
  });
}

// The objects of the night (objects/story-objects.js) and what they need from the site's chapters.
async function addStoryObjects() {
  const html=await fetch("site/sections.json",{cache:"no-cache"}).then(r=>r.json()).then(d=>d.sections).catch(()=>({}));
  const parse=id=>{ const el=document.createElement("div"); el.innerHTML=html[id]||""; return el; };
  const verdictBoard=parse("verdict").querySelector("#verdict-board");
  storyObjects=createStoryObjects(scene,{reduceMotion,polaroids:geometry.targets.board,board:verdictBoard});
  const chapterStamp=id=>parse(id).querySelector(".chapter > .stamp")?.textContent.trim();
  const finalStamp=id=>verdictBoard?.querySelector(`[data-card="${id}"] .stamp`)?.textContent.trim();
  stampTexts={
    chapters:Object.fromEntries(["risk","news","crowd"].map(id=>[id,chapterStamp(id)])),
    verdict:Object.fromEntries(["risk","news","crowd"].map(id=>[id,finalStamp(id)])),
  };
  for (const [key,{view,center,size}] of Object.entries(storyObjects.targets)) {
    if (key!=="clock") lampTarget(view,key,center,size);
  }
  for (const [view,pose] of Object.entries(storyObjects.poses)) {
    geometry.poses[view]=pose;
    lampTarget("seat",view,pose.focus,[.5,.5,.5],true);
  }
  // In front of each new view, the object that opens its dossier.
  lampTarget("lineup","parade",[3.1,1.2,-.6],[.2,1.6,3.2],true);
  lampTarget("witness","witnessChair",[2.6,.7,1.75],[.6,1.2,.6],true);
  lampTarget("safe","vault",[-2.95,.4,2.3],[.6,.8,.7],true);
  for (const id of ["exhibit-l","exhibit-m","exhibit-o","exhibit-k"]) pins[id]=storyObjects.cardPin(id);
}

async function loadRoomAssets(loader, progress) {
  const fractions=[0,0,0];
  const report=(index,value)=>{
    fractions[index]=value;
    progress.value=5+fractions.reduce((sum,fraction)=>sum+fraction,0)*25;
  };
  return Promise.all(["room","print","fixture"].map(async (asset,index)=>{
    const result=await loader.loadAsync(`media/${asset}.glb`,event=>{
      if (event.lengthComputable) report(index,.9*Math.min(1,event.loaded/event.total));
    });
    report(index,1);
    return result;
  }));
}

async function loadRoom(progress) {
  Object.assign(base,poseFor("seat"));
  try {
    renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:"high-performance"});
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.NoToneMapping;
    resize();
    const loader=new GLTFLoader();
    const [roomAsset,printAsset,fixtureAsset]=await loadRoomAssets(loader,progress);
    progress.value=85;
    const labelsToReplace = [];
    roomAsset.scene.traverse(obj => { if (obj.userData.label) labelsToReplace.push(obj); });
    labelsToReplace.forEach(obj=>obj.removeFromParent());
    const board=roomAsset.scene.getObjectByName("Web_atlas_-_board") || roomAsset.scene.getObjectByName("Web atlas - board");
    if (board?.isMesh) removeBakedThreads(board);
    // The suspect polaroids get new photos and captions (objects/suspect-photos.js): the old
    // silhouettes and the small printed captions under them go.
    const oldSuspectPrint=/^(RISK|NEWS|CROWD|ILLUMINATIS|TIME|FILINGS|VOLUME|DISMISSED|(RISK|NEWS|CROWD)_(shoulders|head|light_across_profile)|Creased_fedora|Dark_rimmed_glasses|(Face|Coat)_in_the_crowd\d*|Eye|Pupil)$/;
    const oldSuspectObjects=[];
    for (const asset of [roomAsset,printAsset]) asset.scene.traverse(obj=>{
      if (obj.isMesh && oldSuspectPrint.test(obj.name.replace(/ /g,"_"))) oldSuspectObjects.push(obj);
    });
    oldSuspectObjects.forEach(obj=>obj.removeFromParent());
    const model = new THREE.Group();
    model.add(roomAsset.scene,printAsset.scene);
    const staticModel=mergeStatic(model);
    scene.add(staticModel);
    addBoardFixture(fixtureAsset.scene);
    addDossierNumbers();
    addSuspectPhotos(scene,geometry.targets.board).then(()=>{ dirty=true; });
    deskProps=createDeskProps(scene,reduceMotion);
    lampTarget("desk","verdict",deskProps.folderTarget.center,deskProps.folderTarget.size);
    lampTarget("desk","envelopes",[.07,.97,1.445],[.52,.02,.22]);
    await addStoryObjects();
    const found=new Set();
    staticModel.traverse(obj=>{
      const material=obj.material;
      if (material?.emissiveMap && material.name.startsWith("Room lightmap / ") && !found.has(material)) {
        found.add(material);
        material.map=material.emissiveMap;
        material.color.setRGB(.31,.31,.31);
        lampMaterials.push({material,lit:material.emissiveMap,dark:null});
      }
    });
    commit("seat");
    updateBoardLight(performance.now());
    updateCamera();
    await renderer.compileAsync(scene,camera);
    ready=true;
    render(performance.now());
    // Test hook for screenshots (only with ?debug in the URL).
    if (new URLSearchParams(location.search).has("debug")) {
      window.nightShift={THREE,scene,camera,base,go,goToStop,openDossier,move,poseFor,redraw:()=>{ dirty=true; }};
    }
    return true;
  } catch(error) {
    console.error(error);
    renderer?.dispose();
    return false;
  }
}

const entry=document.querySelector("#entry");
const startButton=document.querySelector("#start");
const roomProgress=document.querySelector("#room-progress");
const entryError=document.querySelector("#entry-error");
startButton.addEventListener("click",async ()=>{
  if (!entryError.hidden) {
    location.reload();
    return;
  }
  startButton.hidden=true;
  roomProgress.hidden=false;
  roomProgress.value=5;
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const [loaded]=await Promise.all([
    loadRoom(roomProgress),
    new Promise(resolve=>setTimeout(resolve,350))
  ]);
  if (!loaded) {
    roomProgress.hidden=true;
    entryError.textContent=location.protocol==="file:"
      ? "Open Night Shift through a local web server. See README.md."
      : "The room couldn’t load. Reload to try again.";
    entryError.hidden=false;
    startButton.textContent="Reload";
    startButton.hidden=false;
    startButton.focus();
    return;
  }
  roomProgress.value=100;
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  room.inert=false;
  entry.hidden=true;
  try {
    await startStory();
  } catch(error) {
    console.error(error);
    status.textContent="The investigation could not start.";
    document.querySelector('[data-view="seat"]').focus({preventScroll:true});
  }
});
