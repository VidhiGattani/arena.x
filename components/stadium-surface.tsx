"use client";
import { useMemo, useEffect } from "react";
import { BackSide, CanvasTexture, SRGBColorSpace } from "three";

// A deterministic turf texture keeps the mowing pattern in ground coordinates.
export function Turf({ radius }: { radius: number }) {
  const texture = useMemo(() => {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 512;
    const ctx = tile.getContext("2d")!;
    const pixels = ctx.createImageData(512, 512);
    let seed = 73;
    for (let y = 0; y < 512; y++)
      for (let x = 0; x < 512; x++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const grain = (seed / 4294967296) * 13,
          stripe = (Math.floor(x / 34) % 2) * 9 + (Math.floor(y / 34) % 2) * 4;
        const i = (y * 512 + x) * 4;
        pixels.data.set(
          [67 + stripe + grain, 113 + stripe + grain, 53 + stripe + grain, 255],
          i,
        );
      }
    ctx.putImageData(pixels, 0, 0);
    const map = new CanvasTexture(tile);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[radius, 128]} />
      <meshStandardMaterial map={texture} roughness={1} />
    </mesh>
  );
}
export function Sky() {
  return (
    <mesh>
      <sphereGeometry args={[1100, 48, 24]} />
      <shaderMaterial
        side={BackSide}
        depthWrite={false}
        vertexShader={`varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`}
        fragmentShader={`varying vec3 dir;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise2(vec2 p){vec2 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);}
 void main(){vec3 d=normalize(dir);float h=max(d.y,0.);vec3 sky=mix(vec3(.78,.86,.88),vec3(.19,.48,.76),sqrt(h));
 vec2 uv=d.xz/max(.12,h)*1.9;float cloud=noise2(uv)*.55+noise2(uv*2.)*.3+noise2(uv*5.)*.15;
 sky=mix(sky,vec3(.97,.96,.91),smoothstep(.51,.75,cloud)*smoothstep(.015,.16,h)*.83);gl_FragColor=vec4(sky,1.);}`}
      />
    </mesh>
  );
}

export function Pitch() {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 512;
    const ctx = canvas.getContext("2d")!;
    const pixels = ctx.createImageData(128, 512);
    let seed = 79;
    for (let y = 0; y < 512; y++)
      for (let x = 0; x < 128; x++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const worn = Math.max(0, 1 - Math.abs(x - 64) / 53) * 8;
        const grain = (seed / 4294967296) * 19;
        const i = (y * 128 + x) * 4;
        pixels.data[i] = 163 + grain + worn;
        pixels.data[i + 1] = 132 + grain + worn;
        pixels.data[i + 2] = 90 + grain + worn;
        pixels.data[i + 3] = 255;
      }
    ctx.putImageData(pixels, 0, 0);
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh
      receiveShadow
      position={[0, 0.025, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
    >
      <planeGeometry args={[3.05, 20.12]} />
      <meshStandardMaterial map={texture} roughness={1} />
    </mesh>
  );
}
