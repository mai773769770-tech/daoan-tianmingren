/**
 * 道安天命人 · 全屏实时 3D 游戏引擎 (Three.js WebGL)
 * 场景 1: 六卷取经山径 3D 开放探索世界（第三人称 WASD 操控天命人 + 6座3D土地庙 + 3D枯枝开梅 + 蒲团打坐崖）
 * 场景 2: 卷四/卷六 华村立交 3D 实景审计沙盘（3D高架弯道 + 实时车流大灯光锥 + 可视化护栏退让改造）
 * 场景 3: 卷三 霜白科技 3D 夜间高速智驾避险（3D透视三车道 + 实时躲避障碍 + 照妖镜透视扫描）
 */
window.Daoan3D = (function () {
  let renderer, scene, camera;
  let currentMode = "title"; // "title" | "world" | "interchange" | "adas" | "meditate"
  let clock = new THREE.Clock();
  let worldGroup, interchangeGroup, adasGroup;

  // Player & Camera state
  const keys = {};
  const player = {
    mesh: null,
    cape: null,
    staff: null,
    pos: new THREE.Vector3(-28, 0, 22),
    rotY: 0.7,
    speed: 0,
    walkPhase: 0
  };
  const camOrbit = { yaw: -0.55, pitch: 0.34, dist: 11.5, dragging: false, lastX: 0, lastY: 0 };

  // Shrines in 3D world coordinates
  const SHRINE_SPOTS = [
    { id: 1, vol: "卷一", name: "五洲观澜", root: "眼", x: -24, z: 16, gameplay: "世界蓝图 · 3D山巅瞭望" },
    { id: 2, vol: "卷二", name: "守望归途", root: "耳", x: -13, z: 7, gameplay: "风沙听声 · 多方证据勘察" },
    { id: 3, vol: "卷三", name: "智行合一", root: "鼻", x: -2, z: -2, gameplay: "进入 3D 夜间高速智驾试驾", sceneMode: "adas" },
    { id: 4, vol: "卷四", name: "把脉通衢", root: "舌", x: 10, z: -10, gameplay: "进入 3D 华村立交线形审计", sceneMode: "interchange" },
    { id: 5, vol: "卷五", name: "鉴往知来", root: "身", x: 22, z: -17, gameplay: "红尘数据洪流 · 事故归因" },
    { id: 6, vol: "卷六", name: "审患护安", root: "意", x: 34, z: -26, gameplay: "进入 3D 华村立交终局审计", sceneMode: "interchange" }
  ];

  const MEDITATION_SPOT = { x: -19, z: 24 };
  const shrineMeshes = [];
  const blossomMeshes = [];
  let incenseParticles = [];
  let ambientEmbers = null;
  let nearestInteract = null;

  // Interchange 3D scene state
  const interState = {
    guardrailLowered: false,
    curveWidened: false,
    guardrailMeshes: [],
    cars: [],
    hazardGlow: null,
    camAngle: 0.65,
    camRadius: 34,
    camHeight: 16
  };

  // ADAS 3D scene state
  const adasState = {
    lane: 1,
    carMesh: null,
    carX: 0,
    speed: 96,
    braking: 0,
    hp: 100,
    scannedCount: 0,
    hazards: [],
    roadStripes: [],
    scanCone: null,
    mouseNdc: new THREE.Vector2(0, 0),
    raycaster: new THREE.Raycaster(),
    spawnTimer: 1.0
  };

  // ==================== PROCEDURAL TEXTURES ====================
  function makeNoiseTexture(baseHex, speckHex, repeat = 8) {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 256;
    const ctx = c.getContext("2d");
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = speckHex;
      ctx.globalAlpha = Math.random() * 0.22;
      const s = 1 + Math.random() * 3;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, s, s);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    return tex;
  }

  function makeRoadTexture() {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 512;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#1c1f24";
    ctx.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 1500; i++) {
      ctx.fillStyle = "#2b3038";
      ctx.globalAlpha = 0.25;
      ctx.fillRect(Math.random() * 256, Math.random() * 512, 2, 2);
    }
    ctx.globalAlpha = 1;
    // Edge lines
    ctx.fillStyle = "#d9c293";
    ctx.fillRect(14, 0, 6, 512);
    ctx.fillRect(236, 0, 6, 512);
    // Dashed centerlines
    ctx.fillStyle = "#e8e2d5";
    for (let y = 0; y < 512; y += 64) {
      ctx.fillRect(90, y, 4, 34);
      ctx.fillRect(162, y, 4, 34);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 14);
    return tex;
  }

  function terrainHeight(x, z) {
    // Gentle mountain ridge following diagonal path from (-28,22) to (34,-26)
    const distFromPath = Math.abs((x * 0.62 + z * 0.78) + 0.5);
    const baseElevation = (x + 28) * 0.14 - (z - 22) * 0.08;
    const valley = Math.sin(x * 0.09) * Math.cos(z * 0.09) * 1.4;
    const cliff = distFromPath > 7 ? (distFromPath - 7) * 0.55 : 0;
    const dropOff = (x < -12 && z > 20) ? -Math.max(0, (z - 25) * 0.9) : 0;
    return baseElevation + valley * (distFromPath > 4 ? 1 : 0.25) + cliff * Math.sin(x * 0.12 + z * 0.08) + dropOff;
  }

  // ==================== BUILD WORLD 1: BLACK MYTH MOUNTAIN PILGRIMAGE ====================
  function buildPilgrimageWorld() {
    worldGroup = new THREE.Group();
    scene.add(worldGroup);

    // Lighting (moody golden dusk + cold mountain moonlight)
    const amb = new THREE.HemisphereLight(0x8899aa, 0x241a12, 0.75);
    worldGroup.add(amb);

    const sun = new THREE.DirectionalLight(0xffcf88, 1.35);
    sun.position.set(38, 48, 22);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 140;
    const d = 55;
    sun.shadow.camera.left = -d; sun.shadow.camera.right = d;
    sun.shadow.camera.top = d; sun.shadow.camera.bottom = -d;
    worldGroup.add(sun);

    const rimLight = new THREE.DirectionalLight(0x6b88b0, 0.55);
    rimLight.position.set(-40, 25, -35);
    worldGroup.add(rimLight);

    // Sculpted Mountain Terrain
    const geo = new THREE.PlaneGeometry(160, 160, 72, 72);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, terrainHeight(x, z));
    }
    geo.computeVertexNormals();
    const terrainMat = new THREE.MeshStandardMaterial({
      map: makeNoiseTexture("#26201a", "#3d3328", 18),
      roughness: 0.92,
      metalness: 0.05
    });
    const terrain = new THREE.Mesh(geo, terrainMat);
    terrain.receiveShadow = true;
    worldGroup.add(terrain);

    // Distant dramatic ink-wash mountain peaks encircling the horizon
    const peakMat = new THREE.MeshStandardMaterial({ color: 0x171412, roughness: 0.98, flatShading: true });
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const dist = 62 + Math.random() * 24;
      const h = 24 + Math.random() * 34;
      const r = 12 + Math.random() * 14;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), peakMat);
      peak.position.set(Math.cos(ang) * dist, h * 0.35 - 4, Math.sin(ang) * dist);
      peak.rotation.y = Math.random() * Math.PI;
      worldGroup.add(peak);
    }

    // Winding Flagstone Path connecting the 6 Shrines
    const stoneMat = new THREE.MeshStandardMaterial({
      map: makeNoiseTexture("#3a322a", "#52463a", 2),
      roughness: 0.85
    });
    const pathCurve = new THREE.CatmullRomCurve3(
      [new THREE.Vector3(-30, terrainHeight(-30, 23), 23), ...SHRINE_SPOTS.map(s => new THREE.Vector3(s.x, terrainHeight(s.x, s.z), s.z))]
    );
    for (let i = 0; i <= 75; i++) {
      const pt = pathCurve.getPoint(i / 75);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(2.6 + Math.random() * 0.6, 0.25, 1.4), stoneMat);
      slab.position.set(pt.x, pt.y + 0.06, pt.z);
      slab.rotation.y = -0.68 + (Math.random() - 0.5) * 0.35;
      slab.receiveShadow = true;
      worldGroup.add(slab);
    }

    // Build 6 3D Stone Shrines (土地庙)
    SHRINE_SPOTS.forEach((s, idx) => {
      const g = new THREE.Group();
      const y = terrainHeight(s.x, s.z);
      g.position.set(s.x, y, s.z);

      const baseMat = new THREE.MeshStandardMaterial({ color: 0x3b332c, roughness: 0.9 });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x2a221d, roughness: 0.78 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4ad65, emissive: 0x5c3c10, emissiveIntensity: 0.4, metalness: 0.7, roughness: 0.3 });

      // Pedestal
      const ped = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.7, 3.2), baseMat);
      ped.position.y = 0.35;
      ped.castShadow = true; ped.receiveShadow = true;
      g.add(ped);

      // Pillars
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([px, pz]) => {
        const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.5, 8), baseMat);
        pil.position.set(px * 1.05, 1.9, pz * 1.05);
        pil.castShadow = true;
        g.add(pil);
      });

      // Curved Pagoda Roof (two tiers)
      const roof1 = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.1, 4), roofMat);
      roof1.position.y = 3.5;
      roof1.rotation.y = Math.PI / 4;
      roof1.castShadow = true;
      g.add(roof1);

      const roof2 = new THREE.Mesh(new THREE.ConeGeometry(1.4, 0.85, 4), roofMat);
      roof2.position.y = 4.3;
      roof2.rotation.y = Math.PI / 4;
      g.add(roof2);

      // Glowing Incense Burner + Lantern Core
      const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.55, 10), goldMat);
      burner.position.set(0, 1.0, 1.15);
      g.add(burner);

      const orbMat = new THREE.MeshBasicMaterial({ color: idx <= 1 ? 0xffcb74 : 0x776c62 });
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), orbMat);
      orb.position.set(0, 2.0, 0);
      g.add(orb);

      // Light Beacon Pillar
      const beamMat = new THREE.MeshBasicMaterial({
        color: idx <= 1 ? 0xe5b865 : 0x554d45,
        transparent: true,
        opacity: idx <= 1 ? 0.16 : 0.04,
        side: THREE.DoubleSide
      });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.1, 14, 12, 1, true), beamMat);
      beam.position.y = 7.5;
      g.add(beam);

      const light = new THREE.PointLight(0xffb454, idx <= 1 ? 2.4 : 0.4, 14);
      light.position.set(0, 2.3, 0.8);
      g.add(light);

      worldGroup.add(g);
      shrineMeshes.push({ spot: s, group: g, orb, beam, light });

      // Place a gnarled 3D plum tree next to Shrine 1 & 2
      if (idx === 0 || idx === 1) {
        buildPlumTree(s.x - 3.6, terrainHeight(s.x - 3.6, s.z - 2.2), s.z - 2.2);
      }
    });

    // Ancient Pine Trees scattered on mountain slopes
    for (let i = 0; i < 42; i++) {
      const tx = (Math.random() - 0.5) * 110;
      const tz = (Math.random() - 0.5) * 110;
      const distPath = Math.abs((tx * 0.62 + tz * 0.78) + 0.5);
      if (distPath < 5.5) continue;
      buildPineTree(tx, terrainHeight(tx, tz), tz);
    }

    // Cliffside 3D Meditation Futon (蒲团打坐点)
    const medGroup = new THREE.Group();
    const my = terrainHeight(MEDITATION_SPOT.x, MEDITATION_SPOT.z);
    medGroup.position.set(MEDITATION_SPOT.x, my, MEDITATION_SPOT.z);
    const rock = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 0.6, 7), stoneMat);
    rock.position.y = 0.25;
    medGroup.add(rock);
    const cushion = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 1.0, 0.25, 16),
      new THREE.MeshStandardMaterial({ color: 0xb9965b, roughness: 0.9 })
    );
    cushion.position.y = 0.65;
    medGroup.add(cushion);
    const medLight = new THREE.PointLight(0x9ec5e8, 1.4, 9);
    medLight.position.y = 1.8;
    medGroup.add(medLight);
    worldGroup.add(medGroup);

    // Build 3D Player Avatar (天命人)
    buildPlayerAvatar();

    // Floating Golden Embers / Mountain Snow Particles
    const emberGeo = new THREE.BufferGeometry();
    const count = 420;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 100;
      arr[i * 3 + 1] = Math.random() * 26;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 100;
    }
    emberGeo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
    const emberMat = new THREE.PointsMaterial({
      color: 0xe8c47a,
      size: 0.24,
      transparent: true,
      opacity: 0.75
    });
    ambientEmbers = new THREE.Points(emberGeo, emberMat);
    worldGroup.add(ambientEmbers);
  }

  function buildPineTree(x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.34, 3.6, 6),
      new THREE.MeshStandardMaterial({ color: 0x2c2119, roughness: 0.95 })
    );
    trunk.position.y = 1.8;
    g.add(trunk);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x1a261f, roughness: 0.9, flatShading: true });
    [3.4, 4.7, 5.8].forEach((ly, i) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.1 - i * 0.45, 2.0, 7), leafMat);
      cone.position.y = ly;
      cone.castShadow = true;
      g.add(cone);
    });
    const sc = 0.75 + Math.random() * 0.75;
    g.scale.set(sc, sc, sc);
    worldGroup.add(g);
  }

  function buildPlumTree(x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const bark = new THREE.MeshStandardMaterial({ color: 0x261c16, roughness: 0.95 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.32, 3.8, 7), bark);
    trunk.position.y = 1.8;
    trunk.rotation.z = 0.22;
    g.add(trunk);

    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 2.8, 6), bark);
    b1.position.set(-1.0, 3.5, 0.3);
    b1.rotation.z = 0.95;
    g.add(b1);

    const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 2.4, 6), bark);
    b2.position.set(0.8, 3.8, -0.4);
    b2.rotation.z = -0.8;
    g.add(b2);

    // 3D Vermilion Plum Blossoms (bloom dynamically on incense save!)
    const spots = [[-1.6, 4.0, 0.4], [-0.9, 3.7, 0.2], [1.2, 4.3, -0.5], [0.5, 4.1, -0.2], [-2.1, 4.3, 0.5], [1.7, 4.6, -0.6]];
    spots.forEach((sp, i) => {
      const flower = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.26, 0),
        new THREE.MeshStandardMaterial({ color: 0xcf3d32, emissive: 0x4d100c, roughness: 0.5 })
      );
      flower.position.set(sp[0], sp[1], sp[2]);
      flower.visible = i < 1; // First blossom visible initially
      g.add(flower);
      blossomMeshes.push(flower);
    });

    worldGroup.add(g);
  }

  function buildPlayerAvatar() {
    const g = new THREE.Group();

    // Armor Torso
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x2d241d, metalness: 0.55, roughness: 0.45 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9b166, metalness: 0.85, roughness: 0.25, emissive: 0x3b2608 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xa83226, roughness: 0.75, side: THREE.DoubleSide });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.15, 8), armorMat);
    body.position.y = 1.05;
    body.castShadow = true;
    g.add(body);

    // Golden Shoulder Pauldrons
    [-0.4, 0.4].forEach(sx => {
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), goldMat);
      sh.position.set(sx, 1.48, 0);
      g.add(sh);
    });

    // Head + Golden Headband (紧箍)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), new THREE.MeshStandardMaterial({ color: 0x4a3a2d, roughness: 0.7 }));
    head.position.y = 1.85;
    head.castShadow = true;
    g.add(head);

    const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 8, 20), goldMat);
    circlet.rotation.x = Math.PI / 2;
    circlet.position.y = 1.94;
    g.add(circlet);

    // Flowing Vermilion Cape
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.25), redMat);
    cape.position.set(0, 1.05, -0.38);
    cape.rotation.x = 0.22;
    g.add(cape);
    player.cape = cape;

    // Golden Staff (金箍棒) strapped diagonally across back
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.9, 8), goldMat);
    staff.position.set(0.1, 1.45, -0.26);
    staff.rotation.z = 0.55;
    g.add(staff);
    player.staff = staff;

    // Subtle hero warm glow
    const heroLight = new THREE.PointLight(0xffcb78, 1.1, 7);
    heroLight.position.set(0, 2.2, 0.5);
    g.add(heroLight);

    player.pos.y = terrainHeight(player.pos.x, player.pos.z);
    g.position.copy(player.pos);
    player.mesh = g;
    worldGroup.add(g);
  }

  // ==================== BUILD WORLD 2: 3D 华村立交实景审计沙盘 ====================
  function buildInterchangeWorld() {
    interchangeGroup = new THREE.Group();
    interchangeGroup.visible = false;
    scene.add(interchangeGroup);

    const amb = new THREE.HemisphereLight(0xffb580, 0x221b20, 0.9);
    interchangeGroup.add(amb);

    const duskSun = new THREE.DirectionalLight(0xff9f5c, 1.6);
    duskSun.position.set(-40, 32, -25);
    interchangeGroup.add(duskSun);

    // Ground plane
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 180),
      new THREE.MeshStandardMaterial({ map: makeNoiseTexture("#1d1a18", "#2d2723", 20), roughness: 0.95 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.2;
    interchangeGroup.add(ground);

    // Elevated Curved Highway Deck (华村立交匝道)
    const roadTex = makeRoadTexture();
    const curvePts = [];
    for (let i = 0; i <= 40; i++) {
      const a = -0.75 + (i / 40) * 1.95;
      const r = 20;
      const y = 6.5 - (i / 40) * 3.6; // 4.8% Downhill slope!
      curvePts.push(new THREE.Vector3(Math.cos(a) * r - 8, y, Math.sin(a) * r));
    }
    const highwayCurve = new THREE.CatmullRomCurve3(curvePts);
    interState.curve = highwayCurve;

    // Build flat road ribbon segments along the 3D curve
    const deckMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.78 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x4b4642, roughness: 0.85 });
    const dangerGuardMat = new THREE.MeshStandardMaterial({ color: 0xcf4436, emissive: 0x4f120d, roughness: 0.5 });

    for (let i = 0; i < 40; i++) {
      const t0 = i / 40, t1 = (i + 1) / 40;
      const p0 = highwayCurve.getPoint(t0);
      const p1 = highwayCurve.getPoint(t1);
      const mid = p0.clone().add(p1).multiplyScalar(0.5);
      const len = p0.distanceTo(p1) + 0.12;

      const seg = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.55, len), deckMat);
      seg.position.copy(mid);
      seg.lookAt(p1);
      interchangeGroup.add(seg);

      // Concrete piers every 8 segments
      if (i % 8 === 0) {
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.0, mid.y + 0.2, 10), concreteMat);
        pier.position.set(mid.x, mid.y * 0.5 - 0.1, mid.z);
        interchangeGroup.add(pier);
      }

      // Inner sight-blocking tall guardrail (1.1m -> can be lowered/pushed back in audit fix!)
      const dir = p1.clone().sub(p0).normalize();
      const right = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.35, len), i > 12 && i < 28 ? dangerGuardMat : concreteMat);
      guard.position.copy(mid).addScaledVector(right, -3.2).add(new THREE.Vector3(0, 0.85, 0));
      guard.lookAt(p1.clone().addScaledVector(right, -3.2).add(new THREE.Vector3(0, 0.85, 0)));
      interchangeGroup.add(guard);
      if (i > 12 && i < 28) interState.guardrailMeshes.push(guard);
    }

    // Glowing Crimson Sightline Blind-Spot Volume on the Curve Apex
    const apex = highwayCurve.getPoint(0.5);
    const hazardGlow = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.2, 2.2, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xff4433, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
    );
    hazardGlow.position.set(apex.x, apex.y + 1.2, apex.z);
    interchangeGroup.add(hazardGlow);
    interState.hazardGlow = hazardGlow;

    // 3D Vehicles driving along the elevated curve with glowing headlight cones
    for (let v = 0; v < 4; v++) {
      const carG = new THREE.Group();
      const isTruck = v % 2 === 0;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(isTruck ? 1.9 : 1.5, isTruck ? 2.1 : 1.1, isTruck ? 4.4 : 3.0),
        new THREE.MeshStandardMaterial({ color: isTruck ? 0xd9ccb8 : 0x5c7c99, roughness: 0.4, metalness: 0.4 })
      );
      body.position.y = isTruck ? 1.25 : 0.75;
      carG.add(body);

      // Headlight volumetric cone
      const coneMat = new THREE.MeshBasicMaterial({ color: 0xffe4a0, transparent: true, opacity: 0.22, side: THREE.DoubleSide });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.4, 8.5, 14, 1, true), coneMat);
      cone.rotation.x = -Math.PI / 2;
      cone.position.set(0, 0.9, isTruck ? 6.2 : 5.4);
      carG.add(cone);

      // Brake tail glow
      const tail = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.35, 0.15),
        new THREE.MeshBasicMaterial({ color: 0xff3322 })
      );
      tail.position.set(0, 0.8, isTruck ? -2.25 : -1.55);
      carG.add(tail);

      interchangeGroup.add(carG);
      interState.cars.push({ mesh: carG, coneMat, tail, t: v * 0.25, speed: isTruck ? 0.075 : 0.095 });
    }
  }

  // ==================== BUILD WORLD 3: 3D 夜间高速智驾照妖试驾 ====================
  function buildAdasWorld() {
    adasGroup = new THREE.Group();
    adasGroup.visible = false;
    scene.add(adasGroup);

    const amb = new THREE.HemisphereLight(0x88b8e6, 0x101620, 0.85);
    adasGroup.add(amb);
    const moon = new THREE.DirectionalLight(0xb5d6f5, 1.1);
    moon.position.set(10, 28, 12);
    adasGroup.add(moon);

    // Endless Highway Asphalt
    const roadMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 160),
      new THREE.MeshStandardMaterial({ map: makeRoadTexture(), roughness: 0.75 })
    );
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.position.z = -50;
    adasGroup.add(roadMesh);
    adasState.roadMesh = roadMesh;

    // Glowing Cyber-Blue Guardrails
    const railMat = new THREE.MeshStandardMaterial({ color: 0x2c3c4c, emissive: 0x112233, metalness: 0.6, roughness: 0.4 });
    [-8.4, 8.4].forEach(rx => {
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, 160), railMat);
      r.position.set(rx, 0.55, -50);
      adasGroup.add(r);
    });

    // Player 3D Futuristic Test Vehicle
    const car = new THREE.Group();
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.85, 4.2),
      new THREE.MeshStandardMaterial({ color: 0xcfe2f2, metalness: 0.75, roughness: 0.2 })
    );
    chassis.position.y = 0.65;
    car.add(chassis);
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.65, 2.0),
      new THREE.MeshStandardMaterial({ color: 0x182533, metalness: 0.9, roughness: 0.1 })
    );
    cabin.position.set(0, 1.25, 0.2);
    car.add(cabin);

    // Golden 照妖镜 Scanner Cone projecting ahead
    const scanCone = new THREE.Mesh(
      new THREE.ConeGeometry(4.2, 22, 18, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xe5c384, transparent: true, opacity: 0.15, side: THREE.DoubleSide })
    );
    scanCone.rotation.x = Math.PI / 2;
    scanCone.position.set(0, 1.1, -12.5);
    car.add(scanCone);
    adasState.scanCone = scanCone;

    const headLight = new THREE.PointLight(0xaad6ff, 2.2, 26);
    headLight.position.set(0, 1.5, -3.5);
    car.add(headLight);

    car.position.set(0, 0, 4);
    adasGroup.add(car);
    adasState.carMesh = car;
  }

  function spawnAdasHazard() {
    const laneIdx = Math.floor(Math.random() * 3);
    const laneX = (laneIdx - 1) * 4.4;
    const types = [
      { label: "静止故障车 (AEB 漏检!)", color: 0x6c7a89, w: 2.2, h: 1.4, d: 4.0 },
      { label: "施工水马阵 (纯视觉误判!)", color: 0xd96832, w: 2.8, h: 1.0, d: 1.2 },
      { label: "盲区加塞重卡 (雷达未报警!)", color: 0x5c6873, w: 2.5, h: 2.8, d: 5.5 }
    ];
    const tpl = types[Math.floor(Math.random() * types.length)];
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(tpl.w, tpl.h, tpl.d),
      new THREE.MeshStandardMaterial({ color: tpl.color, roughness: 0.5 })
    );
    mesh.position.set(laneX, tpl.h / 2, -95);

    // Red wireframe outline revealed when 照妖镜 scans it!
    const wire = new THREE.Mesh(
      new THREE.BoxGeometry(tpl.w + 0.25, tpl.h + 0.25, tpl.d + 0.25),
      new THREE.MeshBasicMaterial({ color: 0xff4433, wireframe: true })
    );
    wire.visible = false;
    mesh.add(wire);

    adasGroup.add(mesh);
    adasState.hazards.push({ mesh, wire, lane: laneIdx, tpl, scanned: false, hit: false });
  }

  // ==================== PUBLIC API & MODE SWITCHING ====================
  function init(containerId, callbacks) {
    const container = document.getElementById(containerId);
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x110e0c);
    scene.fog = new THREE.FogExp2(0x16120f, 0.018);

    camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.1, 260);
    camera.position.set(-14, 14, 34);

    buildPilgrimageWorld();
    buildInterchangeWorld();
    buildAdasWorld();

    // Events
    window.addEventListener("resize", () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener("keydown", e => {
      const k = e.key.toLowerCase();
      keys[k] = true;
      if (currentMode === "adas") {
        if (k === "a" || e.key === "ArrowLeft") { adasState.lane = Math.max(0, adasState.lane - 1); window.GameSFX && window.GameSFX.whoosh(); }
        if (k === "d" || e.key === "ArrowRight") { adasState.lane = Math.min(2, adasState.lane + 1); window.GameSFX && window.GameSFX.whoosh(); }
        if (e.code === "Space") { e.preventDefault(); adasState.braking = 0.85; window.GameSFX && window.GameSFX.alertBeep(); }
      }
      if (currentMode === "world" && k === "e" && nearestInteract && callbacks.onInteract) {
        callbacks.onInteract(nearestInteract);
      }
      if (currentMode === "world" && k >= "1" && k <= "6") {
        teleportToShrine(Number(k));
      }
    });
    window.addEventListener("keyup", e => { keys[e.key.toLowerCase()] = false; });

    renderer.domElement.addEventListener("mousedown", e => {
      camOrbit.dragging = true;
      camOrbit.lastX = e.clientX;
      camOrbit.lastY = e.clientY;
    });
    window.addEventListener("mouseup", () => { camOrbit.dragging = false; });
    window.addEventListener("mousemove", e => {
      adasState.mouseNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
      adasState.mouseNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
      if (!camOrbit.dragging) return;
      const dx = e.clientX - camOrbit.lastX;
      const dy = e.clientY - camOrbit.lastY;
      camOrbit.lastX = e.clientX; camOrbit.lastY = e.clientY;
      if (currentMode === "world") {
        camOrbit.yaw -= dx * 0.006;
        camOrbit.pitch = Math.max(0.12, Math.min(0.85, camOrbit.pitch + dy * 0.004));
      } else if (currentMode === "interchange") {
        interState.camAngle -= dx * 0.006;
        interState.camHeight = Math.max(6, Math.min(34, interState.camHeight + dy * 0.08));
      }
    });

    // Main 60fps loop
    function animate() {
      requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.elapsedTime;

      if (currentMode === "title") {
        camera.position.set(
          -18 + Math.sin(t * 0.16) * 10,
          11 + Math.sin(t * 0.25) * 1.4,
          28 + Math.cos(t * 0.14) * 7
        );
        camera.lookAt(-6, 4, 2);
        animateWorldAmbience(dt, t);
      } else if (currentMode === "world") {
        updatePlayerMovement(dt, t, callbacks);
        animateWorldAmbience(dt, t);
      } else if (currentMode === "meditate") {
        camera.position.lerp(new THREE.Vector3(MEDITATION_SPOT.x - 6, terrainHeight(MEDITATION_SPOT.x, MEDITATION_SPOT.z) + 3.2, MEDITATION_SPOT.z + 6), 0.04);
        camera.lookAt(MEDITATION_SPOT.x + 8, terrainHeight(MEDITATION_SPOT.x, MEDITATION_SPOT.z) + 1.5, MEDITATION_SPOT.z - 12);
        animateWorldAmbience(dt, t);
      } else if (currentMode === "interchange") {
        updateInterchangeScene(dt, t);
      } else if (currentMode === "adas") {
        updateAdasScene(dt, t, callbacks);
      }

      renderer.render(scene, camera);
    }
    animate();
  }

  function animateWorldAmbience(dt, t) {
    if (ambientEmbers) {
      const pos = ambientEmbers.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) + dt * 0.45;
        if (y > 26) y = 0.5;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }

    shrineMeshes.forEach((sm, i) => {
      sm.orb.rotation.y = t * 0.9 + i;
      sm.orb.position.y = 2.0 + Math.sin(t * 2 + i) * 0.12;
    });

    // Incense smoke particles rising
    for (let i = incenseParticles.length - 1; i >= 0; i--) {
      const p = incenseParticles[i];
      p.mesh.position.y += dt * 1.6;
      p.mesh.position.x += Math.sin(t * 3 + i) * dt * 0.3;
      p.life -= dt * 0.55;
      p.mesh.material.opacity = Math.max(0, p.life * 0.7);
      if (p.life <= 0) {
        worldGroup.remove(p.mesh);
        incenseParticles.splice(i, 1);
      }
    }
  }

  function updatePlayerMovement(dt, t, callbacks) {
    let moveF = 0, moveR = 0;
    if (keys["w"] || keys["arrowup"]) moveF += 1;
    if (keys["s"] || keys["arrowdown"]) moveF -= 1;
    if (keys["d"] || keys["arrowright"]) moveR += 1;
    if (keys["a"] || keys["arrowleft"]) moveR -= 1;

    const moving = moveF !== 0 || moveR !== 0;
    const spd = (keys["shift"] ? 14 : 8.5) * dt;

    if (moving) {
      const fwd = new THREE.Vector3(-Math.sin(camOrbit.yaw), 0, -Math.cos(camOrbit.yaw));
      const right = new THREE.Vector3(Math.cos(camOrbit.yaw), 0, -Math.sin(camOrbit.yaw));
      const dir = new THREE.Vector3().addScaledVector(fwd, moveF).addScaledVector(right, moveR).normalize();

      player.pos.x = Math.max(-44, Math.min(44, player.pos.x + dir.x * spd));
      player.pos.z = Math.max(-40, Math.min(36, player.pos.z + dir.z * spd));
      player.pos.y = terrainHeight(player.pos.x, player.pos.z);

      const targetYaw = Math.atan2(dir.x, dir.z);
      player.rotY = targetYaw;
      player.walkPhase += dt * (keys["shift"] ? 14 : 9);
    }

    player.mesh.position.set(
      player.pos.x,
      player.pos.y + (moving ? Math.abs(Math.sin(player.walkPhase)) * 0.14 : 0),
      player.pos.z
    );
    player.mesh.rotation.y = player.rotY;
    if (player.cape) {
      player.cape.rotation.x = 0.2 + (moving ? 0.35 + Math.sin(t * 10) * 0.1 : Math.sin(t * 2) * 0.05);
    }

    // Smooth 3rd-person trailing camera
    const cx = player.pos.x + Math.sin(camOrbit.yaw) * Math.cos(camOrbit.pitch) * camOrbit.dist;
    const cy = player.pos.y + Math.sin(camOrbit.pitch) * camOrbit.dist + 2.4;
    const cz = player.pos.z + Math.cos(camOrbit.yaw) * Math.cos(camOrbit.pitch) * camOrbit.dist;
    camera.position.lerp(new THREE.Vector3(cx, Math.max(terrainHeight(cx, cz) + 1.5, cy), cz), 0.12);
    camera.lookAt(player.pos.x, player.pos.y + 1.7, player.pos.z);

    // Proximity detection to Shrines & Meditation Cushion
    let found = null;
    for (const s of SHRINE_SPOTS) {
      const dist = Math.hypot(player.pos.x - s.x, player.pos.z - s.z);
      if (dist < 5.5) {
        found = { type: "shrine", spot: s };
        break;
      }
    }
    if (!found && Math.hypot(player.pos.x - MEDITATION_SPOT.x, player.pos.z - MEDITATION_SPOT.z) < 4.5) {
      found = { type: "meditation" };
    }

    if (JSON.stringify(found?.spot?.id || found?.type) !== JSON.stringify(nearestInteract?.spot?.id || nearestInteract?.type)) {
      nearestInteract = found;
      if (callbacks.onProximityChange) callbacks.onProximityChange(found);
    }
  }

  function updateInterchangeScene(dt, t) {
    // Orbiting camera around the 3D overpass curve
    interState.camAngle += dt * 0.07;
    camera.position.set(
      Math.cos(interState.camAngle) * interState.camRadius,
      interState.camHeight,
      Math.sin(interState.camAngle) * interState.camRadius
    );
    camera.lookAt(0, 4.5, 4);

    if (interState.hazardGlow) {
      interState.hazardGlow.visible = !interState.guardrailLowered;
      interState.hazardGlow.material.opacity = 0.18 + Math.sin(t * 5) * 0.1;
    }

    // Move 3D cars along the elevated curve
    interState.cars.forEach(c => {
      c.t = (c.t + dt * c.speed) % 1;
      const pos = interState.curve.getPoint(c.t);
      const next = interState.curve.getPoint((c.t + 0.015) % 1);
      c.mesh.position.copy(pos);
      c.mesh.lookAt(next);

      const inDangerZone = !interState.guardrailLowered && c.t > 0.34 && c.t < 0.66;
      c.coneMat.color.setHex(inDangerZone ? 0xff4433 : 0x9ce0be);
      c.tail.material.color.setHex(inDangerZone ? 0xff2211 : 0x551111);
    });
  }

  function updateAdasScene(dt, t, callbacks) {
    if (adasState.braking > 0) adasState.braking -= dt;
    const targetSpd = adasState.braking > 0 ? 38 : 98;
    adasState.speed += (targetSpd - adasState.speed) * 0.1;

    // Scroll asphalt texture
    if (adasState.roadMesh) {
      adasState.roadMesh.material.map.offset.y -= dt * (adasState.speed * 0.045);
    }

    // Steer 3D player car
    const targetX = (adasState.lane - 1) * 4.4;
    adasState.carX += (targetX - adasState.carX) * 0.18;
    adasState.carMesh.position.x = adasState.carX;
    adasState.carMesh.rotation.z = (adasState.carX - targetX) * 0.06;

    // Aim camera behind 3D car
    camera.position.lerp(new THREE.Vector3(adasState.carX * 0.55, 4.4, 12.2), 0.12);
    camera.lookAt(adasState.carX * 0.4, 1.5, -24);

    // Aim 照妖镜 cone slightly toward mouse X
    if (adasState.scanCone) {
      adasState.scanCone.rotation.y = -adasState.mouseNdc.x * 0.38;
    }

    // Spawn hazards
    adasState.spawnTimer -= dt;
    if (adasState.spawnTimer <= 0 && adasState.hazards.length < 4) {
      spawnAdasHazard();
      adasState.spawnTimer = 1.65;
    }

    // Raycast 照妖镜 scan from cursor
    adasState.raycaster.setFromCamera(adasState.mouseNdc, camera);
    const hazardMeshes = adasState.hazards.map(h => h.mesh);
    const hits = adasState.raycaster.intersectObjects(hazardMeshes, false);
    if (hits.length > 0) {
      const hitObj = hits[0].object;
      const hz = adasState.hazards.find(h => h.mesh === hitObj);
      if (hz && !hz.scanned) {
        hz.scanned = true;
        hz.wire.visible = true;
        adasState.scannedCount += 1;
        window.GameSFX && window.GameSFX.chime(adasState.scannedCount);
        if (callbacks.onAdasEvent) callbacks.onAdasEvent("scan", hz.tpl.label, adasState.scannedCount, adasState.hp);
      }
    }

    // Move hazards & check collisions
    for (let i = adasState.hazards.length - 1; i >= 0; i--) {
      const hz = adasState.hazards[i];
      hz.mesh.position.z += dt * (adasState.speed * 0.42);
      if (!hz.hit && hz.mesh.position.z > 1.0 && hz.mesh.position.z < 6.5 && Math.abs(hz.mesh.position.x - adasState.carX) < 2.2) {
        hz.hit = true;
        if (adasState.braking > 0) {
          window.GameSFX && window.GameSFX.chime(4);
          if (callbacks.onAdasEvent) callbacks.onAdasEvent("brake_save", "人工急刹接管避险成功！", adasState.scannedCount, adasState.hp);
        } else {
          adasState.hp = Math.max(0, adasState.hp - 25);
          window.GameSFX && window.GameSFX.gavelStrike();
          if (callbacks.onAdasEvent) callbacks.onAdasEvent("crash", `AEB 漏检碰撞：${hz.tpl.label}`, adasState.scannedCount, adasState.hp);
        }
      }
      if (hz.mesh.position.z > 16) {
        adasGroup.remove(hz.mesh);
        adasState.hazards.splice(i, 1);
      }
    }
  }

  function setMode(mode) {
    currentMode = mode;
    worldGroup.visible = (mode === "title" || mode === "world" || mode === "meditate");
    interchangeGroup.visible = (mode === "interchange");
    adasGroup.visible = (mode === "adas");

    if (mode === "adas") {
      scene.background = new THREE.Color(0x070b11);
      scene.fog = new THREE.FogExp2(0x0a111a, 0.017);
      adasState.hp = 100;
      adasState.scannedCount = 0;
    } else if (mode === "interchange") {
      scene.background = new THREE.Color(0x1f1412);
      scene.fog = new THREE.FogExp2(0x241714, 0.011);
    } else {
      scene.background = new THREE.Color(0x110e0c);
      scene.fog = new THREE.FogExp2(0x16120f, 0.017);
    }
  }

  function teleportToShrine(id) {
    const s = SHRINE_SPOTS.find(x => x.id === id);
    if (!s) return;
    player.pos.set(s.x - 2.6, terrainHeight(s.x - 2.6, s.z + 2.6), s.z + 2.6);
    window.GameSFX && window.GameSFX.chime(id);
  }

  function lightIncenseFX(shrineId, totalIncense) {
    const sm = shrineMeshes.find(x => x.spot.id === shrineId) || shrineMeshes[0];
    if (sm) {
      sm.light.intensity = 3.8;
      sm.beam.material.opacity = 0.28;
      sm.orb.material.color.setHex(0xffe08a);
      for (let i = 0; i < 16; i++) {
        const p = new THREE.Mesh(
          new THREE.SphereGeometry(0.18 + Math.random() * 0.16, 6, 6),
          new THREE.MeshBasicMaterial({ color: 0xe8c47a, transparent: true, opacity: 0.7 })
        );
        p.position.set(sm.spot.x + (Math.random() - 0.5) * 0.8, terrainHeight(sm.spot.x, sm.spot.z) + 1.4, sm.spot.z + 1.1);
        worldGroup.add(p);
        incenseParticles.push({ mesh: p, life: 1.0 + Math.random() * 0.6 });
      }
    }
    // Bloom 3D vermilion blossoms on the 3D plum trees!
    blossomMeshes.forEach((fl, idx) => {
      fl.visible = idx < totalIncense;
    });
  }

  function toggleInterchangeFix() {
    interState.guardrailLowered = !interState.guardrailLowered;
    interState.guardrailMeshes.forEach(g => {
      g.scale.y = interState.guardrailLowered ? 0.52 : 1.0;
      g.material.color.setHex(interState.guardrailLowered ? 0x5a8a73 : 0xcf4436);
      g.material.emissive.setHex(interState.guardrailLowered ? 0x10281e : 0x4f120d);
    });
    window.GameSFX && window.GameSFX.gavelStrike();
    return interState.guardrailLowered;
  }

  return {
    init,
    setMode,
    teleportToShrine,
    lightIncenseFX,
    toggleInterchangeFix,
    SHRINE_SPOTS
  };
})();
