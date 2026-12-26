"use client";
import { Canvas, useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";

function Titan({ still }: { still: boolean }) {
  const body = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (still || !body.current) return;
    const time = clock.elapsedTime;
    body.current.position.y = 0.09 * Math.sin(time * 2.5);
    body.current.rotation.y = 0.22 * Math.sin(time * 1.65);
    body.current.rotation.z = 0.04 * Math.cos(time * 2);
  });
  return (
    <group ref={body}>
      <mesh scale={[1, 0.93, 0.84]}>
        <dodecahedronGeometry args={[1, 1]} />
        <meshStandardMaterial flatShading color="#7840d6" />
      </mesh>
      <mesh position={[0, -0.04, 0.49]} scale={[0.85, 0.62, 0.46]}>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial flatShading color="#211441" />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh
            position={[side * 0.72, 0.8, 0]}
            rotation={[0, 0, -side * 0.48]}
          >
            <coneGeometry args={[0.255, 0.92, 5]} />
            <meshStandardMaterial color="#ffae44" flatShading />
          </mesh>
          <mesh
            position={[side * 0.39, 0.045, 0.924]}
            rotation={[0, 0, side * 0.39]}
            scale={[0.28, 0.106, 0.08]}
          >
            <sphereGeometry />
            <meshBasicMaterial color="#ffdb5b" />
          </mesh>
          <mesh
            position={[side * 0.39, 0.045, 0.993]}
            scale={[0.036, 0.084, 0.016]}
          >
            <sphereGeometry />
            <meshBasicMaterial color="#38184c" />
          </mesh>
          <mesh
            position={[side * 0.24, -0.27, 0.917]}
            rotation={[0, 0, Math.PI]}
          >
            <coneGeometry args={[0.082, 0.19, 5]} />
            <meshStandardMaterial color="white" />
          </mesh>
          <mesh
            position={[side * 1.22, -0.35, 0.18]}
            rotation={[0.4, side * 0.25, side * 0.5]}
          >
            <dodecahedronGeometry args={[0.36]} />
            <meshStandardMaterial flatShading color="#9549ef" />
          </mesh>
          <mesh
            position={[side * 1.22, -0.37, 0.56]}
            scale={[0.12, 0.19, 0.08]}
          >
            <octahedronGeometry />
            <meshStandardMaterial color="#8cfeff" emissive="#128aad" />
          </mesh>
          <mesh
            position={[side * 0.73, 0.42, 0.63]}
            rotation={[0, 0, -side * 0.75]}
            scale={[0.15, 0.41, 0.13]}
          >
            <octahedronGeometry />
            <meshStandardMaterial color="#e49aff" />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.63, 0.72]} scale={[0.23, 0.35, 0.19]}>
        <octahedronGeometry />
        <meshStandardMaterial color="#81ffff" emissive="#1997c5" />
      </mesh>
    </group>
  );
}
export default function CrystalBoss({ still }: { still: boolean }) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      frameloop={still ? "demand" : "always"}
      camera={{ position: [0, 0.12, 5], fov: 36 }}
    >
      <ambientLight intensity={1.3} />
      <directionalLight position={[4, 5, 3]} intensity={3} />
      <directionalLight position={[-4, 2, -2]} color="#51ddff" intensity={5} />
      <Titan still={still} />
    </Canvas>
  );
}
