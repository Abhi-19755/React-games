import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, useEffect } from 'react';
import * as T from 'three';
import { LIMIT } from './duel';
const tau = Math.PI * 2;
export function height(x: number, z: number) {
  const r = Math.hypot(x, z);
  return (
    0.095 * Math.sin(x * 0.6) * Math.cos(z * 0.59) +
    0.08 * Math.cos(r * 0.8) -
    Math.max(0, r - 20) ** 2 * 0.13
  );
}
function stone(accent: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 2048;
  const ctx = c.getContext('2d')!;
  ctx.translate(1024, 1024);
  let seed = 45;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = '#181f22';
  ctx.fillRect(-1024, -1024, 2048, 2048);
  for (let r = 0; r < 1500; r += 68) {
    const n = Math.max(1, Math.round((tau * r) / 115));
    ctx.rotate(rand() * 2);
    for (let i = 0; i < n; i++) {
      ctx.rotate(tau / n);
      ctx.beginPath();
      ctx.arc(0, 0, r + 67, 0, tau / n);
      ctx.arc(0, 0, r, tau / n, 0, true);
      ctx.closePath();
      ctx.fillStyle = 'hsl(201 9% ' + (31 + rand() * 11) + '%)';
      ctx.fill();
      ctx.strokeStyle = '#22282b';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  const data = ctx.getImageData(0, 0, 2048, 2048);
  for (let i = 0; i < data.data.length; i += 4) {
    const grain = rand() * 28 - 14 + 5 * Math.sin(i * 0.00004);
    for (let j = 0; j < 3; j++) data.data[i + j] += grain;
  }
  ctx.putImageData(data, 0, 0);
  for (const r of [75, 88, 260, 274, 540, 559, 612, 789, 801]) {
    ctx.strokeStyle = r === 801 || r === 260 ? accent : '#c8aa77';
    ctx.lineWidth = r === 801 ? 6 : 2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, tau);
    ctx.stroke();
  }
  ctx.strokeStyle = '#ddbf83';
  for (let i = 0; i < 32; i++) {
    ctx.rotate(tau / 32);
    ctx.beginPath();
    ctx.moveTo(0, 86);
    ctx.lineTo(10, 146);
    ctx.lineTo(0, i % 2 ? 198 : 254);
    ctx.lineTo(-10, 146);
    ctx.closePath();
    ctx.stroke();
    ctx.save();
    ctx.translate(0, 585);
    ctx.rotate(Math.PI / 4);
    ctx.strokeRect(-14, -14, 28, 28);
    ctx.restore();
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
export function Ground({ accent }: { accent: string }) {
  const geometry = useMemo(() => {
    const g = new T.PlaneGeometry(46, 46, 128, 128).rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)));
    g.computeVertexNormals();
    return g;
  }, []);
  const map = useMemo(() => stone(accent), [accent]);
  const columns = useRef<T.Group>(null!);
  useEffect(() => () => map.dispose(), [map]);
  useFrame(({ camera }) => {
    for (const column of columns.current.children)
      column.visible =
        column.position.z < camera.position.z - camera.position.y * 1.65 ||
        Math.abs(column.position.x - camera.position.x) > 6;
  });
  return (
    <>
      <mesh geometry={geometry} receiveShadow>
        <meshStandardMaterial map={map} roughness={0.78} />
      </mesh>
      <group ref={columns}>
        {Array.from({ length: 28 }, (_, i) => {
          const a = (tau * i) / 28,
            h = i % 4 === 0 ? 5.7 : 2.6;
          return (
            <group
              key={i}
              rotation-y={a}
              position={[Math.sin(a) * (LIMIT + 2.5), 0, Math.cos(a) * (LIMIT + 2.5)]}
            >
              <mesh position-y={h / 2 - 0.5}>
                <cylinderGeometry args={[0.44, 0.77, h, 8]} />
                <meshStandardMaterial color="#404449" flatShading />
              </mesh>
              <mesh position-y={h - 0.55}>
                <cylinderGeometry args={[0.77, 0.52, 0.39, 8]} />
                <meshStandardMaterial color="#af8348" />
              </mesh>
              <mesh position-y={h - 0.16}>
                <octahedronGeometry args={[0.31]} />
                <meshBasicMaterial color={accent} />
              </mesh>
              <mesh position={[0, h * 0.5, -0.545]}>
                <boxGeometry args={[0.054, h * 0.54, 0.08]} />
                <meshBasicMaterial color={accent} />
              </mesh>
            </group>
          );
        })}
      </group>
    </>
  );
}
