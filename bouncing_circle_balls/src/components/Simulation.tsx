"use client";

import { useRef, useEffect, useCallback, useState } from "react";
import {
  createEngine,
  updateEngine,
  getPhase,
  PhysicsEngine,
} from "@/lib/physics";
import { drawFrame, clearCanvas } from "@/lib/renderer";
import {
  initAudio,
  playPing,
  playEscapeChime,
  playExplosion,
} from "@/lib/audio";

export default function Simulation() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<PhysicsEngine | null>(null);
  const animRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const [explosionTriggered, setExplosionTriggered] = useState(false);
  const [audioReady, setAudioReady] = useState(false);
  const audioReadyRef = useRef<boolean>(false);

  const getCanvasDimensions = useCallback(() => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = window.innerWidth;
    let h = window.innerHeight;
    
    // Enforce 9:16 aspect ratio
    const targetRatio = 9 / 16;
    if (w / h > targetRatio) {
      w = h * targetRatio;
    } else {
      h = w / targetRatio;
    }

    const ringRadius = Math.min(w, h) * 0.34;
    const cx = w * dpr / 2;
    const cy = h * dpr / 2;
    return { w, h, dpr, ringRadius: ringRadius * dpr, cx, cy };
  }, []);

  const setupCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const { w, h, dpr } = getCanvasDimensions();
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  }, [getCanvasDimensions]);

  const handleRestart = useCallback(() => {
    setExplosionTriggered(false);
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d", { alpha: false });
      if (ctx) clearCanvas(ctx, canvas);
    }
    
    // Create new engine
    const { cx, cy, ringRadius, dpr } = getCanvasDimensions();
    const engine = createEngine(cx, cy, ringRadius);
    engineRef.current = engine;
    
    engine.onWallBounce = () => playPing(engine.balls.length);
    engine.onEscape = () => playEscapeChime(engine.balls.length);
    engine.onBallBounce = () => {
      if (engine.balls.length < 50) playPing(engine.balls.length);
    };
  }, [getCanvasDimensions]);



  // Initialize
  useEffect(() => {
    setupCanvas();

    const handleResize = () => {
      setupCanvas();
      const { cx, cy, ringRadius, dpr } = getCanvasDimensions();
      if (engineRef.current) {
        engineRef.current.centerX = cx;
        engineRef.current.centerY = cy;
        engineRef.current.ringRadius = ringRadius;
      }
    };

    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", () => {
      setTimeout(handleResize, 100);
    });

    return () => {
      window.removeEventListener("resize", handleResize);
      cancelAnimationFrame(animRef.current);
    };
  }, [setupCanvas, getCanvasDimensions]);

  // Start simulation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const { cx, cy, ringRadius, dpr } = getCanvasDimensions();

    // Create engine
    const engine = createEngine(cx, cy, ringRadius);
    engineRef.current = engine;

    // Wire up audio callbacks
    engine.onWallBounce = () => {
      playPing(engine.balls.length);
    };

    engine.onEscape = () => {
      playEscapeChime(engine.balls.length);
    };

    engine.onBallBounce = () => {
      // Only play ball-ball collision sounds when there aren't too many
      if (engine.balls.length < 50) {
        playPing(engine.balls.length);
      }
    };

    // Clear canvas
    clearCanvas(ctx, canvas);
    lastTimeRef.current = performance.now();

    let prevExplosionState = false;

    const loop = (timestamp: number) => {
      if (!audioReadyRef.current) {
        animRef.current = requestAnimationFrame(loop);
        return;
      }

      const dt = Math.min((timestamp - lastTimeRef.current) / 1000, 0.05);
      lastTimeRef.current = timestamp;

      // Update physics
      updateEngine(engine, dt);

      // Check for explosion event
      if (engine.exploded && !prevExplosionState) {
        playExplosion();
        setExplosionTriggered(true);
        prevExplosionState = true;
      }

      // Get current phase
      const phase = getPhase(engine.balls.length, engine.exploded);

      // Re-read dimensions for responsive rendering
      const dims = getCanvasDimensions();

      // Draw
      drawFrame(
        ctx,
        canvas,
        engine.balls,
        engine.ringAngle,
        engine.ringRadius,
        engine.centerX,
        engine.centerY,
        phase,
        engine.explosionParticles,
        dims.dpr
      );

      animRef.current = requestAnimationFrame(loop);
    };

    animRef.current = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animRef.current);
    };
  }, [getCanvasDimensions]);

  return (
    <div className="fixed inset-0 bg-[#0a0a0a] flex items-center justify-center">
      <canvas
        ref={canvasRef}
        className="block shadow-2xl bg-black"
      />

      {/* Audio Play Button */}
      {!audioReady && (
        <div className="absolute inset-0 flex items-center justify-center z-10 bg-black/40">
          <button
            onClick={async () => {
              await initAudio();
              setAudioReady(true);
              audioReadyRef.current = true;
              lastTimeRef.current = performance.now();
            }}
            className="w-20 h-20 bg-white/10 backdrop-blur-md rounded-full flex items-center justify-center
                       border border-white/20 hover:bg-white/20 transition-all duration-300
                       hover:scale-105 active:scale-95 group"
            aria-label="Enable sound"
          >
            <div className="w-0 h-0 border-t-[12px] border-t-transparent border-l-[20px] border-l-white border-b-[12px] border-b-transparent ml-2 group-hover:scale-110 transition-transform duration-300"></div>
          </button>
        </div>
      )}

      {/* Restart after explosion */}
      {explosionTriggered && (
        <div className="fixed bottom-8 left-0 right-0 flex justify-center z-20 animate-fade-in">
          <button
            onClick={() => handleRestart()}
            className="px-6 py-3 bg-white/10 backdrop-blur-md text-white font-semibold rounded-full
                       border border-white/20 hover:bg-white/20 transition-all duration-300
                       hover:scale-105 active:scale-95"
          >
            ↺ Restart Simulation
          </button>
        </div>
      )}
    </div>
  );
}
