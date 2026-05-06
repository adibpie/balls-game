import argparse
import math
import random
import sys
from pathlib import Path

try:
    import numpy as np
    import subprocess
    from scipy.io import wavfile
except ImportError:
    print("Missing packages. Please run: pip install numpy scipy")
    sys.exit(1)

try:
    import pygame
except ImportError as exc:
    print(f"Missing dependency: {exc.name}")
    print("Run: pip install pygame pymunk")
    sys.exit(1)

try:
    import pymunk
except ImportError as exc:
    print(f"Missing dependency: {exc.name}")
    print("Run: pip install pygame pymunk")
    sys.exit(1)


WIDTH, HEIGHT = 720, 1280
FPS = 60
INITIAL_BALLS = 1
RADIUS = 14
BOX_W, BOX_H = 640, 540
GAP_WIDTH = 124
GAP_SPEED = 130
SOUND_PATH = Path.home() / "Downloads" / "pop_7e9Is8L.mp3"
WALL_COLLISION_TYPE = 1
BALL_COLLISION_TYPE = 2

BG_COLOR = (0, 0, 0)
WHITE = (255, 255, 255)
SPAWN_RED = (255, 68, 68)
PALETTE = [
    (255, 68, 68),
    (68, 255, 68),
    (68, 68, 255),
    (255, 215, 0),
    (255, 68, 255),
    (255, 140, 0),
    (0, 255, 255),
    (255, 105, 180),
]

BOX_LEFT = (WIDTH - BOX_W) // 2
BOX_RIGHT = BOX_LEFT + BOX_W
BOX_TOP = (HEIGHT - BOX_H) // 2
BOX_BOTTOM = BOX_TOP + BOX_H


def gap_edges(gap_center):
    half_gap = GAP_WIDTH / 2
    return gap_center - half_gap, gap_center + half_gap


def add_box_walls(space, gap_center):
    static = space.static_body
    wall_thickness = 3
    
    static_walls = [
        pymunk.Segment(static, (BOX_LEFT, BOX_TOP), (BOX_RIGHT, BOX_TOP), wall_thickness),
        pymunk.Segment(static, (BOX_LEFT, BOX_TOP), (BOX_LEFT, BOX_BOTTOM), wall_thickness),
        pymunk.Segment(static, (BOX_RIGHT, BOX_TOP), (BOX_RIGHT, BOX_BOTTOM), wall_thickness),
    ]

    for wall in static_walls:
        wall.elasticity = 1.0
        wall.friction = 0.0
        wall.collision_type = WALL_COLLISION_TYPE
    space.add(*static_walls)

    gap_body = pymunk.Body(body_type=pymunk.Body.KINEMATIC)
    gap_body.position = (gap_center, BOX_BOTTOM)
    
    left_floor = pymunk.Segment(gap_body, (-BOX_W * 2, 0), (-GAP_WIDTH / 2, 0), wall_thickness)
    right_floor = pymunk.Segment(gap_body, (GAP_WIDTH / 2, 0), (BOX_W * 2, 0), wall_thickness)
    
    for wall in [left_floor, right_floor]:
        wall.elasticity = 1.0
        wall.friction = 0.0
        wall.collision_type = WALL_COLLISION_TYPE
        
    space.add(gap_body, left_floor, right_floor)
    return gap_body


def update_gap(gap_center, gap_direction, dt, gap_body, space):
    min_center = BOX_LEFT + GAP_WIDTH / 2
    max_center = BOX_RIGHT - GAP_WIDTH / 2
    gap_center += gap_direction * GAP_SPEED * dt

    if gap_center <= min_center:
        gap_center = min_center
        gap_direction = 1
    elif gap_center >= max_center:
        gap_center = max_center
        gap_direction = -1

    gap_body.position = (gap_center, BOX_BOTTOM)
    gap_body.velocity = (gap_direction * GAP_SPEED, 0)
    
    return gap_center, gap_direction


def random_spawn_position():
    return (
        random.randint(BOX_LEFT + RADIUS * 2, BOX_RIGHT - RADIUS * 2),
        random.randint(BOX_TOP + RADIUS * 2, BOX_BOTTOM - RADIUS * 6),
    )


def get_safe_spawn_position(balls):
    for _ in range(100):
        pos = random_spawn_position()
        overlap = False
        for ball in balls:
            bx, by = ball["body"].position
            dist_sq = (pos[0] - bx)**2 + (pos[1] - by)**2
            if dist_sq < (RADIUS * 2.5)**2:
                overlap = True
                break
        if not overlap:
            return pos
    return random_spawn_position()


def random_velocity():
    angle = random.uniform(0, math.tau)
    speed = random.uniform(180, 430)
    return math.cos(angle) * speed, math.sin(angle) * speed


def spawn_ball(space, balls):
    moment = pymunk.moment_for_circle(1, 0, RADIUS)
    body = pymunk.Body(1, moment)
    body.position = get_safe_spawn_position(balls)
    body.velocity = random_velocity()

    shape = pymunk.Circle(body, RADIUS)
    shape.elasticity = 1.0
    shape.friction = 0.0
    shape.collision_type = BALL_COLLISION_TYPE

    color = random.choice(PALETTE)
    space.add(body, shape)
    balls.append({"body": body, "shape": shape, "color": color})


def remove_ball(space, balls, ball):
    space.remove(ball["shape"], ball["body"])
    balls.remove(ball)


def escaped_through_gap(ball, gap_center):
    x, y = ball["body"].position
    return y - RADIUS > HEIGHT


def draw_text(screen, font):
    y = 80
    parts = [
        ("2 NEW BALLS ", WHITE),
        ("SPAWN", SPAWN_RED),
        (" WHEN 1 BALL ESCAPES", WHITE),
    ]
    rendered = [font.render(text, True, color) for text, color in parts]
    total_width = sum(surface.get_width() for surface in rendered)
    x = (WIDTH - total_width) // 2

    for surface in rendered:
        screen.blit(surface, (x, y))
        x += surface.get_width()


def draw_box(screen, gap_center):
    gap_left, gap_right = gap_edges(gap_center)
    pygame.draw.line(screen, WHITE, (BOX_LEFT, BOX_TOP), (BOX_RIGHT, BOX_TOP), 3)
    pygame.draw.line(screen, WHITE, (BOX_LEFT, BOX_TOP), (BOX_LEFT, BOX_BOTTOM), 3)
    pygame.draw.line(screen, WHITE, (BOX_RIGHT, BOX_TOP), (BOX_RIGHT, BOX_BOTTOM), 3)
    pygame.draw.line(screen, WHITE, (BOX_LEFT, BOX_BOTTOM), (gap_left, BOX_BOTTOM), 3)
    pygame.draw.line(screen, WHITE, (gap_right, BOX_BOTTOM), (BOX_RIGHT, BOX_BOTTOM), 3)


def draw_ball(screen, ball, glow_enabled):
    x, y = ball["body"].position
    pos = (int(x), int(y))
    color = ball["color"]

    if glow_enabled:
        glow_radius = int(RADIUS * 1.4)
        glow_size = glow_radius * 2 + 4
        glow = pygame.Surface((glow_size, glow_size), pygame.SRCALPHA)
        pygame.draw.circle(
            glow,
            (*color, 153),
            (glow_size // 2, glow_size // 2),
            glow_radius,
        )
        screen.blit(glow, (pos[0] - glow_size // 2, pos[1] - glow_size // 2))

    pygame.draw.circle(screen, color, pos, RADIUS)


def main():
    parser = argparse.ArgumentParser(description="Ball Simulation")
    parser.add_argument("--record", action="store_true", help="Record simulation to video")
    args = parser.parse_args()
    record_video = args.record

    pygame.init()
    wall_hit_sound = None
    try:
        pygame.mixer.init()
        wall_hit_sound = pygame.mixer.Sound(str(SOUND_PATH))
        wall_hit_sound.set_volume(0.3)
    except (FileNotFoundError, pygame.error) as exc:
        print(f"Sound disabled: {exc}")

    screen = pygame.display.set_mode((WIDTH, HEIGHT))
    clock = pygame.time.Clock()
    font = pygame.font.SysFont(None, 36, bold=True)

    video_process = None
    collision_frames = []
    frame_count = 0
    
    if record_video:
        ffmpeg_cmd = [
            'ffmpeg', '-y',
            '-f', 'rawvideo',
            '-vcodec', 'rawvideo',
            '-s', f'{WIDTH}x{HEIGHT}',
            '-pix_fmt', 'rgb24',
            '-r', str(FPS),
            '-i', '-',
            '-c:v', 'libx264',
            '-crf', '18',
            '-preset', 'fast',
            '-pix_fmt', 'yuv420p',
            'temp_video.mp4'
        ]
        video_process = subprocess.Popen(ffmpeg_cmd, stdin=subprocess.PIPE)
        print("Recording started in High Quality mode. Running as fast as possible until 800 balls...")

    collision_frames = []
    frame_count = 0

    space = pymunk.Space()
    space.gravity = (0, 900)
    gap_center = WIDTH / 2
    gap_direction = 1
    gap_body = add_box_walls(space, gap_center)

    def play_wall_hit(arbiter, space, data):
        if record_video:
            collision_frames.append(frame_count)
        if wall_hit_sound is not None and not record_video:
            wall_hit_sound.play()
        return True

    if hasattr(space, "add_collision_handler"):
        handler = space.add_collision_handler(BALL_COLLISION_TYPE, WALL_COLLISION_TYPE)
        handler.begin = play_wall_hit
    else:
        space.on_collision(
            BALL_COLLISION_TYPE,
            WALL_COLLISION_TYPE,
            begin=play_wall_hit,
        )

    balls = []
    for _ in range(INITIAL_BALLS):
        spawn_ball(space, balls)

    running = True
    while running:
        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                running = False

        dt = 1 / FPS
        gap_center, gap_direction = update_gap(
            gap_center,
            gap_direction,
            dt,
            gap_body,
            space,
        )

        substeps = 15
        for _ in range(substeps):
            space.step(1 / (FPS * substeps))

        escaped = [ball for ball in balls if escaped_through_gap(ball, gap_center)]
        for ball in escaped:
            if ball in balls:
                remove_ball(space, balls, ball)
                spawn_ball(space, balls)
                spawn_ball(space, balls)

        pygame.display.set_caption(f"Balls: {len(balls)}")

        screen.fill(BG_COLOR)
        draw_text(screen, font)
        draw_box(screen, gap_center)

        glow_enabled = len(balls) <= 150
        for ball in balls:
            draw_ball(screen, ball, glow_enabled)

        pygame.display.flip()
        
        if record_video:
            # Record frame
            frame = pygame.surfarray.array3d(screen)
            frame = frame.transpose([1, 0, 2])
            video_process.stdin.write(frame.tobytes())
            frame_count += 1
            
            if len(balls) >= 800:
                print("Reached 800 balls! Saving video and generating audio...")
                running = False
        else:
            clock.tick(FPS)

    if record_video and video_process:
        video_process.stdin.close()
        video_process.wait()
        
        print("Synthesizing audio track...")
        try:
            freq = pygame.mixer.get_init()[0]
            snd_array = pygame.sndarray.samples(wall_hit_sound)
            if len(snd_array.shape) == 1:
                snd_array = snd_array.reshape(-1, 1)
            channels = snd_array.shape[1]
            
            total_samples = int((frame_count / FPS) * freq) + len(snd_array)
            audio_track = np.zeros((total_samples, channels), dtype=np.float32)
            
            for f in collision_frames:
                start = int((f / FPS) * freq)
                end = start + len(snd_array)
                audio_track[start:end] += snd_array
                
            max_val = np.max(np.abs(audio_track))
            if max_val > 0:
                scale = min(1.0, 32767.0 / max_val)
                audio_track = audio_track * scale
                
            audio_track = audio_track.astype(np.int16)
            wavfile.write('temp_audio.wav', freq, audio_track)
            
            print("Merging video and audio...")
            merge_cmd = [
                'ffmpeg', '-y',
                '-i', 'temp_video.mp4',
                '-i', 'temp_audio.wav',
                '-c:v', 'copy',
                '-c:a', 'aac',
                '-b:a', '192k',
                'simulation_800_balls.mp4'
            ]
            subprocess.run(merge_cmd, check=True)
            print("Done! Final video saved to simulation_800_balls.mp4")
        except Exception as e:
            print(f"Error making audio: {e}")

    pygame.quit()


if __name__ == "__main__":
    main()
