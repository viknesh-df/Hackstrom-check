import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { SplitText } from "gsap/SplitText";
import { useRef } from "react";
import WaveShaderBackground from "@/components/ui/wave-shader-background";

gsap.registerPlugin(SplitText);

interface InfiniteHeroProps {
	title?: string;
	subtitle?: string;
	ctaPrimary?: { label: string; onClick: () => void };
	ctaSecondary?: { label: string; onClick: () => void };
}

export default function InfiniteHero({
	title = "INTELLIGENT GOVERNANCE. REAL-TIME CONTROL.",
	subtitle = "Gubernator empowers institutions with clarity, monitoring, and actionable oversight. Transform governance into a strategic advantage with AI-driven insights and comprehensive operational intelligence.",
	ctaPrimary,
	ctaSecondary,
}: InfiniteHeroProps) {
	const rootRef = useRef<HTMLDivElement>(null);
	const bgRef = useRef<HTMLDivElement>(null);
	const h1Ref = useRef<HTMLHeadingElement>(null);
	const pRef = useRef<HTMLParagraphElement>(null);
	const ctaRef = useRef<HTMLDivElement>(null);

	useGSAP(
		() => {
			const ctas = ctaRef.current ? Array.from(ctaRef.current.children) : [];

			const h1Split = new SplitText(h1Ref.current, { type: "lines" });
			const pSplit = new SplitText(pRef.current, { type: "lines" });

			// Remove blur animation from background - it causes visual artifacts
			gsap.set(h1Split.lines, {
				opacity: 0,
				y: 24,
				filter: "blur(8px)",
			});
			gsap.set(pSplit.lines, {
				opacity: 0,
				y: 16,
				filter: "blur(6px)",
			});
			if (ctas.length) gsap.set(ctas, { opacity: 0, y: 16 });

			const tl = gsap.timeline({ defaults: { ease: "power2.out" } });
			tl.to(
					h1Split.lines,
					{
						opacity: 1,
						y: 0,
						filter: "blur(0px)",
						duration: 0.8,
						stagger: 0.1,
					},
					0,
				)
				.to(
					pSplit.lines,
					{
						opacity: 1,
						y: 0,
						filter: "blur(0px)",
						duration: 0.6,
						stagger: 0.08,
					},
					"-=0.3",
				)
				.to(ctas, { opacity: 1, y: 0, duration: 0.6, stagger: 0.08 }, "-=0.2");

			return () => {
				h1Split.revert();
				pSplit.revert();
			};
		},
		{ scope: rootRef },
	);

	return (
		<div
			ref={rootRef}
			className="relative h-svh w-full overflow-hidden bg-black text-white"
		>
			<div className="absolute inset-0 gpu-accelerated shader-container" ref={bgRef}>
				<WaveShaderBackground className="h-full w-full" />
			</div>

			{/* Ocean blue gradient overlay */}
			<div className="pointer-events-none absolute inset-0 [background:radial-gradient(120%_80%_at_50%_50%,_transparent_40%,_rgba(11,31,58,0.8)_100%)]" />
			<div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#1E90FF]/20 via-transparent to-[#0B1F3A]/60" />

			<div className="relative z-10 flex h-svh w-full items-center justify-center px-6">
				<div className="text-center">
					<h1
						ref={h1Ref}
						className="mx-auto max-w-4xl lg:max-w-5xl text-[clamp(2.25rem,6vw,4.5rem)] font-heading font-bold leading-[0.95] tracking-tight text-white"
					>
						{title}
					</h1>
					<p
						ref={pRef}
						className="mx-auto mt-6 max-w-3xl md:text-balance text-base md:text-lg font-body font-light tracking-tight text-white/80 leading-relaxed"
					>
						{subtitle}
					</p>

					{(ctaPrimary || ctaSecondary) && (
						<div
							ref={ctaRef}
							className="mt-10 flex flex-row items-center justify-center gap-4"
						>
							{ctaPrimary && (
								<button
									type="button"
									onClick={ctaPrimary.onClick}
									className="group relative overflow-hidden border border-white/30 bg-gradient-to-r from-[#1E90FF]/30 to-[#1E90FF]/20 px-6 py-3 text-sm rounded-lg font-medium tracking-wide text-white backdrop-blur-sm transition-[border-color,background-color,box-shadow] duration-500 hover:border-[#1E90FF]/60 hover:bg-[#1E90FF]/40 hover:shadow-lg hover:shadow-[#1E90FF]/30 cursor-pointer"
								>
									{ctaPrimary.label}
								</button>
							)}

							{ctaSecondary && (
								<button
									type="button"
									onClick={ctaSecondary.onClick}
									className="group relative px-6 py-3 text-sm font-medium tracking-wide text-white/90 transition-[filter,color] duration-500 hover:drop-shadow-[0_0_6px_rgba(30,144,255,0.6)] hover:text-white cursor-pointer"
								>
									{ctaSecondary.label}
								</button>
							)}
						</div>
					)}
				</div>
			</div>
		</div>
	);
}
