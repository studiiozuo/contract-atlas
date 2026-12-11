"use client";
// Optional 3D headquarters (React Three Fiber). Lazy-loaded from b-hq.tsx so three.js stays out of the default bundle.
import { Canvas, useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group, Mesh } from "three";
import type { AgentState, DepartmentId } from "@/lib/pw/types";

interface A3 { id: string; name: string; color: string; dept: DepartmentId; enabled: boolean; state: AgentState; slot: [number, number] }
const ZONES: Record<DepartmentId, [number, number]> = { executive: [0, 0], sales: [7, 0], creative: [14, 0], intelligence: [0, 7], engineering: [7, 7], quality: [14, 7] };
const COLORS: Record<DepartmentId, string> = { executive: "#a855f7", sales: "#22d3ee", creative: "#f472b6", engineering: "#60a5fa", intelligence: "#facc15", quality: "#34d399" };
const BUSY: AgentState[] = ["researching", "designing", "developing", "quality_review", "collaborating"];
const C = (x: number, y: number): [number, number, number] => [x - 10, 0, y - 6.5];

function Agent({ a, selected, onSelect }: { a: A3; selected: boolean; onSelect: (id: string) => void }) {
  const ref = useRef<Mesh>(null);
  const t0 = useRef(Math.random() * 6);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime() + t0.current;
    const busy = BUSY.includes(a.state);
    ref.current.position.y = 0.55 + (a.state === "completed" ? Math.abs(Math.sin(t * 5)) * 0.4 : busy ? Math.sin(t * 9) * 0.04 : Math.sin(t * 1.5) * 0.03);
  });
  const [x, , z] = C(a.slot[0] + 0.5, a.slot[1] + 0.6);
  const color = a.state === "error" ? "#f43f5e" : a.state === "waiting_approval" ? "#f59e0b" : a.color;
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.35, -0.6]}>
        <boxGeometry args={[1.4, 0.1, 0.7]} />
        <meshStandardMaterial color={a.enabled ? "#2a2a40" : "#1a1a26"} />
      </mesh>
      <mesh position={[0, 0.65, -0.85]}>
        <boxGeometry args={[0.6, 0.4, 0.05]} />
        <meshStandardMaterial color={a.state === "error" ? "#f43f5e" : BUSY.includes(a.state) ? "#22d3ee" : "#1f3a4a"} emissive={a.state === "error" ? "#f43f5e" : BUSY.includes(a.state) ? "#22d3ee" : "#000"} emissiveIntensity={0.6} />
      </mesh>
      {a.enabled && (
        <mesh ref={ref} position={[0, 0.55, 0]} onClick={(e) => { e.stopPropagation(); onSelect(a.id); }}>
          <capsuleGeometry args={[0.22, 0.5, 6, 12]} />
          <meshStandardMaterial color={color} opacity={a.state === "paused" ? 0.4 : 1} transparent emissive={selected ? "#a78bfa" : "#000"} emissiveIntensity={selected ? 0.8 : 0} />
        </mesh>
      )}
    </group>
  );
}

function Scene({ agents, level, selected, onSelect }: { agents: A3[]; level: number; selected: string | null; onSelect: (id: string) => void }) {
  const g = useRef<Group>(null);
  useFrame((_, dt) => { if (g.current) g.current.rotation.y += dt * 0.06; });
  return (
    <group ref={g}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 1]}>
        <planeGeometry args={[24, 19]} />
        <meshStandardMaterial color={level >= 2 ? "#10101a" : "#0c0c12"} />
      </mesh>
      {(Object.keys(ZONES) as DepartmentId[]).map((d) => {
        const [zx, zy] = ZONES[d];
        const [x, , z] = C(zx + 3, zy + 3);
        return (
          <mesh key={d} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0, z]}>
            <planeGeometry args={[5.8, 5.8]} />
            <meshStandardMaterial color={COLORS[d]} transparent opacity={0.14} />
          </mesh>
        );
      })}
      {level >= 5 && [0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[5 + i * 1.1, 0.9, 8.3]}>
          <boxGeometry args={[0.8, 1.8, 1.1]} />
          <meshStandardMaterial color="#1c1c2e" emissive="#22d3ee" emissiveIntensity={0.08} />
        </mesh>
      ))}
      <mesh position={[0, 0.6, 0]}>
        <boxGeometry args={[0.5, 1.2, 0.5]} />
        <meshStandardMaterial color="#8b5cf6" emissive="#8b5cf6" emissiveIntensity={0.3} />
      </mesh>
      {agents.map((a) => <Agent key={a.id} a={a} selected={selected === a.id} onSelect={onSelect} />)}
    </group>
  );
}

export default function Hq3D(props: { agents: A3[]; level: number; selected: string | null; onSelect: (id: string) => void }) {
  return (
    <div className="h-[520px] w-full">
      <Canvas camera={{ position: [14, 14, 16], fov: 40 }} dpr={[1, 1.75]}>
        <color attach="background" args={["#07070b"]} />
        <ambientLight intensity={0.6} />
        <directionalLight position={[10, 18, 8]} intensity={1.1} />
        <pointLight position={[0, 6, 0]} intensity={props.level >= 2 ? 30 : 10} color="#a78bfa" />
        <Scene {...props} />
      </Canvas>
    </div>
  );
}
