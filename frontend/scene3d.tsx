import React, { useEffect, useRef } from 'react';
import type { Bar } from './chart';

export type ModelId = 'ridge' | 'logistic' | 'har' | 'trend';

type Vec3 = { x: number; y: number; z: number };

type TxPulse = {
  bornAt: number;
  up: boolean;
};

function rotateCamera(p: Vec3, yaw: number, pitch: number): Vec3 {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);

  const x1 = p.x * cy - p.z * sy;
  const z1 = p.x * sy + p.z * cy;
  const y2 = p.y * cp - z1 * sp;
  const z2 = p.y * sp + z1 * cp;
  return { x: x1, y: y2, z: z2 };
}

function rotateLocal(p: Vec3, rx: number, ry: number, rz: number): Vec3 {
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);

  const y1 = p.y * cx - p.z * sx;
  const z1 = p.y * sx + p.z * cx;
  const x2 = p.x * cy + z1 * sy;
  const z2 = -p.x * sy + z1 * cy;
  const x3 = x2 * cz - y1 * sz;
  const y3 = x2 * sz + y1 * cz;
  return { x: x3, y: y3, z: z2 };
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function project3D(
  p: Vec3,
  width: number,
  height: number,
  fov: number,
  camDist: number,
  centerX: number,
  centerY: number
) {
  const depth = p.z + camDist;
  const scale = fov / Math.max(depth, 0.9);
  return {
    x: width * centerX + p.x * scale,
    y: height * centerY - p.y * scale,
    scale,
    depth
  };
}

const CUBE_VERTS: Vec3[] = [
  { x: -1, y: -1, z: -1 },
  { x: 1, y: -1, z: -1 },
  { x: 1, y: 1, z: -1 },
  { x: -1, y: 1, z: -1 },
  { x: -1, y: -1, z: 1 },
  { x: 1, y: -1, z: 1 },
  { x: 1, y: 1, z: 1 },
  { x: -1, y: 1, z: 1 }
];

// Outward-facing quad winding (front, back, right, left, top, bottom)
const CUBE_FACES: [number, number, number, number][] = [
  [0, 1, 2, 3],
  [5, 4, 7, 6],
  [1, 5, 6, 2],
  [4, 0, 3, 7],
  [3, 2, 6, 7],
  [4, 5, 1, 0]
];

const CUBE_EDGES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 0],
  [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7]
];

type HeroBackdropProps = {
  bars: Bar[];
  volatility: number | null;
  takerShare: number | null;
  price?: number;
};

export function HeroMarketBackdrop3D({ volatility, price }: HeroBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerRef = useRef({ tx: 0, ty: 0, x: 0, y: 0, scroll: 0 });
  const pulsesRef = useRef<TxPulse[]>([]);
  const prevPriceRef = useRef<number | undefined>(undefined);
  const clockRef = useRef(0);
  const speedMultRef = useRef(1.0);

  useEffect(() => {
    speedMultRef.current =
      volatility != null && Number.isFinite(volatility)
        ? Math.min(1.45, Math.max(0.85, 0.8 + volatility * 5.5))
        : 1.0;
  }, [volatility]);

  // Fire a cryptographic verification pulse down the blockchain on each live BTC spot tick
  useEffect(() => {
    if (price == null || !Number.isFinite(price)) return;
    const prev = prevPriceRef.current;
    prevPriceRef.current = price;
    if (prev == null || prev === price) return;
    pulsesRef.current.push({ bornAt: clockRef.current, up: price > prev });
    if (pulsesRef.current.length > 6) pulsesRef.current.shift();
  }, [price]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pointerRef.current.tx = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 0.22;
      pointerRef.current.ty = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 0.14;
    };
    const onScroll = () => {
      pointerRef.current.scroll = Math.min(1, Math.max(0, window.scrollY / 640));
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const emeraldRgb: [number, number, number] = [83, 220, 183];
    const goldRgb: [number, number, number] = [242, 199, 140];
    const roseRgb: [number, number, number] = [247, 153, 168];
    const steelRgb: [number, number, number] = [132, 168, 206];
    const faceBase = [12, 23, 38];

    // 7 confirmed blocks + 1 upcoming ghost mempool block sweeping along a true diagonal 3D highway
    const confirmedCount = 7;
    const totalCount = 8;
    const blockSpecs = Array.from({ length: totalCount }, (_, i) => {
      const u = i / (confirmedCount - 1);
      const uClamped = Math.min(1, u);
      return {
        idx: i,
        u,
        rawX: -2.75 + u * 4.0,
        rawY: 0.18 - u * 0.52 + Math.sin(uClamped * Math.PI) * 0.52,
        rawZ: 4.65 - u * 5.6,
        size: i === totalCount - 1 ? 0.5 : 0.2 + Math.pow(uClamped, 1.2) * 0.34,
        rotSpeed: 0.22 + (i % 3) * 0.06,
        phase: i * 0.72,
        isHead: i === confirmedCount - 1,
        isGhost: i === totalCount - 1
      };
    });

    // Ambient P2P validator constellation nodes framing the wider perspective corridor
    const peerNodes = Array.from({ length: 24 }, (_, i) => ({
      x: (((i * 53) % 100) / 100 - 0.5) * 9.8,
      y: (((i * 71) % 100) / 100 - 0.5) * 4.4,
      z: -0.9 + (((i * 37) % 100) / 100) * 6.2,
      phase: i * 0.68,
      speed: 0.3 + (i % 4) * 0.1,
      accent: i % 4 === 0
    }));

    // Continuous cryptographic transaction packets streaking through the chain toward the ghost block
    const packets = Array.from({ length: 12 }, (_, i) => ({
      offset: i / 12,
      speed: 0.15 + (i % 3) * 0.035,
      gold: i % 3 === 0
    }));

    const lightDir = normalize({ x: 0.36, y: 0.85, z: -0.52 });
    const wrap01 = (v: number) => {
      const r = v % 1;
      return r < 0 ? r + 1 : r;
    };

    let rafId = 0;
    let time = Math.max(0, Number.isFinite(clockRef.current) ? clockRef.current : 0);
    let lastTs: number | null = null;

    function resize() {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawFrame(time);
    }

    function draw3DRing(
      center: Vec3,
      radius: number,
      rx: number,
      ry: number,
      rz: number,
      strokeStyle: string,
      lineWidth: number,
      dash: number[],
      proj: (p: Vec3) => { x: number; y: number; scale: number; depth: number }
    ) {
      if (!ctx) return;
      const steps = 64;
      ctx.save();
      ctx.beginPath();
      if (dash.length) ctx.setLineDash(dash);
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const lv = rotateLocal({ x: Math.cos(a) * radius, y: 0, z: Math.sin(a) * radius }, rx, ry, rz);
        const pt = proj({ x: center.x + lv.x, y: center.y + lv.y, z: center.z + lv.z });
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
      ctx.restore();
    }

    function drawGhostBlock(
      center: Vec3,
      size: number,
      rx: number,
      ry: number,
      rz: number,
      fog: number,
      yaw: number,
      pitch: number,
      w: number,
      h: number,
      fov: number,
      camDist: number,
      centerX: number,
      centerY: number
    ) {
      if (!ctx) return;
      const projVerts = CUBE_VERTS.map((v) => {
        const lv = rotateLocal({ x: v.x * size, y: v.y * size, z: v.z * size }, rx, ry, rz);
        const rv = rotateCamera({ x: center.x + lv.x, y: center.y + lv.y, z: center.z + lv.z }, yaw, pitch);
        return project3D(rv, w, h, fov, camDist, centerX, centerY);
      });

      ctx.save();
      ctx.beginPath();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = `rgba(${emeraldRgb[0]}, ${emeraldRgb[1]}, ${emeraldRgb[2]}, ${(0.38 * fog).toFixed(3)})`;
      ctx.lineWidth = 1.15;
      for (const [a, b] of CUBE_EDGES) {
        ctx.moveTo(projVerts[a].x, projVerts[a].y);
        ctx.lineTo(projVerts[b].x, projVerts[b].y);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      for (const pt of projVerts) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 1.9, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${goldRgb[0]}, ${goldRgb[1]}, ${goldRgb[2]}, ${(0.62 * fog).toFixed(3)})`;
        ctx.fill();
      }
      ctx.restore();
    }

    function drawShadedBlock(
      center: Vec3,
      size: number,
      rx: number,
      ry: number,
      rz: number,
      accentRgb: [number, number, number],
      fog: number,
      isHead: boolean,
      pulseGlow: number,
      yaw: number,
      pitch: number,
      w: number,
      h: number,
      fov: number,
      camDist: number,
      centerX: number,
      centerY: number
    ) {
      if (!ctx) return;

      const worldVerts = CUBE_VERTS.map((v) => {
        const lv = rotateLocal({ x: v.x * size, y: v.y * size, z: v.z * size }, rx, ry, rz);
        return rotateCamera({ x: center.x + lv.x, y: center.y + lv.y, z: center.z + lv.z }, yaw, pitch);
      });

      const innerScale = size * 0.5;
      const innerVerts = CUBE_VERTS.map((v) => {
        const lv = rotateLocal(
          { x: v.x * innerScale, y: v.y * innerScale, z: v.z * innerScale },
          -rx * 0.65,
          -ry * 1.15,
          rz * 0.5
        );
        const rv = rotateCamera({ x: center.x + lv.x, y: center.y + lv.y, z: center.z + lv.z }, yaw, pitch);
        return project3D(rv, w, h, fov, camDist, centerX, centerY);
      });

      const projVerts = worldVerts.map((v) => project3D(v, w, h, fov, camDist, centerX, centerY));
      const blockCenterProj = project3D(rotateCamera(center, yaw, pitch), w, h, fov, camDist, centerX, centerY);

      // Atmospheric bloom anchored strictly behind the active Bitcoin Head Block
      if (isHead) {
        const haloR = Math.max(2, size * blockCenterProj.scale * 3.0);
        const halo = ctx.createRadialGradient(
          blockCenterProj.x,
          blockCenterProj.y,
          haloR * 0.08,
          blockCenterProj.x,
          blockCenterProj.y,
          haloR
        );
        halo.addColorStop(
          0,
          `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${(0.28 * fog + pulseGlow * 0.24).toFixed(3)})`
        );
        halo.addColorStop(
          0.52,
          `rgba(${goldRgb[0]}, ${goldRgb[1]}, ${goldRgb[2]}, ${(0.08 * fog + pulseGlow * 0.1).toFixed(3)})`
        );
        halo.addColorStop(1, 'rgba(7, 13, 22, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(blockCenterProj.x, blockCenterProj.y, haloR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Inner cryptographic Merkle cube inside each obsidian glass block
      ctx.beginPath();
      ctx.strokeStyle = `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${((isHead ? 0.62 : 0.34) * fog).toFixed(3)})`;
      ctx.lineWidth = isHead ? 1.2 : 0.85;
      for (const [a, b] of CUBE_EDGES) {
        ctx.moveTo(innerVerts[a].x, innerVerts[a].y);
        ctx.lineTo(innerVerts[b].x, innerVerts[b].y);
      }
      ctx.stroke();

      // Back-to-front shaded outer faces using outward surface normals
      const visibleFaces = CUBE_FACES.map(([i0, i1, i2, i3]) => {
        const a = worldVerts[i0];
        const b = worldVerts[i1];
        const c = worldVerts[i2];
        const d = worldVerts[i3];
        const n = normalize({
          x: (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y),
          y: (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z),
          z: (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
        });
        const avgZ = (a.z + b.z + c.z + d.z) * 0.25;
        return { ids: [i0, i1, i2, i3], n, avgZ };
      })
        .filter((f) => f.n.z < 0.08)
        .sort((a, b) => b.avgZ - a.avgZ);

      for (const f of visibleFaces) {
        const p0 = projVerts[f.ids[0]];
        const p1 = projVerts[f.ids[1]];
        const p2 = projVerts[f.ids[2]];
        const p3 = projVerts[f.ids[3]];

        const diff = Math.max(0, f.n.x * lightDir.x + f.n.y * lightDir.y + f.n.z * lightDir.z);
        const fresnel = Math.pow(1 - Math.min(1, Math.abs(f.n.z)), 2);

        const grad = ctx.createLinearGradient(p0.x, p0.y, p2.x, p2.y);
        const lift = diff * 36 + fresnel * 22 + (isHead ? 12 : 0);
        const rTop = Math.min(
          255,
          Math.round(faceBase[0] + lift + accentRgb[0] * (0.1 + fresnel * 0.16 + pulseGlow * 0.14))
        );
        const gTop = Math.min(
          255,
          Math.round(faceBase[1] + lift + accentRgb[1] * (0.1 + fresnel * 0.16 + pulseGlow * 0.14))
        );
        const bTop = Math.min(
          255,
          Math.round(faceBase[2] + lift + accentRgb[2] * (0.08 + fresnel * 0.14 + pulseGlow * 0.12))
        );

        grad.addColorStop(0, `rgba(${rTop}, ${gTop}, ${bTop}, ${(0.76 * fog).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${faceBase[0]}, ${faceBase[1]}, ${faceBase[2]}, ${(0.86 * fog).toFixed(3)})`);

        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();

        const edgeAlpha = (isHead ? 0.68 + fresnel * 0.3 + pulseGlow * 0.2 : 0.32 + fresnel * 0.38) * fog;
        const edgeRgb = isHead ? accentRgb : steelRgb;
        ctx.strokeStyle = `rgba(${edgeRgb[0]}, ${edgeRgb[1]}, ${edgeRgb[2]}, ${Math.min(0.98, edgeAlpha).toFixed(3)})`;
        ctx.lineWidth = isHead ? 1.5 : 1.05;
        ctx.stroke();
      }

      // Specular vertex nodes + crisp gold Bitcoin core glyph on the active head block
      if (isHead) {
        for (let i = 0; i < worldVerts.length; i++) {
          if (worldVerts[i].z > 0.28) continue;
          ctx.beginPath();
          ctx.arc(projVerts[i].x, projVerts[i].y, 2.4, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${(0.95 * fog).toFixed(3)})`;
          ctx.fill();
        }

        const btcSize = Math.max(16, Math.min(38, Math.round(size * blockCenterProj.scale * 0.72)));
        ctx.save();
        ctx.font = `700 ${btcSize}px "JetBrains Mono Variable", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = `rgba(${goldRgb[0]}, ${goldRgb[1]}, ${goldRgb[2]}, ${((0.94 + pulseGlow * 0.06) * fog).toFixed(3)})`;
        ctx.fillText('₿', blockCenterProj.x, blockCenterProj.y + 1);
        ctx.restore();
      }
    }

    function drawFrame(t: number) {
      if (!canvas || !ctx) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w <= 0 || h <= 0) return;

      ctx.clearRect(0, 0, w, h);

      const ptr = pointerRef.current;
      ptr.x += (ptr.tx - ptr.x) * 0.05;
      ptr.y += (ptr.ty - ptr.y) * 0.05;

      // Responsive upper-stage 3D framing above the bottom-left editorial typography
      const isMobile = w <= 640;
      const isTablet = w > 640 && w <= 1040;
      const isCompactDesktop = w > 1040 && w < 1280;

      const centerX = isMobile ? 0.45 : isTablet ? 0.5 : isCompactDesktop ? 0.55 : 0.54;
      const centerY = isMobile ? 0.21 : isTablet ? 0.27 : isCompactDesktop ? 0.33 : 0.34;
      const spanX = isMobile ? 0.62 : isTablet ? 0.82 : isCompactDesktop ? 0.96 : 1.08;
      const spanY = isMobile ? 0.7 : isTablet ? 0.82 : isCompactDesktop ? 0.88 : 0.92;
      const sceneAlpha = isMobile ? 0.9 : isTablet ? 0.95 : 1.0;

      // Architectural 3/4 isometric elevation sweeping across the upper center-to-right stage
      const baseYaw = isMobile ? 0.2 : isTablet ? 0.24 : 0.28;
      const basePitch = isMobile ? 0.22 : isTablet ? 0.24 : 0.24;
      const yaw = baseYaw + ptr.x + Math.sin(t * 0.22) * 0.08;
      const pitch = basePitch + ptr.y + ptr.scroll * 0.18 + Math.cos(t * 0.18) * 0.03;

      const fovW = isMobile ? 1.04 : isTablet ? 0.72 : 0.54;
      const fovH = isMobile ? 0.86 : isTablet ? 1.0 : 1.16;
      const fov = Math.min(w * fovW, h * fovH);
      const camDist = isMobile ? 6.7 : isTablet ? 6.5 : isCompactDesktop ? 6.3 : 6.2;

      const proj = (p: Vec3) => project3D(rotateCamera(p, yaw, pitch), w, h, fov, camDist, centerX, centerY);

      // 1. Crisp 3D perspective ledger plane converging toward the distant horizon
      const floorY = -1.35 * spanY;
      const gridStep = 1.05;
      ctx.lineWidth = 0.9;
      for (let gx = -5; gx <= 5; gx++) {
        const xPos = gx * gridStep * spanX;
        const pNear = proj({ x: xPos, y: floorY, z: -1.4 });
        const pFar = proj({ x: xPos, y: floorY, z: 6.4 });
        const edgeFade = Math.max(0, 1 - Math.abs(gx) / 5.4);
        const gLine = ctx.createLinearGradient(pNear.x, pNear.y, pFar.x, pFar.y);
        gLine.addColorStop(
          0,
          `rgba(${emeraldRgb[0]}, ${emeraldRgb[1]}, ${emeraldRgb[2]}, ${(0.18 * edgeFade * sceneAlpha).toFixed(3)})`
        );
        gLine.addColorStop(
          0.55,
          `rgba(${steelRgb[0]}, ${steelRgb[1]}, ${steelRgb[2]}, ${(0.12 * edgeFade * sceneAlpha).toFixed(3)})`
        );
        gLine.addColorStop(1, 'rgba(7, 13, 22, 0)');
        ctx.beginPath();
        ctx.strokeStyle = gLine;
        ctx.moveTo(pNear.x, pNear.y);
        ctx.lineTo(pFar.x, pFar.y);
        ctx.stroke();
      }
      for (let gz = -1; gz <= 6; gz++) {
        const zPos = gz * 1.05;
        const depthFade = Math.max(0.05, 1 - (gz + 1) / 7.5);
        const pLeft = proj({ x: -5.2 * spanX, y: floorY, z: zPos });
        const pRight = proj({ x: 5.2 * spanX, y: floorY, z: zPos });
        const hLine = ctx.createLinearGradient(pLeft.x, pLeft.y, pRight.x, pRight.y);
        hLine.addColorStop(0, 'rgba(7, 13, 22, 0)');
        hLine.addColorStop(
          0.52,
          `rgba(${steelRgb[0]}, ${steelRgb[1]}, ${steelRgb[2]}, ${(0.16 * depthFade * sceneAlpha).toFixed(3)})`
        );
        hLine.addColorStop(1, 'rgba(7, 13, 22, 0)');
        ctx.beginPath();
        ctx.strokeStyle = hLine;
        ctx.moveTo(pLeft.x, pLeft.y);
        ctx.lineTo(pRight.x, pRight.y);
        ctx.stroke();
      }

      // 2. Background P2P Validator Mesh
      const projPeers = peerNodes.map((n) => {
        const pos = {
          x: n.x * spanX + Math.sin(t * n.speed + n.phase) * 0.14,
          y: n.y * spanY + Math.cos(t * n.speed * 0.8 + n.phase) * 0.12,
          z: n.z
        };
        return { pos, p: proj(pos), accent: n.accent };
      });

      ctx.lineWidth = 0.8;
      for (let i = 0; i < projPeers.length; i++) {
        for (let j = i + 1; j < projPeers.length; j++) {
          const a = projPeers[i];
          const b = projPeers[j];
          const d = Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y, a.pos.z - b.pos.z);
          if (d < 3.0) {
            const fade = (1 - d / 3.0) * 0.16 * sceneAlpha;
            ctx.beginPath();
            ctx.strokeStyle = `rgba(${steelRgb[0]}, ${steelRgb[1]}, ${steelRgb[2]}, ${fade.toFixed(3)})`;
            ctx.moveTo(a.p.x, a.p.y);
            ctx.lineTo(b.p.x, b.p.y);
            ctx.stroke();
          }
        }
      }

      for (const peer of projPeers) {
        const fog = Math.max(0.16, Math.min(0.78, (11.8 - peer.p.depth) / 6.8)) * sceneAlpha;
        const rgb = peer.accent ? emeraldRgb : steelRgb;
        ctx.beginPath();
        ctx.arc(peer.p.x, peer.p.y, peer.accent ? 2.3 : 1.5, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${(fog * 0.74).toFixed(3)})`;
        ctx.fill();
      }

      // 3. Compute animated 3D block coordinates along the diagonal perspective highway
      const blocks = blockSpecs.map((b) => {
        const floatY = Math.sin(t * 0.92 + b.phase) * 0.085;
        const center = {
          x: b.rawX * spanX,
          y: b.rawY * spanY + floatY,
          z: b.rawZ
        };
        const pr = proj(center);
        return {
          ...b,
          center,
          proj: pr,
          rx: 0.38 + Math.sin(t * b.rotSpeed + b.phase) * 0.15,
          ry: 0.68 + t * b.rotSpeed + b.phase * 0.5,
          rz: Math.cos(t * b.rotSpeed * 0.65 + b.phase) * 0.1
        };
      });

      // Vertical architectural drop stems anchoring each block to the 3D ledger floor
      for (const b of blocks) {
        const foot = proj({ x: b.center.x, y: floorY, z: b.center.z });
        const fog = (0.2 + Math.min(1, b.u) * 0.55) * sceneAlpha;
        const stemGrad = ctx.createLinearGradient(b.proj.x, b.proj.y, foot.x, foot.y);
        const rgb = b.isGhost ? goldRgb : emeraldRgb;
        stemGrad.addColorStop(0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${(0.28 * fog).toFixed(3)})`);
        stemGrad.addColorStop(1, 'rgba(7, 13, 22, 0)');
        ctx.beginPath();
        ctx.strokeStyle = stemGrad;
        ctx.lineWidth = 0.95;
        ctx.moveTo(b.proj.x, b.proj.y);
        ctx.lineTo(foot.x, foot.y);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(foot.x, foot.y, b.isHead ? 2.6 : 1.7, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${(0.45 * fog).toFixed(3)})`;
        ctx.fill();
      }

      // 4. Dual cryptographic hash rails linking every sequential block + dashed mempool link to ghost block
      for (let i = 0; i < blocks.length - 1; i++) {
        const a = blocks[i];
        const b = blocks[i + 1];
        const fog = (0.3 + Math.min(1, b.u) * 0.7) * sceneAlpha;

        ctx.save();
        if (b.isGhost) ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.strokeStyle = `rgba(${emeraldRgb[0]}, ${emeraldRgb[1]}, ${emeraldRgb[2]}, ${((b.isGhost ? 0.36 : 0.56) * fog).toFixed(3)})`;
        ctx.lineWidth = b.isGhost ? 1.25 : 1.65;
        ctx.moveTo(a.proj.x, a.proj.y);
        ctx.lineTo(b.proj.x, b.proj.y);
        ctx.stroke();
        ctx.restore();

        const a2 = proj({ x: a.center.x, y: a.center.y - 0.16, z: a.center.z + 0.18 });
        const b2 = proj({ x: b.center.x, y: b.center.y - 0.16, z: b.center.z + 0.18 });
        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([4, 6]);
        ctx.strokeStyle = `rgba(${goldRgb[0]}, ${goldRgb[1]}, ${goldRgb[2]}, ${(0.36 * fog).toFixed(3)})`;
        ctx.lineWidth = 1.05;
        ctx.moveTo(a2.x, a2.y);
        ctx.lineTo(b2.x, b2.y);
        ctx.stroke();
        ctx.restore();
      }

      // 5. Continuous cryptographic transaction packets streaking through the entire chain
      const segCount = blocks.length - 1;
      const speedMult = speedMultRef.current;
      for (const pk of packets) {
        const prog = wrap01(pk.offset + t * pk.speed * speedMult) * segCount;
        const si = Math.max(0, Math.min(segCount - 1, Math.floor(prog)));
        const f = prog - si;
        const a = blocks[si].center;
        const b = blocks[si + 1].center;
        const cur = proj({
          x: a.x + (b.x - a.x) * f,
          y: a.y + (b.y - a.y) * f,
          z: a.z + (b.z - a.z) * f
        });
        const trailF = Math.max(0, f - 0.28);
        const prev = proj({
          x: a.x + (b.x - a.x) * trailF,
          y: a.y + (b.y - a.y) * trailF,
          z: a.z + (b.z - a.z) * trailF
        });
        const rgb = pk.gold ? goldRgb : emeraldRgb;
        const grad = ctx.createLinearGradient(prev.x, prev.y, cur.x, cur.y);
        grad.addColorStop(0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`);
        grad.addColorStop(1, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${(0.95 * sceneAlpha).toFixed(3)})`);
        ctx.beginPath();
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.3;
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(cur.x, cur.y);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cur.x, cur.y, 2.9, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${sceneAlpha.toFixed(3)})`;
        ctx.fill();
      }

      // Live BTC spot trade verification pulses traveling into the active Head Block
      const headSegCount = confirmedCount - 1;
      let headPulseGlow = 0;
      let headAccent = emeraldRgb;
      for (const pulse of pulsesRef.current) {
        const age = t - pulse.bornAt;
        if (age < 0 || age > 1.3) continue;
        const u = Math.max(0, Math.min(1, age / 0.85));
        const rgb = pulse.up ? emeraldRgb : roseRgb;
        if (u < 1) {
          const prog = u * headSegCount;
          const si = Math.max(0, Math.min(headSegCount - 1, Math.floor(prog)));
          const f = prog - si;
          const a = blocks[si].center;
          const b = blocks[si + 1].center;
          const cur = proj({
            x: a.x + (b.x - a.x) * f,
            y: a.y + (b.y - a.y) * f,
            z: a.z + (b.z - a.z) * f
          });
          ctx.beginPath();
          ctx.arc(cur.x, cur.y, 4.6, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${(0.96 * sceneAlpha).toFixed(3)})`;
          ctx.fill();
        } else {
          const decay = Math.max(0, 1 - (age - 0.85) / 0.45);
          headPulseGlow = Math.max(headPulseGlow, decay);
          headAccent = rgb;
        }
      }

      // 6. Outer tilted gold dashed consensus ring behind the Head Block
      const head = blocks[confirmedCount - 1];
      draw3DRing(
        head.center,
        head.size * 2.02,
        0.58 + Math.sin(t * 0.34) * 0.08,
        t * 0.26,
        -0.3,
        `rgba(${goldRgb[0]}, ${goldRgb[1]}, ${goldRgb[2]}, ${(0.38 * sceneAlpha).toFixed(3)})`,
        1.15,
        [5, 7],
        proj
      );

      // 7. Render all 3D blocks sorted farthest-to-nearest (including foreground ghost mempool block)
      const sortedBlocks = [...blocks].sort((a, b) => b.proj.depth - a.proj.depth);
      for (const b of sortedBlocks) {
        if (b.isGhost) {
          drawGhostBlock(
            b.center,
            b.size,
            b.rx * 0.7,
            -b.ry * 0.65,
            b.rz,
            0.85 * sceneAlpha,
            yaw,
            pitch,
            w,
            h,
            fov,
            camDist,
            centerX,
            centerY
          );
          continue;
        }
        const fog = (0.36 + b.u * 0.64) * sceneAlpha;
        const accent = b.isHead ? headAccent : emeraldRgb;
        drawShadedBlock(
          b.center,
          b.size,
          b.rx,
          b.ry,
          b.rz,
          accent,
          fog,
          b.isHead,
          b.isHead ? headPulseGlow : 0,
          yaw,
          pitch,
          w,
          h,
          fov,
          camDist,
          centerX,
          centerY
        );
      }

      // 8. Primary tilted 3D consensus ring + 4 orbiting validator nodes + expanding 3D pulse wave
      const ringRx = 0.72 + Math.cos(t * 0.3) * 0.07;
      const ringRy = -t * 0.3;
      const ringRz = 0.26;
      draw3DRing(
        head.center,
        head.size * 1.64,
        ringRx,
        ringRy,
        ringRz,
        `rgba(${headAccent[0]}, ${headAccent[1]}, ${headAccent[2]}, ${(0.52 * sceneAlpha).toFixed(3)})`,
        1.3,
        [],
        proj
      );

      for (let k = 0; k < 4; k++) {
        const angle = t * 0.72 + (k * Math.PI * 2) / 4;
        const lv = rotateLocal(
          { x: Math.cos(angle) * head.size * 1.64, y: 0, z: Math.sin(angle) * head.size * 1.64 },
          ringRx,
          ringRy,
          ringRz
        );
        const nodePt = proj({ x: head.center.x + lv.x, y: head.center.y + lv.y, z: head.center.z + lv.z });
        const nodeRgb = k % 2 === 0 ? goldRgb : headAccent;
        ctx.beginPath();
        ctx.arc(nodePt.x, nodePt.y, k === 0 ? 3.0 : 2.3, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${nodeRgb[0]}, ${nodeRgb[1]}, ${nodeRgb[2]}, ${(0.95 * sceneAlpha).toFixed(3)})`;
        ctx.fill();
      }

      const ringPhase = wrap01(t * 0.42);
      const waveRadius = head.size * (1.28 + ringPhase * 1.55);
      draw3DRing(
        head.center,
        waveRadius,
        ringRx,
        ringRy,
        ringRz,
        `rgba(${headAccent[0]}, ${headAccent[1]}, ${headAccent[2]}, ${((1 - ringPhase) * 0.54 * sceneAlpha).toFixed(3)})`,
        1.3,
        [],
        proj
      );

      if (pulsesRef.current.length) {
        pulsesRef.current = pulsesRef.current.filter((p) => t - p.bornAt <= 1.35);
      }
    }

    function loop(nowTs: number) {
      if (lastTs === null) lastTs = nowTs;
      const dt = Math.max(0, Math.min(0.05, (nowTs - lastTs) / 1000));
      lastTs = nowTs;
      if (!document.hidden) {
        time = Math.max(0, time + dt);
        clockRef.current = time;
      }
      drawFrame(time);
      rafId = window.requestAnimationFrame(loop);
    }

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    rafId = window.requestAnimationFrame(loop);

    return () => {
      ro.disconnect();
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="lp-hero-bg-canvas"
      width={1440}
      height={760}
      aria-hidden="true"
    />
  );
}
