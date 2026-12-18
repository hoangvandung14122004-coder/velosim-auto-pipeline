import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { MathRaceJob, PendulumWaveConfig } from "../../planner/schemas.js";
import type { AudioEvent } from "../math-race-3d/simulation.js";
import { PENDULUM_Z_STEP, PendulumWaveSimulation } from "./simulation.js";

const PIVOT_HEIGHT = 6.2;
const ROD_LENGTH = 4.62;
const HOUSING_HEIGHT = 0.72;
const HOUSING_WIDTH = 1.96;

interface SwitchVisualParts {
  wedgeGroup: THREE.Group;
  wedgeMat: THREE.MeshStandardMaterial | THREE.MeshPhongMaterial;
  lightMat: THREE.MeshBasicMaterial;
  haloMesh: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
}

interface PendulumVisualRig {
  mainPivot: THREE.Group;
  reflectPivot: THREE.Group;
  bobMat: THREE.MeshStandardMaterial | THREE.MeshPhongMaterial;
  mainSwitch: SwitchVisualParts;
  reflectSwitch: SwitchVisualParts;
  baseLightColor: THREE.Color;
}

function buildStudioBackdropTexture(
  topHex: string,
  bottomHex: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.55, topHex);
  grad.addColorStop(1, bottomHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Soft overhead studio spotlight glow behind pivot rail
  const spot = ctx.createRadialGradient(256, 330, 24, 256, 330, 420);
  spot.addColorStop(0, `${accentHex}38`);
  spot.addColorStop(0.45, "rgba(255, 255, 255, 0.08)");
  spot.addColorStop(1, "rgba(0, 0, 0, 0.24)");
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRadialHaloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const rad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  rad.addColorStop(0, "rgba(255, 255, 255, 0.95)");
  rad.addColorStop(0.4, "rgba(255, 255, 255, 0.45)");
  rad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBobGeometry(
  shape: PendulumWaveConfig["bobShape"],
  softwareGl: boolean
): THREE.BufferGeometry {
  if (shape === "octahedron") {
    return new THREE.OctahedronGeometry(0.31, 0);
  }
  if (shape === "icosahedron") {
    return new THREE.IcosahedronGeometry(0.3, 0);
  }
  return new THREE.SphereGeometry(0.29, softwareGl ? 18 : 32, softwareGl ? 14 : 24);
}

export class PendulumWaveSceneController {
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private sim!: PendulumWaveSimulation;
  private job!: MathRaceJob;

  private rigs: PendulumVisualRig[] = [];
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private stageGroup!: THREE.Group;
  private reflectionGroup!: THREE.Group;
  private haloTexture!: THREE.CanvasTexture;

  private isSoftwareWebGL(): boolean {
    return /Linux/i.test(navigator.userAgent);
  }

  public init(job: MathRaceJob): void {
    this.job = job;
    this.sim = new PendulumWaveSimulation(job);
    const cfg = this.sim.config;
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
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = !softwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    if (softwareGl) {
      this.scene.background = buildStudioBackdropTexture(
        cfg.bgTopHex,
        cfg.bgBottomHex,
        cfg.accentHex
      );
    } else {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environmentIntensity = 0.85;
      pmrem.dispose();
      this.scene.background = buildStudioBackdropTexture(
        cfg.bgTopHex,
        cfg.bgBottomHex,
        cfg.accentHex
      );
    }

    this.camera = new THREE.PerspectiveCamera(38, job.width / job.height, 0.1, 100);
    this.haloTexture = buildRadialHaloTexture();

    this.setupLights(cfg, softwareGl);
    this.setupStage(cfg, softwareGl);
    this.syncVisuals();
    this.renderer.render(this.scene, this.camera);
  }

  private setupLights(cfg: PendulumWaveConfig, softwareGl: boolean): void {
    const ambient = new THREE.AmbientLight("#f8fafc", softwareGl ? 1.1 : 0.85);
    this.scene.add(ambient);

    this.keyLight = new THREE.DirectionalLight("#fff8eb", 2.2);
    this.keyLight.position.set(5.5, 10.5, 7.0);
    this.keyLight.castShadow = !softwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 32;
    this.keyLight.shadow.camera.left = -6;
    this.keyLight.shadow.camera.right = 6;
    this.keyLight.shadow.camera.top = 7;
    this.keyLight.shadow.camera.bottom = -5;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(cfg.accentHex, 1.45);
    this.rimLight.position.set(-6.0, 5.5, -5.5);
    this.scene.add(this.rimLight);
  }

  private buildHousingAndRigs(
    targetGroup: THREE.Group,
    cfg: PendulumWaveConfig,
    softwareGl: boolean,
    isReflection: boolean
  ): {
    pivots: THREE.Group[];
    bobMats: Array<THREE.MeshStandardMaterial | THREE.MeshPhongMaterial>;
    switches: SwitchVisualParts[];
  } {
    const n = cfg.pendulumCount;
    const housingLength = n * PENDULUM_Z_STEP + 0.72;

    const housingMat = softwareGl
      ? new THREE.MeshPhongMaterial({
          color: cfg.housingColorHex,
          shininess: 95,
          specular: "#94a3b8",
        })
      : new THREE.MeshStandardMaterial({
          color: cfg.housingColorHex,
          roughness: 0.16,
          metalness: 0.82,
        });

    const trimMat = softwareGl
      ? new THREE.MeshPhongMaterial({
          color: cfg.accentHex,
          shininess: 80,
          specular: "#e2e8f0",
        })
      : new THREE.MeshStandardMaterial({
          color: cfg.accentHex,
          roughness: 0.25,
          metalness: 0.75,
        });

    const housingGeom = new THREE.BoxGeometry(HOUSING_WIDTH, HOUSING_HEIGHT, housingLength);
    const housingMesh = new THREE.Mesh(housingGeom, housingMat);
    housingMesh.position.set(0, HOUSING_HEIGHT * 0.5, 0);
    housingMesh.castShadow = !softwareGl && !isReflection;
    housingMesh.receiveShadow = !softwareGl && !isReflection;
    targetGroup.add(housingMesh);

    // Subtle side accent bevel rails along the housing block
    const railGeom = new THREE.BoxGeometry(0.05, 0.06, housingLength + 0.02);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeom, trimMat);
      rail.position.set(side * (HOUSING_WIDTH * 0.5 - 0.04), HOUSING_HEIGHT + 0.01, 0);
      targetGroup.add(rail);
    }

    // Overhead pivot rail bar
    const pivotBarGeom = new THREE.CylinderGeometry(
      0.045,
      0.045,
      housingLength + 0.6,
      softwareGl ? 10 : 16
    );
    const pivotBar = new THREE.Mesh(pivotBarGeom, trimMat);
    pivotBar.rotation.x = Math.PI * 0.5;
    pivotBar.position.set(0, PIVOT_HEIGHT, 0);
    targetGroup.add(pivotBar);

    const rodGeom = new THREE.CylinderGeometry(
      0.022,
      0.022,
      ROD_LENGTH,
      softwareGl ? 8 : 12
    );
    const rodMat = softwareGl
      ? new THREE.MeshPhongMaterial({
          color: "#cbd5e1",
          shininess: 110,
          specular: "#ffffff",
        })
      : new THREE.MeshStandardMaterial({
          color: "#e2e8f0",
          roughness: 0.18,
          metalness: 0.9,
        });

    const bobGeom = createBobGeometry(cfg.bobShape, softwareGl);
    const cavityGeom = new THREE.BoxGeometry(1.36, 0.08, PENDULUM_Z_STEP * 0.72);
    const cavityMat = new THREE.MeshBasicMaterial({ color: "#030712" });

    const wedgeWidth = cfg.switchStyle === "glow-bar" ? 1.24 : 1.18;
    const wedgeDepth = cfg.switchStyle === "glow-bar" ? 0.24 : 0.42;
    const wedgeGeom = new THREE.BoxGeometry(wedgeWidth, 0.14, wedgeDepth);
    const lightStripGeom = new THREE.BoxGeometry(
      wedgeWidth * 0.92,
      0.06,
      wedgeDepth * 0.85
    );
    const haloGeom = new THREE.PlaneGeometry(1.5, 0.85);

    const pivots: THREE.Group[] = [];
    const bobMats: Array<THREE.MeshStandardMaterial | THREE.MeshPhongMaterial> = [];
    const switches: SwitchVisualParts[] = [];

    for (let i = 0; i < n; i++) {
      const zPos = this.sim.pendulums[i].zPos;
      const lightHex = i % 2 === 0 ? cfg.lightOnHex : cfg.lightAltHex;

      // Dark switch slot cavity on top of housing
      const cavity = new THREE.Mesh(cavityGeom, cavityMat);
      cavity.position.set(0, HOUSING_HEIGHT + 0.005, zPos);
      targetGroup.add(cavity);

      // Emissive light emitter nestled inside slot
      const lightMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(lightHex),
        transparent: true,
        opacity: isReflection ? 0.55 : 0.95,
      });
      const lightStrip = new THREE.Mesh(lightStripGeom, lightMat);
      lightStrip.position.set(0.22, HOUSING_HEIGHT + 0.025, zPos);
      targetGroup.add(lightStrip);

      // Glow halo plane just above the light strip
      const haloMat = new THREE.MeshBasicMaterial({
        map: this.haloTexture,
        color: new THREE.Color(lightHex),
        transparent: true,
        opacity: isReflection ? 0.22 : 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const haloMesh = new THREE.Mesh(haloGeom, haloMat);
      haloMesh.rotation.x = -Math.PI * 0.5;
      haloMesh.position.set(0.22, HOUSING_HEIGHT + 0.06, zPos);
      targetGroup.add(haloMesh);

      // Pivoting rocker switch paddle
      const wedgeGroup = new THREE.Group();
      wedgeGroup.position.set(0, HOUSING_HEIGHT + 0.04, zPos);

      const wedgeMat = softwareGl
        ? new THREE.MeshPhongMaterial({
            color: "#1e293b",
            shininess: 90,
            specular: "#94a3b8",
          })
        : new THREE.MeshStandardMaterial({
            color: "#1e293b",
            roughness: 0.22,
            metalness: 0.78,
          });
      const wedgeMesh = new THREE.Mesh(wedgeGeom, wedgeMat);
      wedgeGroup.add(wedgeMesh);
      targetGroup.add(wedgeGroup);

      switches.push({
        wedgeGroup,
        wedgeMat,
        lightMat,
        haloMesh,
        haloMat,
      });

      // Pendulum arm & bob
      const pivot = new THREE.Group();
      pivot.position.set(0, PIVOT_HEIGHT, zPos);

      const rod = new THREE.Mesh(rodGeom, rodMat);
      rod.position.set(0, -ROD_LENGTH * 0.5, 0);
      pivot.add(rod);

      const bobMat = softwareGl
        ? new THREE.MeshPhongMaterial({
            color: cfg.bobColorHex,
            shininess: 110,
            specular: "#ffffff",
            emissive: new THREE.Color(cfg.bobColorHex).multiplyScalar(0.1),
          })
        : new THREE.MeshStandardMaterial({
            color: cfg.bobColorHex,
            roughness: 0.14,
            metalness: 0.88,
          });
      const bob = new THREE.Mesh(bobGeom, bobMat);
      bob.position.set(0, -ROD_LENGTH, 0);
      bob.castShadow = !softwareGl && !isReflection;
      pivot.add(bob);

      targetGroup.add(pivot);
      pivots.push(pivot);
      bobMats.push(bobMat);
    }

    return { pivots, bobMats, switches };
  }

  private setupStage(cfg: PendulumWaveConfig, softwareGl: boolean): void {
    const worldOffsetY = -2.25;

    // Mirrored reflection group underneath the glossy floor
    this.reflectionGroup = new THREE.Group();
    this.reflectionGroup.position.set(0, worldOffsetY - 0.02, 0);
    this.reflectionGroup.scale.set(1, -1, 1);
    this.scene.add(this.reflectionGroup);

    this.stageGroup = new THREE.Group();
    this.stageGroup.position.set(0, worldOffsetY, 0);
    this.scene.add(this.stageGroup);

    // Semi-transparent glossy mirror floor at y = worldOffsetY
    const floorGeom = new THREE.PlaneGeometry(18, 22);
    const floorMat = new THREE.MeshBasicMaterial({
      color: cfg.bgBottomHex,
      transparent: true,
      opacity: 0.72,
    });
    const floor = new THREE.Mesh(floorGeom, floorMat);
    floor.rotation.x = -Math.PI * 0.5;
    floor.position.set(0, worldOffsetY, 0);
    this.scene.add(floor);

    const mainBuilt = this.buildHousingAndRigs(this.stageGroup, cfg, softwareGl, false);
    const reflectBuilt = this.buildHousingAndRigs(
      this.reflectionGroup,
      cfg,
      softwareGl,
      true
    );

    const n = cfg.pendulumCount;
    for (let i = 0; i < n; i++) {
      const lightHex = i % 2 === 0 ? cfg.lightOnHex : cfg.lightAltHex;
      this.rigs.push({
        mainPivot: mainBuilt.pivots[i],
        reflectPivot: reflectBuilt.pivots[i],
        bobMat: mainBuilt.bobMats[i],
        mainSwitch: mainBuilt.switches[i],
        reflectSwitch: reflectBuilt.switches[i],
        baseLightColor: new THREE.Color(lightHex),
      });
    }
  }

  private updateSwitchVisuals(
    sw: SwitchVisualParts,
    tiltAngle: number,
    glow: number,
    flash: number,
    baseColor: THREE.Color,
    isReflection: boolean
  ): void {
    sw.wedgeGroup.rotation.z = tiltAngle;
    const brightness = (0.12 + 0.88 * glow + 0.35 * flash) * (isReflection ? 0.55 : 1);
    sw.lightMat.color.copy(baseColor).multiplyScalar(brightness);
    sw.lightMat.opacity = (0.15 + 0.85 * glow) * (isReflection ? 0.52 : 1);
    sw.haloMat.opacity = (0.04 + 0.58 * glow + 0.25 * flash) * (isReflection ? 0.32 : 1);
    const haloScale = 0.85 + 0.35 * glow + 0.25 * flash;
    sw.haloMesh.scale.set(haloScale, haloScale, 1);
  }

  private syncVisuals(): void {
    const cfg = this.sim.config;
    const baseBobColor = new THREE.Color(cfg.bobColorHex);

    for (let i = 0; i < this.sim.pendulums.length; i++) {
      const st = this.sim.pendulums[i];
      const rig = this.rigs[i];
      if (!rig) continue;

      rig.mainPivot.rotation.z = st.angle;
      rig.reflectPivot.rotation.z = st.angle;

      this.updateSwitchVisuals(
        rig.mainSwitch,
        st.tiltAngle,
        st.glow,
        st.flash,
        rig.baseLightColor,
        false
      );
      this.updateSwitchVisuals(
        rig.reflectSwitch,
        st.tiltAngle,
        st.glow,
        st.flash,
        rig.baseLightColor,
        true
      );

      if ("emissive" in rig.bobMat) {
        rig.bobMat.emissive.copy(baseBobColor).multiplyScalar(0.08 + 0.28 * st.flash);
      }
    }

    const dist = this.sim.cameraDistance;
    const az = this.sim.cameraAzimuth;
    const el = this.sim.cameraElevation;
    this.camera.position.set(
      Math.cos(el) * Math.cos(az) * dist,
      Math.sin(el) * dist + 0.5,
      Math.cos(el) * Math.sin(az) * dist
    );
    this.camera.lookAt(0, -0.35, 0);

    if (this.keyLight) {
      const sweep = this.sim.lightSweep;
      this.keyLight.position.set(5.5 - sweep * 4.5, 10.5, 7.0 + sweep * 2.5);
      this.keyLight.intensity = 2.2 + sweep * 0.5;
    }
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
      winner: this.sim.winner,
      audioEvents: frameEvents,
    };
  }
}
