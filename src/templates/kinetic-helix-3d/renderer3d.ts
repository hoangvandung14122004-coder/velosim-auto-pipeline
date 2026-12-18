import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { KineticHelixConfig, MathRaceJob } from "../../planner/schemas.js";
import type { AudioEvent } from "../math-race-3d/simulation.js";
import { HELIX_COLUMN_HEIGHT, KineticHelixSimulation } from "./simulation.js";

function polygonRadiusAtAngle(
  theta: number,
  sides: number,
  circumRadius: number
): number {
  const sector = (Math.PI * 2) / sides;
  const wrapped = ((theta % sector) + sector) % sector;
  const local = wrapped - sector * 0.5;
  return (circumRadius * Math.cos(sector * 0.5)) / Math.max(0.25, Math.cos(local));
}

function buildStudioBackdropTexture(topHex: string, bottomHex: string): THREE.CanvasTexture {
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

  // Subtle studio radial vignette glow in center
  const rad = ctx.createRadialGradient(256, 480, 40, 256, 480, 480);
  rad.addColorStop(0, "rgba(255, 255, 255, 0.08)");
  rad.addColorStop(1, "rgba(0, 0, 0, 0.25)");
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildEngravedBandTexture(
  baseHex: string,
  accentHex: string,
  lines: string[],
  softwareGl: boolean
): THREE.CanvasTexture {
  const texSize = softwareGl ? 512 : 1024;
  const scale = texSize / 1024;
  const canvas = document.createElement("canvas");
  canvas.width = texSize;
  canvas.height = texSize;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle brushed surface grain
  ctx.strokeStyle = "rgba(255, 255, 255, 0.035)";
  ctx.lineWidth = Math.max(1, 2 * scale);
  const grainStep = Math.max(3, Math.round(6 * scale));
  for (let y = 0; y < canvas.height; y += grainStep) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  // Diegetic engraved typography centered on the front-facing UV window (u around 0.5)
  const centerX = canvas.width * 0.5;
  const fontSize = Math.round(54 * scale);
  const lineSpacing = Math.round(74 * scale);
  const totalTextH = (lines.length - 1) * lineSpacing;
  const startY = canvas.height * 0.52 - totalTextH * 0.5;

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif`;

  lines.forEach((line, idx) => {
    const y = startY + idx * lineSpacing;
    // Recessed shadow + bright edge highlight for carved look
    ctx.fillStyle = "rgba(0, 0, 0, 0.68)";
    ctx.fillText(line, centerX - 2 * scale, y - 2 * scale);
    ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
    ctx.fillText(line, centerX + 1.5 * scale, y + 1.5 * scale);
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.88;
    ctx.fillText(line, centerX, y);
    ctx.globalAlpha = 1;
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = softwareGl ? 1 : 4;
  return tex;
}

function buildHelicalSliceGeometry(
  y0: number,
  y1: number,
  totalHeight: number,
  cfg: KineticHelixConfig,
  softwareGl: boolean
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const sides = cfg.prismSides;
  const faceSubdivs = softwareGl ? 2 : 4;
  const vSegs = softwareGl ? 3 : 6;
  const rOuterBase = 1.24;
  const rIn = 0.54;
  const totalTwist = cfg.helixTwistTurns * Math.PI * 2;
  // Center front camera angle (~0.52 rad in x-z plane -> atan2(z,x) around 1.05 rad) to UV u=0.5
  const frontAngleCenter = 1.05;

  const pushVert = (x: number, y: number, z: number, u: number, v: number): number => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    uvs.push(u, v);
    return idx;
  };

  const angleToFrontU = (worldAngle: number): number => {
    let diff = worldAngle - frontAngleCenter;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    // Map [-0.55..0.55] rad across [0.22..0.78] so text sits cleanly on front faces
    return 0.5 + diff / (Math.PI * 1.15);
  };

  // 1. Outer helical polygon faces (per-face vertices keep polygon corners razor sharp)
  const sector = (Math.PI * 2) / sides;
  for (let s = 0; s < sides; s++) {
    const tStart = s * sector;
    const baseVertexIndex = positions.length / 3;
    for (let iv = 0; iv <= vSegs; iv++) {
      const fy = iv / vSegs;
      const y = y0 + (y1 - y0) * fy;
      const v = y / totalHeight;
      const twist = (y / totalHeight) * totalTwist;

      for (let ia = 0; ia <= faceSubdivs; ia++) {
        const theta = tStart + (ia / faceSubdivs) * sector;
        const r = polygonRadiusAtAngle(theta, sides, rOuterBase);
        const worldAng = theta + twist;
        const x = Math.cos(worldAng) * r;
        const z = Math.sin(worldAng) * r;
        pushVert(x, y, z, angleToFrontU(worldAng), v);
      }
    }

    const rowStride = faceSubdivs + 1;
    for (let iv = 0; iv < vSegs; iv++) {
      for (let ia = 0; ia < faceSubdivs; ia++) {
        const a = baseVertexIndex + iv * rowStride + ia;
        const b = a + 1;
        const d = a + rowStride;
        const c = d + 1;
        // Outward winding: (A, D, C), (A, C, B)
        indices.push(a, d, c, a, c, b);
      }
    }
  }

  // 2. Inner cylindrical bore wall (inward normals)
  const boreSegs = sides * faceSubdivs;
  const boreBase = positions.length / 3;
  for (let iv = 0; iv <= vSegs; iv++) {
    const fy = iv / vSegs;
    const y = y0 + (y1 - y0) * fy;
    const v = y / totalHeight;
    const twist = (y / totalHeight) * totalTwist;
    for (let ia = 0; ia <= boreSegs; ia++) {
      const theta = (ia / boreSegs) * Math.PI * 2;
      const worldAng = theta + twist;
      const x = Math.cos(worldAng) * rIn;
      const z = Math.sin(worldAng) * rIn;
      pushVert(x, y, z, 0.05, v);
    }
  }
  const boreStride = boreSegs + 1;
  for (let iv = 0; iv < vSegs; iv++) {
    for (let ia = 0; ia < boreSegs; ia++) {
      const a = boreBase + iv * boreStride + ia;
      const b = a + 1;
      const d = a + boreStride;
      const c = d + 1;
      // Inward winding
      indices.push(a, b, c, a, c, d);
    }
  }

  // 3. Top and Bottom horizontal caps
  const addCap = (y: number, isTop: boolean) => {
    const twist = (y / totalHeight) * totalTwist;
    const v = y / totalHeight;
    for (let s = 0; s < sides; s++) {
      const tStart = s * sector;
      const capBase = positions.length / 3;
      for (let ia = 0; ia <= faceSubdivs; ia++) {
        const theta = tStart + (ia / faceSubdivs) * sector;
        const worldAng = theta + twist;
        const rOut = polygonRadiusAtAngle(theta, sides, rOuterBase);
        pushVert(Math.cos(worldAng) * rIn, y, Math.sin(worldAng) * rIn, 0.05, v);
        pushVert(Math.cos(worldAng) * rOut, y, Math.sin(worldAng) * rOut, 0.05, v);
      }
      for (let ia = 0; ia < faceSubdivs; ia++) {
        const i0 = capBase + ia * 2;
        const o0 = i0 + 1;
        const i1 = i0 + 2;
        const o1 = i0 + 3;
        if (isTop) {
          indices.push(i0, o0, o1, i0, o1, i1);
        } else {
          indices.push(i0, i1, o1, i0, o1, o0);
        }
      }
    }
  };
  addCap(y1, true);
  addCap(y0, false);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildHelicalAugerGeometry(
  totalHeight: number,
  cfg: KineticHelixConfig,
  softwareGl: boolean
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const flutes = cfg.fluteCount;
  const angSegs = flutes * (softwareGl ? 8 : 16);
  const vSegs = softwareGl ? 20 : 48;
  const rHub = 0.21;
  const rTip = 0.525;
  const totalTwist = cfg.helixTwistTurns * Math.PI * 2;

  const fluteRadius = (theta: number): number => {
    const wave = 0.5 + 0.5 * Math.cos(flutes * theta);
    return rHub + (rTip - rHub) * Math.pow(wave, 1.35);
  };

  const pushVert = (x: number, y: number, z: number, u: number, v: number): number => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    uvs.push(u, v);
    return idx;
  };

  const bodyBase = positions.length / 3;
  for (let iv = 0; iv <= vSegs; iv++) {
    const fy = iv / vSegs;
    const y = fy * totalHeight;
    const twist = fy * totalTwist;
    for (let ia = 0; ia <= angSegs; ia++) {
      const theta = (ia / angSegs) * Math.PI * 2;
      const r = fluteRadius(theta);
      const worldAng = theta + twist;
      pushVert(Math.cos(worldAng) * r, y, Math.sin(worldAng) * r, ia / angSegs, fy);
    }
  }
  const stride = angSegs + 1;
  for (let iv = 0; iv < vSegs; iv++) {
    for (let ia = 0; ia < angSegs; ia++) {
      const a = bodyBase + iv * stride + ia;
      const b = a + 1;
      const d = a + stride;
      const c = d + 1;
      indices.push(a, d, c, a, c, b);
    }
  }

  // Top and bottom flat caps
  const addCap = (y: number, isTop: boolean) => {
    const fy = y / totalHeight;
    const twist = fy * totalTwist;
    const centerIdx = pushVert(0, y, 0, 0.5, 0.5);
    const ringBase = positions.length / 3;
    for (let ia = 0; ia <= angSegs; ia++) {
      const theta = (ia / angSegs) * Math.PI * 2;
      const r = fluteRadius(theta);
      const worldAng = theta + twist;
      pushVert(Math.cos(worldAng) * r, y, Math.sin(worldAng) * r, ia / angSegs, fy);
    }
    for (let ia = 0; ia < angSegs; ia++) {
      const p0 = ringBase + ia;
      const p1 = p0 + 1;
      if (isTop) {
        indices.push(centerIdx, p0, p1);
      } else {
        indices.push(centerIdx, p1, p0);
      }
    }
  };
  addCap(totalHeight, true);
  addCap(0, false);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

export class KineticHelixSceneController {
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private sim!: KineticHelixSimulation;
  private job!: MathRaceJob;

  private sliceMeshes: THREE.Mesh[] = [];
  private augerMesh!: THREE.Mesh;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private pedestalGroup!: THREE.Group;

  private isSoftwareWebGL(): boolean {
    return /Linux/i.test(navigator.userAgent);
  }

  public init(job: MathRaceJob): void {
    this.job = job;
    this.sim = new KineticHelixSimulation(job);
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
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.shadowMap.enabled = !softwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    if (softwareGl) {
      // Skip expensive PMREM IBL & backdrop texture sampling on CPU SwiftShader
      this.scene.background = new THREE.Color(cfg.bgTopHex);
    } else {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environmentIntensity = 0.82;
      pmrem.dispose();
      this.scene.background = buildStudioBackdropTexture(cfg.bgTopHex, cfg.bgBottomHex);
    }

    this.camera = new THREE.PerspectiveCamera(36, job.width / job.height, 0.1, 100);
    this.setupLights(cfg, softwareGl);
    this.setupObjects(cfg, softwareGl);
    this.syncVisuals();
    this.renderer.render(this.scene, this.camera);
  }

  private setupLights(cfg: KineticHelixConfig, softwareGl: boolean): void {
    const ambient = new THREE.AmbientLight("#f8fafc", softwareGl ? 1.15 : 0.9);
    this.scene.add(ambient);

    this.keyLight = new THREE.DirectionalLight("#fff8eb", 2.25);
    this.keyLight.position.set(5.5, 9.5, 7.5);
    this.keyLight.castShadow = !softwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 30;
    this.keyLight.shadow.camera.left = -4.5;
    this.keyLight.shadow.camera.right = 4.5;
    this.keyLight.shadow.camera.top = 6;
    this.keyLight.shadow.camera.bottom = -4;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(cfg.accentHex, 1.35);
    this.rimLight.position.set(-6.0, 5.0, -5.5);
    this.scene.add(this.rimLight);
  }

  private setupObjects(cfg: KineticHelixConfig, softwareGl: boolean): void {
    this.pedestalGroup = new THREE.Group();
    this.pedestalGroup.position.set(0, -HELIX_COLUMN_HEIGHT * 0.5, 0);
    this.scene.add(this.pedestalGroup);

    // Matte studio ground disc receiving cast shadows
    const floorGeom = new THREE.CircleGeometry(6.2, softwareGl ? 24 : 48);
    const floorMat = softwareGl
      ? new THREE.MeshPhongMaterial({
          color: cfg.bgBottomHex,
          shininess: 12,
          specular: "#334155",
        })
      : new THREE.MeshStandardMaterial({
          color: cfg.bgBottomHex,
          roughness: 0.9,
          metalness: 0.05,
        });
    const floor = new THREE.Mesh(floorGeom, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    floor.receiveShadow = !softwareGl;
    this.pedestalGroup.add(floor);

    // Subtle glowing precision base ring under the prism
    const ringGeom = new THREE.RingGeometry(1.36, 1.44, softwareGl ? 32 : 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: cfg.accentHex,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
    const baseRing = new THREE.Mesh(ringGeom, ringMat);
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.005;
    this.pedestalGroup.add(baseRing);

    const texPrimary = buildEngravedBandTexture(
      cfg.bandPrimaryHex,
      cfg.accentHex,
      cfg.engravedLines,
      softwareGl
    );
    const texSecondary = buildEngravedBandTexture(
      cfg.bandSecondaryHex,
      "#0f172a",
      cfg.engravedLines,
      softwareGl
    );

    const matPrimary = softwareGl
      ? new THREE.MeshPhongMaterial({
          map: texPrimary,
          shininess: 55,
          specular: "#94a3b8",
        })
      : new THREE.MeshStandardMaterial({
          map: texPrimary,
          roughness: 0.38,
          metalness: 0.25,
        });
    const matSecondary = softwareGl
      ? new THREE.MeshPhongMaterial({
          map: texSecondary,
          shininess: 85,
          specular: "#e2e8f0",
        })
      : new THREE.MeshStandardMaterial({
          map: texSecondary,
          roughness: 0.26,
          metalness: 0.55,
        });

    const n = cfg.sliceCount;
    for (let i = 0; i < n; i++) {
      const y0 = (i / n) * HELIX_COLUMN_HEIGHT;
      const y1 = ((i + 1) / n) * HELIX_COLUMN_HEIGHT;
      const sliceGeom = buildHelicalSliceGeometry(
        y0,
        y1,
        HELIX_COLUMN_HEIGHT,
        cfg,
        softwareGl
      );
      const mesh = new THREE.Mesh(sliceGeom, i % 2 === 0 ? matPrimary : matSecondary);
      mesh.castShadow = !softwareGl;
      mesh.receiveShadow = !softwareGl;
      this.pedestalGroup.add(mesh);
      this.sliceMeshes.push(mesh);
    }

    const augerGeom = buildHelicalAugerGeometry(HELIX_COLUMN_HEIGHT, cfg, softwareGl);
    const augerMat = softwareGl
      ? new THREE.MeshPhongMaterial({
          color: cfg.augerColorHex,
          shininess: 85,
          specular: "#e2e8f0",
        })
      : new THREE.MeshStandardMaterial({
          color: cfg.augerColorHex,
          roughness: 0.22,
          metalness: 0.68,
        });
    this.augerMesh = new THREE.Mesh(augerGeom, augerMat);
    this.augerMesh.castShadow = !softwareGl;
    this.augerMesh.receiveShadow = !softwareGl;
    this.pedestalGroup.add(this.augerMesh);
  }

  private syncVisuals(): void {
    for (let i = 0; i < this.sim.slices.length; i++) {
      const st = this.sim.slices[i];
      const mesh = this.sliceMeshes[i];
      if (!mesh) continue;
      mesh.position.y = st.yOffset;
      mesh.rotation.y = st.rotY;
    }

    if (this.augerMesh) {
      this.augerMesh.position.y = this.sim.augerY;
      this.augerMesh.rotation.y = this.sim.augerRotY;
    }

    const dist = this.sim.cameraDistance;
    const az = this.sim.cameraAzimuth;
    const el = this.sim.cameraElevation;
    this.camera.position.set(
      Math.cos(el) * Math.cos(az) * dist,
      Math.sin(el) * dist + 0.55,
      Math.cos(el) * Math.sin(az) * dist
    );
    this.camera.lookAt(0, 0.22, 0);

    if (this.keyLight) {
      const sweep = this.sim.lightSweep;
      this.keyLight.position.set(
        5.5 - sweep * 4.5,
        9.5,
        7.5 + sweep * 2.5
      );
      this.keyLight.intensity = 2.25 + sweep * 0.45;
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
