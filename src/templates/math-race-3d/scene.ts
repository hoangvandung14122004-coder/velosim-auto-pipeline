import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { MathRaceJob, MatchupSide } from "../../planner/schemas.js";
import velosimLogoUrl from "./velosim-logo.png";
import { PhysicsPopSceneController } from "../physics-pop/renderer2d.js";
import { WreckingRevealSceneController } from "../wrecking-reveal-3d/renderer3d.js";
import { MazeFillSceneController } from "../maze-fill/renderer2d.js";
import { ScaleZoomSceneController } from "../scale-zoom/renderer2d.js";
import { KineticHelixSceneController } from "../kinetic-helix-3d/renderer3d.js";
import { PendulumWaveSceneController } from "../pendulum-wave-3d/renderer3d.js";
import {
  FINISH_FLOOR_Y,
  LEFT_SHAFT_X,
  MAX_VISUAL_BALLS,
  MathRaceSimulation,
  PLATE_HALF_THICKNESS,
  PLATE_Y_START,
  PLATE_Y_STEP,
  RIGHT_SHAFT_X,
  SHAFT_HALF_DEPTH,
  SHAFT_HALF_WIDTH,
  formatCompactNumber,
  type AudioEvent,
  type SideId,
} from "./simulation.js";

interface SceneController {
  init: (job: MathRaceJob) => void;
  renderFrame: (frameIndex: number) => {
    done: boolean;
    time: number;
    winner: string | null;
    audioEvents: AudioEvent[];
  };
}

declare global {
  interface Window {
    __initScene: (job: MathRaceJob) => void;
    __renderFrame: (frameIndex: number) => {
      done: boolean;
      time: number;
      winner: string | null;
      audioEvents: AudioEvent[];
    };
  }
}

class MathRaceSceneController implements SceneController {
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private sim!: MathRaceSimulation;
  private job!: MathRaceJob;
  private leftSide!: MatchupSide;
  private rightSide!: MatchupSide;

  private leftPlateMeshes: THREE.Mesh[] = [];
  private rightPlateMeshes: THREE.Mesh[] = [];
  private leftBallInstanced!: THREE.InstancedMesh;
  private rightBallInstanced!: THREE.InstancedMesh;
  private shardInstanced!: THREE.InstancedMesh;
  private orbitalGroup!: THREE.Group;
  private orbitalRings: THREE.Mesh[] = [];
  private shockwaveMeshes: THREE.Mesh[] = [];

  private plateLabelEls: {
    left: HTMLDivElement[];
    right: HTMLDivElement[];
  } = { left: [], right: [] };

  private dummy = new THREE.Object3D();

  private isSoftwareWebGL(): boolean {
    return /Linux/i.test(navigator.userAgent);
  }

  public init(job: MathRaceJob): void {
    if (!job.left || !job.right) {
      throw new Error(`Job ${job.jobId} missing math-race-3d left/right config`);
    }
    this.job = job;
    this.leftSide = job.left;
    this.rightSide = job.right;
    this.sim = new MathRaceSimulation(job);
    const softwareGl = this.isSoftwareWebGL();

    const canvas = document.getElementById("webgl-canvas") as HTMLCanvasElement;
    const width = job.width;
    const height = job.height;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !softwareGl,
      alpha: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = !softwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.65;
    pmrem.dispose();
    this.scene.background = new THREE.Color(job.palette.bgTop);
    this.scene.fog = new THREE.Fog(job.palette.bgBottom, 26, 60);

    // Background gradient plane via CSS on #app for clean vertical glow
    const appEl = document.getElementById("app") as HTMLDivElement;
    appEl.style.background = `radial-gradient(circle at 50% 62%, ${job.palette.bgBottom} 0%, ${job.palette.bgTop} 72%)`;

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    this.camera.position.set(0, -6.5, 24.5);
    this.camera.lookAt(0, -8.5, 0);

    this.setupLights(job);
    this.setupArena(job);
    this.setupHudStatic(job);
    this.syncVisuals(0);
    this.renderer.render(this.scene, this.camera);
  }

  private setupLights(job: MathRaceJob): void {
    const ambient = new THREE.AmbientLight("#dbeafe", 1.1);
    this.scene.add(ambient);

    const dirTop = new THREE.DirectionalLight("#ffffff", 1.9);
    dirTop.position.set(3, 14, 14);
    dirTop.castShadow = true;
    dirTop.shadow.mapSize.set(1024, 1024);
    dirTop.shadow.camera.near = 1;
    dirTop.shadow.camera.far = 45;
    dirTop.shadow.camera.left = -6;
    dirTop.shadow.camera.right = 6;
    dirTop.shadow.camera.top = 12;
    dirTop.shadow.camera.bottom = -22;
    dirTop.shadow.bias = -0.0008;
    dirTop.shadow.normalBias = 0.02;
    this.scene.add(dirTop);

    const leftLight = new THREE.PointLight(this.leftSide.glowHex, 3.5, 30);
    leftLight.position.set(LEFT_SHAFT_X - 2.5, -8, 5);
    this.scene.add(leftLight);

    const rightLight = new THREE.PointLight(this.rightSide.glowHex, 3.5, 30);
    rightLight.position.set(RIGHT_SHAFT_X + 2.5, -8, 5);
    this.scene.add(rightLight);
  }

  private setupArena(job: MathRaceJob): void {
    const shaftTopY = PLATE_Y_START + 1.35;
    const shaftHeight = shaftTopY - FINISH_FLOOR_Y;
    const shaftCenterY = (shaftTopY + FINISH_FLOOR_Y) / 2;

    // Glossy dark floor
    const floorGeo = new THREE.PlaneGeometry(36, 26);
    const floorMat = new THREE.MeshStandardMaterial({
      color: "#09111f",
      roughness: 0.22,
      metalness: 0.75,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, FINISH_FLOOR_Y - 0.05, 0);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Subtle glowing floor pads under each shaft
    for (const [x, color] of [
      [LEFT_SHAFT_X, this.leftSide.glowHex],
      [RIGHT_SHAFT_X, this.rightSide.glowHex],
    ] as const) {
      const padGeo = new THREE.PlaneGeometry(
        SHAFT_HALF_WIDTH * 2,
        SHAFT_HALF_DEPTH * 2
      );
      const padMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
      });
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(x, FINISH_FLOOR_Y, 0);
      this.scene.add(pad);

      // Build 4 sleek vertical corner rails per shaft
      const railGeo = new THREE.CylinderGeometry(0.032, 0.032, shaftHeight, 14);
      const railMat = new THREE.MeshStandardMaterial({
        color: "#94a3b8",
        metalness: 0.85,
        roughness: 0.25,
        emissive: color,
        emissiveIntensity: 0.12,
      });
      const corners = [
        [-SHAFT_HALF_WIDTH, -SHAFT_HALF_DEPTH],
        [SHAFT_HALF_WIDTH, -SHAFT_HALF_DEPTH],
        [-SHAFT_HALF_WIDTH, SHAFT_HALF_DEPTH],
        [SHAFT_HALF_WIDTH, SHAFT_HALF_DEPTH],
      ];
      for (const [cx, cz] of corners) {
        const rail = new THREE.Mesh(railGeo, railMat);
        rail.position.set(x + cx, shaftCenterY, cz);
        this.scene.add(rail);
      }

      // Faint glass shaft backdrop
      const glassGeo = new THREE.BoxGeometry(
        SHAFT_HALF_WIDTH * 2,
        shaftHeight,
        SHAFT_HALF_DEPTH * 2
      );
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: "#cbd5e1",
        transparent: true,
        opacity: 0.045,
        roughness: 0.1,
        metalness: 0.1,
        depthWrite: false,
      });
      const glassBox = new THREE.Mesh(glassGeo, glassMat);
      glassBox.position.set(x, shaftCenterY, 0);
      this.scene.add(glassBox);
    }

    // 9 plates per shaft + HTML HP badges
    const plateGeo = new THREE.BoxGeometry(
      SHAFT_HALF_WIDTH * 1.94,
      PLATE_HALF_THICKNESS * 2,
      SHAFT_HALF_DEPTH * 1.92
    );
    const labelsLayer = document.getElementById(
      "plate-labels-layer"
    ) as HTMLDivElement;
    labelsLayer.innerHTML = "";
    this.leftPlateMeshes = [];
    this.rightPlateMeshes = [];
    this.plateLabelEls = { left: [], right: [] };

    for (let i = 0; i < 9; i++) {
      const y = PLATE_Y_START - i * PLATE_Y_STEP;

      const leftMat = new THREE.MeshStandardMaterial({
        color: this.leftSide.colorHex,
        emissive: this.leftSide.glowHex,
        emissiveIntensity: 0.22,
        roughness: 0.25,
        metalness: 0.35,
        transparent: true,
        opacity: 0.9,
      });
      const leftMesh = new THREE.Mesh(plateGeo, leftMat);
      leftMesh.position.set(LEFT_SHAFT_X, y, 0);
      leftMesh.castShadow = true;
      leftMesh.receiveShadow = true;
      this.scene.add(leftMesh);
      this.leftPlateMeshes.push(leftMesh);

      const leftBadge = document.createElement("div");
      leftBadge.className = "plate-hp-badge";
      leftBadge.style.borderColor = this.leftSide.colorHex;
      labelsLayer.appendChild(leftBadge);
      this.plateLabelEls.left.push(leftBadge);

      const rightMat = new THREE.MeshStandardMaterial({
        color: this.rightSide.colorHex,
        emissive: this.rightSide.glowHex,
        emissiveIntensity: 0.22,
        roughness: 0.25,
        metalness: 0.35,
        transparent: true,
        opacity: 0.9,
      });
      const rightMesh = new THREE.Mesh(plateGeo, rightMat);
      rightMesh.position.set(RIGHT_SHAFT_X, y, 0);
      rightMesh.castShadow = true;
      rightMesh.receiveShadow = true;
      this.scene.add(rightMesh);
      this.rightPlateMeshes.push(rightMesh);

      const rightBadge = document.createElement("div");
      rightBadge.className = "plate-hp-badge";
      rightBadge.style.borderColor = this.rightSide.colorHex;
      labelsLayer.appendChild(rightBadge);
      this.plateLabelEls.right.push(rightBadge);
    }

    // Instanced balls (left & right)
    const softwareGl = this.isSoftwareWebGL();
    const sphereGeo = new THREE.SphereGeometry(1, softwareGl ? 16 : 24, softwareGl ? 12 : 18);
    const leftBallMat = new THREE.MeshStandardMaterial({
      color: this.leftSide.accentHex,
      emissive: this.leftSide.glowHex,
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.25,
    });
    this.leftBallInstanced = new THREE.InstancedMesh(
      sphereGeo,
      leftBallMat,
      MAX_VISUAL_BALLS
    );
    this.leftBallInstanced.count = 0;
    this.leftBallInstanced.frustumCulled = false;
    this.leftBallInstanced.castShadow = true;
    this.scene.add(this.leftBallInstanced);

    const rightBallMat = new THREE.MeshStandardMaterial({
      color: this.rightSide.accentHex,
      emissive: this.rightSide.glowHex,
      emissiveIntensity: 0.72,
      roughness: 0.18,
      metalness: 0.35,
    });
    this.rightBallInstanced = new THREE.InstancedMesh(
      sphereGeo,
      rightBallMat,
      MAX_VISUAL_BALLS
    );
    this.rightBallInstanced.count = 0;
    this.rightBallInstanced.frustumCulled = false;
    this.rightBallInstanced.castShadow = true;
    this.scene.add(this.rightBallInstanced);

    // Orbital energy rings for single-ball Titan mode
    this.orbitalGroup = new THREE.Group();
    this.orbitalRings = [];
    for (let r = 0; r < 3; r++) {
      const torusGeo = new THREE.TorusGeometry(0.36 + r * 0.13, 0.024, 14, 56);
      const torusMat = new THREE.MeshBasicMaterial({
        color: this.rightSide.accentHex,
        transparent: true,
        opacity: 0.85,
      });
      const ring = new THREE.Mesh(torusGeo, torusMat);
      ring.visible = false;
      this.orbitalGroup.add(ring);
      this.orbitalRings.push(ring);
    }
    this.scene.add(this.orbitalGroup);

    // Instanced shatter shards
    const shardGeo = new THREE.BoxGeometry(1, 1, 1);
    const shardMat = new THREE.MeshStandardMaterial({
      color: "#e2e8f0",
      emissive: "#94a3b8",
      emissiveIntensity: 0.3,
      roughness: 0.3,
      metalness: 0.4,
    });
    this.shardInstanced = new THREE.InstancedMesh(shardGeo, shardMat, 400);
    this.shardInstanced.count = 0;
    this.shardInstanced.frustumCulled = false;
    this.scene.add(this.shardInstanced);

    // Shockwave ring pool
    this.shockwaveMeshes = [];
    const ringGeo = new THREE.RingGeometry(0.82, 1.0, 42);
    for (let i = 0; i < 12; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: "#ffffff",
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaveMeshes.push(mesh);
    }
  }

  private setupHudStatic(job: MathRaceJob): void {
    const channelName = job.channelName ?? "VeloSim";
    const hudBrandLogo = document.getElementById("hud-brand-logo") as HTMLImageElement | null;
    const wmFloatingLogo = document.getElementById("wm-floating-logo") as HTMLImageElement | null;
    const finishBrandLogo = document.getElementById("finish-brand-logo") as HTMLImageElement | null;
    if (hudBrandLogo) hudBrandLogo.src = velosimLogoUrl;
    if (wmFloatingLogo) wmFloatingLogo.src = velosimLogoUrl;
    if (finishBrandLogo) finishBrandLogo.src = velosimLogoUrl;

    (document.getElementById("hud-series") as HTMLElement).textContent =
      job.seriesTag;
    (document.getElementById("hud-title") as HTMLElement).textContent =
      job.title;
    (document.getElementById("hud-handle") as HTMLElement).textContent =
      `${job.handle} • Full HD on YouTube`;

    const ytPill = document.getElementById("hud-yt-pill");
    if (ytPill) ytPill.textContent = `▶ YouTube ${job.handle}`;

    const wmBrand = document.getElementById("wm-floating-brand");
    if (wmBrand) wmBrand.textContent = channelName.toUpperCase();

    const wmSub = document.getElementById("wm-floating-sub");
    if (wmSub) wmSub.textContent = `YouTube ${job.handle}`;

    const patternLayer = document.getElementById("antitheft-pattern-layer");
    if (patternLayer) {
      patternLayer.innerHTML = "";
      for (let i = 0; i < 20; i++) {
        const tag = document.createElement("span");
        tag.className = "antitheft-micro-tag";
        tag.textContent = `${channelName} • ${job.handle}`;
        patternLayer.appendChild(tag);
      }
    }

    (document.getElementById("hud-left-sub") as HTMLElement).textContent =
      this.leftSide.subtitle;
    const leftFormula = document.getElementById(
      "hud-left-formula"
    ) as HTMLElement;
    leftFormula.innerHTML = this.leftSide.formulaHtml;
    leftFormula.style.color = this.leftSide.accentHex;

    (document.getElementById("hud-right-sub") as HTMLElement).textContent =
      this.rightSide.subtitle;
    const rightFormula = document.getElementById(
      "hud-right-formula"
    ) as HTMLElement;
    rightFormula.innerHTML = this.rightSide.formulaHtml;
    rightFormula.style.color = this.rightSide.accentHex;

    const topHeader = document.querySelector(".top-header") as HTMLElement | null;
    if (topHeader) {
      topHeader.style.background = `linear-gradient(180deg, ${job.palette.bgTop} 0%, ${job.palette.bgTop} 80%, rgba(0, 0, 0, 0) 100%)`;
    }
  }

  public renderFrame(frameIndex: number): {
    done: boolean;
    time: number;
    winner: SideId | null;
    audioEvents: AudioEvent[];
  } {
    let frameEvents: AudioEvent[] = [];
    while (this.sim.frame <= frameIndex && !this.sim.done) {
      frameEvents = this.sim.step();
    }

    this.syncVisuals(this.sim.time);
    this.renderer.render(this.scene, this.camera);

    return {
      done: this.sim.done,
      time: this.sim.time,
      winner: this.sim.winner,
      audioEvents: frameEvents,
    };
  }

  private projectToScreen(wx: number, wy: number, wz: number) {
    const v = new THREE.Vector3(wx, wy, wz);
    v.project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * this.job.width,
      y: (-v.y * 0.5 + 0.5) * this.job.height,
      visible: v.z < 1,
    };
  }

  private syncVisuals(time: number): void {
    // Camera smooth framing so the shafts and all 9 plates sit cleanly below the top HUD
    this.camera.position.set(0, this.sim.cameraY + 5.8, 29.5);
    this.camera.lookAt(0, this.sim.cameraY + 1.0, 0);
    this.camera.updateMatrixWorld();

    // Update plates & projected HP badges
    this.syncPlates(
      this.sim.left.plates,
      this.leftPlateMeshes,
      this.plateLabelEls.left,
      LEFT_SHAFT_X
    );
    this.syncPlates(
      this.sim.right.plates,
      this.rightPlateMeshes,
      this.plateLabelEls.right,
      RIGHT_SHAFT_X
    );

    // Update left balls
    this.leftBallInstanced.count = this.sim.left.balls.length;
    for (let i = 0; i < this.sim.left.balls.length; i++) {
      const b = this.sim.left.balls[i];
      this.dummy.position.set(b.x, b.y, b.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(b.radius);
      this.dummy.updateMatrix();
      this.leftBallInstanced.setMatrixAt(i, this.dummy.matrix);
    }
    this.leftBallInstanced.instanceMatrix.needsUpdate = true;

    // Update right balls
    this.rightBallInstanced.count = this.sim.right.balls.length;
    for (let i = 0; i < this.sim.right.balls.length; i++) {
      const b = this.sim.right.balls[i];
      this.dummy.position.set(b.x, b.y, b.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(b.radius);
      this.dummy.updateMatrix();
      this.rightBallInstanced.setMatrixAt(i, this.dummy.matrix);
    }
    this.rightBallInstanced.instanceMatrix.needsUpdate = true;

    // Orbital energy rings around single-ball Titan
    const titanShaft =
      this.sim.right.totalBalls === 1 && this.sim.right.balls.length === 1
        ? this.sim.right
        : this.sim.left.totalBalls === 1 && this.sim.left.balls.length === 1
          ? this.sim.left
          : null;

    if (titanShaft && titanShaft.level >= 3) {
      const b = titanShaft.balls[0];
      this.orbitalGroup.visible = true;
      this.orbitalGroup.position.set(b.x, b.y, b.z);
      const activeRingCount =
        titanShaft.level >= 7 ? 3 : titanShaft.level >= 5 ? 2 : 1;
      for (let r = 0; r < 3; r++) {
        const ring = this.orbitalRings[r];
        ring.visible = r < activeRingCount;
        ring.rotation.x = time * (2.5 + r * 0.9) + r * 1.1;
        ring.rotation.y = time * (1.8 + r * 0.7) + r * 0.7;
      }
    } else {
      this.orbitalGroup.visible = false;
    }

    // Shatter shards
    const shardCount = Math.min(400, this.sim.shards.length);
    this.shardInstanced.count = shardCount;
    const leftCol = new THREE.Color(this.leftSide.colorHex);
    const rightCol = new THREE.Color(this.rightSide.colorHex);
    for (let i = 0; i < shardCount; i++) {
      const s = this.sim.shards[i];
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(s.rx, s.ry, s.rz);
      const fade = Math.max(0.1, s.life);
      this.dummy.scale.set(
        s.scaleX * fade,
        s.scaleY * fade,
        s.scaleZ * fade
      );
      this.dummy.updateMatrix();
      this.shardInstanced.setMatrixAt(i, this.dummy.matrix);
      this.shardInstanced.setColorAt(i, s.side === "left" ? leftCol : rightCol);
    }
    this.shardInstanced.instanceMatrix.needsUpdate = true;
    if (this.shardInstanced.instanceColor) {
      this.shardInstanced.instanceColor.needsUpdate = true;
    }

    // Shockwaves
    for (let i = 0; i < this.shockwaveMeshes.length; i++) {
      const mesh = this.shockwaveMeshes[i];
      if (i < this.sim.shockwaves.length) {
        const sw = this.sim.shockwaves[i];
        const t = sw.age / sw.maxAge;
        mesh.visible = true;
        mesh.position.set(sw.x, sw.y, sw.z);
        mesh.scale.setScalar(0.35 + t * sw.maxRadius);
        const mat = mesh.material as THREE.MeshBasicMaterial;
        mat.color.set(
          sw.side === "left" ? this.leftSide.accentHex : this.rightSide.accentHex
        );
        mat.opacity = Math.max(0, (1 - t) * 0.9);
      } else {
        mesh.visible = false;
      }
    }

    // Update live HUD numbers
    (document.getElementById("hud-left-balls") as HTMLElement).textContent =
      formatCompactNumber(this.sim.left.totalBalls);
    (document.getElementById("hud-left-power") as HTMLElement).textContent =
      formatCompactNumber(this.sim.left.powerPerBall);
    const leftLvlDisplay = Math.min(9, this.sim.left.level);
    (document.getElementById("hud-left-level") as HTMLElement).textContent =
      `n = ${leftLvlDisplay} | 0${leftLvlDisplay} OF 09`;

    (document.getElementById("hud-right-balls") as HTMLElement).textContent =
      formatCompactNumber(this.sim.right.totalBalls);
    (document.getElementById("hud-right-power") as HTMLElement).textContent =
      formatCompactNumber(this.sim.right.powerPerBall);
    const rightLvlDisplay = Math.min(9, this.sim.right.level);
    (document.getElementById("hud-right-level") as HTMLElement).textContent =
      `n = ${rightLvlDisplay} | 0${rightLvlDisplay} OF 09`;

    // Position FINISH overlay near floor
    const finishPos = this.projectToScreen(0, FINISH_FLOOR_Y - 1.15, 0);
    const finishEl = document.getElementById("finish-overlay") as HTMLDivElement;
    finishEl.style.left = `${finishPos.x.toFixed(1)}px`;
    finishEl.style.top = `${finishPos.y.toFixed(1)}px`;

    // Deterministic moving anti-theft watermark across the center arena
    const wmEl = document.getElementById("antitheft-floating-watermark") as HTMLDivElement | null;
    if (wmEl) {
      const normX = 0.5 + 0.14 * Math.sin(time * 0.55);
      const normY = 0.56 + 0.14 * Math.cos(time * 0.37);
      wmEl.style.left = `${(normX * this.job.width).toFixed(1)}px`;
      wmEl.style.top = `${(normY * this.job.height).toFixed(1)}px`;
    }

    // Winner badge
    const winnerBadge = document.getElementById("winner-badge") as HTMLDivElement;
    if (this.sim.winner !== null && this.sim.winTime !== null) {
      const wx = this.sim.winner === "left" ? LEFT_SHAFT_X : RIGHT_SHAFT_X;
      const winPos = this.projectToScreen(wx, FINISH_FLOOR_Y + 0.65, 1.25);
      const elapsed = Math.min(1, (this.sim.time - this.sim.winTime) / 0.25);
      const scale = 0.7 + 0.35 * Math.sin(elapsed * Math.PI * 0.5);
      winnerBadge.style.left = `${winPos.x.toFixed(1)}px`;
      winnerBadge.style.top = `${winPos.y.toFixed(1)}px`;
      winnerBadge.style.opacity = `${elapsed}`;
      winnerBadge.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(3)})`;
    } else {
      winnerBadge.style.opacity = "0";
    }
  }

  private syncPlates(
    plates: MathRaceSimulation["left"]["plates"],
    meshes: THREE.Mesh[],
    badges: HTMLDivElement[],
    shaftX: number
  ): void {
    const hudBottomLimit = Math.round(this.job.height * 0.29);
    for (let i = 0; i < 9; i++) {
      const p = plates[i];
      const mesh = meshes[i];
      const badge = badges[i];

      mesh.visible = !p.broken;
      if (!p.broken) {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = 0.22 + p.flash * 0.95;

        const screen = this.projectToScreen(
          shaftX,
          p.y,
          SHAFT_HALF_DEPTH * 0.96
        );
        if (screen.visible && screen.y > hudBottomLimit && screen.y < this.job.height - 60) {
          badge.style.display = "block";
          badge.style.left = `${screen.x.toFixed(1)}px`;
          badge.style.top = `${screen.y.toFixed(1)}px`;
          badge.textContent = formatCompactNumber(p.hp);
        } else {
          badge.style.display = "none";
        }
      } else {
        badge.style.display = "none";
      }
    }
  }
}

let activeController: SceneController = new MathRaceSceneController();
let activeJob: MathRaceJob | null = null;

function setupSharedBranding(job: MathRaceJob): void {
  const channelName = job.channelName ?? "VeloSim";
  const hudBrandLogo = document.getElementById("hud-brand-logo") as HTMLImageElement | null;
  const wmFloatingLogo = document.getElementById("wm-floating-logo") as HTMLImageElement | null;
  const finishBrandLogo = document.getElementById("finish-brand-logo") as HTMLImageElement | null;
  const bottomBrandLogo = document.getElementById("bottom-brand-logo") as HTMLImageElement | null;
  if (hudBrandLogo) hudBrandLogo.src = velosimLogoUrl;
  if (wmFloatingLogo) wmFloatingLogo.src = velosimLogoUrl;
  if (finishBrandLogo) finishBrandLogo.src = velosimLogoUrl;
  if (bottomBrandLogo) bottomBrandLogo.src = velosimLogoUrl;

  const seriesEl = document.getElementById("hud-series");
  if (seriesEl) seriesEl.textContent = job.seriesTag;

  const titleEl = document.getElementById("hud-title");
  if (titleEl) {
    titleEl.textContent = job.title;
    const hideTitle =
      job.template === "wrecking-reveal-3d" ||
      job.template === "maze-fill" ||
      job.template === "scale-zoom" ||
      (job.template === "physics-pop" && Boolean(job.physicsPopConfig?.minimalHud));
    titleEl.style.display = hideTitle ? "none" : "block";
  }

  const handleEl = document.getElementById("hud-handle");
  if (handleEl) handleEl.textContent = `${job.handle} • Full HD on YouTube`;

  const ytPill = document.getElementById("hud-yt-pill");
  if (ytPill) ytPill.textContent = `▶ YouTube ${job.handle}`;

  const wmBrand = document.getElementById("wm-floating-brand");
  if (wmBrand) wmBrand.textContent = channelName.toUpperCase();

  const wmSub = document.getElementById("wm-floating-sub");
  if (wmSub) wmSub.textContent = `YouTube ${job.handle}`;

  const bottomName = document.getElementById("bottom-brand-name");
  if (bottomName) bottomName.textContent = channelName;
  const bottomSub = document.getElementById("bottom-brand-sub");
  if (bottomSub) bottomSub.textContent = `${job.handle} • YouTube Shorts`;

  const patternLayer = document.getElementById("antitheft-pattern-layer");
  if (patternLayer) {
    patternLayer.innerHTML = "";
    for (let i = 0; i < 20; i++) {
      const tag = document.createElement("span");
      tag.className = "antitheft-micro-tag";
      tag.textContent = `${channelName} • ${job.handle}`;
      patternLayer.appendChild(tag);
    }
  }

  const webglCanvas = document.getElementById("webgl-canvas") as HTMLCanvasElement | null;
  const canvas2d = document.getElementById("canvas-2d") as HTMLCanvasElement | null;
  const mathHud = document.getElementById("hud-math-race");
  const popHud = document.getElementById("hud-physics-pop");
  const revealHud = document.getElementById("hud-wrecking-reveal");
  const mazeHud = document.getElementById("hud-maze-fill");
  const finishOverlay = document.getElementById("finish-overlay");
  const bottomBar = document.getElementById("bottom-brand-bar");
  const winnerBadge = document.getElementById("winner-badge");
  const plateLayer = document.getElementById("plate-labels-layer");

  const isMath = job.template === "math-race-3d";
  const isPop = job.template === "physics-pop";
  const isReveal = job.template === "wrecking-reveal-3d";
  const isMaze = job.template === "maze-fill";
  const isScale = job.template === "scale-zoom";
  const isHelix = job.template === "kinetic-helix-3d";
  const isPendulum = job.template === "pendulum-wave-3d";
  const is2D = isPop || isMaze || isScale;

  if (webglCanvas) webglCanvas.style.display = is2D ? "none" : "block";
  if (canvas2d) canvas2d.style.display = is2D ? "block" : "none";
  if (mathHud) mathHud.style.display = isMath ? "block" : "none";
  if (popHud) {
    popHud.style.display = isPop && !job.physicsPopConfig?.minimalHud ? "flex" : "none";
  }
  if (revealHud) revealHud.style.display = isReveal ? "flex" : "none";
  if (mazeHud) mazeHud.style.display = isMaze ? "flex" : "none";
  if (finishOverlay) finishOverlay.style.display = isMath ? "block" : "none";
  if (bottomBar) bottomBar.style.display = isMath ? "none" : "inline-flex";
  if (winnerBadge) winnerBadge.style.display = isMath ? "block" : "none";
  if (plateLayer) plateLayer.style.display = isMath ? "block" : "none";
  void isHelix;
  void isPendulum;
}

function updateFloatingWatermark(time: number, job: MathRaceJob): void {
  const wmEl = document.getElementById("antitheft-floating-watermark") as HTMLDivElement | null;
  if (!wmEl) return;
  const normX = 0.5 + 0.14 * Math.sin(time * 0.55);
  const normY = 0.56 + 0.14 * Math.cos(time * 0.37);
  wmEl.style.left = `${(normX * job.width).toFixed(1)}px`;
  wmEl.style.top = `${(normY * job.height).toFixed(1)}px`;
}

window.__initScene = (job: MathRaceJob) => {
  activeJob = job;
  setupSharedBranding(job);
  if (job.template === "physics-pop") {
    activeController = new PhysicsPopSceneController();
  } else if (job.template === "wrecking-reveal-3d") {
    activeController = new WreckingRevealSceneController();
  } else if (job.template === "maze-fill") {
    activeController = new MazeFillSceneController();
  } else if (job.template === "scale-zoom") {
    activeController = new ScaleZoomSceneController();
  } else if (job.template === "kinetic-helix-3d") {
    activeController = new KineticHelixSceneController();
  } else if (job.template === "pendulum-wave-3d") {
    activeController = new PendulumWaveSceneController();
  } else {
    activeController = new MathRaceSceneController();
  }
  activeController.init(job);
  updateFloatingWatermark(0, job);
};

window.__renderFrame = (frameIndex: number) => {
  const res = activeController.renderFrame(frameIndex);
  if (activeJob) {
    updateFloatingWatermark(res.time, activeJob);
  }
  return res;
};
