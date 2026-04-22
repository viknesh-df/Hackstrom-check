// CRITICAL: Import Three.js FIRST - this must be the very first import
import * as THREE from "three";

// Ensure Three.js is available globally BEFORE react-three/fiber is imported
if (typeof window !== "undefined") {
	(window as any).THREE = THREE;
}

// Now import react-three/fiber AFTER Three.js is loaded
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useRef, useMemo, useEffect } from "react";

interface ShaderPlaneProps {
	vertexShader: string;
	fragmentShader: string;
	uniforms: { [key: string]: { value: unknown } };
}

function ShaderPlane({
	vertexShader,
	fragmentShader,
	uniforms,
}: ShaderPlaneProps) {
	const meshRef = useRef<THREE.Mesh>(null);
	const { size } = useThree();

	useFrame((state) => {
		if (meshRef.current && meshRef.current.material) {
			const material = meshRef.current.material as THREE.ShaderMaterial;
			if (material.uniforms) {
				material.uniforms.u_time.value = state.clock.elapsedTime * 0.5;
				if (material.uniforms.u_resolution) {
					material.uniforms.u_resolution.value.set(size.width, size.height, 1.0);
				}
			}
		}
	});

	return (
		<mesh ref={meshRef} position={[0, 0, 0]}>
			<planeGeometry args={[2, 2]} />
			<shaderMaterial
				vertexShader={vertexShader}
				fragmentShader={fragmentShader}
				uniforms={uniforms}
				side={THREE.DoubleSide}
				depthTest={false}
				depthWrite={false}
			/>
		</mesh>
	);
}

interface ShaderCanvasProps {
	vertexShader: string;
	fragmentShader: string;
	uniforms: { [key: string]: { value: unknown } };
	className?: string;
}

export default function ShaderCanvas({
	vertexShader,
	fragmentShader,
	uniforms,
	className = "w-full h-full",
}: ShaderCanvasProps) {
	const shaderUniforms = useMemo(
		() => ({
			u_time: { value: 0 },
			u_resolution: { value: new THREE.Vector3(1, 1, 1) },
			...uniforms,
		}),
		[uniforms],
	);

	// Limit DPR for better performance on high-DPI displays
	const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio, 1.5) : 1;

	return (
		<Canvas 
			className={className}
			gl={{ 
				antialias: false, // Disable antialiasing for better performance
				alpha: false,
				powerPreference: "high-performance",
				stencil: false,
				depth: false,
				preserveDrawingBuffer: false, // Don't preserve buffer for better performance
			}}
			dpr={dpr}
			frameloop="always"
			performance={{ min: 0.5 }} // Reduce quality when FPS drops
		>
			<ShaderPlane
				vertexShader={vertexShader}
				fragmentShader={fragmentShader}
				uniforms={shaderUniforms}
			/>
		</Canvas>
	);
}
