import { Canvas, useFrame, createPortal } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { memo, useMemo, useRef, useEffect } from 'react';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import * as T from 'three';
import { Duel, STEP } from './duel';
import { weapons, trials } from './arsenal';
import { Ground, height } from './Ground';

function Weapon({ id }: { id: number }) {
  const color = weapons[id].color;
  const bow = useMemo(
    () =>
      new T.CatmullRomCurve3(
        [-1, -0.8, -0.5, 0, 0.5, 0.8, 1].map((y) => new T.Vector3(0, y, 0.22 * Math.cos(4 * y))),
      ),
    [],
  );
  return (
    <group>
      {id === 2 ? (
        <>
          <mesh>
            <tubeGeometry args={[bow, 24, 0.048, 6, false]} />
            <meshStandardMaterial color="#ffc05a" />
          </mesh>
          <mesh position-z={-0.15}>
            <cylinderGeometry args={[0.009, 0.009, 2]} />
            <meshBasicMaterial color={color} />
          </mesh>
        </>
      ) : (
        <>
          <mesh position-y={id === 3 ? 0.32 : 0.4}>
            <cylinderGeometry args={[0.043, 0.05, id === 3 ? 2.52 : 1.3, 10]} />
            <meshStandardMaterial color="#d99945" />
          </mesh>
          {id === 1 ? (
            <>
              <mesh position-y={1}>
                <sphereGeometry args={[0.32, 14, 10]} />
                <meshStandardMaterial flatShading color="#ffb52e" metalness={0.42} emissive="#753400" />
              </mesh>
              <mesh position-y={1}>
                <cylinderGeometry args={[0.33, 0.33, 0.052, 14]} />
                <meshBasicMaterial color={color} />
              </mesh>
            </>
          ) : (
            <>
              <mesh position-y={id === 0 ? 0.87 : 1.75} scale={[1, id === 0 ? 5.6 : 2.2, 0.45]}>
                <octahedronGeometry args={[0.15]} />
                <meshStandardMaterial color="#ffffff" emissive={color} emissiveIntensity={0.7} />
              </mesh>
              {id === 0 && (
                <mesh position-y={0.2}>
                  <boxGeometry args={[0.54, 0.084, 0.09]} />
                  <meshStandardMaterial color="#ffd572" />
                </mesh>
              )}
            </>
          )}
        </>
      )}
    </group>
  );
}
function Warrior({ game, enemy = false }: { game: Duel; enemy?: boolean }) {
  const stage = trials[game.stage],
    id = enemy ? stage.weapon : game.weapon;
  const gltf = useGLTF('./models/' + (enemy ? stage.model : 'kiln') + '.glb');
  const rig = useMemo(() => {
    const model = clone(gltf.scene),
      mixer = new T.AnimationMixer(model);
    const materials: T.MeshStandardMaterial[] = [];
    model.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.castShadow = true;
        o.frustumCulled = false;
        const m = (o.material = o.material.clone());
        materials.push(m);
        if (['sash', 'fan', 'skirt', 'coat', 'kilt'].includes(m.name))
          m.color.set(enemy ? '#67283c' : '#a81e13');
        if (['shell', 'plate', 'guards', 'cap'].includes(m.name)) m.color.set('#daa151');
      }
    });
    const hand = model.getObjectByName('mixamorigRightHand')!;
    const grip = new T.Group();
    model.add(grip);
    return {
      model,
      mixer,
      materials,
      hand,
      grip,
      actions: new Map(gltf.animations.map((a) => [a.name, mixer.clipAction(a)])),
      last: '',
    };
  }, [gltf, enemy]);
  useEffect(
    () => () => {
      rig.mixer.stopAllAction();
      rig.materials.forEach((m) => m.dispose());
    },
    [rig],
  );
  const root = useRef<T.Group>(null!),
    aura = useRef<T.Mesh>(null!),
    v = new T.Vector3();
  useFrame((_, dt) => {
    if (game.paused) return;
    const s = enemy ? game.foe : game.player;
    root.current.position.set(s.x, height(s.x, s.z), s.z);
    root.current.rotation.y = s.yaw;
    const name = s.hp ? s.clip : 'down';
    if (name !== rig.last) {
      rig.actions.get(rig.last)?.fadeOut(0.09);
      const act = rig.actions.get(name)!;
      act.reset().fadeIn(0.08).play();
      if (name === 'down') {
        act.setLoop(T.LoopOnce, 1);
        act.clampWhenFinished = true;
      } else if (s.hold) act.setDuration(s.hold);
      rig.last = name;
    }
    rig.mixer.update(Math.min(dt, 0.1));
    if (rig.hand) rig.grip.position.copy(rig.model.worldToLocal(rig.hand.getWorldPosition(v)));
    else rig.grip.position.set(-0.45, 1, 0.34);
    rig.grip.rotation.x =
      id === 2
        ? 0
        : id === 3
          ? 1.43
          : 0.36 +
            (name.startsWith('p') || name === 'hp' || name === 'special'
              ? Math.sin(rig.actions.get(name)!.time * 6) * 1.4
              : 0);
    rig.grip.rotation.z = -0.18;
    rig.materials.forEach((m) => m.emissive.setScalar(s.flash * 3));
    aura.current.visible = enemy
      ? !!game.stun
      : !!(game.evade || game.ward || game.reflect || game.armor || game.blocking);
  });
  const tint = enemy ? '#ff6545' : '#77ffed';
  return (
    <group ref={root}>
      <primitive object={rig.model} />
      {createPortal(<Weapon id={id} />, rig.grip)}
      <mesh ref={aura} position-y={1}>
        <sphereGeometry args={[1.16, 16, 10]} />
        <meshBasicMaterial color={tint} transparent opacity={0.18} depthWrite={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.065}>
        <ringGeometry args={[0.73, 0.77, 48]} />
        <meshBasicMaterial color={tint} />
      </mesh>
    </group>
  );
}
function Simulation({ game, refresh }: { game: Duel; refresh: () => void }) {
  const accumulator = useRef(0),
    last = useRef(-1),
    warning = useRef<T.Mesh>(null!),
    fx = useRef<T.Group>(null!);
  useFrame(({ camera, size }, dt) => {
    accumulator.current += Math.min(dt, 0.2);
    while (accumulator.current >= STEP) {
      game.tick();
      accumulator.current -= STEP;
    }
    if (game.time - last.current > 0.06 || (game.result && last.current !== game.time)) {
      last.current = game.time;
      refresh();
    }
    const p = game.player,
      e = game.foe,
      x = (p.x + e.x) / 2,
      z = (p.z + e.z) / 2;
    const dist = Math.max(
      7,
      ((Math.abs(p.x - e.x) + 5) * 0.99 * size.height) / size.width + Math.abs(p.z - e.z) * 0.55,
      7 + Math.abs(p.z - e.z) * 1.12,
    );
    camera.position.set(x, dist * 0.47, z + dist);
    camera.lookAt(x, 1, z);
    warning.current.visible = !!game.warning;
    warning.current.position.set(
      game.target.x,
      height(game.target.x, game.target.z) + 0.12,
      game.target.z,
    );
    fx.current.children.forEach((o, i) => {
      const f = game.effects[i];
      o.visible = !!f;
      if (!f) return;
      const t = (game.time - f.start) / 0.38,
        k = Math.min(1, t * 3);
      o.position.set(f.x + f.dx * k, 1.1, f.z + f.dz * k);
      const length = Math.hypot(f.dx, f.dz);
      if (length > 4 && t < 0.32) {
        o.rotation.set(0, Math.atan2(f.dx, f.dz), 0);
        o.rotateX(Math.PI / 2);
        o.scale.set(0.045, 1.05, 0.045);
      } else {
        o.rotation.set(-1.2, 0, 0);
        o.scale.setScalar(0.08 + t * f.radius);
      }
      const m = (o as T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>).material;
      m.color.set(f.color);
      m.opacity = 1 - t;
    });
  }, -1);
  return (
    <>
      <mesh ref={warning} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.12, 1.8, 48]} />
        <meshBasicMaterial color="#ff3211" transparent opacity={0.48} />
      </mesh>
      <group ref={fx}>
        {Array.from({ length: 8 }, (_, i) => (
          <mesh key={i} rotation-x={-1.2}>
            <ringGeometry args={[0.87, 1, 40]} />
            <meshBasicMaterial side={T.DoubleSide} transparent depthWrite={false} />
          </mesh>
        ))}
      </group>
    </>
  );
}
function Arena(props: { game: Duel; refresh: () => void }) {
  const { game } = props;
  return (
    <Canvas shadows="percentage" dpr={[1, 1.5]} camera={{ fov: 52, far: 130 }} gl={{ alpha: true }}>
      <fog attach="fog" args={['#9ca8b0', 16, 61]} />
      <hemisphereLight intensity={2.1} groundColor="#907763" />
      <directionalLight
        intensity={3.2}
        color="#fff0cc"
        position={[8, 15, 6]}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-21}
        shadow-camera-right={21}
        shadow-camera-top={21}
        shadow-camera-bottom={-21}
        shadow-bias={-0.0003}
      />
      <directionalLight position={[-3, 5, -5]} intensity={3} color="#afdfff" />
      <Ground accent={['#68e6da', '#ffd891', '#ffaa45'][game.stage]} />
      <Warrior game={game} />
      <Warrior game={game} enemy />
      <Simulation {...props} />
    </Canvas>
  );
}
export default memo(Arena);
