import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { MathRaceJob } from "../../planner/schemas.js";
import type { AudioEvent } from "../math-race-3d/simulation.js";
import {
  FLOOR_Y,
  PIVOT_Y,
  WALL_BOTTOM_Y,
  WALL_HEIGHT,
  WALL_WIDTH,
  WreckingRevealSimulation,
} from "./simulation.js";

export class WreckingRevealSceneController {
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private sim!: WreckingRevealSimulation;
  private job!: MathRaceJob;

  private brickInstanced!: THREE.InstancedMesh;
  private artworkInstanced!: THREE.InstancedMesh;
  private ballMesh!: THREE.Mesh;
  private cableMesh!: THREE.Mesh;
  private dummy = new THREE.Object3D();

  private isSoftwareWebGL(): boolean {
    return /Linux/i.test(navigator.userAgent);
  }

  public init(job: MathRaceJob): void {
    this.job = job;
    this.sim = new WreckingRevealSimulation(job);
    const softwareGl = this.isSoftwareWebGL();

    const canvas = document.getElementById("webgl-canvas") as HTMLCanvasElement;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !softwareGl,
      alpha: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(job.width, job.height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !softwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.75;
    pmrem.dispose();
    this.scene.background = new THREE.Color("#101114");
    this.scene.fog = new THREE.Fog("#101114", 24, 52);

    this.camera = new THREE.PerspectiveCamera(40, job.width / job.height, 0.1, 100);
    this.camera.position.set(0, 0.9, 19.6);
    this.camera.lookAt(0, -0.35, 0);

    this.setupLights();
    this.setupStage();
    this.syncVisuals();
    this.renderer.render(this.scene, this.camera);
  }

  private setupLights(): void {
    const ambient = new THREE.AmbientLight("#f1f5f9", 1.15);
    this.scene.add(ambient);

    const key = new THREE.DirectionalLight("#fff7ed", 2.1);
    key.position.set(6, 12, 12);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 35;
    key.shadow.camera.left = -7;
    key.shadow.camera.right = 7;
    key.shadow.camera.top = 9;
    key.shadow.camera.bottom = -7;
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight("#93c5fd", 0.7);
    rim.position.set(-7, 5, -6);
    this.scene.add(rim);
  }

  private setupStage(): void {
    const cfg = this.sim.config;

    // Minimalist dark studio floor
    const floorGeo = new THREE.PlaneGeometry(42, 32);
    const floorMat = new THREE.MeshStandardMaterial({
      color: "#16161a",
      roughness: 0.78,
      metalness: 0.12,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, FLOOR_Y, 0);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Back mosaic artwork tiles (slightly behind the brick wall)
    const count = cfg.gridCols * cfg.gridRows;
    const tileGeo = new THREE.BoxGeometry(
      this.sim.brickW * 0.96,
      this.sim.brickH * 0.96,
      0.16
    );
    const tileMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.42,
      metalness: 0.08,
    });
    this.artworkInstanced = new THREE.InstancedMesh(tileGeo, tileMat, count);
    this.artworkInstanced.frustumCulled = false;
    this.artworkInstanced.receiveShadow = true;

    const tileW = WALL_WIDTH / cfg.gridCols;
    const tileH = WALL_HEIGHT / cfg.gridRows;
    const color = new THREE.Color();
    let idx = 0;
    for (let r = 0; r < cfg.gridRows; r++) {
      const gridRow = cfg.gridRows - 1 - r;
      for (let c = 0; c < cfg.gridCols; c++) {
        this.dummy.position.set(
          -WALL_WIDTH * 0.5 + (c + 0.5) * tileW,
          WALL_BOTTOM_Y + (r + 0.5) * tileH,
          -0.28
        );
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        this.artworkInstanced.setMatrixAt(idx, this.dummy.matrix);
        color.set(this.sim.artworkGrid[gridRow][c]);
        this.artworkInstanced.setColorAt(idx, color);
        idx += 1;
      }
    }
    this.artworkInstanced.instanceMatrix.needsUpdate = true;
    if (this.artworkInstanced.instanceColor) {
      this.artworkInstanced.instanceColor.needsUpdate = true;
    }
    this.scene.add(this.artworkInstanced);

    // Front masonry brick wall + falling rubble
    const brickGeo = new THREE.BoxGeometry(
      this.sim.brickW * 0.93,
      this.sim.brickH * 0.9,
      this.sim.brickD
    );
    const brickMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.72,
      metalness: 0.08,
    });
    this.brickInstanced = new THREE.InstancedMesh(brickGeo, brickMat, count);
    this.brickInstanced.frustumCulled = false;
    this.brickInstanced.castShadow = true;
    this.brickInstanced.receiveShadow = true;

    const baseBrickColor = new THREE.Color(cfg.wallColorHex);
    for (let i = 0; i < this.sim.bricks.length; i++) {
      const b = this.sim.bricks[i];
      color.copy(baseBrickColor).multiplyScalar(b.shade);
      this.brickInstanced.setColorAt(i, color);
    }
    if (this.brickInstanced.instanceColor) {
      this.brickInstanced.instanceColor.needsUpdate = true;
    }
    this.scene.add(this.brickInstanced);

    // Glossy obsidian metallic wrecking ball
    const softwareGl = this.isSoftwareWebGL();
    const ballGeo = new THREE.SphereGeometry(
      this.sim.ballRadius,
      softwareGl ? 24 : 40,
      softwareGl ? 18 : 32
    );
    const ballMat = new THREE.MeshStandardMaterial({
      color: cfg.ballColorHex,
      roughness: 0.14,
      metalness: 0.88,
    });
    this.ballMesh = new THREE.Mesh(ballGeo, ballMat);
    this.ballMesh.castShadow = true;
    this.ballMesh.receiveShadow = true;
    this.scene.add(this.ballMesh);

    // Steel pendulum cable
    const cableGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 10);
    const cableMat = new THREE.MeshStandardMaterial({
      color: "#cbd5e1",
      roughness: 0.25,
      metalness: 0.85,
    });
    this.cableMesh = new THREE.Mesh(cableGeo, cableMat);
    this.scene.add(this.cableMesh);
  }

  public renderFrame(frameIndex: number): {
    done: boolean;
    time: number;
    winner: string | null;
    audioEvents: AudioEvent[];
  } {
    let frameEvents: AudioEvent[] = [];
    while (this.sim.frame <= frameIndex && !this.sim.done) {
      frameEvents = this.sim.step();
    }

    this.syncVisuals();
    this.renderer.render(this.scene, this.camera);

    return {
      done: this.sim.done,
      time: this.sim.time,
      winner: this.sim.percentShowing >= 100 ? "revealed" : null,
      audioEvents: frameEvents,
    };
  }

  private syncVisuals(): void {
    // Update bricks
    for (let i = 0; i < this.sim.bricks.length; i++) {
      const b = this.sim.bricks[i];
      this.dummy.position.set(b.x, b.y, b.z);
      this.dummy.rotation.set(b.rx, b.ry, b.rz);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.brickInstanced.setMatrixAt(i, this.dummy.matrix);
    }
    this.brickInstanced.instanceMatrix.needsUpdate = true;

    // Update wrecking ball & cable
    this.ballMesh.position.set(this.sim.ballX, this.sim.ballY, this.sim.ballZ);
    const pivot = new THREE.Vector3(this.sim.pivotX, PIVOT_Y, 0);
    const ballPos = new THREE.Vector3(this.sim.ballX, this.sim.ballY, this.sim.ballZ);
    const dir = new THREE.Vector3().subVectors(ballPos, pivot);
    const len = dir.length();
    this.cableMesh.position.copy(pivot).addScaledVector(dir, 0.5);
    this.cableMesh.scale.set(1, Math.max(0.1, len), 1);
    this.cableMesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.normalize()
    );

    // Update HUD text overlays (matching @hushed_motion style)
    const headlineEl = document.getElementById("reveal-headline");
    const subEl = document.getElementById("reveal-sub");
    if (headlineEl && subEl) {
      if (this.sim.phase === "intro") {
        headlineEl.textContent = "There's a picture behind this wall";
        subEl.textContent = `Out of ${this.sim.totalBricks.toLocaleString("en-US")} bricks — how many swings till you guess it?`;
      } else if (this.sim.phase === "swinging") {
        headlineEl.textContent = `Swing ${this.sim.currentSwing}`;
        subEl.textContent = `${this.sim.standingBricks.toLocaleString("en-US")} standing • ${this.sim.percentShowing}% revealed`;
      } else {
        headlineEl.textContent = `It was ${this.sim.config.revealName}!`;
        subEl.textContent = `How many swings did it take you?`;
      }
    }
  }
}
