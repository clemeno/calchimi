// PROTOTYPE, throwaway (#8): how do the camera, click-to-move and keyboard movement feel right?
// One scene, every "settle by feel" value is a live control in the panel; "copy settings" dumps them.
import * as THREE from 'three';
import CameraControls from 'camera-controls';
import GUI from 'lil-gui';
import { init, NavMeshQuery } from '@recast-navigation/core';
import { threeToSoloNavMesh, NavMeshHelper } from '@recast-navigation/three';

CameraControls.install({ THREE });
const A = CameraControls.ACTION;
const DEG = THREE.MathUtils.DEG2RAD;

const S = {
	// camera
	minDist: 1.5, maxDist: 8, targetHeight: 1.5, shoulderX: 0.6, shoulderY: 0.2,
	rotateSpeed: 1, dollySpeed: 1, smoothTime: 0.15, draggingSmoothTime: 0.08,
	minPolarDeg: 20, maxPolarDeg: 100, followLag: false,
	wallMode: 'pull-in', roof: true, showNavMesh: false,
	// view
	hFov: 110, vFovMax: 100, dprCap: 1.5,
	// tap vs orbit
	tapMaxMs: 250, tapMaxPx: 8,
	// movement and reach
	speed: 3.5, turnRate: 12, reach: 1.2,
	// keyboard
	keyMode: 'camera', follow: 'stay', behindRate: 3, tankTurnDeg: 150, keyCancelsWalk: true,
	// facing (F / Enter)
	coneDeg: 30, fReach: 1.2, headTurns: true, headMaxYawDeg: 70,
	// phone
	phoneCamera: 'none',
};

// ---------- renderer, camera, scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
document.body.prepend(renderer.domElement);
const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 200);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9cc7e8);
scene.add(new THREE.HemisphereLight(0xffffff, 0x556633, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.8);
sun.position.set(5, 10, 4);
scene.add(sun);

const mat = (color) => new THREE.MeshStandardMaterial({ color, transparent: true });
const box = (w, h, d, x, y, z, color) => {
	const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
	m.position.set(x, y + h / 2, z);
	scene.add(m);
	return m;
};

const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), mat(0x7fae5a));
scene.add(ground, new THREE.GridHelper(40, 40, 0x557744, 0x6a9a4a));

const obstacles = [
	box(1.5, 1.5, 1.5, 2, 0, 4, 0xb08860),
	box(1, 2, 3, -3, 0, -4, 0xb08860),
	box(1, 1, 1, 4, 0, 1, 0xb08860),
];

// walled room centred on (6, -6), 7 x 5, door gap in the south wall
const RX = 6, RZ = -6, RW = 7, RD = 5, WH = 2.6, WT = 0.2, DOOR = 1.4;
const wallColor = 0xe8dcc4;
const walls = [
	box(RW, WH, WT, RX, 0, RZ - RD / 2, wallColor),
	box(WT, WH, RD, RX - RW / 2, 0, RZ, wallColor),
	box(WT, WH, RD, RX + RW / 2, 0, RZ, wallColor),
	box((RW - DOOR) / 2, WH, WT, RX - (RW + DOOR) / 4, 0, RZ + RD / 2, wallColor),
	box((RW - DOOR) / 2, WH, WT, RX + (RW + DOOR) / 4, 0, RZ + RD / 2, wallColor),
];
const roof = box(RW + 0.4, 0.2, RD + 0.4, RX, WH, RZ, 0xa0522d);

// interactables: two Beds side by side, a Setup on a table with a shelf above it, a drying rack
const things = [
	{ name: 'Peppermint bed', mesh: box(1.2, 0.45, 2.4, -4, 0, 2, 0x6b4a2b) },
	{ name: 'Chamomile bed', mesh: box(1.2, 0.45, 2.4, -1.8, 0, 2, 0x6b4a2b) },
	{ name: 'Mortar (Setup)', mesh: box(1.2, 0.9, 0.6, RX, 0, RZ - RD / 2 + 0.4, 0x8a8a8a) },
	{ name: 'Shelf', mesh: box(1.2, 0.08, 0.35, RX, 1.6, RZ - RD / 2 + 0.28, 0x8a5a2b) },
	{ name: 'Drying rack', mesh: box(1.5, 1.6, 0.5, -6, 0, -2, 0xc8a060) },
];
for (const t of things) t.box = new THREE.Box3().setFromObject(t.mesh);
const thingMeshes = things.map((t) => t.mesh);

// ---------- PC: capsule body, head with a nose ----------
const pc = new THREE.Group();
const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.9), mat(0x3b6fd8));
body.position.y = 0.75;
const head = new THREE.Group();
head.position.y = 1.62;
head.add(new THREE.Mesh(new THREE.SphereGeometry(0.2), mat(0xf0c8a0)));
const nose = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.14), mat(0xd04040));
nose.position.z = 0.2;
head.add(nose);
pc.add(body, head);
pc.position.set(0, 0, 8);
scene.add(pc);
let pcYaw = Math.PI; // facing -Z, towards the scene
let yawGoal = pcYaw;

const marker = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.35, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
marker.visible = false;
scene.add(marker);

// ---------- navmesh ----------
await init();
scene.updateMatrixWorld();
const navInput = [ground, ...obstacles, ...walls, ...thingMeshes.filter((m) => m !== things[3].mesh)];
const { success, navMesh } = threeToSoloNavMesh(navInput, {
	cs: 0.1, ch: 0.1, walkableRadius: 3, walkableHeight: 18, walkableClimb: 2,
});
if (!success) throw new Error('navmesh generation failed');
const query = new NavMeshQuery(navMesh);
const navHelper = new NavMeshHelper(navMesh);
navHelper.position.y = 0.02;
scene.add(navHelper);
// y extent stays below the 0.45 m Bed tops, so clicks never snap onto an obstacle's top island
const halfExtents = { x: 3, y: 0.25, z: 3 };
const snap = (x, z) => query.findClosestPoint({ x, y: 0, z }, { halfExtents });
{
	const p = snap(pc.position.x, pc.position.z).point;
	pc.position.set(p.x, p.y, p.z);
}

// ---------- camera controls ----------
const controls = new CameraControls(camera, renderer.domElement);
controls.mouseButtons.left = A.ROTATE;
controls.mouseButtons.right = A.ROTATE;
controls.mouseButtons.middle = A.DOLLY;
controls.mouseButtons.wheel = A.DOLLY;
controls.touches.one = A.TOUCH_ROTATE;
controls.touches.two = A.TOUCH_DOLLY;
controls.touches.three = A.NONE;
controls.setLookAt(pc.position.x, 3, pc.position.z + 4, pc.position.x, S.targetHeight, pc.position.z, false);

const applyCamera = () => {
	controls.minDistance = S.minDist;
	controls.maxDistance = S.maxDist;
	controls.azimuthRotateSpeed = controls.polarRotateSpeed = S.rotateSpeed;
	controls.dollySpeed = S.dollySpeed;
	controls.smoothTime = S.smoothTime;
	controls.draggingSmoothTime = S.draggingSmoothTime;
	controls.minPolarAngle = S.minPolarDeg * DEG;
	controls.maxPolarAngle = S.maxPolarDeg * DEG;
	if (!phoneOpen || S.phoneCamera === 'none') controls.setFocalOffset(S.shoulderX, S.shoulderY, 0, true);
	roof.visible = S.roof;
	navHelper.visible = S.showNavMesh;
	const occluders = [...walls, ...obstacles, ...(S.roof ? [roof] : [])];
	controls.colliderMeshes = S.wallMode === 'pull-in' ? [ground, ...occluders] : [ground];
	for (const m of occluders) m.material.opacity = 1;
};

const resize = () => {
	renderer.setPixelRatio(Math.min(devicePixelRatio, S.dprCap));
	renderer.setSize(innerWidth, innerHeight, false);
	const aspect = innerWidth / innerHeight;
	// three's fov is vertical: derive it from the horizontal FOV, clamped for portrait screens
	camera.fov = Math.min(2 * Math.atan(Math.tan((S.hFov * DEG) / 2) / aspect) / DEG, S.vFovMax);
	camera.aspect = aspect;
	camera.updateProjectionMatrix();
};
addEventListener('resize', resize);

// ---------- game-ish state ----------
let path = []; // remaining walk waypoints
let walkTarget = null; // thing being walked to, panel opens once in reach
let panelThing = null;
let phoneOpen = false;
let faced = null;
let lastGesture = '-';
let preDist = 0;
const held = new Set();
const panelEl = document.getElementById('panel');
const promptEl = document.getElementById('prompt');
const phoneEl = document.getElementById('phone');

const flatDist = (t) => {
	const b = t.box;
	const x = THREE.MathUtils.clamp(pc.position.x, b.min.x, b.max.x);
	const z = THREE.MathUtils.clamp(pc.position.z, b.min.z, b.max.z);
	return Math.hypot(pc.position.x - x, pc.position.z - z);
};

const openPanel = (t) => {
	panelThing = t;
	panelEl.innerHTML = `<b>${t.name}</b><p>Panel stub. Esc closes; clicking the scene closes it too.</p>`;
	panelEl.style.display = 'block';
};
const closePanel = () => { panelThing = null; panelEl.style.display = 'none'; };
const cancelWalk = () => { path = []; walkTarget = null; marker.visible = false; };

const walkTo = (x, z, target) => {
	const end = snap(x, z);
	if (!end.success) return;
	const { success: ok, path: p } = query.computePath(pc.position, end.point, { halfExtents });
	if (!ok || p.length === 0) return;
	path = p;
	walkTarget = target;
	marker.position.set(end.point.x, end.point.y + 0.03, end.point.z);
	marker.visible = true;
};

const togglePhone = (open) => {
	phoneOpen = open;
	phoneEl.style.display = open ? 'flex' : 'none';
	phoneEl.firstElementChild.innerHTML = open ? '<b>Smartphone</b><p>Settings (stub)</p><p>Q / ! or Esc or E / \\ to holster.</p>' : '';
	controls.enabled = !open;
	if (S.phoneCamera === 'closer') {
		if (open) preDist = controls.distance;
		controls.setFocalOffset(open ? 0.25 : S.shoulderX, open ? 0 : S.shoulderY, 0, true);
		controls.dollyTo(open ? S.minDist : preDist, true);
	}
};

// ---------- pointer: tap vs orbit ----------
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let down = null;
let pointers = 0;
renderer.domElement.addEventListener('pointerdown', (e) => {
	pointers++;
	down = pointers === 1 && e.button === 0 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
});
addEventListener('pointerup', (e) => {
	pointers = Math.max(0, pointers - 1);
	if (!down || phoneOpen) return;
	const ms = performance.now() - down.t;
	const px = Math.hypot(e.clientX - down.x, e.clientY - down.y);
	const isTap = ms <= S.tapMaxMs && px <= S.tapMaxPx;
	lastGesture = `${isTap ? 'TAP' : 'orbit/hold'} ${ms.toFixed(0)} ms ${px.toFixed(0)} px`;
	down = null;
	if (isTap) onTap(e);
});
addEventListener('pointercancel', () => { pointers = Math.max(0, pointers - 1); down = null; });

const onTap = (e) => {
	ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
	raycaster.setFromCamera(ndc, camera);
	const pickables = [...thingMeshes, ...obstacles, ...walls, ground, ...(S.roof ? [roof] : [])];
	const hit = raycaster.intersectObjects(pickables, false)[0];
	if (!hit) return;
	const t = things.find((x) => x.mesh === hit.object);
	closePanel();
	if (t && flatDist(t) <= S.reach) { cancelWalk(); openPanel(t); return; }
	if (t) {
		// aim at the side of the thing nearest the PC
		const p = t.box.clampPoint(pc.position, new THREE.Vector3());
		walkTo(p.x, p.z, t);
		return;
	}
	walkTo(hit.point.x, hit.point.z, null);
};

// ---------- keyboard ----------
const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
addEventListener('keydown', (e) => {
	if (e.target.closest?.('.lil-gui')) return;
	const c = e.code;
	if (['Slash', 'Enter', 'NumpadEnter', 'Backslash', 'NumpadMultiply', ...MOVE_KEYS].includes(c)) e.preventDefault();
	if (e.repeat) { if (MOVE_KEYS.includes(c)) held.add(c); return; }
	if (phoneOpen) {
		if (['KeyQ', 'Slash', 'Escape', 'KeyE', 'Backslash', 'NumpadMultiply'].includes(c)) togglePhone(false);
		return;
	}
	if (MOVE_KEYS.includes(c)) held.add(c);
	if (c === 'KeyQ' || c === 'Slash') togglePhone(true);
	if ((c === 'KeyF' || c === 'Enter' || c === 'NumpadEnter') && faced) { cancelWalk(); openPanel(faced); }
	if (c === 'Escape') {
		if (panelThing) closePanel();
		else if (path.length) cancelWalk();
		else togglePhone(true);
	}
});
addEventListener('keyup', (e) => held.delete(e.code));
addEventListener('blur', () => held.clear());

// ---------- per-frame ----------
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const tmp = new THREE.Vector3();
const look = new THREE.Vector3();
const headPos = new THREE.Vector3();
const fadeRay = new THREE.Raycaster();

const stepKeys = (dt) => {
	const k = (...codes) => (codes.some((c) => held.has(c)) ? 1 : 0);
	const f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown');
	const r = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft');
	if (!f && !r) return false;
	if (path.length) {
		if (!S.keyCancelsWalk) return false;
		cancelWalk();
	}
	let dx, dz;
	if (S.keyMode === 'camera') {
		const az = controls.azimuthAngle;
		const fx = -Math.sin(az), fz = -Math.cos(az); // camera forward on the ground
		dx = fx * f + -fz * r;
		dz = fz * f + fx * r;
		const len = Math.hypot(dx, dz);
		dx /= len; dz /= len;
		yawGoal = Math.atan2(dx, dz);
	} else {
		yawGoal = pcYaw -= r * S.tankTurnDeg * DEG * dt;
		if (!f) return true;
		dx = Math.sin(pcYaw) * f; dz = Math.cos(pcYaw) * f;
	}
	const from = pc.position;
	const start = snap(from.x, from.z);
	// moveAlongSurface slides along walls instead of stopping at them
	const res = query.moveAlongSurface(start.polyRef, from, { x: from.x + dx * S.speed * dt, y: from.y, z: from.z + dz * S.speed * dt });
	if (res.success) pc.position.set(res.resultPosition.x, res.resultPosition.y, res.resultPosition.z);
	return true;
};

const turnToward = (yaw, target, dt) => yaw + wrap(target - yaw) * Math.min(1, S.turnRate * dt);

const stepWalk = (dt) => {
	if (!path.length) return false;
	let budget = S.speed * dt;
	while (budget > 0 && path.length) {
		const p = path[0];
		tmp.set(p.x - pc.position.x, 0, p.z - pc.position.z);
		const d = tmp.length();
		if (d < 1e-3) { pc.position.y = p.y; path.shift(); continue; }
		yawGoal = Math.atan2(tmp.x, tmp.z);
		const s = Math.min(budget, d);
		pc.position.addScaledVector(tmp.normalize(), s);
		pc.position.y = p.y;
		budget -= s;
		if (s === d) path.shift();
	}
	if (walkTarget && flatDist(walkTarget) <= S.reach) {
		const t = walkTarget;
		cancelWalk();
		yawGoal = Math.atan2(t.box.getCenter(tmp).x - pc.position.x, tmp.z - pc.position.z);
		openPanel(t);
	}
	if (!path.length) { walkTarget = null; marker.visible = false; }
	return true;
};

const stepFacing = () => {
	camera.getWorldDirection(look);
	head.getWorldPosition(headPos);
	let best = null, bestAngle = S.coneDeg * DEG;
	for (const t of things) {
		if (flatDist(t) > S.fReach) continue;
		const a = look.angleTo(t.box.getCenter(tmp).sub(headPos));
		if (a <= bestAngle) { best = t; bestAngle = a; }
	}
	faced = best;
	for (const t of things) t.mesh.material.emissive.setHex(t === walkTarget ? 0x804000 : t === faced ? 0x203080 : 0);
	promptEl.style.display = faced && !panelThing && !phoneOpen ? 'block' : 'none';
	if (faced) promptEl.textContent = `[F] ${faced.name}`;
	// head follows the look direction, within a neck limit
	const lookYaw = Math.atan2(look.x, look.z);
	const lookPitch = Math.asin(THREE.MathUtils.clamp(look.y, -1, 1));
	const lim = S.headMaxYawDeg * DEG;
	head.rotation.order = 'YXZ';
	head.rotation.y = S.headTurns ? THREE.MathUtils.clamp(wrap(lookYaw - pcYaw), -lim, lim) : 0;
	head.rotation.x = S.headTurns ? THREE.MathUtils.clamp(-lookPitch, -0.6, 0.6) : 0;
};

const stepFade = () => {
	if (S.wallMode !== 'fade') return;
	const occluders = [...walls, ...obstacles, ...(S.roof ? [roof] : [])];
	for (const m of occluders) m.material.opacity = 1;
	const target = controls.getTarget(tmp);
	const toCam = camera.position.clone().sub(target);
	fadeRay.set(target, toCam.clone().normalize());
	fadeRay.far = toCam.length();
	for (const h of fadeRay.intersectObjects(occluders, false)) h.object.material.opacity = 0.25;
};

// ---------- readout ----------
const stateEl = document.getElementById('state');
let frames = 0, fpsT = 0, fps = 0;
const readout = () => {
	const size = renderer.getDrawingBufferSize(new THREE.Vector2());
	stateEl.textContent = [
		`fps ${fps}   DPR ${renderer.getPixelRatio().toFixed(2)} (device ${devicePixelRatio.toFixed(2)})   buffer ${size.x}x${size.y}`,
		`vFov ${camera.fov.toFixed(1)}°   dist ${controls.distance.toFixed(2)}   az ${(controls.azimuthAngle / DEG).toFixed(0)}°   polar ${(controls.polarAngle / DEG).toFixed(0)}°`,
		`PC ${pc.position.x.toFixed(1)}, ${pc.position.z.toFixed(1)}   ${path.length ? (walkTarget ? `walking → ${walkTarget.name}` : 'walking') : 'idle'}`,
		`faced ${faced?.name ?? '-'}   panel ${panelThing?.name ?? '-'}   phone ${phoneOpen ? 'held' : 'holstered'}`,
		`last gesture ${lastGesture}   keys ${[...held].join(' ') || '-'}`,
	].join('\n');
};

const timer = new THREE.Timer();
renderer.setAnimationLoop((now) => {
	timer.update(now);
	const dt = Math.min(timer.getDelta(), 0.1);
	let keyMoved = false, walked = false;
	if (!phoneOpen) {
		keyMoved = stepKeys(dt);
		walked = stepWalk(dt);
	}
	pcYaw = turnToward(pcYaw, yawGoal, dt);
	pc.rotation.y = pcYaw;
	controls.moveTo(pc.position.x, pc.position.y + S.targetHeight, pc.position.z, S.followLag);
	if ((S.follow === 'behind-on-keys' && keyMoved) || (S.follow === 'behind-always' && (keyMoved || walked))) {
		const az = controls.azimuthAngle;
		controls.rotateAzimuthTo(az + wrap(pcYaw + Math.PI - az) * Math.min(1, S.behindRate * dt), false);
	}
	controls.update(dt);
	stepFade();
	stepFacing();
	renderer.render(scene, camera);
	frames++;
	fpsT += dt;
	if (fpsT >= 0.5) { fps = Math.round(frames / fpsT); frames = 0; fpsT = 0; readout(); }
});

// ---------- tuning panel ----------
const gui = new GUI({ title: 'PROTOTYPE #8 tuning' });
const cam = gui.addFolder('Camera');
cam.add(S, 'minDist', 0.5, 5, 0.1);
cam.add(S, 'maxDist', 2, 20, 0.5);
cam.add(S, 'targetHeight', 0.5, 2.2, 0.05);
cam.add(S, 'shoulderX', -1.5, 1.5, 0.05);
cam.add(S, 'shoulderY', -1, 1, 0.05);
cam.add(S, 'rotateSpeed', 0.2, 3, 0.05).name('orbit sensitivity');
cam.add(S, 'dollySpeed', 0.2, 3, 0.05).name('zoom sensitivity');
cam.add(S, 'smoothTime', 0, 1, 0.01);
cam.add(S, 'draggingSmoothTime', 0, 0.5, 0.01);
cam.add(S, 'minPolarDeg', 0, 90, 1);
cam.add(S, 'maxPolarDeg', 60, 170, 1);
cam.add(S, 'followLag').name('follow with lag');
cam.add(S, 'wallMode', ['pull-in', 'fade', 'none']).name('wall between cam and PC');
cam.add(S, 'roof').name('room roof');
cam.add(S, 'showNavMesh');
cam.onChange(applyCamera);
const view = gui.addFolder('View');
view.add(S, 'hFov', 60, 140, 1).name('horizontal FOV');
view.add(S, 'vFovMax', 50, 140, 1).name('vertical FOV cap (portrait)');
view.add(S, 'dprCap', 0.5, 3, 0.25).name('pixel ratio cap');
// keyboard lock keeps Esc for the game in fullscreen (Chromium only; hold Esc to leave)
view.add({ fullscreen: () => document.documentElement.requestFullscreen?.().then(() => navigator.keyboard?.lock?.(['Escape'])) }, 'fullscreen');
view.onChange(resize);
const tap = gui.addFolder('Tap vs orbit');
tap.add(S, 'tapMaxMs', 50, 800, 10);
tap.add(S, 'tapMaxPx', 1, 40, 1);
const mv = gui.addFolder('Move and reach');
mv.add(S, 'speed', 1, 8, 0.1).name('PC speed m/s');
mv.add(S, 'turnRate', 2, 30, 1).name('PC turn rate');
mv.add(S, 'reach', 0.3, 3, 0.05).name('click reach m');
const keys = gui.addFolder('Keyboard');
keys.add(S, 'keyMode', ['camera', 'tank']).name('movement relative to');
keys.add(S, 'follow', ['stay', 'behind-on-keys', 'behind-always']).name('camera during movement');
keys.add(S, 'behindRate', 0.5, 10, 0.1).name('swing-behind rate');
keys.add(S, 'tankTurnDeg', 45, 360, 5).name('tank turn °/s');
keys.add(S, 'keyCancelsWalk').name('key cancels click walk');
const face = gui.addFolder('Facing (F / Enter)');
face.add(S, 'coneDeg', 5, 90, 1).name('cone half-angle °');
face.add(S, 'fReach', 0.3, 3, 0.05).name('F reach m');
face.add(S, 'headTurns');
face.add(S, 'headMaxYawDeg', 0, 120, 5);
gui.add(S, 'phoneCamera', ['none', 'closer']).name('camera when phone held');
gui.add({ copy: () => prompt('Settings (copy this)', JSON.stringify(S)) }, 'copy').name('copy settings');
if (innerWidth < 700) gui.close();

applyCamera();
resize();
window.proto = { S, things, pc, camera, controls }; // console poking and the smoke test
