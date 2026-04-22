import { Suspense, lazy, useEffect, useState } from "react";

// Keep this lazy import: it prevents eagerly pulling in r3f/three for screens
// that might not render the shader background.
const ShaderCanvas = lazy(() => import("./shader-canvas"));

function Fallback({ className }: { className?: string }) {
  return (
    <div
      className={
        className ??
        "h-full w-full bg-gradient-to-b from-[#0B1F3A] via-[#0A1A2E] to-black"
      }
    />
  );
}

export interface WaveShaderBackgroundProps {
  className?: string;
  /** Extra overlay classes for the top gradient (optional). */
  overlayClassName?: string;
}

export default function WaveShaderBackground({
  className = "h-full w-full",
  overlayClassName,
}: WaveShaderBackgroundProps) {
  const [isWebGLSupported, setIsWebGLSupported] = useState(true);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    if (typeof window === "undefined") return;
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    if (!gl) setIsWebGLSupported(false);
  }, []);

  if (!isMounted || !isWebGLSupported) return <Fallback className={className} />;

  return (
    <div className={`${className} gpu-accelerated`}>
      <Suspense fallback={<Fallback className={className} />}>
        <ShaderCanvas
          className={className}
          vertexShader={`
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = vec4(position, 1.0);
            }
          `}
          fragmentShader={`
            precision highp float;

            varying vec2 vUv;
            uniform float u_time;
            uniform vec3 u_resolution;

            // Reduced steps for better performance (128 instead of 256)
            #define STEP 128
            #define EPS .002

            float smin( float a, float b, float k ) {
              float h = clamp( 0.5+0.5*(b-a)/k, 0.0, 1.0 );
              return mix( b, a, h ) - k*h*(1.0-h);
            }

            const mat2 m = mat2(.8,.6,-.6,.8);

            float noise( in vec2 x ) {
              return sin(1.5*x.x)*sin(1.5*x.y);
            }

            float fbm6( vec2 p ) {
              float f = 0.0;
              f += 0.500000*(0.5+0.5*noise( p )); p = m*p*2.02;
              f += 0.250000*(0.5+0.5*noise( p )); p = m*p*2.03;
              f += 0.125000*(0.5+0.5*noise( p )); p = m*p*2.01;
              f += 0.062500*(0.5+0.5*noise( p )); p = m*p*2.04;
              f += 0.015625*(0.5+0.5*noise( p ));
              return f/0.96875;
            }

            mat2 getRot(float a) {
              float sa = sin(a), ca = cos(a);
              return mat2(ca,-sa,sa,ca);
            }

            vec3 _position;

            float sphere(vec3 center, float radius) {
              return distance(_position,center) - radius;
            }

            float swingPlane(float height) {
              // Reduced time multiplier for smoother, less intensive animation
              vec3 pos = _position + vec3(0.,0.,u_time * 4.0);
              float def = fbm6(pos.xz * .25) * 0.5;
              float way = pow(abs(pos.x) * 34. ,2.5) *.0000125;
              def *= way;
              float ch = height + def;
              return max(pos.y - ch,0.);
            }

            float map(vec3 pos) {
              _position = pos;
              float dist = swingPlane(0.);
              float sminFactor = 5.25;
              dist = smin(dist,sphere(vec3(0.,-15.,80.),60.),sminFactor);
              return dist;
            }

            void mainImage( out vec4 fragColor, in vec2 fragCoord ) {
              vec2 uv = (fragCoord.xy-.5*u_resolution.xy)/u_resolution.y;
              vec3 rayOrigin = vec3(uv + vec2(0.,6.), -1. );
              vec3 rayDir = normalize(vec3(uv , 1.));
              rayDir.zy = getRot(.15) * rayDir.zy;
              vec3 position = rayOrigin;
              float curDist;
              int nbStep = 0;

              for(; nbStep < STEP;++nbStep) {
                vec3 noiseOffset = vec3(
                  fbm6(position.xz * 0.1) - 0.5,
                  fbm6(position.xz * 0.1 + vec2(100.0)) - 0.5,
                  fbm6(position.xz * 0.1 + vec2(200.0)) - 0.5
                ) * 0.005;
                curDist = map(position + noiseOffset);
                if(curDist < EPS) break;
                position += rayDir * curDist * .5;
              }

              float f = float(nbStep) / float(STEP);
              f *= .9;

              // Ocean-tinted monochrome (blue surf glow)
              vec3 col = mix(vec3(0.02, 0.08, 0.16), vec3(0.12, 0.55, 1.0), f);
              fragColor = vec4(col, 1.0);
            }

            void main() {
              vec4 fragColor;
              vec2 fragCoord = vUv * u_resolution.xy;
              mainImage(fragColor, fragCoord);
              gl_FragColor = fragColor;
            }
          `}
          uniforms={{}}
        />
      </Suspense>

      {/* Consistent cinematic overlays (match hero vibe) */}
      <div className="pointer-events-none absolute inset-0 [background:radial-gradient(120%_80%_at_50%_50%,_transparent_42%,_rgba(11,31,58,0.88)_100%)]" />
      <div
        className={
          overlayClassName ??
          "pointer-events-none absolute inset-0 bg-gradient-to-b from-[#1E90FF]/20 via-transparent to-[#0B1F3A]/60"
        }
      />
    </div>
  );
}

