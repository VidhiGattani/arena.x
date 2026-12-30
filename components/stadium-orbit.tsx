"use client";

import { useLayoutEffect } from "react";
import { useThree } from "@react-three/fiber";
import { DoubleSide, PerspectiveCamera } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { StadiumExplorer } from "./stadium-seats";

export function StadiumOrbit({
  explorer,
  hovered,
  onHover,
}: {
  explorer: StadiumExplorer;
  hovered: number | null;
  onHover: (id: number | null) => void;
}) {
  const { camera, gl, invalidate, size } = useThree();

  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    camera.fov = 50;
    camera.updateProjectionMatrix();
    const distance =
      130 /
      Math.sin(
        Math.atan(
          Math.tan((Math.PI * 25) / 180) *
            Math.min(1, size.width / size.height),
        ),
      );
    camera.position.set(0.5, 0.85, 0.65).normalize().multiplyScalar(distance);
    const controls = new OrbitControls(camera, gl.domElement);
    controls.target.set(0, 4, 0);
    controls.enablePan = false;
    controls.minDistance = 78;
    controls.maxDistance = Math.max(distance * 1.3, 360);
    controls.minPolarAngle = 0.09;
    controls.maxPolarAngle = Math.PI * 0.475;
    const redraw = () => invalidate();
    controls.addEventListener("change", redraw);
    controls.update();
    invalidate();
    gl.domElement.setAttribute(
      "aria-label",
      "Stadium overview. Drag to rotate, scroll or pinch to zoom. Choose a stand on the stadium or in the stand menu.",
    );
    return () => {
      controls.removeEventListener("change", redraw);
      controls.dispose();
    };
  }, [camera, gl, invalidate, size.width, size.height]);
  return (
    <>
      {explorer.stands.map((s, i) => (
        <mesh
          key={s.id}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 21.9, 0]}
          onPointerMove={(e) => {
            e.stopPropagation();
            onHover(e.buttons ? null : s.id);
          }}
          onPointerOut={() => onHover(null)}
          onClick={(e) => {
            e.stopPropagation();
            if (e.delta <= 4) explorer.chooseStand(s.id);
          }}
        >
          <ringGeometry
            args={[
              67,
              108,
              48,
              1,
              Math.PI / 2 - ((i + 1) * Math.PI) / 2,
              Math.PI / 2,
            ]}
          />
          <meshBasicMaterial
            transparent
            opacity={hovered === s.id ? 0.43 : 0.12}
            color={hovered === s.id ? "#e7ff80" : "#87a88f"}
            side={DoubleSide}
            depthWrite={false}
          />
        </mesh>
      ))}
    </>
  );
}
