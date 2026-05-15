import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const canvas = document.querySelector("#plantCanvas");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x061115);
scene.fog = new THREE.Fog(0x061115, 34, 96);

const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);
camera.position.set(22, 16, 26);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 2, 0);
controls.maxDistance = 115;
controls.minDistance = 5;

const dims = {
  riverWidth: 75,
  modelRiverWidth: 30,
  intakeWellDia: 4,
  intakeWellDepth: 6.5,
  intakePipeDia: 0.8,
  jackWellDia: 7.95,
  jackWellDepth: 17.5,
  risingMainDia: 1.2,
};

const colors = {
  water: 0x23b7d7,
  waterLight: 0x7febff,
  concrete: 0xc9d0c8,
  concreteDark: 0x87918b,
  earth: 0x9d6f42,
  bank: 0x668457,
  pipe: 0x53656b,
  steel: 0xd8e3e0,
  accent: 0xf0bd53,
};

let waterRunning = true;
let cutaway = false;
const clickable = [];
const labels = [];
const waterParticles = [];
const clock = new THREE.Clock();

function makeMat(color, roughness = 0.72, metalness = 0.02, transparent = false, opacity = 1) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    transparent,
    opacity,
  });
}

const materials = {
  water: makeMat(colors.water, 0.25, 0, true, 0.72),
  waterDeep: makeMat(0x116b8a, 0.38, 0, true, 0.68),
  concrete: makeMat(colors.concrete),
  concreteDark: makeMat(colors.concreteDark),
  earth: makeMat(colors.earth),
  bank: makeMat(colors.bank),
  pipe: makeMat(colors.pipe, 0.48, 0.18),
  steel: makeMat(colors.steel, 0.42, 0.3),
  glass: makeMat(colors.waterLight, 0.16, 0, true, 0.34),
  accent: makeMat(colors.accent, 0.45, 0.04),
};

scene.add(new THREE.HemisphereLight(0xd7fbff, 0x28351f, 1.9));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(12, 24, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun);

function addBox(name, size, position, material, cast = true, receive = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.name = name;
  mesh.position.set(...position);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  scene.add(mesh);
  return mesh;
}

function addCylinder(name, radiusTop, radiusBottom, height, position, material, radial = 64, openEnded = false) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radial, 1, openEnded),
    material,
  );
  mesh.name = name;
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

function addPipe(name, radius, length, position, rotationZ, material) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 40), material);
  mesh.name = name;
  mesh.rotation.z = Math.PI / 2 + rotationZ;
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

function addOpenTank(name, size, position, material = materials.concrete) {
  const group = new THREE.Group();
  group.name = name;
  const [width, height, depth] = size;
  const wall = 0.18;
  const parts = [
    [[width, wall, depth], [0, -height / 2, 0]],
    [[wall, height, depth], [-width / 2, 0, 0]],
    [[wall, height, depth], [width / 2, 0, 0]],
    [[width, height, wall], [0, 0, -depth / 2]],
    [[width, height, wall], [0, 0, depth / 2]],
  ];

  for (const [partSize, partPosition] of parts) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...partSize), material.clone());
    mesh.position.set(...partPosition);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  const water = new THREE.Mesh(
    new THREE.BoxGeometry(width - wall * 2, 0.12, depth - wall * 2),
    materials.water.clone(),
  );
  water.position.y = height * 0.14;
  group.add(water);
  group.position.set(...position);
  scene.add(group);
  return group;
}

function addRingWell(name, outerRadius, innerRadius, height, position) {
  const group = new THREE.Group();
  group.name = name;
  const outer = new THREE.Mesh(
    new THREE.CylinderGeometry(outerRadius, outerRadius, height, 80, 1, true),
    materials.concrete.clone(),
  );
  const innerWater = new THREE.Mesh(
    new THREE.CylinderGeometry(innerRadius, innerRadius, 0.16, 80),
    materials.water,
  );
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(outerRadius, outerRadius, 0.25, 80),
    materials.concreteDark,
  );

  outer.castShadow = true;
  outer.receiveShadow = true;
  innerWater.position.y = height * 0.18;
  floor.position.y = -height / 2;

  group.add(outer, innerWater, floor);
  group.position.set(...position);
  scene.add(group);
  clickable.push(group);
  return { group, outer, innerWater, floor };
}

function addTextLabel(text, position, color = "#edf8f8") {
  const canvas2d = document.createElement("canvas");
  const ctx = canvas2d.getContext("2d");
  canvas2d.width = 512;
  canvas2d.height = 128;
  ctx.fillStyle = "rgba(7, 19, 25, 0.82)";
  ctx.strokeStyle = "rgba(110, 227, 255, 0.45)";
  ctx.lineWidth = 4;
  roundRect(ctx, 12, 18, 488, 82, 18);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = "700 34px Inter, Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 60);

  const texture = new THREE.CanvasTexture(canvas2d);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
  sprite.position.set(...position);
  sprite.scale.set(5.8, 1.45, 1);
  scene.add(sprite);
  labels.push(sprite);
  return sprite;
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function buildScene() {
  addBox("river bed", [40, 0.8, 11], [-3, -0.45, 0], materials.earth, false, true);
  addBox("river water", [23, 0.32, 10.5], [-9, 0.05, 0], materials.waterDeep, false, true);
  addBox("sloped river bank", [18, 1.8, 11], [12, 0.18, 0], materials.bank, false, true).rotation.z = -0.12;
  addBox("plant ground", [92, 0.22, 18], [29, -0.57, 0], materials.bank, false, true);
  addBox("walkway bank", [42, 0.12, 0.45], [0, 0.62, -5.6], materials.concreteDark, false, true);

  const intake = addRingWell("intake well", 1.65, 1.24, dims.intakeWellDepth / 1.2, [-17, 2.05, 0]);
  addBox("intake screen 1", [0.12, 2.2, 0.08], [-17.95, 1.6, -0.85], materials.steel);
  addBox("intake screen 2", [0.12, 2.2, 0.08], [-17.95, 1.6, 0], materials.steel);
  addBox("intake screen 3", [0.12, 2.2, 0.08], [-17.95, 1.6, 0.85], materials.steel);

  const pipe = addPipe("gravity intake pipe", 0.36, dims.modelRiverWidth, [-1.4, 0.8, 0], -0.035, materials.pipe);
  const pipeWater = addPipe("water inside gravity main", 0.24, dims.modelRiverWidth - 0.4, [-1.4, 0.81, 0], -0.035, materials.glass);

  const jack = addRingWell("jack well", 2.85, 2.32, dims.jackWellDepth / 1.7, [14.5, 4.2, 0]);
  jack.group.scale.y = 1.08;
  const pumpHouse = addBox(
    "pump house",
    [5.5, 2.25, 5.5],
    [14.5, 11.2, 0],
    materials.concrete.clone(),
    true,
    true,
  );
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.35, 1.3, 4), materials.accent);
  roof.name = "corrugated G.I. roof";
  roof.position.set(14.5, 13.05, 0);
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  scene.add(roof);

  addBox("pump platform", [6.6, 0.32, 6.6], [14.5, 9.78, 0], materials.concreteDark);
  const turbine = addCylinder("turbine pump", 0.42, 0.42, 7.6, [14.5, 5.95, 0], materials.steel, 32);
  const motor = addBox("electric motor", [1.45, 0.9, 1.1], [14.5, 10.55, 0], materials.steel);
  const shaft = addCylinder("impeller shaft", 0.12, 0.12, 5.5, [14.5, 7.65, 0], materials.accent, 24);
  shaft.rotation.x = 0;

  const rising = addPipe("rising main to aeration", 0.48, 8.8, [18.7, 10.6, 0], -0.02, materials.pipe);
  rising.rotation.z = Math.PI / 2 - 0.25;
  rising.rotation.y = 0.12;

  addTreatmentUnits();

  addTextLabel("River flow", [-18, 3.2, -4.2], "#7febff");
  addTextLabel("Intake well", [-17, 6.6, 3.7]);
  addTextLabel("0.8 m RCC gravity main", [-1.4, 2.5, 3.6]);
  addTextLabel("Jack well + pump house", [14.5, 14.9, 4.4]);
  addTextLabel("Rising main to aeration", [22.5, 12.3, 3.5]);
  addTextLabel("Aeration fountain", [30, 8.9, 3.5]);
  addTextLabel("Flash mixer", [39, 5.8, 3.3]);
  addTextLabel("Clariflocculator", [49, 6.4, 4.4]);
  addTextLabel("Rapid sand filter", [62, 5.6, 4.1]);
  addTextLabel("Chlorination + sump", [74, 5.3, 4.4]);
  addTextLabel("ESR & distribution", [86, 13, 3.8]);

  createWaterParticles();
  makeArrow([-20, 0.75, -3.9], [-13, 0.75, -3.9], colors.waterLight);
  makeArrow([-12, 0.95, 0], [11, 1.2, 0], colors.waterLight);
  makeArrow([15.2, 4.8, 0], [15.2, 10.4, 0], colors.waterLight);
  makeArrow([17.2, 10.3, 0], [25.5, 8.1, 0], colors.waterLight);

  pipe.userData.cutawayTarget = pipeWater;
  intake.outer.userData.isWall = true;
  jack.outer.userData.isWall = true;
  pumpHouse.userData.isWall = true;
}

function addTreatmentUnits() {
  addPipe("rising main extension", 0.3, 8, [22.6, 8.5, 0], -0.18, materials.pipe);

  const aeration = addCylinder("aeration fountain basin", 2.6, 2.6, 1.3, [30, 1.0, 0], materials.concrete, 72);
  aeration.scale.y = 0.45;
  addCylinder("aeration central column", 0.42, 0.42, 3.4, [30, 2.45, 0], materials.concrete, 32);
  for (let i = 0; i < 10; i += 1) {
    const angle = (i / 10) * Math.PI * 2;
    const spray = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 2.2, 10),
      materials.glass.clone(),
    );
    spray.position.set(30 + Math.cos(angle) * 0.95, 3.9, Math.sin(angle) * 0.95);
    spray.rotation.z = Math.PI / 2.8;
    spray.rotation.y = -angle;
    scene.add(spray);
  }

  addPipe("aeration to flash mixer", 0.24, 6.2, [34.3, 1.35, 0], 0, materials.pipe);

  const flash = addOpenTank("flash mixer tank", [3.2, 3.2, 3.2], [38.6, 1.6, 0]);
  addCylinder("flash mixer shaft", 0.09, 0.09, 2.5, [38.6, 2.2, 0], materials.accent, 16);
  const bladeA = addBox("flash mixer blade a", [1.45, 0.08, 0.16], [38.6, 1.55, 0], materials.steel);
  const bladeB = addBox("flash mixer blade b", [0.16, 0.08, 1.45], [38.6, 1.55, 0], materials.steel);
  flash.userData.rotatingParts = [bladeA, bladeB];

  addPipe("flash mixer to clariflocculator", 0.24, 5.9, [43.1, 1.35, 0], 0, materials.pipe);

  const clarifier = addOpenTank("clariflocculator sedimentation basin", [8.2, 2.4, 5.2], [49.6, 1.25, 0]);
  for (let i = 0; i < 6; i += 1) {
    addBox(`clariflocculator baffle ${i + 1}`, [0.12, 1.75, 4.6], [46.4 + i * 1.25, 1.55, 0], materials.concreteDark);
  }
  addCylinder("flocculator paddle shaft", 0.08, 0.08, 4.4, [49.6, 2.4, 0], materials.accent, 16).rotation.x = Math.PI / 2;
  for (let i = 0; i < 3; i += 1) {
    addBox(`slow mixing paddle ${i + 1}`, [0.12, 1.5, 0.18], [48.4 + i * 1.2, 2.4, 0], materials.steel);
  }

  addPipe("clarifier to rapid sand filter", 0.24, 6.6, [56.9, 1.32, 0], 0, materials.pipe);

  const filter = addOpenTank("rapid sand filter tank", [5.2, 3.4, 4.6], [62.6, 1.7, 0]);
  addBox("filter gravel support layer", [4.55, 0.25, 3.9], [62.6, 0.35, 0], materials.concreteDark);
  addBox("filter coarse gravel", [4.55, 0.26, 3.9], [62.6, 0.68, 0], materials.earth);
  addBox("filter fine sand", [4.55, 0.55, 3.9], [62.6, 1.08, 0], makeMat(0xd5c389, 0.9, 0));
  addBox("filter water layer", [4.55, 0.2, 3.9], [62.6, 1.62, 0], materials.water);
  addPipe("filter underdrain", 0.1, 4.2, [62.6, 0.23, 0], 0, materials.pipe);

  addPipe("filter to chlorination chamber", 0.22, 6.2, [68.4, 1.18, 0], 0, materials.pipe);

  const chlorination = addOpenTank("chlorination contact chamber", [4.1, 2.6, 3.6], [72.5, 1.25, 0]);
  addBox("chlorine dosing pipe", [0.16, 2.6, 0.16], [71.4, 3.0, 0], materials.accent);
  for (let i = 0; i < 3; i += 1) {
    addBox(`contact baffle ${i + 1}`, [0.12, 1.9, 3.1], [71.4 + i * 1.05, 1.5, 0], materials.concreteDark);
  }

  addPipe("chlorination to sump", 0.22, 4.8, [76.7, 1.18, 0], 0, materials.pipe);
  addCylinder("treated water sump well", 2.3, 2.3, 2.8, [80.3, 1.25, 0], materials.concrete, 72, true);
  addCylinder("treated water in sump", 1.85, 1.85, 0.16, [80.3, 2.2, 0], materials.water, 72);

  addPipe("sump to ESR pumping main", 0.22, 8.5, [84.4, 4.8, 0], -0.62, materials.pipe);
  addCylinder("elevated service reservoir tank", 2.6, 2.6, 2.2, [90, 11.5, 0], materials.concrete, 64);
  addCylinder("water in ESR", 2.25, 2.25, 0.14, [90, 12.35, 0], materials.water, 64);
  for (const z of [-1.8, 1.8]) {
    addBox("ESR column", [0.28, 8.5, 0.28], [88.5, 6.6, z], materials.concreteDark);
    addBox("ESR column", [0.28, 8.5, 0.28], [91.5, 6.6, z], materials.concreteDark);
  }
  addPipe("distribution pipe to city", 0.18, 9, [96.2, 10.8, 0], 0, materials.pipe);
}

function makeArrow(from, to, color) {
  const start = new THREE.Vector3(...from);
  const end = new THREE.Vector3(...to);
  const direction = end.clone().sub(start);
  const arrow = new THREE.ArrowHelper(direction.clone().normalize(), start, direction.length(), color, 1, 0.45);
  scene.add(arrow);
}

function createWaterParticles() {
  const paths = [
    { start: new THREE.Vector3(-20, 0.7, -2.8), end: new THREE.Vector3(-16, 0.78, -1.2), count: 18 },
    { start: new THREE.Vector3(-14.8, 0.92, 0), end: new THREE.Vector3(11.2, 1.16, 0), count: 46 },
    { start: new THREE.Vector3(14.5, 4.7, 0), end: new THREE.Vector3(14.5, 10.1, 0), count: 24 },
    { start: new THREE.Vector3(16.8, 10.25, 0), end: new THREE.Vector3(25, 8.3, 0), count: 22 },
    { start: new THREE.Vector3(26.5, 3.7, 0), end: new THREE.Vector3(33.2, 1.4, 0), count: 20 },
    { start: new THREE.Vector3(35.4, 1.35, 0), end: new THREE.Vector3(58.8, 1.28, 0), count: 42 },
    { start: new THREE.Vector3(60.2, 1.65, 0), end: new THREE.Vector3(64.8, 0.45, 0), count: 24 },
    { start: new THREE.Vector3(65.5, 1.18, 0), end: new THREE.Vector3(82.4, 1.18, 0), count: 38 },
    { start: new THREE.Vector3(82.5, 2.4, 0), end: new THREE.Vector3(90, 11.6, 0), count: 24 },
    { start: new THREE.Vector3(92, 10.8, 0), end: new THREE.Vector3(100, 10.8, 0), count: 18 },
  ];

  for (const path of paths) {
    for (let i = 0; i < path.count; i += 1) {
      const particle = new THREE.Mesh(
        new THREE.SphereGeometry(0.095, 12, 12),
        makeMat(colors.waterLight, 0.18, 0, true, 0.9),
      );
      particle.userData = {
        start: path.start,
        end: path.end,
        phase: i / path.count,
        speed: 0.12 + Math.random() * 0.08,
        bob: Math.random() * Math.PI * 2,
      };
      scene.add(particle);
      waterParticles.push(particle);
    }
  }
}

function updateWater(delta) {
  for (const p of waterParticles) {
    if (waterRunning) p.userData.phase = (p.userData.phase + delta * p.userData.speed) % 1;
    const pos = p.userData.start.clone().lerp(p.userData.end, p.userData.phase);
    pos.y += Math.sin(clock.elapsedTime * 6 + p.userData.bob) * 0.045;
    pos.z += Math.sin(clock.elapsedTime * 4 + p.userData.bob) * 0.08;
    p.position.copy(pos);
  }
}

function setCutaway(enabled) {
  cutaway = enabled;
  scene.traverse((node) => {
    if (node.isMesh && node.userData.isWall) {
      node.material.opacity = enabled ? 0.38 : 1;
      node.material.transparent = enabled;
      node.material.needsUpdate = true;
    }
  });
  document.querySelector("#cutawayBtn").classList.toggle("active", enabled);
}

function focusInitialUnit() {
  document.querySelector("#detailView").classList.add("is-open");
  onResize();
  animateCamera(new THREE.Vector3(21, 16, 24), new THREE.Vector3(1, 4, 0));
  document.querySelector("#unitTitle").textContent = "Initial Intake Arrangement";
  document.querySelector("#unitCopy").textContent =
    "The 3D model follows raw water from the river bed into the intake well, through the sloped RCC gravity main, into the jack well, and upward through the turbine pump to the rising main.";
  document.querySelector(".viewer-wrap").scrollIntoView({ behavior: "smooth", block: "start" });
}

function focusOverview() {
  document.querySelector("#overviewDiagram").scrollIntoView({ behavior: "smooth", block: "start" });
  animateCamera(new THREE.Vector3(52, 34, 45), new THREE.Vector3(40, 5, 0));
}

function focusFullPlant() {
  document.querySelector("#detailView").classList.add("is-open");
  onResize();
  animateCamera(new THREE.Vector3(58, 32, 42), new THREE.Vector3(38, 5, 0));
  document.querySelector("#unitTitle").textContent = "Complete 3D Plant View";
  document.querySelector("#unitCopy").textContent =
    "This is the movable 3D version of the complete process: intake, pumping, aeration, flash mixing, clarification, rapid sand filtration, chlorination, sump, ESR and distribution.";
  document.querySelector(".viewer-wrap").scrollIntoView({ behavior: "smooth", block: "start" });
}

function focusFiltration() {
  document.querySelector("#detailView").classList.add("is-open");
  onResize();
  animateCamera(new THREE.Vector3(70, 14, 18), new THREE.Vector3(66, 2, 0));
  document.querySelector("#unitTitle").textContent = "Filtration & Disinfection Process";
  document.querySelector("#unitCopy").textContent =
    "After clarification, water enters the rapid sand filter. The model shows water above the bed, fine sand, coarse gravel, underdrain pipe, chlorination contact chamber and treated-water sump.";
  document.querySelector(".viewer-wrap").scrollIntoView({ behavior: "smooth", block: "start" });
}

function animateCamera(targetPosition, targetLookAt) {
  const startPos = camera.position.clone();
  const startTarget = controls.target.clone();
  const startTime = performance.now();
  const duration = 900;

  function step(now) {
    const t = Math.min((now - startTime) / duration, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    camera.position.lerpVectors(startPos, targetPosition, eased);
    controls.target.lerpVectors(startTarget, targetLookAt, eased);
    if (t < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function onResize() {
  const rect = canvas.parentElement.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return;
  renderer.setSize(rect.width, rect.height, false);
  camera.aspect = rect.width / rect.height;
  camera.updateProjectionMatrix();
}

function animate() {
  const delta = Math.min(clock.getDelta(), 0.04);
  updateWater(delta);
  scene.traverse((node) => {
    if (node.name.includes("blade") || node.name.includes("paddle")) {
      node.rotation.y += delta * 1.4;
    }
  });
  controls.update();
  labels.forEach((label) => label.quaternion.copy(camera.quaternion));
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

document.querySelector("#focusBtn").addEventListener("click", focusFullPlant);
document.querySelector("#overviewBtn").addEventListener("click", focusOverview);
document.querySelector("#initialUnit").addEventListener("click", () => {
  focusInitialUnit();
  setCutaway(true);
});
document.querySelector("#initialUnit").addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    focusInitialUnit();
    setCutaway(true);
  }
});
document.querySelector("#backToFlowBtn").addEventListener("click", () => {
  focusOverview();
});
document.querySelector("#resetCameraBtn").addEventListener("click", focusInitialUnit);
document.querySelector("#fullPlantBtn").addEventListener("click", focusFullPlant);
document.querySelector("#filterBtn").addEventListener("click", focusFiltration);
document.querySelector("#playPauseBtn").addEventListener("click", (event) => {
  waterRunning = !waterRunning;
  event.currentTarget.textContent = waterRunning ? "Pause flow" : "Play flow";
  event.currentTarget.classList.toggle("active", !waterRunning);
});
document.querySelector("#cutawayBtn").addEventListener("click", () => setCutaway(!cutaway));

buildScene();
onResize();
focusFullPlant();
window.addEventListener("resize", onResize);
animate();
