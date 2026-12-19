import json, subprocess, os, soundfile as sf, numpy as np
from kokoro_onnx import Kokoro
L = [
 "This is NetwArc, a consent-first way to meet people, remember why you met, and stay in touch. Here's every feature, in about five minutes.",
 "Signing up takes a minute. Add your name and title. Tell us what you do, and your field. Bring in your profiles, like GitHub, then pick what you're looking for. That becomes your beacon.",
 "Next, a welcome tour written for you. Because we picked tech, it speaks in a terminal, typing out each feature line by line. Pick creative, and you get handwritten sticky notes. Pick business, and you get short briefs on why each feature matters.",
 "After every update, What's new opens once. It shows what changed, what it was like before, and every earlier version.",
 "This is Pulse, your home. The number is how close you are to your network, out of a hundred. Each colour is one of your circles. Tap What's this for a quick guide.",
 "Below it are your moves: the most useful things to do today. Swipe left for later, or right to do it. Your beacon tells people nearby what you're looking for.",
 "Circle shows everyone in orbit around you. Closer means warmer. Drag to spin it. Tap someone who's fading, log a touch, and watch them move back in. Then filter by any circle.",
 "Switch to the list to see your circles. Turn on Event mode at a conference, and everyone you meet is filed there. Invite people with a QR code.",
 "Connections lists everyone, across every circle. Search by name, company or place, and filter by who's drifting.",
 "Open any profile, and the first thing you see is why you met: where, when, what you talked about, and the next step.",
 "Moments are numbered in the order you met: first, second, third. Flip to latest first, or back. Taps and venue check-ins log themselves, and you can add a coffee by hand. For Tara, it's first on campus, then H S R, then Pune.",
 "To send a message, pick the channel: in-app note, email, WhatsApp, SMS or LinkedIn. Choose which inbox it comes from, pick a tone, and your signature is added.",
 "Inbox is for notes, not chats. No typing dots, no read receipts. Open a note, reply when you're ready, and see everything you've sent.",
 "Every email account gets its own signature: college, office, client, startup. Choose a style and a colour. Your email asks the reader which mail app to use, and your name opens your NetwArc profile.",
 "The lime button is Connect. Pick a persona, like Event. Show a QR code, or tap your card on their phone. They get exactly those fields, and you get theirs back.",
 "Scan a shop's code, and you see who's asking, why, and how long they keep your data. Only required fields are ticked. Check in at a venue, and every tap there is tagged with the place.",
 "Radar shows people nearby who have it on. Lime dots match your beacon. Wave, and when they wave back, you're connected.",
 "The consent ledger shows who has your details, and until when. Revoke access in one tap, and see what's expired.",
 "Your identity wallet keeps every detail encrypted on your phone. Personas decide which details each person gets.",
 "Import from Behance, LinkedIn, GitHub and more, and show your best work in your portfolio.",
 "Turn connections into a pipeline, move deals forward, and sync to HubSpot, Zoho, Salesforce or Google Sheets.",
 "Productivity keeps follow-ups, notes and free time slots in one place, plus a recap for every event.",
 "The shop has NFC cards, rings, tags, phone covers and counter standees. Pick a material and a design, add your own logo and a text line, and put it in your bag.",
 "Plans start free. Pro, Creator and Business add more identities, signatures and CRM sync, billed monthly or yearly.",
 "In Settings, switch to dark mode, and try each working name across the app.",
 "You own your information. You decide when it moves. Thanks for watching."]
k = Kokoro('/home/claude/vid/tts/kokoro.onnx', '/home/claude/vid/tts/voices.bin')
os.makedirs('/home/claude/vid/aud', exist_ok=True)
dur = lambda f: float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f]))
S = json.load(open('/home/claude/vid/scenes.json'))
vfiles, afiles, chapters, t = [], [], [], 0.0
LEAD = 0.35
for i, txt in enumerate(L):
    a, sr = k.create(txt, voice='af_heart', speed=1.0, lang='en-us')
    A = len(a)/sr
    src = f'/home/claude/vid/enc/s{i:02d}.mp4'; V = dur(src)
    need = LEAD + A + 0.7
    if need > V:
        out = f'/home/claude/vid/enc/x{i:02d}.mp4'; tmp = out.replace('.mp4','.tmp.mp4')
        subprocess.run(['ffmpeg','-y','-loglevel','error','-i',src,'-vf',f'tpad=stop_mode=clone:stop_duration={need-V:.3f}','-c:v','libx264','-crf','20','-preset','veryfast','-r','30','-pix_fmt','yuv420p',tmp],check=True)
        os.rename(tmp, out); src = out; V = dur(out)
    n = int(round(V*sr)); buf = np.zeros(n, dtype=np.float32); s0 = int(LEAD*sr)
    buf[s0:s0+len(a)] = a[:max(0, n-s0)]
    wf = f'/home/claude/vid/aud/a{i:02d}.wav'; sf.write(wf, buf, sr)
    vfiles.append(src); afiles.append(wf); chapters.append([round(t), S[i][2]]); t += V
    print(i, round(A,1), round(V,1))
open('/home/claude/vid/enc/vlist.txt','w').write(''.join(f"file '{f}'\n" for f in vfiles))
open('/home/claude/vid/aud/alist.txt','w').write(''.join(f"file '{f}'\n" for f in afiles))
subprocess.run(['ffmpeg','-y','-loglevel','error','-f','concat','-safe','0','-i','/home/claude/vid/enc/vlist.txt','-c','copy','/home/claude/vid/video_only.mp4'],check=True)
subprocess.run(['ffmpeg','-y','-loglevel','error','-f','concat','-safe','0','-i','/home/claude/vid/aud/alist.txt','-c:a','pcm_s16le','/home/claude/vid/voice.wav'],check=True)
tmp='/home/claude/vid/final.tmp.mp4'
subprocess.run(['ffmpeg','-y','-loglevel','error','-i','/home/claude/vid/video_only.mp4','-i','/home/claude/vid/voice.wav','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','160k','-af','loudnorm=I=-16:TP=-1.5','-shortest','-movflags','+faststart',tmp],check=True)
os.rename(tmp,'/home/claude/vid/netwarc-feature-tour.mp4')
subprocess.run(['ffmpeg','-y','-loglevel','error','-i','/home/claude/vid/netwarc-feature-tour.mp4','-vf','scale=1280:720:flags=lanczos','-c:v','libx264','-crf','27','-preset','veryfast','-c:a','aac','-b:a','96k','-movflags','+faststart','/home/claude/vid/tour.mp4'],check=True)
json.dump(chapters, open('/home/claude/vid/chapters.json','w'))
print('total', round(t))
