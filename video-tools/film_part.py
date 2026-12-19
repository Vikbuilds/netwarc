import os, time, json, shutil, subprocess, sys
from playwright.sync_api import sync_playwright

A = '/home/claude/vid/assets/node_modules/'
FONTS = {
 'geist-400': A+'geist/dist/fonts/geist-sans/Geist-Regular.woff2',
 'geist-500': A+'geist/dist/fonts/geist-sans/Geist-Medium.woff2',
 'geist-600': A+'geist/dist/fonts/geist-sans/Geist-SemiBold.woff2',
 'geist-700': A+'geist/dist/fonts/geist-sans/Geist-Bold.woff2',
 'jbm-400': A+'@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2',
 'jbm-600': A+'@fontsource/jetbrains-mono/files/jetbrains-mono-latin-600-normal.woff2',
 'cav-600': A+'@fontsource/caveat/files/caveat-latin-600-normal.woff2',
 'cav-700': A+'@fontsource/caveat/files/caveat-latin-700-normal.woff2'}
CSS = ''.join(f"@font-face{{font-family:'{fam}';font-weight:{k.split('-')[1]};font-display:block;src:url(https://fonts.gstatic.com/local/{k}.woff2) format('woff2')}}"
              for k, fam in [(k, {'geist':'Geist','jbm':'JetBrains Mono','cav':'Caveat'}[k.split('-')[0]]) for k in FONTS])

OUT = '/home/claude/vid/frames_part'
shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT)
SCENES = []   # (dir, [(path, t)])
cur = None

FILM_CSS = """
body.film #dev{gap:80px}
body.film #side{display:block!important;width:540px}
#cap .cn{font-size:16px;color:var(--mu);font-weight:500;display:flex;align-items:center;gap:10px}
#cap .cn b{background:var(--acc);color:var(--ona);border-radius:99px;padding:3px 11px;font-weight:600;box-shadow:0 0 0 1.5px var(--ink)}
#cap h1{font-size:54px;line-height:1.02;letter-spacing:-.04em;font-weight:700;margin:18px 0 16px}
#cap p{font-size:21px;line-height:1.45;color:var(--ink);opacity:.82;margin:0 0 14px}
#cap ul{margin:6px 0 0;padding:0;list-style:none}
#cap li{font-size:18.5px;line-height:1.4;padding:9px 0 9px 30px;position:relative;border-top:1px solid var(--ln)}
#cap li::before{content:'';position:absolute;left:4px;top:17px;width:10px;height:10px;border-radius:3px;background:var(--acc);box-shadow:0 0 0 1.5px var(--ink)}
#cap .pb{height:5px;border-radius:9px;background:var(--s3);margin-top:28px;overflow:hidden}#cap .pb i{display:block;height:100%;background:var(--ink);border-radius:9px}
#finger{position:fixed;left:-100px;top:-100px;width:44px;height:44px;border-radius:50%;background:rgba(17,18,20,.16);border:2.5px solid rgba(17,18,20,.6);pointer-events:none;z-index:99999;transform:translate(-50%,-50%);transition:left .32s cubic-bezier(.2,.8,.2,1),top .32s cubic-bezier(.2,.8,.2,1),transform .12s,background .12s,opacity .25s;opacity:0}
#finger.on{opacity:1}#finger.dn{transform:translate(-50%,-50%) scale(.72);background:rgba(212,255,58,.75)}
"""
TOTAL = 26

def main():
    global cur
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width':1280,'height':720}, device_scale_factor=1.5)
        def route(r):
            u = r.request.url
            if 'fonts.googleapis.com' in u: return r.fulfill(status=200, content_type='text/css', body=CSS)
            if 'fonts.gstatic.com/local/' in u:
                k = u.split('/local/')[1].replace('.woff2','')
                return r.fulfill(status=200, content_type='font/woff2', body=open(FONTS[k],'rb').read(), headers={'access-control-allow-origin':'*'})
            if 'qrcode-generator' in u: return r.fulfill(status=200, content_type='text/javascript', body=open(A+'qrcode-generator/dist/qrcode.js').read())
            if 'jsqr' in u: return r.fulfill(status=200, content_type='text/javascript', body=open(A+'jsqr/dist/jsQR.js').read())
            return r.abort()
        ctx.route('http*://**', route)
        pg = ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('file:///home/claude/app/index.html'); pg.wait_for_timeout(1500)
        pg.evaluate("""css=>{const s=document.createElement('style');s.textContent=css;document.head.appendChild(s);document.body.classList.add('film');
          document.querySelector('#side').innerHTML='<div id=sidewm hidden></div><div id=cap></div>';const f=document.createElement('div');f.id='finger';document.body.appendChild(f)}""", FILM_CSS)
        pg.evaluate("document.fonts.ready")

        def shot():
            n = len(cur[1]); path = f'{cur[0]}/{n:05d}.jpg'
            pg.screenshot(path=path, type='jpeg', quality=92)
            cur[1].append((path, time.time()))
        def hold(s):
            end = time.time()+s; shot()
            while time.time() < end: shot()
        def scene(i, title, body, bullets):
            global cur
            d = f'{OUT}/s{i:02d}'; os.makedirs(d); cur = (d, [], title); SCENES.append(cur)
            pg.evaluate("""([i,t,b,l,T])=>{document.querySelector('#cap').innerHTML=`<div class=cn><b>${String(i).padStart(2,'0')}</b>${i===1?'Feature tour':'of '+T}</div><h1>${t}</h1><p>${b}</p><ul>${l.map(x=>`<li>${x}</li>`).join('')}</ul><div class=pb><i style="width:${i/T*100}%"></i></div>`;
              const s=document.querySelector('#side');s.animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:450,easing:'cubic-bezier(.2,.8,.2,1)'})}""", [i, title, body, bullets, TOTAL])
        def ev(js):
            try: pg.evaluate(js)
            except Exception as e: print('EV FAIL', js[:80], str(e)[:120])
        def finger_to(x, y):
            pg.evaluate("([x,y])=>{const f=document.querySelector('#finger');f.classList.add('on');f.style.left=x+'px';f.style.top=y+'px'}", [x, y])
        def center(sel, idx=0):
            return pg.evaluate("""([s,i])=>{const e=document.querySelectorAll(s)[i];if(!e)return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}""", [sel, idx])
        def tap(sel, idx=0, after=0.6, mouse=False):
            c = center(sel, idx)
            if not c: print('MISSING', sel); return
            finger_to(*c); hold(0.45)
            ev("document.querySelector('#finger').classList.add('dn')"); hold(0.12)
            if mouse: pg.mouse.click(*c)
            else:
                try: pg.evaluate("([s,i])=>document.querySelectorAll(s)[i].click()", [sel, idx])
                except Exception as e: print('TAP FAIL', sel, str(e)[:100])
            ev("document.querySelector('#finger').classList.remove('dn')"); hold(after)
        def tapxy(x, y, after=0.6):
            finger_to(x, y); hold(0.45); ev("document.querySelector('#finger').classList.add('dn')"); hold(0.12)
            pg.mouse.click(x, y); ev("document.querySelector('#finger').classList.remove('dn')"); hold(after)
        def drag(x1, y1, x2, y2, steps=14, after=0.6):
            finger_to(x1, y1); hold(0.4); ev("document.querySelector('#finger').classList.add('dn')")
            pg.mouse.move(x1, y1); pg.mouse.down()
            for k in range(1, steps+1):
                x = x1+(x2-x1)*k/steps; y = y1+(y2-y1)*k/steps
                pg.mouse.move(x, y); ev(f"(()=>{{const f=document.querySelector('#finger');f.style.transition='none';f.style.left='{x}px';f.style.top='{y}px'}})()"); shot()
            pg.mouse.up(); ev("(()=>{const f=document.querySelector('#finger');f.classList.remove('dn');f.style.transition=''})()"); hold(after)
        def typ(sel, text, step=3):
            try:
                for k in range(step, len(text)+step, step):
                    pg.fill(sel, text[:k], timeout=2000); shot()
            except Exception as e: print('TYP FAIL', sel, str(e)[:100])
        def sf(sel, v):
            try: pg.fill(sel, v, timeout=2000)
            except Exception as e: print('FILL FAIL', sel)
        def ss(sel, v):
            try: pg.select_option(sel, v, timeout=2000)
            except Exception as e: print('SEL FAIL', sel)
        def scroll(y, after=1.0, el='#scr'):
            ev("document.querySelector('%s')?.scrollTo({top:%d,behavior:'smooth'})" % (el, y)); hold(after)
        def hide(): ev("document.querySelector('#finger').classList.remove('on')")
        ph = pg.evaluate("(()=>{const r=document.querySelector('#ph').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()")
        PX, PY, PW, PH = ph

        pg.evaluate("document.querySelector('[data-act=obSkip]').click()"); pg.wait_for_timeout(1500)
        ev("document.querySelector('[data-act=tourEnd]')?.click()"); pg.wait_for_timeout(900)
        ev("NW.closeSheet()"); pg.wait_for_timeout(300)
        # 10 why you met
        scene(10, 'Why you met', 'Every profile opens with a short summary of where, when and why you met.', ['Written from your moments, notes and their beacon', 'A “Next” line with the follow-up', 'Warmth bar shows how close you are now'])
        ev("NW.go('person','an')"); hold(3.5)
        scroll(260, 2.5)

        # 11 moments
        scene(11, 'Moments, in the order you met', 'Every meeting is numbered: 1st, 2nd, 3rd. Taps, scans and venue check-ins log themselves, with the place.', ['Read it oldest first, or flip to latest first', 'Place comes from your phone or the venue’s QR', '“+ Log” for coffees, calls and meetings'])
        scroll(640, 2.0)
        tap('[data-act=mord][data-p=desc]', after=1.6)
        tap('[data-act=mord][data-p=asc]', after=0.8)
        tap('[data-act=addMoment]', after=0.8)
        typ('#mw', 'Blue Tokai, HSR Layout'); typ('#my', 'Walked through pilot pricing'); hold(0.5)
        tap('[data-act=saveMoment]', after=1.2)
        scroll(900, 1.8)
        ev("NW.go('person','ts')"); hold(1.0)
        scroll(640, 2.6)
        # 20 imports & portfolio
        scene(20, 'Imports and portfolio', 'Bring in what you’ve built elsewhere, and show your best work after a tap.', ['LinkedIn, Instagram, X, GitHub, Behance, Medium, YouTube', 'Contacts file (.vcf) and paper business cards', 'Portfolio items appear on your Professional card'])
        ev("NW.go('imports')"); hold(1.4)
        tap('[data-act=imp][data-p=behance]', after=0.6); typ('#imh', 'behance.net/pravin'); tap('#shc [data-act=doImp]', after=1.6)
        ev("NW.go('portfolio')"); hold(1.8)

        print('ERRS', errs)
        b.close()
    json.dump([(d, fr, t) for d, fr, t in SCENES], open('/home/claude/vid/scenes_part.json', 'w'))

main()
