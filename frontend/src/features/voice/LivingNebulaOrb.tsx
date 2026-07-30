import { useEffect, useRef } from "react";
import type { VoiceState } from "@/types/railway";

interface LivingNebulaOrbProps {
  state: VoiceState;
  audioVolume?: number;
  size?: number;
  interactive?: boolean;
  onClick?: () => void;
  className?: string;
}

export default function LivingNebulaOrb({
  state,
  audioVolume = 0.3,
  size = 320,
  interactive = false,
  onClick,
  className = "",
}: LivingNebulaOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const normalizedState =
    state === "speaking" ? "thinking" : state;

  const stateRef = useRef(normalizedState);
  const volumeRef = useRef(audioVolume);

  useEffect(() => {
    stateRef.current = normalizedState;
  }, [normalizedState]);

  useEffect(() => {
    volumeRef.current = audioVolume;
  }, [audioVolume]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let animId: number;
    let time = 0;
    let smoothVol = 0.2;
    let currentSpeed = 0.015;
    let currentDeform = 8;
    let currentRadius = size * 0.28;

    const particles = Array.from({ length: reduceMotion ? 20 : 54 }, (_, i) => ({
      angle: (i / (reduceMotion ? 20 : 54)) * Math.PI * 2,
      distRatio: 0.75 + Math.random() * 0.7,
      size: 1.2 + Math.random() * 2.2,
      speed: 0.004 + Math.random() * 0.012,
      type: Math.random() > 0.8 ? "gold" : Math.random() > 0.38 ? "cyan" : "blue",
      pulsePhase: Math.random() * Math.PI * 2,
    }));

    const waveRings = [0, 0.33, 0.66];

    const render = () => {
      const currentState = stateRef.current;
      const targetVol = volumeRef.current;

      smoothVol += (targetVol - smoothVol) * 0.08;

      let targetSpeed: number;
      let targetRadius: number;
      let targetDeform: number;
      let targetGravity = 0;
      let orbitTrackSpeed = 0;
      let corePulsateFreq: number;

      if (currentState === "idle") {
        targetSpeed = 0.012;
        targetRadius = size * 0.26 + Math.sin(time * 1.2) * 4;
        targetDeform = 7;
        corePulsateFreq = 1.5;
      } else if (currentState === "listening") {
        targetSpeed = 0.014;
        targetRadius = size * 0.27 + smoothVol * 12;
        targetDeform = 8 + smoothVol * 6;
        targetGravity = 0.1;
        corePulsateFreq = 1.6;
      } else {
        targetSpeed = 0.016;
        targetRadius = size * 0.27 + Math.sin(time * 1.2) * 4;
        targetDeform = 8;
        orbitTrackSpeed = 0.6;
        corePulsateFreq = 1.8;
      }

      currentSpeed += (targetSpeed - currentSpeed) * 0.05;
      currentRadius += (targetRadius - currentRadius) * 0.06;
      currentDeform += (targetDeform - currentDeform) * 0.06;

      time += reduceMotion ? currentSpeed * 0.3 : currentSpeed;

      const width = canvas.width;
      const height = canvas.height;
      const cx = width / 2;
      const cy = height / 2;

      ctx.clearRect(0, 0, width, height);

      const baseRadius = currentRadius;
      const deformAmp = currentDeform;
      const corePulsate = Math.sin(time * corePulsateFreq) * 0.18 + 0.88;

      const auraMult = currentState === "listening" ? 2.3 : currentState === "thinking" ? 2.2 : 2.1;
      const auraRadius = baseRadius * auraMult;
      const auraGrad = ctx.createRadialGradient(cx, cy, baseRadius * 0.2, cx, cy, auraRadius);

      if (currentState === "idle") {
        auraGrad.addColorStop(0, "rgba(0, 102, 255, 0.45)");
        auraGrad.addColorStop(0.4, "rgba(0, 240, 255, 0.18)");
        auraGrad.addColorStop(0.7, "rgba(15, 23, 42, 0.12)");
        auraGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      } else if (currentState === "listening") {
        auraGrad.addColorStop(0, "rgba(0, 240, 255, 0.6)");
        auraGrad.addColorStop(0.45, "rgba(0, 102, 255, 0.35)");
        auraGrad.addColorStop(0.8, "rgba(30, 27, 75, 0.2)");
        auraGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      } else {
        auraGrad.addColorStop(0, "rgba(0, 240, 255, 0.7)");
        auraGrad.addColorStop(0.35, "rgba(253, 224, 71, 0.35)");
        auraGrad.addColorStop(0.75, "rgba(0, 102, 255, 0.3)");
        auraGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      }

      ctx.save();
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, auraRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (currentState === "listening") {
        ctx.save();
        const waveSpeed = 0.003;
        for (let i = 0; i < waveRings.length; i++) {
          waveRings[i] += waveSpeed;
          if (waveRings[i] > 1) waveRings[i] = 0;
          const r = baseRadius * 1.05 + waveRings[i] * baseRadius * 0.8;
          const alpha = (1 - waveRings[i]) * 0.25;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(0, 240, 255, ${alpha})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.restore();
      }

      if (currentState === "thinking") {
        ctx.save();
        ctx.translate(cx, cy);
        const orbits = [
          { rx: baseRadius * 1.5, ry: baseRadius * 0.58, rot: time * 0.6, color: "rgba(0, 240, 255, 0.65)" },
          { rx: baseRadius * 1.35, ry: baseRadius * 0.72, rot: -time * 0.5 + 0.8, color: "rgba(253, 224, 71, 0.6)" },
          { rx: baseRadius * 1.6, ry: baseRadius * 0.42, rot: time * 0.7 - 0.5, color: "rgba(0, 102, 255, 0.65)" },
        ];
        orbits.forEach((orb) => {
          ctx.save();
          ctx.rotate(orb.rot);
          ctx.beginPath();
          ctx.ellipse(0, 0, orb.rx, orb.ry, 0, 0, Math.PI * 2);
          ctx.strokeStyle = orb.color;
          ctx.lineWidth = 1.3;
          ctx.setLineDash([6, 6]);
          ctx.stroke();
          const sparkAngle = time * 1.0;
          const sx = Math.cos(sparkAngle) * orb.rx;
          const sy = Math.sin(sparkAngle) * orb.ry;
          ctx.beginPath();
          ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = orb.color.includes("253") ? "#fde047" : "#00f0ff";
          ctx.shadowBlur = 10;
          ctx.shadowColor = ctx.fillStyle;
          ctx.fill();
          ctx.restore();
        });
        ctx.restore();
      }

      ctx.save();
      ctx.translate(cx, cy);
      const numPoints = 20;
      const angleStep = (Math.PI * 2) / numPoints;
      const layers = [
        { rot: time * 0.8, scale: 1.0, color1: "#0066ff", color2: "#00f0ff", alpha: 0.78 },
        { rot: -time * 1.1, scale: 0.85, color1: "#00f0ff", color2: "#fde047", alpha: 0.52 },
        { rot: time * 1.4, scale: 0.68, color1: "#38bdf8", color2: "#0066ff", alpha: 0.65 },
      ];
      layers.forEach((layer) => {
        ctx.save();
        ctx.rotate(layer.rot);
        ctx.beginPath();
        for (let i = 0; i <= numPoints; i++) {
          const angle = i * angleStep;
          const wave1 = Math.sin(angle * 3 + time * 3.0) * deformAmp;
          const wave2 = Math.cos(angle * 2 - time * 2.2) * (deformAmp * 0.65);
          const r = baseRadius * layer.scale + wave1 + wave2;
          const px = Math.cos(angle) * r;
          const py = Math.sin(angle) * r;
          if (i === 0) {
            ctx.moveTo(px, py);
          } else {
            const prevAngle = (i - 1) * angleStep;
            const midAngle = (prevAngle + angle) / 2;
            const midR =
              baseRadius * layer.scale +
              Math.sin(midAngle * 3 + time * 3.0) * deformAmp +
              Math.cos(midAngle * 2 - time * 2.2) * (deformAmp * 0.65);
            const cxPt = Math.cos(midAngle) * (midR + 6);
            const cyPt = Math.sin(midAngle) * (midR + 6);
            ctx.quadraticCurveTo(cxPt, cyPt, px, py);
          }
        }
        ctx.closePath();
        const grad = ctx.createLinearGradient(-baseRadius, -baseRadius, baseRadius, baseRadius);
        grad.addColorStop(0, layer.color1);
        grad.addColorStop(0.65, layer.color2);
        grad.addColorStop(1, "#0f172a");
        ctx.fillStyle = grad;
        ctx.globalAlpha = layer.alpha;
        ctx.shadowBlur = currentState === "thinking" ? 22 : 16;
        ctx.shadowColor = "#00f0ff";
        ctx.fill();
        ctx.restore();
      });
      ctx.restore();

      ctx.save();
      ctx.translate(cx, cy);
      const coreRadius = baseRadius * 0.38 * corePulsate;
      const coreGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, coreRadius * 1.5);
      coreGrad.addColorStop(0, "rgba(255, 255, 255, 0.98)");
      coreGrad.addColorStop(0.3, "rgba(224, 242, 254, 0.92)");
      coreGrad.addColorStop(0.65, "rgba(0, 240, 255, 0.65)");
      coreGrad.addColorStop(1, "rgba(0, 102, 255, 0)");
      ctx.beginPath();
      ctx.arc(0, 0, coreRadius * 1.5, 0, Math.PI * 2);
      ctx.fillStyle = coreGrad;
      ctx.shadowBlur = 24 * corePulsate;
      ctx.shadowColor = "#ffffff";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-baseRadius * 0.2, -baseRadius * 0.25, baseRadius * 0.45, Math.PI * 1.1, Math.PI * 1.6);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
      ctx.lineWidth = 2.8;
      ctx.lineCap = "round";
      ctx.shadowBlur = 8;
      ctx.shadowColor = "#ffffff";
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(cx, cy);
      particles.forEach((p) => {
        p.angle += p.speed * (orbitTrackSpeed > 0 ? orbitTrackSpeed : 1);
        if (targetGravity !== 0) {
          p.distRatio += targetGravity * 0.003;
          if (p.distRatio < 0.45) p.distRatio = 1.25;
          if (p.distRatio > 1.45) p.distRatio = 0.55;
        }
        const currentDist = baseRadius * p.distRatio + Math.sin(time * 2 + p.pulsePhase) * 5;
        const px = Math.cos(p.angle) * currentDist;
        const py = Math.sin(p.angle) * currentDist;
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        if (p.type === "gold") {
          ctx.fillStyle = "#fde047";
          ctx.shadowBlur = 8;
          ctx.shadowColor = "#fde047";
        } else if (p.type === "cyan") {
          ctx.fillStyle = "#00f0ff";
          ctx.shadowBlur = 6;
          ctx.shadowColor = "#00f0ff";
        } else {
          ctx.fillStyle = "#38bdf8";
          ctx.shadowBlur = 5;
          ctx.shadowColor = "#0066ff";
        }
        ctx.fill();
      });
      ctx.restore();

      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, [size]);

  return (
    <div
      onClick={onClick}
      className={`relative inline-flex items-center justify-center select-none ${
        interactive ? "cursor-pointer hover:scale-105 active:scale-95 transition-transform" : ""
      } ${className}`}
      style={{ width: size, height: size }}
    >
      <canvas ref={canvasRef} width={size} height={size} className="block h-full w-full" />
    </div>
  );
}
