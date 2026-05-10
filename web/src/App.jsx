import React, { useEffect, useRef, useState } from 'react';
import Matter from 'matter-js';
import './App.css';

const WIDTH = 720;
const HEIGHT = 1280;
const RADIUS = 14;
const BOX_W = 640;
const BOX_H = 540;
const GAP_WIDTH = 124;
const GAP_SPEED = 130;

const BOX_LEFT = (WIDTH - BOX_W) / 2;
const BOX_RIGHT = BOX_LEFT + BOX_W;
const BOX_TOP = (HEIGHT - BOX_H) / 2;
const BOX_BOTTOM = BOX_TOP + BOX_H;

const PALETTE = [
  'rgb(255, 68, 68)',
  'rgb(68, 255, 68)',
  'rgb(68, 68, 255)',
  'rgb(255, 215, 0)',
  'rgb(255, 68, 255)',
  'rgb(255, 140, 0)',
  'rgb(0, 255, 255)',
  'rgb(255, 105, 180)',
];

function App() {
  const sceneRef = useRef(null);
  const engineRef = useRef(null);
  const renderRef = useRef(null);
  const runnerRef = useRef(null);
  const [ballCount, setBallCount] = useState(1);

  useEffect(() => {
    // Initialization
    const engine = Matter.Engine.create({ gravity: { x: 0, y: 1 } });
    engineRef.current = engine;

    const render = Matter.Render.create({
      element: sceneRef.current,
      engine: engine,
      options: {
        width: WIDTH,
        height: HEIGHT,
        wireframes: false,
        background: '#000000',
        pixelRatio: window.devicePixelRatio,
      }
    });
    renderRef.current = render;

    const wallOptions = { isStatic: true, friction: 0, restitution: 1.0, render: { fillStyle: '#ffffff' } };
    const wallThickness = 6; // Double the thickness for better collision catching
    
    // Top, Left, Right walls of the box
    const topWall = Matter.Bodies.rectangle(WIDTH / 2, BOX_TOP, BOX_W, wallThickness, wallOptions);
    const leftWall = Matter.Bodies.rectangle(BOX_LEFT, BOX_TOP + BOX_H / 2, wallThickness, BOX_H, wallOptions);
    const rightWall = Matter.Bodies.rectangle(BOX_RIGHT, BOX_TOP + BOX_H / 2, wallThickness, BOX_H, wallOptions);
    
    // Floor of the box (split into two pieces for the gap)
    // The gap body moves, so it needs to be kinematic
    const leftFloor = Matter.Bodies.rectangle(BOX_LEFT - BOX_W + GAP_WIDTH / 2, BOX_BOTTOM, BOX_W * 2, wallThickness, { isStatic: true, friction: 0, restitution: 1.0, render: { fillStyle: '#ffffff' } });
    const rightFloor = Matter.Bodies.rectangle(BOX_RIGHT + BOX_W - GAP_WIDTH / 2, BOX_BOTTOM, BOX_W * 2, wallThickness, { isStatic: true, friction: 0, restitution: 1.0, render: { fillStyle: '#ffffff' } });

    Matter.World.add(engine.world, [topWall, leftWall, rightWall, leftFloor, rightFloor]);

    // Initial ball
    spawnBall(engine.world);

    Matter.Render.run(render);
    
    // Custom runner
    const runner = Matter.Runner.create();
    runnerRef.current = runner;
    Matter.Runner.run(runner, engine);

    let gapCenter = WIDTH / 2;
    let gapDirection = 1;
    let lastTime = performance.now();

    const updateEvents = () => {
      const time = performance.now();
      const dt = (time - lastTime) / 1000;
      lastTime = time;

      // Update gap position
      const minCenter = BOX_LEFT + GAP_WIDTH / 2;
      const maxCenter = BOX_RIGHT - GAP_WIDTH / 2;
      
      // Limit dt to avoid massive jumps
      const safeDt = Math.min(dt, 0.1);
      
      gapCenter += gapDirection * GAP_SPEED * safeDt;

      if (gapCenter <= minCenter) {
        gapCenter = minCenter;
        gapDirection = 1;
      } else if (gapCenter >= maxCenter) {
        gapCenter = maxCenter;
        gapDirection = -1;
      }

      // Update floor pieces based on gapCenter
      Matter.Body.setPosition(leftFloor, {
        x: gapCenter - GAP_WIDTH / 2 - BOX_W,
        y: BOX_BOTTOM
      });
      Matter.Body.setPosition(rightFloor, {
        x: gapCenter + GAP_WIDTH / 2 + BOX_W,
        y: BOX_BOTTOM
      });

      // Check for escaped balls
      const balls = Matter.Composite.allBodies(engine.world).filter(b => b.label === 'ball');
      setBallCount(balls.length);
      
      const escaped = balls.filter(b => b.position.y - RADIUS > HEIGHT);
      
      escaped.forEach(ball => {
        Matter.World.remove(engine.world, ball);
        spawnBall(engine.world);
        spawnBall(engine.world);
      });
    };

    Matter.Events.on(engine, 'beforeUpdate', updateEvents);

    return () => {
      Matter.Render.stop(render);
      Matter.Runner.stop(runner);
      if (engineRef.current) Matter.World.clear(engineRef.current.world);
      if (engineRef.current) Matter.Engine.clear(engineRef.current);
      if (renderRef.current) {
        renderRef.current.canvas.remove();
        renderRef.current.canvas = null;
        renderRef.current.context = null;
        renderRef.current.textures = {};
      }
      Matter.Events.off(engine, 'beforeUpdate', updateEvents);
    };
  }, []);

  const spawnBall = (world) => {
    const x = BOX_LEFT + RADIUS * 2 + Math.random() * (BOX_W - RADIUS * 4);
    const y = BOX_TOP + RADIUS * 2 + Math.random() * (BOX_H - RADIUS * 6);
    
    const color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    
    const ball = Matter.Bodies.circle(x, y, RADIUS, {
      label: 'ball',
      restitution: 1.0,
      friction: 0.0,
      frictionAir: 0.001,
      render: {
        fillStyle: color,
        strokeStyle: color,
        lineWidth: 1
      }
    });

    const angle = Math.random() * Math.PI * 2;
    const speed = (180 + Math.random() * 250) * 0.02; // Scale for matter-js velocity
    Matter.Body.setVelocity(ball, {
      x: Math.cos(angle) * speed,
      y: Math.sin(angle) * speed
    });

    Matter.World.add(world, ball);
  };

  return (
    <div style={{
      width: '100vw',
      height: '100vh',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: '#111',
      overflow: 'hidden'
    }}>
      <div style={{ position: 'absolute', top: 20, zIndex: 10, textAlign: 'center', color: '#fff', fontFamily: 'sans-serif' }}>
        <h2>Balls: {ballCount}</h2>
        <div style={{ fontSize: '14px', fontWeight: 'bold' }}>
          <span>2 NEW BALLS </span>
          <span style={{ color: '#ff4444' }}>SPAWN</span>
          <span> WHEN 1 BALL ESCAPES</span>
        </div>
      </div>
      <div 
        ref={sceneRef} 
        style={{
          width: '100%',
          height: '100%',
          maxWidth: `${WIDTH}px`,
          maxHeight: `${HEIGHT}px`,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center'
        }}
      />
      <style>
        {`
          canvas {
            max-width: 100%;
            max-height: 100%;
            object-fit: contain;
          }
        `}
      </style>
    </div>
  );
}

export default App;
