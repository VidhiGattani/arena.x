"use client";

import { useLayoutEffect, useRef } from "react";
import { Color, InstancedMesh, Object3D } from "three";

export function StadiumFacade() {
  const panels = useRef<InstancedMesh>(null);
  const glass = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!panels.current || !glass.current) return;
    const transform = new Object3D();
    const color = new Color();
    for (let i = 0; i < 96; i++) {
      const a = (Math.PI * 2 * i) / 96;
      transform.rotation.y = a;
      transform.position.set(106 * Math.sin(a), 5.8, 106 * Math.cos(a));
      transform.updateMatrix();
      panels.current.setMatrixAt(i, transform.matrix);
      panels.current.setColorAt(
        i,
        color.set(i % 8 < 2 ? "#5e7778" : "#bdc3b9"),
      );
      transform.position.multiplyScalar(1.006);
      transform.position.y = 9.4;
      transform.updateMatrix();
      glass.current.setMatrixAt(i, transform.matrix);
    }
    panels.current.instanceMatrix.needsUpdate = true;
    glass.current.instanceMatrix.needsUpdate = true;
    if (panels.current.instanceColor)
      panels.current.instanceColor.needsUpdate = true;
  }, []);
  return (
    <>
      <instancedMesh
        ref={panels}
        args={[undefined, undefined, 96]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[6.85, 12, 1.05]} />
        <meshStandardMaterial roughness={0.86} />
      </instancedMesh>
      <instancedMesh ref={glass} args={[undefined, undefined, 96]}>
        <boxGeometry args={[5.35, 2.3, 0.46]} />
        <meshStandardMaterial
          color="#213b44"
          roughness={0.28}
          metalness={0.38}
        />
      </instancedMesh>
      {Array.from({ length: 8 }, (_, i) => (
        <group key={i} rotation={[0, (i * Math.PI) / 4, 0]}>
          <mesh position={[0, -0.19, 132]} receiveShadow>
            <boxGeometry args={[8, 0.03, 25]} />
            <meshStandardMaterial color="#b5b1a5" />
          </mesh>
          {[-1, 1].map((side) => (
            <group key={side} position={[side * 7, 0, 128]}>
              <mesh position={[0, 1.3, 0]}>
                <cylinderGeometry args={[0.18, 0.28, 2.6, 8]} />
                <meshStandardMaterial color="#746855" />
              </mesh>
              <mesh position={[0, 4, 0]} castShadow>
                <icosahedronGeometry args={[2.8, 2]} />
                <meshStandardMaterial
                  color={side < 0 ? "#49674e" : "#567352"}
                />
              </mesh>
            </group>
          ))}
        </group>
      ))}
      {[10.6, 12.6].map((y) => (
        <mesh
          key={y}
          position={[0, y, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        >
          <ringGeometry args={[103.5, 107.5, 128]} />
          <meshStandardMaterial color="#d6d1c1" roughness={0.84} />
        </mesh>
      ))}
    </>
  );
}

export function BoundaryBoards() {
  return (
    <>
      {Array.from({ length: 32 }, (_, i) => (
        <group key={i} rotation={[0, (i * Math.PI) / 16, 0]}>
          <mesh position={[0, 0.28, 66.25]} receiveShadow>
            <boxGeometry args={[12, 0.56, 0.28]} />
            <meshStandardMaterial
              color={i % 2 ? "#284e51" : "#203938"}
              roughness={0.58}
            />
          </mesh>
          <mesh position={[0, 0.48, 66.06]}>
            <boxGeometry args={[11.65, 0.035, 0.02]} />
            <meshBasicMaterial color="#b6d9bc" />
          </mesh>
        </group>
      ))}
    </>
  );
}
