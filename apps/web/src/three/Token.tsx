import { useEffect, useLayoutEffect, useRef } from "react";
import { Outlines } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Vector3, type Group, type Mesh, type Sprite, type SpriteMaterial } from "three";
import { blobShadowTexture, emoteTexture, type EmoteGlyph } from "./emotes";
import { PALETTE, shade, tint } from "./palette";
import { nowS, OUTLINE_PX, reactions, tokenRegistry, type ReactionKind } from "./quality";
import { Toy } from "./Toy";

interface TokenProps {
  playerId: string;
  color: string;
  x: number;
  z: number;
  baseY: number;
  /** How long to travel to a new spot, in ms (0 = snap). */
  travelMs: number;
  teleport: boolean;
  active: boolean;
  /** Whose turn it is / who is moving: idle tokens turn their heads to watch them. */
  watchId: string | null;
  bankrupt: boolean;
  napping: boolean;
  motion: boolean;
  outline: boolean;
  winner: boolean;
}

const REACTION_S: Record<ReactionKind, number> = {
  cheer: 1.0,
  bigCheer: 1.9,
  sad: 1.7,
  shock: 1.3,
  wow: 1.0,
  puzzled: 1.3,
  love: 1.2,
};

const REACTION_GLYPH: Record<ReactionKind, EmoteGlyph | null> = {
  cheer: "star",
  bigCheer: "star",
  sad: null,
  shock: "!!",
  wow: "!",
  puzzled: "?",
  love: "heart",
};

const _v = new Vector3();

function Eye({ x }: { x: number }) {
  return (
    <group position={[x, 0.02, 0.2]}>
      <mesh scale={[0.8, 1, 0.5]}>
        <sphereGeometry args={[0.045, 14, 12]} />
        <meshBasicMaterial color={PALETTE.ink} />
      </mesh>
      <mesh position={[0.012, 0.016, 0.02]}>
        <sphereGeometry args={[0.013, 8, 8]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}

const easeOutBack = (t: number) => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);

/** Chibi tycoon with an expressive face, a breathing idle, blinks, cheers and sulks. */
export function Token({
  playerId,
  color,
  x,
  z,
  baseY,
  travelMs,
  teleport,
  active,
  watchId,
  bankrupt,
  napping,
  motion,
  outline,
  winner,
}: TokenProps) {
  const group = useRef<Group>(null);
  const body = useRef<Group>(null);
  const head = useRef<Group>(null);
  const eyes = useRef<Group>(null);
  const armL = useRef<Group>(null);
  const armR = useRef<Group>(null);
  const smile = useRef<Mesh>(null);
  const mouthO = useRef<Mesh>(null);
  const sweat = useRef<Mesh>(null);
  const emote = useRef<Sprite>(null);
  const zzz = useRef<Group>(null);
  const marker = useRef<Group>(null);
  const shadow = useRef<Mesh>(null);
  const anim = useRef({ from: new Vector3(x, baseY, z), to: new Vector3(x, baseY, z), start: -1, dur: 0, arc: 0.4 });
  const life = useRef({
    nextBlink: 1 + Math.random() * 3,
    blinkAt: -10,
    nextHop: 3 + Math.random() * 5,
    hopAt: -10,
    lookYaw: 0,
    gone: bankrupt ? 1 : 0,
    goneStart: -1,
    seed: Math.random() * 10,
    glyph: null as EmoteGlyph | null,
  });

  useEffect(() => {
    const g = group.current;
    if (g) tokenRegistry.set(playerId, g);
    return () => {
      if (tokenRegistry.get(playerId) === g) tokenRegistry.delete(playerId);
    };
  }, [playerId]);

  useLayoutEffect(() => {
    const g = group.current;
    const a = anim.current;
    a.to.set(x, baseY, z);
    if (!g) return;
    if (travelMs <= 0 || !motion) {
      g.position.copy(a.to);
      a.start = -1;
      return;
    }
    a.from.copy(g.position);
    a.start = -2; // resolved to clock time on the next frame
    a.dur = travelMs / 1000;
    a.arc = teleport ? 2.2 : 0.42;
  }, [x, z, baseY, travelMs, teleport, motion]);

  useFrame(({ clock }, dt) => {
    const g = group.current;
    const b = body.current;
    const a = anim.current;
    const L = life.current;
    if (!g || !b) return;
    const now = clock.elapsedTime;
    const wall = nowS();

    // Bankrupt: spin, shrink and vanish into the smoke puff.
    if (bankrupt) {
      if (L.goneStart < 0 && L.gone < 1) L.goneStart = now;
      const t = L.goneStart < 0 ? 1 : Math.min(1, (now - L.goneStart) / 0.7);
      L.gone = t;
      g.visible = t < 1;
      g.scale.setScalar(Math.max(0.001, 1 - t * t));
      g.rotation.y += dt * 14 * (1 - t);
      g.position.y = baseY + Math.sin(t * Math.PI) * 0.4;
      return;
    }
    if (L.gone > 0) {
      L.gone = 0;
      L.goneStart = -1;
      g.visible = true;
      g.scale.setScalar(1);
    }

    let lift = 0;
    let spin = 0;
    let squashY = 1;
    let armUp = 0;
    let headPitch = 0;
    let headRoll = 0;
    let open = false;
    let sweatT = -1;
    let glyph: EmoteGlyph | null = null;
    let emoteT = 0;

    const moving = a.start !== -1;
    if (a.start === -2) a.start = now;
    if (a.start >= 0) {
      const t = Math.min(1, (now - a.start) / a.dur);
      g.position.lerpVectors(a.from, a.to, t);
      g.position.y += Math.sin(Math.PI * t) * a.arc;
      const dx = a.to.x - a.from.x;
      const dz = a.to.z - a.from.z;
      if (Math.abs(dx) + Math.abs(dz) > 0.01) g.rotation.y = Math.atan2(dx, dz);
      // Anticipation squash, stretch in the air, impact squash.
      squashY = t < 0.12 ? 1 - 0.22 * (t / 0.12) : t > 0.88 ? 1 - 0.28 * ((t - 0.88) / 0.12) : 1 + 0.1 * Math.sin(Math.PI * t);
      armUp = 0.6;
      if (t >= 1) {
        a.start = -1;
        g.position.copy(a.to);
      }
    } else {
      g.rotation.y += (0 - g.rotation.y) * Math.min(1, dt * 8);
    }

    // One-shot reactions (cheer, sulk, surprise...).
    const r = reactions.get(playerId);
    if (r && !moving) {
      const age = wall - r.start;
      const dur = REACTION_S[r.kind];
      if (age >= 0 && age < dur) {
        const t = age / dur;
        glyph = REACTION_GLYPH[r.kind];
        emoteT = t;
        switch (r.kind) {
          case "cheer":
          case "wow":
          case "love": {
            const jt = Math.min(1, age / 0.5);
            lift = motion ? 4 * 0.3 * jt * (1 - jt) : 0;
            spin = motion && r.kind === "cheer" ? jt * Math.PI * 2 : 0;
            squashY = jt >= 1 ? 1 - 0.15 * Math.max(0, 1 - (age - 0.5) / 0.15) : 1 + 0.08 * Math.sin(Math.PI * jt);
            armUp = 1;
            open = true;
            break;
          }
          case "bigCheer": {
            const k = age % 0.6;
            const jt = Math.min(1, k / 0.5);
            lift = motion && age < 1.5 ? 4 * 0.38 * jt * (1 - jt) : 0;
            spin = motion && age < 0.6 ? jt * Math.PI * 2 : 0;
            armUp = 1;
            open = true;
            break;
          }
          case "sad":
            squashY = 1 - 0.1 * Math.min(1, age * 4);
            headPitch = 0.3;
            armUp = -0.3;
            sweatT = t;
            break;
          case "shock":
            squashY = 1 + 0.18 * Math.exp(-age * 6) * Math.cos(age * 30);
            lift = motion ? Math.max(0, 0.12 * Math.sin(Math.min(1, age / 0.25) * Math.PI)) : 0;
            armUp = 0.9;
            open = true;
            sweatT = t;
            break;
          case "puzzled":
            headRoll = 0.3 * Math.min(1, age * 5);
            break;
        }
      }
    }

    // Winner keeps bouncing happily on the podium.
    if (winner && !moving && motion) {
      const k = (now * 1.6) % 1;
      lift = Math.max(lift, 4 * 0.22 * k * (1 - k));
      armUp = 1;
      open = true;
    }

    // Idle: breathing, an occasional little hop, blinks and head turns.
    if (!moving && lift === 0 && motion && !napping) {
      if (now > L.nextHop) {
        L.hopAt = now;
        L.nextHop = now + (active ? 1.6 : 4 + Math.random() * 6);
      }
      const ht = (now - L.hopAt) / (active ? 0.42 : 0.34);
      if (ht >= 0 && ht < 1) lift = 4 * (active ? 0.12 : 0.05) * ht * (1 - ht);
    }
    const breatheRate = napping ? 1.2 : active ? 5 : 2.2;
    const breathe = motion ? Math.sin(now * breatheRate + L.seed) : 0;
    const sy = squashY * (1 + breathe * (active ? 0.04 : 0.025));
    const sxz = 1 / Math.sqrt(Math.max(0.5, sy));
    b.scale.set(sxz, sy, sxz);
    b.position.y = lift;
    b.rotation.y = spin;

    // Blink (eyes squash shut for a moment).
    if (eyes.current) {
      if (now > L.nextBlink) {
        L.blinkAt = now;
        L.nextBlink = now + 2.2 + Math.random() * 3.5;
      }
      const closed = motion && now - L.blinkAt < 0.13 ? 0.1 : 1;
      eyes.current.scale.y += (closed - eyes.current.scale.y) * Math.min(1, dt * 30);
    }

    // Look at whoever is taking their turn; the active token looks at the player.
    if (head.current) {
      let yaw = 0;
      if (!napping && watchId && watchId !== playerId) {
        const target = tokenRegistry.get(watchId);
        if (target && target.visible) {
          target.getWorldPosition(_v);
          const world = Math.atan2(_v.x - g.position.x, _v.z - g.position.z);
          let rel = world - g.rotation.y;
          rel = Math.atan2(Math.sin(rel), Math.cos(rel));
          yaw = Math.max(-1.1, Math.min(1.1, rel));
        }
      } else if (motion && !napping) {
        yaw = Math.sin(now * 0.5 + L.seed) * 0.15;
      }
      L.lookYaw += (yaw - L.lookYaw) * Math.min(1, dt * 4);
      head.current.rotation.set(headPitch + (napping ? 0.18 : 0), L.lookYaw, headRoll + (napping ? 0.22 : 0));
    }

    if (armL.current && armR.current) {
      const wave = active && !moving && motion && armUp === 0 ? Math.max(0, Math.sin(now * 1.3)) * Math.sin(now * 14) * 0.35 : 0;
      const up = Math.max(-0.3, armUp);
      armL.current.rotation.z = -0.5 - up * 1.9;
      armR.current.rotation.z = 0.5 + up * 1.9 + wave + (wave ? 1.2 : 0);
    }
    if (smile.current) smile.current.visible = !open && !napping;
    if (mouthO.current) mouthO.current.visible = open && !napping;

    if (sweat.current) {
      sweat.current.visible = sweatT >= 0;
      if (sweatT >= 0) {
        sweat.current.position.set(0.17, 0.1 - sweatT * 0.12, 0.1);
        sweat.current.scale.setScalar(Math.min(1, sweatT * 6) * (1 - Math.max(0, sweatT - 0.8) * 5));
      }
    }

    // Emote bubble pops in with an elastic overshoot, floats, then shrinks away.
    const e = emote.current;
    if (e) {
      e.visible = glyph !== null;
      if (glyph) {
        if (L.glyph !== glyph) {
          L.glyph = glyph;
          const mat = e.material as SpriteMaterial;
          mat.map = emoteTexture(glyph);
          mat.needsUpdate = true;
        }
        const pop = emoteT < 0.25 ? easeOutBack(emoteT / 0.25) : emoteT > 0.85 ? (1 - emoteT) / 0.15 : 1;
        e.scale.setScalar(0.34 * Math.max(0, pop));
        e.position.set(0.22, 0.95 + lift + emoteT * 0.12, 0);
      }
    }

    // Zzz drifting up while napping on the island.
    if (zzz.current) {
      zzz.current.visible = napping;
      if (napping) {
        zzz.current.children.forEach((child, i) => {
          const k = (now * 0.45 + i / 3) % 1;
          child.position.set(0.18 + k * 0.22 + Math.sin(k * 6 + i) * 0.04, 0.7 + k * 0.55, 0);
          child.scale.setScalar((0.12 + k * 0.1) * Math.sin(Math.PI * Math.min(1, k * 1.2)));
        });
      }
    }

    if (shadow.current) {
      const h = g.position.y - baseY + lift;
      shadow.current.position.y = baseY + 0.006 - g.position.y;
      shadow.current.scale.setScalar(Math.max(0.4, 1 - h * 0.5));
    }

    if (marker.current) {
      marker.current.visible = active && !moving;
      marker.current.position.y = 1.0 + lift + (motion ? Math.sin(now * 4) * 0.06 : 0);
      marker.current.rotation.y = motion ? now * 2 : 0;
    }
  });

  const ink = shade(color, 0.5);
  const o = outline ? <Outlines thickness={OUTLINE_PX * 1.15} color={ink} /> : null;
  const oSkin = outline ? <Outlines thickness={OUTLINE_PX * 1.15} color="#b07a7a" /> : null;

  return (
    <group ref={group} position={[x, baseY, z]}>
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} renderOrder={1}>
        <planeGeometry args={[0.5, 0.5]} />
        <meshBasicMaterial map={blobShadowTexture()} transparent depthWrite={false} />
      </mesh>
      <group ref={body}>
        {/* feet */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.07, 0.035, 0.03]} scale={[1, 0.6, 1.3]}>
            <sphereGeometry args={[0.05, 12, 10]} />
            <Toy color={shade(color, 0.3)} />
          </mesh>
        ))}
        {/* body */}
        <mesh position={[0, 0.16, 0]} scale={[1, 1.05, 0.95]} castShadow>
          <sphereGeometry args={[0.13, 20, 16]} />
          <Toy color={color} />
          {o}
        </mesh>
        <mesh position={[0, 0.17, 0.115]} scale={[1, 1, 0.4]}>
          <sphereGeometry args={[0.06, 12, 10]} />
          <Toy color={tint(color, 0.6)} />
        </mesh>
        {/* arms (pivot at the shoulder) */}
        {[-1, 1].map((s) => (
          <group key={s} ref={s < 0 ? armL : armR} position={[s * 0.105, 0.21, 0.02]} rotation={[0, 0, s * 0.5]}>
            <mesh position={[0, -0.05, 0]}>
              <capsuleGeometry args={[0.035, 0.06, 6, 10]} />
              <Toy color={color} />
            </mesh>
          </group>
        ))}
        {/* head */}
        <group ref={head} position={[0, 0.42, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.2, 28, 22]} />
            <Toy color={PALETTE.skin} />
            {oSkin}
          </mesh>
          {napping ? (
            [-1, 1].map((s) => (
              <mesh key={s} position={[s * 0.075, 0.02, 0.195]} rotation={[0, 0, Math.PI / 2]}>
                <capsuleGeometry args={[0.008, 0.05, 4, 8]} />
                <meshBasicMaterial color={PALETTE.ink} />
              </mesh>
            ))
          ) : (
            <group ref={eyes}>
              <Eye x={-0.075} />
              <Eye x={0.075} />
            </group>
          )}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.125, -0.05, 0.155]} scale={[1, 0.6, 0.4]}>
              <sphereGeometry args={[0.035, 10, 8]} />
              <meshBasicMaterial color={PALETTE.cheek} transparent opacity={0.8} />
            </mesh>
          ))}
          <mesh ref={smile} position={[0, -0.06, 0.19]} rotation={[Math.PI, 0, 0]}>
            <torusGeometry args={[0.022, 0.007, 6, 12, Math.PI]} />
            <meshBasicMaterial color={PALETTE.ink} />
          </mesh>
          <mesh ref={mouthO} position={[0, -0.07, 0.188]} scale={[1, 1.15, 0.5]} visible={false}>
            <sphereGeometry args={[0.03, 12, 10]} />
            <meshBasicMaterial color="#c2406a" />
          </mesh>
          {/* cap */}
          <mesh position={[0, 0.04, -0.01]} rotation={[-0.25, 0, 0]} castShadow>
            <sphereGeometry args={[0.205, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2.3]} />
            <Toy color={color} />
            {o}
          </mesh>
          <mesh position={[0, 0.12, 0.13]} rotation={[0.35, 0, 0]} scale={[1.3, 0.25, 1]}>
            <sphereGeometry args={[0.1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <Toy color={shade(color, 0.12)} />
          </mesh>
          <mesh position={[0, 0.23, -0.02]}>
            <sphereGeometry args={[0.045, 12, 10]} />
            <Toy color={PALETTE.white} />
          </mesh>
          {/* sweat drop */}
          <mesh ref={sweat} visible={false}>
            <sphereGeometry args={[0.035, 10, 8]} />
            <meshBasicMaterial color="#7fd0ff" />
          </mesh>
        </group>
      </group>
      <sprite ref={emote} visible={false} renderOrder={5}>
        <spriteMaterial depthTest={false} transparent />
      </sprite>
      <group ref={zzz} visible={false}>
        {[0, 1, 2].map((i) => (
          <sprite key={i} renderOrder={5}>
            <spriteMaterial map={emoteTexture("z", false)} depthTest={false} transparent />
          </sprite>
        ))}
      </group>
      <group ref={marker} position={[0, 1.0, 0]}>
        <mesh rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.08, 0.14, 4]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.4} />
        </mesh>
      </group>
    </group>
  );
}
