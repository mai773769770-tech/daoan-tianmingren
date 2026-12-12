/* 东方器物物理动效引擎 · Canvas 粒子 / 阻尼弹簧天平 / 燃香飘雪 / 拂袖拨云 / 水墨转场 */
const FX = (() => {
  let canvas, ctx, w = 0, h = 0, dpr = 1;
  let rafId = null;
  let mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
  let parallax = { x: 0, y: 0 };

  // 粒子池
  const smoke = [];
  const motes = [];
  const snow = [];
  const bursts = [];
  const arcs = [];
  const slipTrails = [];

  // 天平阻尼物理态
  const scalePhys = {
    angle: -8.5,
    vel: 0,
    target: -8.5,
    needle: -11.5,
    needleVel: 0,
    panBounce: 0,
    panBounceVel: 0,
    active: false
  };

  // 透雾镜平滑跟随
  const mirrorPhys = {
    x: -400, y: -400, tx: -400, ty: -400, visible: false
  };

  function isLow() {
    return typeof s !== 'undefined' && !!s.low;
  }

  function resize() {
    if (!canvas) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initParticles() {
    motes.length = 0;
    for (let i = 0; i < 42; i++) {
      motes.push({
        x: Math.random(),
        y: Math.random(),
        r: 1 + Math.random() * 2.1,
        vx: (Math.random() - 0.35) * 0.00018,
        vy: -0.00015 - Math.random() * 0.00028,
        phase: Math.random() * Math.PI * 2
      });
    }
    snow.length = 0;
    for (let i = 0; i < 95; i++) {
      const layer = i < 45 ? 0 : i < 80 ? 1 : 2;
      snow.push({
        x: Math.random(),
        y: Math.random(),
        r: layer === 0 ? 1.1 + Math.random() * 1.1 : layer === 1 ? 2 + Math.random() * 1.6 : 3.4 + Math.random() * 2.4,
        vy: (layer === 0 ? 0.00045 : layer === 1 ? 0.00085 : 0.00135) * (0.75 + Math.random() * 0.5),
        vx: (0.00012 + Math.random() * 0.00024) * (layer + 1) * 0.55,
        phase: Math.random() * Math.PI * 2,
        alpha: layer === 0 ? 0.32 : layer === 1 ? 0.58 : 0.78
      });
    }
    smoke.length = 0;
    for (let i = 0; i < 34; i++) {
      smoke.push({
        life: Math.random(),
        stick: i % 3,
        drift: (Math.random() - 0.5) * 0.7,
        size: 10 + Math.random() * 18,
        speed: 0.0022 + Math.random() * 0.0018
      });
    }
  }

  function updateParallax() {
    const wrap = document.getElementById('scene');
    if (!wrap) return;
    if (isLow() || w <= 760 || typeof s === 'undefined' || !['home', 'draw', 'end'].includes(s.scene)) {
      wrap.style.transform = '';
      parallax.x = 0;
      parallax.y = 0;
      return;
    }
    mouse.x += (mouse.tx - mouse.x) * 0.055;
    mouse.y += (mouse.ty - mouse.y) * 0.055;
    const ox = (mouse.x - 0.5) * -14;
    const oy = (mouse.y - 0.5) * -9;
    parallax.x = ox;
    parallax.y = oy;
    wrap.style.transform = `translate3d(${ox.toFixed(2)}px, ${oy.toFixed(2)}px, 0) scale(1.028)`;
  }

  function drawHomeFX(now) {
    // 1. 博山炉精准对位袅袅青烟（纤细柔滑丝带青烟，绝非白块）
    if (w > 760) {
      const baseX = w * 0.247 + parallax.x * 1.02;
      const baseY = h * 0.653 + parallax.y * 1.02;
      const riseH = h * 0.23;

      ctx.save();
      ctx.lineCap = 'round';
      for (let strand = 0; strand < 3; strand++) {
        const phase = now * (0.00105 + strand * 0.00018) + strand * 2.15;
        const steps = 28;
        let prevX = baseX + (strand - 1) * 2.5;
        let prevY = baseY;
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          const sway = Math.sin(t * 5.6 - phase) * (5 + t * 24) + Math.cos(t * 2.8 - phase * 0.65) * (t * 10);
          const driftRight = Math.pow(t, 1.35) * (46 + strand * 14);
          const nx = baseX + driftRight + sway;
          const ny = baseY - t * riseH;
          const fade = Math.sin(t * Math.PI) * Math.pow(1 - t, 0.55);
          const alpha = fade * (strand === 0 ? 0.16 : strand === 1 ? 0.11 : 0.08);
          ctx.strokeStyle = `rgba(198,224,232,${alpha.toFixed(3)})`;
          ctx.lineWidth = 1.4 + t * (strand === 0 ? 7.5 : 5.5);
          ctx.beginPath();
          ctx.moveTo(prevX, prevY);
          ctx.lineTo(nx, ny);
          ctx.stroke();
          prevX = nx;
          prevY = ny;
        }
      }
      // 极轻逸散烟尾微丝
      for (let i = 0; i < 12; i++) {
        const p = smoke[i];
        p.life += p.speed * 0.72;
        if (p.life > 1) p.life = 0;
        const t = p.life;
        const px = baseX + Math.pow(t, 1.3) * 58 + Math.sin(t * 5.4 - now * 0.0011 + p.drift * 4) * (6 + t * 22);
        const py = baseY - t * (riseH * 1.08);
        const rad = 4 + t * 15;
        const alpha = Math.sin(t * Math.PI) * 0.042;
        const g = ctx.createRadialGradient(px, py, 0, px, py, rad);
        g.addColorStop(0, `rgba(205,228,236,${alpha.toFixed(3)})`);
        g.addColorStop(1, 'rgba(205,228,236,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 2. 玉石沙盘金脉微呼吸星芒
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.0018);
      const veins = [[0.51, 0.58], [0.64, 0.55], [0.74, 0.59], [0.60, 0.67], [0.79, 0.52], [0.46, 0.68]];
      veins.forEach(([vx, vy], i) => {
        const local = 0.35 + 0.65 * Math.sin(now * 0.0022 + i * 1.15);
        const gx = w * vx + parallax.x, gy = h * vy + parallax.y, r = 22 + local * 16;
        const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
        grad.addColorStop(0, `rgba(255,226,154,${0.22 * local * (0.7 + 0.3 * pulse)})`);
        grad.addColorStop(0.5, `rgba(235,192,102,${0.07 * local})`);
        grad.addColorStop(1, 'rgba(235,192,102,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(gx, gy, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    drawMotes(now, 0.62);
  }

  function drawMotes(now, intensity = 0.5) {
    for (const m of motes) {
      m.x += m.vx;
      m.y += m.vy;
      if (m.y < -0.02) { m.y = 1.02; m.x = Math.random(); }
      if (m.x < -0.02) m.x = 1.02;
      if (m.x > 1.02) m.x = -0.02;
      const a = (0.25 + 0.75 * Math.abs(Math.sin(now * 0.0014 + m.phase))) * intensity;
      const px = m.x * w, py = m.y * h;
      ctx.fillStyle = `rgba(252,226,162,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 雪夜打坐微火星平滑呼吸与柔和熄灭状态
  let sitEmberLevel = null;

  function drawSnowAndIncense(now, low = false) {
    // 1. 在原版手绘雪夜香炉图三炷细香头精准坐标处，叠加极克制细腻的 3–4px 暖橘红呼吸微火星光晕
    //    （完全保留原画细腻三炷细香与自然柔烟，不绘制任何粗香柱、香帽、硬线条烟雾或遮盖遮罩）
    const sceneEl = document.getElementById('scene');
    const sr = sceneEl ? sceneEl.getBoundingClientRect() : { left: 0, top: 0, width: w, height: h };
    if (sr.width > 40 && sr.height > 40) {
      const started = typeof s !== 'undefined' && !!s.started;
      const sealed = typeof s !== 'undefined' && !!s.sealed;
      const rem = typeof waiting === 'function' ? waiting() : 300;
      const isDone = started && (sealed || rem === 0);
      const targetLevel = isDone ? 0 : (started ? 1.0 : 0.72);

      if (sitEmberLevel === null || low) {
        sitEmberLevel = targetLevel;
      } else {
        // 香尽/封签后微火星柔和熄灭
        sitEmberLevel += (targetLevel - sitEmberLevel) * 0.08;
        if (Math.abs(targetLevel - sitEmberLevel) < 0.004) sitEmberLevel = targetLevel;
      }

      if (sitEmberLevel > 0.004) {
        // 原画 immersive-game/art/snow.jpg (1672x941) 三炷细香火星实测精准坐标
        const tips = [
          { u: 0.21083, v: 0.52763, phase: 0.0 },
          { u: 0.21980, v: 0.52657, phase: 2.15 },
          { u: 0.23056, v: 0.53082, phase: 4.35 }
        ];
        const scale = Math.max(0.75, Math.min(1.18, sr.width / 1500));
        const haloR = 3.6 * scale; // 1500px 约 3.6px，1920px 约 4.2px，极克制 3–4px 微火星光晕
        const coreR = 1.65 * scale;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const tip of tips) {
          const tx = sr.left + sr.width * tip.u;
          const ty = sr.top + sr.height * tip.v;
          const breath = low
            ? 0.88
            : 0.68 + 0.24 * Math.sin(now * 0.0042 + tip.phase) + 0.08 * Math.sin(now * 0.0115 + tip.phase * 1.7);
          const lvl = sitEmberLevel * breath;
          const r = haloR * (0.9 + 0.16 * breath);

          const halo = ctx.createRadialGradient(tx, ty, 0, tx, ty, r);
          halo.addColorStop(0.0, `rgba(255,196,118,${(0.56 * lvl).toFixed(3)})`);
          halo.addColorStop(0.42, `rgba(255,104,36,${(0.40 * lvl).toFixed(3)})`);
          halo.addColorStop(0.78, `rgba(218,52,18,${(0.14 * lvl).toFixed(3)})`);
          halo.addColorStop(1.0, 'rgba(200,42,14,0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(tx, ty, r, 0, Math.PI * 2);
          ctx.fill();

          const core = ctx.createRadialGradient(tx, ty, 0, tx, ty, coreR);
          core.addColorStop(0.0, `rgba(255,236,192,${(0.62 * lvl).toFixed(3)})`);
          core.addColorStop(0.6, `rgba(255,134,54,${(0.32 * lvl).toFixed(3)})`);
          core.addColorStop(1.0, 'rgba(255,96,32,0)');
          ctx.fillStyle = core;
          ctx.beginPath();
          ctx.arc(tx, ty, coreR, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // 2. 多层雪夜飘雪（低动效模式跳过飘雪动画）
    if (!low) {
      for (const f of snow) {
        f.y += f.vy;
        f.x += f.vx + Math.sin(now * 0.001 + f.phase) * 0.00018;
        if (f.y > 1.03) { f.y = -0.03; f.x = Math.random(); }
        if (f.x > 1.03) f.x = -0.03;
        const px = f.x * w, py = f.y * h;
        const g = ctx.createRadialGradient(px, py, 0, px, py, f.r * 1.6);
        g.addColorStop(0, `rgba(240,248,255,${f.alpha})`);
        g.addColorStop(1, 'rgba(240,248,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, f.r * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function updateScalePhysics() {
    const el = document.querySelector('.scaleMech');
    if (!el) return;
    if (isLow()) {
      scalePhys.angle = scalePhys.target;
      scalePhys.vel = 0;
      scalePhys.needle = scalePhys.target * 1.35;
      scalePhys.needleVel = 0;
      scalePhys.panBounce = 0;
      scalePhys.panBounceVel = 0;
    } else {
      const stiffness = 0.072;
      const damping = 0.845;
      const force = (scalePhys.target - scalePhys.angle) * stiffness;
      scalePhys.vel = (scalePhys.vel + force) * damping;
      scalePhys.angle += scalePhys.vel;

      const nTarget = Math.max(-26, Math.min(26, scalePhys.angle * 1.45 + scalePhys.vel * 2.0));
      const nForce = (nTarget - scalePhys.needle) * 0.13;
      scalePhys.needleVel = (scalePhys.needleVel + nForce) * 0.82;
      scalePhys.needle += scalePhys.needleVel;

      const bForce = (0 - scalePhys.panBounce) * 0.18;
      scalePhys.panBounceVel = (scalePhys.panBounceVel + bForce) * 0.72;
      scalePhys.panBounce = Math.max(-6, Math.min(16, scalePhys.panBounce + scalePhys.panBounceVel));
      if (Math.abs(scalePhys.panBounce) < 0.04 && Math.abs(scalePhys.panBounceVel) < 0.04) {
        scalePhys.panBounce = 0;
        scalePhys.panBounceVel = 0;
      }
    }

    const rad = scalePhys.angle * Math.PI / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    // 在 1000x562 viewBox 中，中枢 (294, 140)，左挂环相对 (-168, 18)，右挂环相对 (+169, 18)
    const hookY = 18;
    const ldx = -168 * (cos - 1) - hookY * sin;
    const ldy = -168 * sin + hookY * (cos - 1);
    const rdx = 169 * (cos - 1) - hookY * sin;
    const rdy = 169 * sin + hookY * (cos - 1) + scalePhys.panBounce;
    const tiltVeil = Math.min(1, Math.abs(scalePhys.angle) / 6.5);

    el.style.setProperty('--beam-deg', scalePhys.angle.toFixed(2) + 'deg');
    el.style.setProperty('--needle-deg', scalePhys.needle.toFixed(2) + 'deg');
    el.style.setProperty('--ldx', ldx.toFixed(2) + 'px');
    el.style.setProperty('--ldy', ldy.toFixed(2) + 'px');
    el.style.setProperty('--rdx', rdx.toFixed(2) + 'px');
    el.style.setProperty('--rdy', rdy.toFixed(2) + 'px');
    el.style.setProperty('--tilt-veil', tiltVeil.toFixed(3));
  }

  function drawTransients(now) {
    // 鎏金弧线飞入符槽
    for (let i = arcs.length - 1; i >= 0; i--) {
      const a = arcs[i];
      const t = (now - a.start) / a.dur;
      if (t >= 1) { arcs.splice(i, 1); continue; }
      const ease = 1 - Math.pow(1 - t, 3);
      const cx = (a.x0 + a.x1) * 0.5;
      const cy = Math.min(a.y0, a.y1) - 85;
      // 拖尾段
      ctx.save();
      ctx.lineCap = 'round';
      for (let k = 0; k < 10; k++) {
        const st = Math.max(0, ease - k * 0.032);
        const nt = Math.max(0, ease - (k + 1) * 0.032);
        const px = (1 - st) * (1 - st) * a.x0 + 2 * (1 - st) * st * cx + st * st * a.x1;
        const py = (1 - st) * (1 - st) * a.y0 + 2 * (1 - st) * st * cy + st * st * a.y1;
        const qx = (1 - nt) * (1 - nt) * a.x0 + 2 * (1 - nt) * nt * cx + nt * nt * a.x1;
        const qy = (1 - nt) * (1 - nt) * a.y0 + 2 * (1 - nt) * nt * cy + nt * nt * a.y1;
        ctx.strokeStyle = `rgba(255,222,135,${((1 - k / 10) * (1 - t * 0.35) * 0.85).toFixed(3)})`;
        ctx.lineWidth = (1 - k / 10) * 4.5;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(qx, qy);
        ctx.stroke();
      }
      const hx = (1 - ease) * (1 - ease) * a.x0 + 2 * (1 - ease) * ease * cx + ease * ease * a.x1;
      const hy = (1 - ease) * (1 - ease) * a.y0 + 2 * (1 - ease) * ease * cy + ease * ease * a.y1;
      const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, 18);
      g.addColorStop(0, 'rgba(255,248,214,0.95)');
      g.addColorStop(0.5, 'rgba(247,196,92,0.55)');
      g.addColorStop(1, 'rgba(247,196,92,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(hx, hy, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 竹签弹射空中金丝光弧拖尾
    for (let i = slipTrails.length - 1; i >= 0; i--) {
      const tr = slipTrails[i];
      const t = (now - tr.start) / tr.dur;
      if (t >= 1) { slipTrails.splice(i, 1); continue; }
      const head = Math.min(1, 1 - Math.pow(1 - Math.min(1, t * 1.15), 2.4));
      const fade = t > 0.72 ? (1 - t) / 0.28 : 1;
      ctx.save();
      ctx.lineCap = 'round';
      for (let k = 0; k < 18; k++) {
        const s1 = Math.max(0, head - k * 0.032);
        const s2 = Math.max(0, head - (k + 1) * 0.032);
        if (s1 <= 0.001) break;
        const p1x = (1 - s1) * (1 - s1) * tr.x0 + 2 * (1 - s1) * s1 * tr.cx + s1 * s1 * tr.x1;
        const p1y = (1 - s1) * (1 - s1) * tr.y0 + 2 * (1 - s1) * s1 * tr.cy + s1 * s1 * tr.y1;
        const p2x = (1 - s2) * (1 - s2) * tr.x0 + 2 * (1 - s2) * s2 * tr.cx + s2 * s2 * tr.x1;
        const p2y = (1 - s2) * (1 - s2) * tr.y0 + 2 * (1 - s2) * s2 * tr.cy + s2 * s2 * tr.y1;
        const segAlpha = (1 - k / 18) * fade * 0.76;
        ctx.strokeStyle = k < 4
          ? `rgba(255,246,204,${segAlpha.toFixed(3)})`
          : `rgba(244,196,94,${(segAlpha * 0.85).toFixed(3)})`;
        ctx.lineWidth = (1 - k / 18) * 5.2;
        ctx.beginPath();
        ctx.moveTo(p1x, p1y);
        ctx.lineTo(p2x, p2y);
        ctx.stroke();
      }
      // 伴随流光散落细微金粉
      if (t < 0.78 && Math.random() < 0.65) {
        const hx = (1 - head) * (1 - head) * tr.x0 + 2 * (1 - head) * head * tr.cx + head * head * tr.x1;
        const hy = (1 - head) * (1 - head) * tr.y0 + 2 * (1 - head) * head * tr.cy + head * head * tr.y1;
        bursts.push({
          x: hx + (Math.random() - 0.5) * 14,
          y: hy + (Math.random() - 0.5) * 14,
          vx: (Math.random() - 0.5) * 1.4,
          vy: (Math.random() - 0.6) * 1.6,
          r: 1.2 + Math.random() * 2.1,
          rgb: Math.random() < 0.35 ? '255,244,200' : '236,188,92',
          alpha: 0.85,
          gravity: 0.025,
          life: 0,
          decay: 0.028 + Math.random() * 0.02
        });
      }
      ctx.restore();
    }

    // 朱砂飞白 / 金芒爆发粒子
    for (let i = bursts.length - 1; i >= 0; i--) {
      const p = bursts[i];
      p.life += p.decay;
      if (p.life >= 1) { bursts.splice(i, 1); continue; }
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.94;
      p.vy = p.vy * 0.94 + p.gravity;
      const a = (1 - p.life) * p.alpha;
      ctx.fillStyle = `rgba(${p.rgb},${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (1 - p.life * 0.45), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function updateMirrorLens() {
    const lens = document.getElementById('mirrorLens');
    if (!lens) return;
    if (!mirrorPhys.visible) {
      lens.classList.remove('active');
      document.querySelectorAll('.sentenceBlock.mirrorLit').forEach(el => el.classList.remove('mirrorLit'));
      return;
    }
    lens.classList.add('active');
    if (isLow()) {
      mirrorPhys.x = mirrorPhys.tx;
      mirrorPhys.y = mirrorPhys.ty;
    } else {
      mirrorPhys.x += (mirrorPhys.tx - mirrorPhys.x) * 0.28;
      mirrorPhys.y += (mirrorPhys.ty - mirrorPhys.y) * 0.28;
    }
    // 镜面光学中心对准光标中心（viewBox 210x210 中镜心 (84,84)，缩放至 168px 即 67.2px）
    lens.style.transform = `translate3d(${(mirrorPhys.x - 67.2).toFixed(1)}px, ${(mirrorPhys.y - 67.2).toFixed(1)}px, 0)`;

    // 执青铜透雾镜扫过羊皮卷任意英文句时，精准感知卷内滚动视口，点亮暖金晕并实时锚定古卷眉批译注签
    const sents = document.querySelectorAll('.sentenceBlock');
    if (sents.length) {
      const vp = document.getElementById('scrollViewport');
      const vpRect = vp ? vp.getBoundingClientRect() : null;
      const inVpY = !vpRect || (mirrorPhys.y >= vpRect.top - 10 && mirrorPhys.y <= vpRect.bottom + 10);
      let litIdx = -1;
      let bestEdge = 16;
      let bestCenter = Infinity;
      if (inVpY) {
        sents.forEach(sb => {
          const r = sb.getBoundingClientRect();
          if (r.height <= 0 || r.width <= 0) return;
          if (vpRect && (r.bottom <= vpRect.top + 8 || r.top >= vpRect.bottom - 8)) return;
          const inX = mirrorPhys.x >= r.left - 34 && mirrorPhys.x <= r.right + 34;
          if (!inX) return;
          const visTop = vpRect ? Math.max(r.top, vpRect.top) : r.top;
          const visBot = vpRect ? Math.min(r.bottom, vpRect.bottom) : r.bottom;
          const edgeDist = mirrorPhys.y < visTop
            ? visTop - mirrorPhys.y
            : (mirrorPhys.y > visBot ? mirrorPhys.y - visBot : 0);
          const cy = (visTop + visBot) * 0.5;
          const centerDist = Math.abs(mirrorPhys.y - cy);
          if (edgeDist < bestEdge || (edgeDist === bestEdge && centerDist < bestCenter)) {
            bestEdge = edgeDist;
            bestCenter = centerDist;
            litIdx = Number(sb.dataset.sent);
          }
        });
      }
      sents.forEach(sb => {
        sb.classList.toggle('mirrorLit', Number(sb.dataset.sent) === litIdx);
      });
      if (typeof positionActiveProofGlosses === 'function') {
        positionActiveProofGlosses();
      }
      if (litIdx >= 0 && typeof onMirrorHoverSentence === 'function') {
        onMirrorHoverSentence(litIdx);
      }
    }
  }

  function frame(now) {
    rafId = requestAnimationFrame(frame);
    if (!ctx || document.documentElement.classList.contains('pack-paused')) return;
    ctx.clearRect(0, 0, w, h);
    updateParallax();
    updateMirrorLens();

    const sc = typeof s !== 'undefined' ? s.scene : 'home';
    const low = isLow();
    if (sc === 'sit') {
      drawSnowAndIncense(now, low);
    } else {
      sitEmberLevel = null;
      if (!low) {
        if (sc === 'home') drawHomeFX(now);
        else if (sc === 'draw' || sc === 'end') drawMotes(now, 0.55);
        else if (sc === 'atlas' || sc === 'rank') drawMotes(now, 0.34);
      }
    }
    if (sc === 'scale') updateScalePhysics();
    drawTransients(now);
    AtlasClouds.step(now);
  }

  function init() {
    canvas = document.getElementById('fxCanvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    resize();
    initParticles();
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', e => {
      mouse.tx = e.clientX / Math.max(1, window.innerWidth);
      mouse.ty = e.clientY / Math.max(1, window.innerHeight);
      if (mirrorPhys.visible) {
        if (mirrorPhys.pinned && Math.hypot(e.clientX - mirrorPhys.tx, e.clientY - mirrorPhys.ty) > 22) {
          mirrorPhys.pinned = false;
        }
        if (!mirrorPhys.pinned) {
          mirrorPhys.tx = e.clientX;
          mirrorPhys.ty = e.clientY;
        }
      }
    }, { passive: true });
    rafId = requestAnimationFrame(frame);
  }

  // ===== 外部动作接口 =====
  function launchGoldArc(fromRect, toRect) {
    if (isLow() || !fromRect || !toRect) return;
    arcs.push({
      x0: fromRect.left + fromRect.width / 2,
      y0: fromRect.top + fromRect.height / 2,
      x1: toRect.left + toRect.width / 2,
      y1: toRect.top + toRect.height / 2,
      start: performance.now(),
      dur: 460
    });
  }

  function cinnabarBurst(x, y, count = 24) {
    if (isLow()) return;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 1.6 + Math.random() * 4.8;
      bursts.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.8,
        r: 1.8 + Math.random() * 3.4,
        rgb: i % 4 === 0 ? '245,198,118' : '188,52,36',
        alpha: 0.9,
        gravity: 0.06,
        life: 0,
        decay: 0.024 + Math.random() * 0.018
      });
    }
  }

  function goldBurst(x, y, count = 22) {
    if (isLow()) return;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 4.2;
      bursts.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.6,
        r: 1.5 + Math.random() * 3,
        rgb: i % 3 === 0 ? '255,244,200' : '234,191,102',
        alpha: 0.92,
        gravity: 0.03,
        life: 0,
        decay: 0.02 + Math.random() * 0.016
      });
    }
  }

  function shakeDesk() {
    if (isLow()) return;
    document.body.classList.remove('deskTremor');
    void document.body.offsetWidth;
    document.body.classList.add('deskTremor');
    setTimeout(() => document.body.classList.remove('deskTremor'), 260);
  }

  function setScaleTarget(deg, impulse = 0) {
    scalePhys.target = deg;
    scalePhys.vel += impulse;
    if (isLow()) {
      scalePhys.angle = deg;
      scalePhys.needle = deg * 1.35;
      updateScalePhysics();
    }
  }

  function bounceRightPan(strength = 7.2) {
    if (isLow()) return;
    scalePhys.panBounceVel += strength;
  }

  function setMirror(visible, x, y, pinned = false) {
    const wasVisible = mirrorPhys.visible;
    mirrorPhys.visible = visible;
    mirrorPhys.pinned = pinned;
    if (typeof x === 'number' && typeof y === 'number') {
      mirrorPhys.tx = x;
      mirrorPhys.ty = y;
      if (!wasVisible || mirrorPhys.x < -100 || isLow()) {
        mirrorPhys.x = x;
        mirrorPhys.y = y;
      }
    }
    if (!visible) {
      const sheet = document.querySelector('.sheetRevealWrap');
      sheet?.classList.remove('lensOver');
    }
  }

  function emitTubeSparks(cx, cy, count = 10) {
    if (isLow()) return;
    for (let i = 0; i < count; i++) {
      bursts.push({
        x: cx + (Math.random() - 0.5) * 68,
        y: cy + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 2.2,
        vy: -1.6 - Math.random() * 3.1,
        r: 1.1 + Math.random() * 2.3,
        rgb: i % 3 === 0 ? '255,246,208' : i % 5 === 0 ? '224,96,64' : '242,196,98',
        alpha: 0.92,
        gravity: 0.032,
        life: 0,
        decay: 0.022 + Math.random() * 0.018
      });
    }
  }

  function launchSlipTrail(x0, y0, x1, y1) {
    if (isLow()) return;
    slipTrails.push({
      x0, y0, x1, y1,
      cx: (x0 + x1) * 0.5,
      cy: Math.min(y0, y1) - 170,
      start: performance.now(),
      dur: 820
    });
  }

  let inkInTimer = null;
  let inkOutTimer = null;

  function inkTransition(cb) {
    const curtain = document.getElementById('inkCurtain');
    if (!curtain || isLow()) {
      cb();
      return;
    }
    clearTimeout(inkInTimer);
    clearTimeout(inkOutTimer);
    try { if (typeof SFX !== 'undefined') SFX.play('inkWhoosh'); } catch (_) {}
    curtain.classList.remove('out');
    curtain.classList.add('in');
    inkInTimer = setTimeout(() => {
      inkInTimer = null;
      try {
        cb();
      } finally {
        curtain.classList.remove('in');
        curtain.classList.add('out');
        inkOutTimer = setTimeout(() => {
          inkOutTimer = null;
          curtain.classList.remove('out');
        }, 460);
      }
    }, 240);
  }

  // ===== 四·散云 真实「拂袖拨云」动态松烟 Canvas 引擎（四边扩充安全羽化区，彻底杜绝硬裁切边） =====
  const AtlasClouds = (() => {
    const PAD_X = 44;
    const PAD_Y = 64;
    const CW = 1000 + PAD_X * 2;
    const CH = 455 + PAD_Y;
    let cnv = null, cctx = null;
    let clouds = {};
    let wisps = [];
    let activeDrag = null;
    let onSweepTrigger = null;

    function mount(canvasEl, countryNodes, clearedIds, onTrigger) {
      cnv = canvasEl;
      if (!cnv) return;
      cctx = cnv.getContext('2d');
      onSweepTrigger = onTrigger;
      wisps = [];
      clouds = {};
      countryNodes.forEach(n => {
        if (!clearedIds.includes(n.id)) {
          const puffs = [];
          const northScale = n.y < 95 ? 0.72 : 1;
          for (let i = 0; i < 11; i++) {
            const ang = (Math.PI * 2 * i) / 11 + (i % 2) * 0.25;
            const dist = i === 0 ? 0 : (18 + (i % 4) * 12) * northScale;
            puffs.push({
              ox: Math.cos(ang) * dist * 1.28,
              oy: Math.sin(ang) * dist * 0.72,
              r: (30 + (i % 3) * 12) * (n.y < 95 ? 0.86 : 1),
              phase: i * 0.9,
              opacity: 1
            });
          }
          clouds[n.id] = { id: n.id, cx: n.x + PAD_X, cy: n.y + PAD_Y, puffs, clearedPct: 0, vortex: 0, triggering: false };
        }
      });

      const toCanvasCoords = e => {
        const rect = cnv.getBoundingClientRect();
        return {
          x: (e.clientX - rect.left) * (CW / Math.max(1, rect.width)),
          y: (e.clientY - rect.top) * (CH / Math.max(1, rect.height))
        };
      };

      cnv.onpointerdown = e => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        const pt = toCanvasCoords(e);
        // 寻找最近的未散云团
        let hit = null, bestD = 92;
        Object.values(clouds).forEach(cl => {
          if (cl.vortex > 0 || cl.triggering) return;
          const d = Math.hypot(pt.x - cl.cx, pt.y - cl.cy);
          if (d < bestD) { bestD = d; hit = cl; }
        });
        if (!hit) return;
        activeDrag = { cloud: hit, lastX: pt.x, lastY: pt.y, startX: pt.x, startY: pt.y, dist: 0, pointerId: e.pointerId };
        cnv.setPointerCapture(e.pointerId);
      };

      cnv.onpointermove = e => {
        if (!activeDrag || activeDrag.pointerId !== e.pointerId) return;
        const pt = toCanvasCoords(e);
        const stepDist = Math.hypot(pt.x - activeDrag.lastX, pt.y - activeDrag.lastY);
        activeDrag.dist += stepDist;
        const cl = activeDrag.cloud;
        // 沿拂袖轨迹拨开局部松烟云团
        let parted = 0;
        cl.puffs.forEach(p => {
          const px = cl.cx + p.ox, py = cl.cy + p.oy;
          if (Math.hypot(pt.x - px, pt.y - py) < 58) {
            p.opacity = Math.max(0.08, p.opacity - 0.16);
          }
          if (p.opacity < 0.6) parted++;
        });
        cl.clearedPct = Math.max(cl.clearedPct, parted / cl.puffs.length, Math.min(1, activeDrag.dist / 135));
        if (stepDist > 5) {
          SFX.play('cloudSweep');
          for (let k = 0; k < 2; k++) {
            wisps.push({
              x: pt.x + (Math.random() - 0.5) * 18,
              y: pt.y + (Math.random() - 0.5) * 14,
              vx: (pt.x - activeDrag.lastX) * 0.25 + (Math.random() - 0.5) * 1.5,
              vy: (pt.y - activeDrag.lastY) * 0.25 - 0.6,
              r: 12 + Math.random() * 14,
              life: 0
            });
          }
        }
        activeDrag.lastX = pt.x;
        activeDrag.lastY = pt.y;
        if (cl.clearedPct >= 0.38 && !cl.triggering) {
          cl.triggering = true;
          const id = cl.id;
          activeDrag = null;
          if (onSweepTrigger) onSweepTrigger(id, 'sweep');
        }
      };

      const endDrag = e => {
        if (!activeDrag || activeDrag.pointerId !== e.pointerId) return;
        const cl = activeDrag.cloud;
        const wasClick = activeDrag.dist < 10;
        activeDrag = null;
        if (wasClick && !cl.triggering && onSweepTrigger) {
          onSweepTrigger(cl.id, 'click');
        }
      };
      cnv.onpointerup = endDrag;
      cnv.onpointercancel = () => { activeDrag = null; };
    }

    function vortexClear(id) {
      if (clouds[id]) {
        clouds[id].vortex = 0.01;
        SFX.play('cloudSweep');
      }
    }

    function unmount() {
      cnv = null; cctx = null; activeDrag = null; clouds = {}; wisps = [];
    }

    function step(now) {
      if (!cnv || !cctx) return;
      cctx.clearRect(0, 0, CW, CH);
      const low = isLow();
      Object.values(clouds).forEach(cl => {
        if (cl.vortex > 0) {
          cl.vortex += low ? 0.5 : 0.045;
          if (cl.vortex >= 1) { delete clouds[cl.id]; return; }
        }
        const v = cl.vortex;
        cl.puffs.forEach((p, idx) => {
          const driftX = low ? 0 : Math.sin(now * 0.0007 + p.phase) * 5;
          const driftY = low ? 0 : Math.cos(now * 0.0006 + p.phase) * 3;
          const ang = Math.atan2(p.oy, p.ox) + v * 2.2;
          const dist = Math.hypot(p.ox, p.oy) + v * 95;
          const px = cl.cx + (v > 0 ? Math.cos(ang) * dist : p.ox) + driftX;
          const py = cl.cy + (v > 0 ? Math.sin(ang) * dist : p.oy) + driftY;
          const alpha = p.opacity * (1 - v) * 0.62;
          if (alpha <= 0.01) return;
          const g = cctx.createRadialGradient(px, py, 2, px, py, p.r * (1 + v * 0.4));
          g.addColorStop(0, `rgba(218,233,226,${alpha.toFixed(3)})`);
          g.addColorStop(0.55, `rgba(154,182,178,${(alpha * 0.68).toFixed(3)})`);
          g.addColorStop(1, 'rgba(120,152,150,0)');
          cctx.fillStyle = g;
          cctx.beginPath();
          cctx.arc(px, py, p.r * (1 + v * 0.4), 0, Math.PI * 2);
          cctx.fill();
        });
      });

      // 拂袖散开的轻烟粒子
      for (let i = wisps.length - 1; i >= 0; i--) {
        const wisp = wisps[i];
        wisp.life += 0.04;
        if (wisp.life >= 1) { wisps.splice(i, 1); continue; }
        wisp.x += wisp.vx;
        wisp.y += wisp.vy;
        const a = (1 - wisp.life) * 0.42;
        const g = cctx.createRadialGradient(wisp.x, wisp.y, 0, wisp.x, wisp.y, wisp.r);
        g.addColorStop(0, `rgba(245,232,196,${a.toFixed(3)})`);
        g.addColorStop(1, 'rgba(205,222,218,0)');
        cctx.fillStyle = g;
        cctx.beginPath();
        cctx.arc(wisp.x, wisp.y, wisp.r, 0, Math.PI * 2);
        cctx.fill();
      }
    }

    return { mount, vortexClear, unmount, step };
  })();

  return {
    init,
    launchGoldArc,
    emitTubeSparks,
    launchSlipTrail,
    cinnabarBurst,
    goldBurst,
    shakeDesk,
    setScaleTarget,
    bounceRightPan,
    setMirror,
    inkTransition,
    AtlasClouds
  };
})();
