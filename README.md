# 2D Bouncing Balls Physics Simulation

A high-performance 2D physics simulation of bouncing balls trapped inside a moving box, written in Python using `pygame` and `pymunk`. 

## Prerequisites

Make sure you have Python installed on your system. You will need to install the required dependencies before running the simulation. 

Open your terminal or command prompt and run:
```bash
pip install pygame pymunk numpy scipy
```

*(Note: `numpy` and `scipy` are only strictly required if you intend to use the optional video recording feature).*

## How to Run

To run the simulation normally and watch the physics in real-time, simply execute the script:
```bash
python ball_simulation.py
```

### Simulation Mechanics
- The simulation starts with a single ball dropping from the top.
- Every time a ball escapes through the gap in the floor, it automatically splits into **two** new balls that spawn at the top.
- The gap constantly moves back and forth along the floor.
- The physics engine ensures perfect elasticity, meaning the balls will bounce forever without losing momentum!
- Simply close the window at any time to exit the simulation.

## Video Recording (Optional)

If you'd like to render the simulation into a high-quality video with perfectly synchronized audio, you can run the script with the `--record` flag:

```bash
python ball_simulation.py --record
```

**Important Notes for Recording:** 
- This feature requires `ffmpeg` to be installed on your system. 
- When running in record mode, the real-time visual frame limiter is disabled. The script will crunch the physics math and encode the raw frames as fast as your CPU allows (meaning you won't have to wait for the simulation to happen in real-time).
- The script will automatically stop, process the audio track, and save a final file named `simulation_800_balls.mp4` in the same folder once the simulation reaches exactly 800 balls.
