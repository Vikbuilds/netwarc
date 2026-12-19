import json, subprocess, os
S = json.load(open('/home/claude/vid/scenes.json'))
os.makedirs('/home/claude/vid/enc', exist_ok=True)
files, chapters, t = [], [], 0.0
for i, (d, fr, title) in enumerate(S):
    lst = f'{d}/list.txt'
    with open(lst, 'w') as f:
        for k, (path, ts) in enumerate(fr):
            mn = 6.0 if i in (0, len(S)-1) else 10.0
            nxt = fr[k+1][1] if k+1 < len(fr) else max(ts + 0.25, fr[0][1] + mn)
            f.write(f"file '{path}'\nduration {max(0.034, nxt-ts):.4f}\n")
        f.write(f"file '{fr[-1][0]}'\n")
    out = f'/home/claude/vid/enc/s{i:02d}.mp4'; tmp = out.replace('.mp4', '.tmp.mp4')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst,
                    '-vf', 'fps=30,scale=1920:1080:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast',
                    '-r', '30', '-pix_fmt', 'yuv420p', tmp], check=True)
    os.rename(tmp, out); files.append(out)
    dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out]))
    chapters.append([round(t), title]); t += dur
open('/home/claude/vid/enc/list.txt', 'w').write(''.join(f"file '{f}'\n" for f in files))
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', '/home/claude/vid/enc/list.txt', '-c', 'copy', '-movflags', '+faststart', '/home/claude/vid/netwarc-feature-tour.mp4'], check=True)
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', '/home/claude/vid/netwarc-feature-tour.mp4', '-vf', 'scale=1280:720:flags=lanczos', '-c:v', 'libx264', '-crf', '27', '-preset', 'veryfast', '-movflags', '+faststart', '/home/claude/vid/tour.mp4'], check=True)
json.dump(chapters, open('/home/claude/vid/chapters.json', 'w'))
print('total', round(t), 'chapters', len(chapters))
