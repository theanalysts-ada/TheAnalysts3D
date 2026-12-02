import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { FontLoader } from "three/addons/loaders/FontLoader.js";
import { TextGeometry } from "three/addons/geometries/TextGeometry.js";
import digitFont from "./dossier-digits.json";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { drawPdfPage, loadPdf, watchPdfPage } from "./pdf-reader.js";

const room = document.querySelector("#room");
const viewport = document.querySelector("#viewport");
const canvas = document.querySelector("#scene");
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
  risk:"Open Risk", news:"Open News", crowd:"Open The Crowd", illuminatis:"Open Illuminatis", investigators:"Open Investigators",
  deskLamp:"Desk lamp", boardLamp:"Board lamp" };
const headers = { seat:"Seated view", board:"Evidence board", desk:"Desk files" };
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
let pdfTask = null;
let pdfDocument = null;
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
const targets = Object.fromEntries(Object.keys(headers).map(key=>[key,getTargets(key)]));
function lampTarget(view,key,center,size) {
  const position=vec(center);
  const dimensions=vec(size);
  targets[view].push({
    key, center:position, point:position.clone().add(vec([0,0,.053])),
    extent:dimensions, box:new THREE.Box3().setFromCenterAndSize(position,dimensions)
  });
}
lampTarget("seat","deskLamp",[-.8182,1.3958,.8647],[.19,.16,.18]);
lampTarget("board","boardLamp",[.65,3.005,-3.153],[1.51,.108,.13]);

function mergeStatic(world) {
  const pool = new Map();
  world.updateMatrixWorld(true);
  world.traverse(mesh => {
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const g = mesh.geometry.clone();
    for (const name of Object.keys(g.attributes)) {
      if (!["position","normal","uv"].includes(name)) g.deleteAttribute(name);
    }
    g.applyMatrix4(mesh.matrixWorld);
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
    button.hidden = !ready || !!flight || framing || point.z > 1 || Math.abs(point.x) > .98 || Math.abs(point.y) > .98;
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
    } else if (view==="seat") button.dataset.view=key;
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
  if (!ready || flight || framing || dialog.open) return;
  canvas.style.cursor=hit(event)?"pointer":"default";
});
canvas.addEventListener("click",event=>{
  if (!ready || flight || framing || dialog.open) return;
  const key=hit(event);
  if (!key) return;
  if (key.endsWith("Lamp")) activateLamp(key);
  else if (view==="seat") go(key);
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

function closeUp(target,anchor) {
  const vfov = 32;
  const normal = target === "desk" ? vec([0,.955,.297]) : vec([0,.015,1]);
  const height = target === "desk" ? anchor.extent.z : anchor.extent.y;
  const width = anchor.extent.x;
  const fit = Math.max(height,width/1.6) / (2 * Math.tan(THREE.MathUtils.degToRad(vfov/2)) * .83);
  const position = anchor.center.clone().addScaledVector(normal,Math.max(.64,fit));
  return {position,focus:anchor.center.clone(),vfov};
}

function updateBookButtons() {
  prevPage.disabled=!pdfDocument || wantedPage<=1;
  nextPage.disabled=!pdfDocument || wantedPage>=pdfDocument.numPages;
}

async function turnPage(number, animate=true) {
  if (!pdfDocument || !dialog.open || number<1 || number>pdfDocument.numPages) return;
  const version=++pageVersion;
  const current=()=>version===pageVersion && dialog.open;
  const direction=number>=pageNumber?1:-1;
  wantedPage=number;
  updateBookButtons();
  try {
    const sheet=await drawPdfPage(pdfDocument,number,pages,current);
    if (!sheet || !current()) return;
    const last=pages.firstElementChild;
    const shouldTurn=animate && last?.matches(".pdf-page") && !reduceMotion.matches;
    if (shouldTurn) {
      const hinge=direction>0?"left center":"right center";
      await last.animate([
        {opacity:1,transform:"rotateY(0deg)",transformOrigin:hinge},
        {opacity:.16,transform:`rotateY(${-direction*47}deg)`,transformOrigin:hinge}
      ],{duration:140,easing:"ease-in"}).finished;
      if (!current()) return;
    }
    pages.replaceChildren(sheet);
    watchPdfPage(sheet);
    reading.scrollTop=0;
    pageNumber=number;
    pagePosition.textContent=`Page ${number} of ${pdfDocument.numPages}`;
    if (shouldTurn) {
      const hinge=direction>0?"right center":"left center";
      sheet.animate([
        {opacity:.38,transform:`rotateY(${direction*37}deg)`,transformOrigin:hinge},
        {opacity:1,transform:"rotateY(0deg)",transformOrigin:hinge}
      ],{duration:210,easing:"ease-out"});
    }
  } catch(error) {
    if (current()) { console.error(error); showPdfError(); }
  }
}

function showPdfError() {
  const error=document.createElement("p");
  error.className="pdf-error";
  error.setAttribute("role","alert");
  error.textContent="The PDF could not be opened.";
  watchPdfPage();
  pages.replaceChildren(error);
}

function separateCloseUp() {
  if (reduceMotion.matches) return Promise.resolve();
  return new Promise(resolve => setTimeout(resolve,340));
}

async function selectFile(key,trigger) {
  if (!labels[key] || dialog.open) return;
  const target=targets.desk.some(item=>item.key===key) ? "desk" : "board";
  if (ready && (view!==target || flight) && !await go(target,true)) return;
  const token=++navigation;
  const anchor=targets[target].find(t=>t.key===key);
  if (ready && anchor) {
    framing=true;
    if (!await move(closeUp(target,anchor),830) || token!==navigation) return;
    await separateCloseUp();
    if (token!==navigation) return;
  }

  closeFocus=trigger;
  pages.replaceChildren();
  pageNumber=wantedPage=1;
  pdfDocument=null;
  updateBookButtons();
  reading.scrollTop=0;
  dialog.setAttribute("aria-label",labels[key]);
  dialog.showModal();
  const version=++dossierVersion;
  const isCurrent=()=>version===dossierVersion && dialog.open;
  try {
    pdfTask=loadPdf(`dossiers/${key}.pdf`);
    const document=await pdfTask.promise;
    if (isCurrent()) {
      pdfDocument=document;
      await turnPage(1,false);
    }
  } catch(error) {
    if (isCurrent()) { console.error(error); showPdfError(); }
  }
}

room.addEventListener("click",event=>{
  const control=event.target.closest("button");
  if(!control)return;
  if(control.dataset.lamp)activateLamp(control.dataset.lamp);
  else if(control.dataset.view)go(control.dataset.view);
  else if(control.dataset.file)selectFile(control.dataset.file,control);
});
document.querySelector("#close-file").addEventListener("click",()=>dialog.close());
prevPage.addEventListener("click",()=>turnPage(wantedPage-1));
nextPage.addEventListener("click",()=>turnPage(wantedPage+1));
dialog.addEventListener("keydown",event=>{
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key!=="ArrowLeft" && event.key!=="ArrowRight") return;
  event.preventDefault();
  turnPage(wantedPage+(event.key==="ArrowRight"?1:-1));
});
dialog.addEventListener("close",()=>{
  ++navigation;
  ++dossierVersion;
  ++pageVersion;
  pdfDocument=null;
  updateBookButtons();
  framing=false;
  const previousTask=pdfTask;
  pdfTask=null;
  previousTask?.destroy().catch(()=>{});
  watchPdfPage();
  pages.replaceChildren();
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
    const model = new THREE.Group();
    model.add(roomAsset.scene,printAsset.scene);
    const staticModel=mergeStatic(model);
    scene.add(staticModel);
    addBoardFixture(fixtureAsset.scene);
    addDossierNumbers();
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
  document.querySelector('[data-view="seat"]').focus({preventScroll:true});
});
