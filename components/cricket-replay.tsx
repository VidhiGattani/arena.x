"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { Group, Mesh } from "three";

const duration = 5;

export function CricketReplay({ onFinish }: { onFinish: () => void }) {
  const bowler = useRef<Group>(null);
  const arm = useRef<Group>(null);
  const ball = useRef<Mesh>(null);
  const start = useRef<number | null>(null);
  const { invalidate } = useThree();
  useEffect(() => {
    invalidate();
  }, [invalidate]);
  useFrame(({ clock }) => {
    if (!bowler.current || !arm.current || !ball.current) return;
    start.current ??= clock.elapsedTime;
    const time = Math.min(duration, clock.elapsedTime - start.current);
    const stride = Math.min(time / 1.9, 1);
    const run = Math.sin(stride * Math.PI * 7);
    bowler.current.position.set(0, Math.abs(run) * 0.08, -17 + stride * 7.5);
    arm.current.rotation.x =
      -run * 0.45 -
      Math.sin(Math.min(1, Math.max(0, (time - 1.45) / 0.7)) * Math.PI) * 2.55;
    const delivery = Math.min(1, Math.max(0, (time - 1.9) / 1.1));
    const strike = Math.max(0, time - 3);
    ball.current.position.set(
      strike * 13,
      strike
        ? Math.max(0.05, 0.84 + strike * 8 - strike * 3.8 * strike)
        : delivery < 0.7
          ? 1.95 * (1 - delivery / 0.7) + 0.05
          : 0.05 + (delivery - 0.7) * 2.65,
      strike ? 8.8 + strike * 17 : -9.5 + delivery * 18.3,
    );
    ball.current.visible = time >= 1.9;
    if (time < duration) invalidate();
    else onFinish();
  });
  return (
    <group>
      <group ref={bowler} position={[0, 0, -17]}>
        <mesh position={[0, 1.15, 0]} castShadow>
          <capsuleGeometry args={[0.23, 0.37, 4, 10]} />
          <meshStandardMaterial color="#f3efe0" />
        </mesh>
        <mesh position={[0, 1.69, 0]} castShadow>
          <sphereGeometry args={[0.14, 12, 10]} />
          <meshStandardMaterial color="#916145" />
        </mesh>
        {[-0.13, 0.13].map((x) => (
          <mesh key={x} position={[x, 0.43, 0]} castShadow>
            <capsuleGeometry args={[0.11, 0.63, 4, 8]} />
            <meshStandardMaterial color="#e7e7db" />
          </mesh>
        ))}
        <group position={[0.26, 1.43, 0]} ref={arm}>
          <mesh position={[0, -0.25, 0]} castShadow>
            <capsuleGeometry args={[0.075, 0.38, 4, 8]} />
            <meshStandardMaterial color="#a57456" />
          </mesh>
        </group>
      </group>
      <mesh ref={ball} visible={false} castShadow>
        <sphereGeometry args={[0.11, 12, 10]} />
        <meshStandardMaterial color="#a32c20" roughness={0.4} />
      </mesh>
    </group>
  );
}
