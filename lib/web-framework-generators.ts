import { toPlainWebSvg } from "@/lib/svg-sanitizer";
import type { StudioProject } from "@/lib/vector-types";

export interface WebFrameworkCode {
  id: string;
  name: string;
  language: string;
  category: "2d" | "2.5d-3d" | "minimal";
  snippet: string;
  instructions: string;
}

function getSafeName(project: StudioProject): string {
  return project.id.replace(/[^a-zA-Z0-9]/g, "_") || "vector_asset";
}

function getEncodedPlainSvg(project: StudioProject): string {
  return encodeURIComponent(toPlainWebSvg(project.svg));
}

export function generatePhaserCode(project: StudioProject): string {
  const name = getSafeName(project);
  const plain = toPlainWebSvg(project.svg).replace(/`/g, "\\`");
  const size = Math.min(256, project.stats?.targetSize || 128);
  return `// Phaser 3/4 Scene Integration
export class MainScene extends Phaser.Scene {
  preload() {
    const uri = 'data:image/svg+xml;utf8,' + encodeURIComponent(\`${plain}\`);
    this.load.svg('${name}', uri, { width: ${size}, height: ${size} });
  }

  create() {
    this.sprite = this.add.sprite(400, 300, '${name}').setOrigin(0.5, 0.85);
    this.cursors = this.input.keyboard.createCursorKeys();
  }

  update() {
    const speed = 180 / 60;
    if (this.cursors.left.isDown) { this.sprite.x -= speed; this.sprite.setFlipX(true); }
    if (this.cursors.right.isDown) { this.sprite.x += speed; this.sprite.setFlipX(false); }
    if (this.cursors.up.isDown) this.sprite.y -= speed;
    if (this.cursors.down.isDown) this.sprite.y += speed;
    this.sprite.setDepth(this.sprite.y);
  }
}`;
}

export function generatePixiCode(project: StudioProject): string {
  const plain = toPlainWebSvg(project.svg).replace(/`/g, "\\`");
  return `// PixiJS v8 Integration
import { Application, Assets, Sprite } from 'pixi.js';

(async () => {
  const app = new Application();
  await app.init({ width: 800, height: 600, backgroundColor: 0x09090b, antialias: true });
  document.body.appendChild(app.canvas);

  const uri = 'data:image/svg+xml;utf8,' + encodeURIComponent(\`${plain}\`);
  const texture = await Assets.load({ src: uri, loadParser: 'loadTextures' });
  const sprite = new Sprite(texture);
  sprite.anchor.set(0.5, 0.85);
  sprite.position.set(400, 320);
  app.stage.addChild(sprite);
})();`;
}

export function generateThreeJsCode(project: StudioProject): string {
  const plain = toPlainWebSvg(project.svg).replace(/`/g, "\\`");
  return `// Three.js Billboard Sprite Integration
import * as THREE from 'three';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x09090b);
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 2, 6);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const uri = 'data:image/svg+xml;utf8,' + encodeURIComponent(\`${plain}\`);
new THREE.TextureLoader().load(uri, (tex) => {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sprite.scale.set(2.2, 2.2, 1);
  scene.add(sprite);
});

const loop = () => { requestAnimationFrame(loop); renderer.render(scene, camera); };
loop();`;
}

export function generateKaplayCode(project: StudioProject): string {
  const name = getSafeName(project);
  const plain = toPlainWebSvg(project.svg).replace(/`/g, "\\`");
  return `// Kaplay 2D Integration
import kaplay from "kaplay";

const k = kaplay({ width: 640, height: 360, background: [9, 9, 11] });
const uri = 'data:image/svg+xml;utf8,' + encodeURIComponent(\`${plain}\`);
k.loadSprite("${name}", uri);

k.scene("main", () => {
  const actor = k.add([k.sprite("${name}"), k.pos(k.center()), k.anchor("center")]);
  k.onUpdate(() => {
    if (k.isKeyDown("left")) { actor.move(-160, 0); actor.flipX = true; }
    if (k.isKeyDown("right")) { actor.move(160, 0); actor.flipX = false; }
    if (k.isKeyDown("up")) actor.move(0, -160);
    if (k.isKeyDown("down")) actor.move(0, 160);
  });
});
k.go("main");`;
}

export function generateCanvas2DCode(project: StudioProject): string {
  const plain = toPlainWebSvg(project.svg).replace(/`/g, "\\`");
  return `// Zero-Dependency HTML5 Canvas 2D Loop
const canvas = document.createElement('canvas');
canvas.width = 640;
canvas.height = 360;
const ctx = canvas.getContext('2d');
document.body.appendChild(canvas);

const sprite = new Image();
sprite.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(\`${plain}\`);

const actor = { x: 320, y: 180, size: 120, flipX: false };
const keys = {};
window.addEventListener('keydown', (e) => (keys[e.key.toLowerCase()] = true));
window.addEventListener('keyup', (e) => (keys[e.key.toLowerCase()] = false));

function frame() {
  if (keys['arrowleft'] || keys['a']) { actor.x -= 3; actor.flipX = true; }
  if (keys['arrowright'] || keys['d']) { actor.x += 3; actor.flipX = false; }
  if (keys['arrowup'] || keys['w']) actor.y -= 3;
  if (keys['arrowdown'] || keys['s']) actor.y += 3;

  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(actor.x, actor.y);
  if (actor.flipX) ctx.scale(-1, 1);
  ctx.drawImage(sprite, -actor.size / 2, -actor.size / 2, actor.size, actor.size);
  ctx.restore();
  requestAnimationFrame(frame);
}
sprite.onload = frame;`;
}

export function generateStandAloneHtmlGame(project: StudioProject): string {
  const escaped = getEncodedPlainSvg(project);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${project.title} - Interactive Test</title>
  <style>
    body { margin: 0; background: #09090b; color: #e4e4e7; display: grid; place-items: center; min-height: 100vh; font-family: system-ui, sans-serif; }
    canvas { border: 1px solid #27272a; border-radius: 10px; background: #111214; }
  </style>
</head>
<body>
  <canvas id="c" width="640" height="360"></canvas>
  <script>
    const c = document.getElementById('c');
    const ctx = c.getContext('2d');
    const img = new Image();
    img.src = 'data:image/svg+xml;utf8,${escaped}';
    const actor = { x: 320, y: 190, size: 112, flip: false };
    const keys = {};
    addEventListener('keydown', e => keys[e.key.toLowerCase()] = true);
    addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);
    function tick(t) {
      let dx = 0, dy = 0;
      if (keys['a'] || keys['arrowleft']) { dx = -1; actor.flip = true; }
      if (keys['d'] || keys['arrowright']) { dx = 1; actor.flip = false; }
      if (keys['w'] || keys['arrowup']) dy = -1;
      if (keys['s'] || keys['arrowdown']) dy = 1;
      actor.x = Math.max(48, Math.min(592, actor.x + dx * 3));
      actor.y = Math.max(48, Math.min(312, actor.y + dy * 3));
      const bob = (dx || dy) ? Math.sin(t * 0.018) * 4 : Math.sin(t * 0.004) * 1.5;
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, 640, 360);
      ctx.strokeStyle = 'rgba(255,255,255,0.04)';
      for (let x = 0; x < 640; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 360); ctx.stroke(); }
      for (let y = 0; y < 360; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(640, y); ctx.stroke(); }
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath(); ctx.ellipse(actor.x, actor.y + actor.size * 0.44, actor.size * 0.3, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.translate(actor.x, actor.y + bob);
      if (actor.flip) ctx.scale(-1, 1);
      ctx.drawImage(img, -actor.size / 2, -actor.size / 2, actor.size, actor.size);
      ctx.restore();
      requestAnimationFrame(tick);
    }
    img.onload = () => requestAnimationFrame(tick);
  </script>
</body>
</html>`;
}
