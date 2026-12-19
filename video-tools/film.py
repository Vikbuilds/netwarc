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

OUT = '/home/claude/vid/frames'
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

        # 1 intro
        pg.evaluate("document.querySelector('[data-act=obSkip]').click()"); pg.wait_for_timeout(900)
        pg.evaluate("(()=>{const t=document.querySelector('#tour');})()")
        # cancel auto tour for intro shot
        pg.wait_for_timeout(700); ev("document.querySelector('[data-act=tourEnd]')?.click()"); pg.wait_for_timeout(600)
        ev("document.querySelector('#shc [data-act=close]')?.click()"); pg.wait_for_timeout(400)
        scene(1, 'NetwArc, the app', 'A consent-first way to meet people, remember why you met, and stay in touch. Name is a working title.', ['Your information. Your permission. Your choice.', 'Five tabs: Pulse, Circle, Connect, Inbox, Me', 'Every screen in this video is the clickable prototype'])
        hold(4.5)

        # 2 sign-up
        scene(2, 'Sign up in a minute', 'Create your identity, say what you do, bring in your profiles and set your beacon.', ['Stored on your phone; nothing is shared until you approve it', '“What do you do?” decides how your welcome tour talks to you', 'Imports from LinkedIn, Instagram, X, GitHub and contacts'])
        ev("NW.ACT.replay()"); hold(2.2)
        tap('[data-act=obNext]', after=1.0)
        sf('#ob-t', ''); typ('#ob-t', 'Founder'); hold(0.8)
        tap('[data-act=obNext]', after=0.9)
        tap('[data-act=obBg][data-p=tech]', after=0.4); typ('#ob-f', 'consumer tech'); hold(0.6)
        tap('[data-act=obNext]', after=1.0)
        tap('[data-act=obi][data-p=gh]', after=0.6)
        tap('[data-act=obNext]', after=1.0)
        tap('[data-act=obIntent]', 0, after=0.8)

        # 3 personalised tour
        scene(3, 'A welcome tour written for you', 'The tour adapts to what you said you do. Engineers get a command line.', ['Tech: a terminal, typed out line by line', 'Creative: sticky notes and a handwritten voice', 'Business, founder and student versions too'])
        tap('[data-act=obNext]', after=3.4)
        tap('[data-act=tourNext]', after=3.0)
        tap('[data-act=tourNext]', after=2.6)
        hide(); ev("document.querySelector('[data-act=tourEnd]').click()"); pg.wait_for_timeout(500)
        ev("document.querySelector('#shc [data-act=close]')?.click()")
        ev("NW.ACT.tourAs(null,'creative')"); hold(3.6)
        ev("NW.ACT.tourNext()"); hold(2.6)
        ev("NW.ACT.tourEnd()"); pg.wait_for_timeout(300);         ev("document.querySelector('#shc [data-act=close]')?.click()")
        ev("NW.ACT.tourAs(null,'business')"); hold(3.2)
        ev("NW.ACT.tourEnd()"); pg.wait_for_timeout(700)

        # 4 what's new
        scene(4, 'What’s new, every version', 'Like a changelog you actually read. It opens once after each update.', ['Version badge and a “New” dot on Me', 'What changed, and what it was before', 'Earlier versions one tap away'])
        ev("NW.ACT.whatsNew()"); hold(3.0)
        scroll(500, 1.4, '#shc'); hold(1.2)
        tap('#shc details', 0, after=1.6)
        ev("NW.closeSheet()"); pg.wait_for_timeout(400)

        # 5 pulse
        ev("NW.S.bg='tech';NW.tab('pulse')"); pg.wait_for_timeout(500)
        scene(5, 'Pulse, your home', 'One look tells you how your network is doing, and what to do about it today.', ['The number: how close you are to everyone, 0 to 100', 'Colour field: one colour per circle; it grows as you stay in touch', 'Dots around it: people nearby; lime ones match your beacon'])
        hold(3.5)
        tap('[data-act=pulseInfo]', after=2.2)
        scroll(420, 1.6, '#shc')
        ev("NW.closeSheet()"); hold(0.6)

        # 6 moves
        scene(6, 'Your moves', 'A short deck of the most useful things to do right now.', ['Someone waved, someone is drifting, a share is expiring', 'Swipe right to do it, left for later', 'Each move opens the right action: wave, nudge, extend, recap'])
        scroll(330, 1.0)
        c = center('#deck .mv[data-i="0"] .mt')
        if c: drag(c[0], c[1], c[0]-260, c[1]+10, steps=12, after=1.0)
        c = center('#deck .mv[data-i="0"] .mt')
        if c: drag(c[0], c[1], c[0]+260, c[1]+10, steps=12, after=1.2)
        hide(); hold(0.6)
        ev("NW.closeSheet();NW.tab('pulse')"); pg.wait_for_timeout(300)
        scroll(700, 1.0)
        tap('.beacon', after=1.6)
        ev("NW.closeSheet()"); hold(0.5)

        # 7 circle orbit
        ev("NW.O.cv='orbit';NW.tab('circles')"); pg.wait_for_timeout(500)
        scene(7, 'Circle: everyone, in orbit', 'You at the centre. Closer means warmer. People drift outward when you lose touch.', ['Rings: Close, Drifting, Fading', 'Drag to spin; tap a person for a quick card', '“Log a touch” pulls them back in'])
        hold(2.0)
        r = pg.evaluate("(()=>{const r=document.querySelector('#oc').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()")
        cx, cy = r[0]+r[2]/2, r[1]+r[3]/2-12
        drag(cx+110, cy-60, cx+40, cy+110, steps=16, after=0.8)
        n = pg.evaluate("(()=>{const r=document.querySelector('#oc').getBoundingClientRect();const n=NW.O.nodes.filter(x=>x.id&&NW.S.people.find(p=>p.id===x.id&&p.last>=30))[0];return n?[r.left+n.x,r.top+n.y]:null})()")
        if n: tapxy(*n, after=1.6)
        tap('#oq [data-act=touch]', after=2.4)
        tap('[data-act=cf][data-p=conv]', after=2.2)
        hide()

        # 8 circles list + event mode
        scene(8, 'Circles and Event mode', 'Group people by where life connects you. Turn on Event mode at a conference.', ['Every new connection is filed in that circle', 'Invite with a QR code', 'One-tap recap of who to follow up'])
        tap('[data-act=cv][data-p=list]', after=1.4)
        tap('[data-go=circle][data-p=conv]', after=1.4)
        tap('[data-act=evMode]', after=1.6)
        tap('[data-act=inviteCircle]', after=2.0)
        ev("NW.closeSheet()"); hold(0.5)

        # 9 connections
        scene(9, 'All your connections', 'Every person, across every circle, in one searchable list.', ['Search by name, company, place or note', 'Filter: close, drifting, fading, leads, met by tap', 'Sort by recent, A–Z or closest'])
        ev("NW.go('people')"); hold(1.2)
        tap('#pq', after=0.3); typ('#pq', 'conv', 1); hold(1.2)
        sf('#pq', '')
        tap('[data-act=pf2][data-p=drift]', after=1.2)
        tap('[data-act=pf2][data-p=all]', after=0.6)

        # 10 why you met
        scene(10, 'Why you met', 'Every profile opens with a short summary of where, when and why you met.', ['Written from your moments, notes and their beacon', 'A “Next” line with the follow-up', 'Warmth bar shows how close you are now'])
        ev("NW.go('person','an')"); hold(3.5)
        scroll(260, 2.5)

        # 11 moments
        scene(11, 'Moments: every meeting, logged', 'Taps, scans and venue check-ins log themselves, with the place. Add the rest by hand.', ['First meeting highlighted', 'Place comes from your phone or the venue’s QR', '“+ Log” for coffees, calls and meetings'])
        scroll(640, 2.4)
        tap('[data-act=addMoment]', after=0.8)
        typ('#mw', 'Blue Tokai, HSR Layout'); typ('#my', 'Walked through pilot pricing'); hold(0.5)
        tap('[data-act=saveMoment]', after=2.0)
        scroll(640, 1.6)

        # 12 messaging
        scene(12, 'Message without the noise', 'Write from any profile and choose how it goes out.', ['In-app note, email, WhatsApp, SMS or LinkedIn', 'Only channels they shared with you appear', 'Draft is written from where you met; pick a tone'])
        ev("document.querySelector('#scr').scrollTop=0"); tap('#top [data-act=compose]', after=1.4)
        tap('#shc [data-act=ch][data-p=email]', after=1.0)
        ss('#mfrom', 'a5'); hold(1.0)
        tap('#shc [data-act=tone][data-p=formal]', after=1.0)
        scroll(900, 1.8, '#shc')
        tap('#shc [data-act=sendMsg]', after=2.2)
        ev("NW.closeSheet()"); hold(0.4)

        # 13 inbox
        scene(13, 'Inbox: notes, not chats', 'Like email, inside the app. No typing dots, no read receipts, no streaks.', ['Subject and body, reply when you’re ready', 'Unread badge on the tab', 'Everything sent elsewhere is logged under Sent'])
        ev("NW.tab('inbox')"); hold(1.4)
        tap('[data-act=openMsg]', 0, after=2.4)
        tap('#shc [data-act=reply]', after=2.0)
        ev("NW.closeSheet()"); tap('[data-act=it][data-p=out]', after=1.4)

        # 14 signatures
        scene(14, 'Email signatures for every inbox', 'College, office, client, startup, personal: each inbox gets its own signature.', ['Your name opens your NetwArc profile (or LinkedIn)', 'Your email asks the reader which mail app to use', 'Copy it into Gmail or Outlook; it also signs in-app notes'])
        ev("NW.go('signatures')"); hold(2.0)
        scroll(520, 1.6)
        ev("document.querySelector('#scr').scrollTop=0"); tap('[data-go=sig]', 2, after=1.4)
        tap('[data-act=sigSt][data-p=card]', after=1.0)
        tap('[data-act=sigCol]', 1, after=1.0)
        tap('#sigpv [data-act=sigMail]', after=2.4)
        ev("NW.closeSheet()"); tap('#sigpv [data-act=sigName]', after=2.0)
        ev("NW.closeSheet()"); hold(0.3)

        # 15 connect: share
        scene(15, 'Connect: share your card', 'The lime button. Pick a persona, choose the fields, set how long access lasts.', ['Tap with an NFC card, ring or phone', 'Or show a QR code, or send a link', 'When it expires, your link stops working'])
        ev("NW.ACT.connect(null,'share')"); hold(1.2)
        tap('[data-act=persona][data-p=evt]', after=1.0)
        tap('[data-act=sm][data-p=qr]', after=1.8)
        tap('[data-act=sm][data-p=tap]', after=0.6)
        tap('[data-act=simTap]', after=2.8)
        scroll(300, 1.2, '#shc')
        ev("NW.ACT.ctxSave(null,document.querySelector('#shc [data-act=ctxSave]').dataset.p)"); hold(0.6)
        scroll(900, 1.6)

        # 16 scan & consent
        scene(16, 'Scan, check in, consent', 'Scan a shop, clinic, hotel or event code and decide exactly what they get.', ['Who is asking, why, and how long they keep it', 'Only required fields are ticked', 'A venue check-in tags every tap there with the place'])
        ev("NW.ACT.connect(null,'scan')"); hold(1.4)
        tap('[data-act=req][data-p=brew]', after=1.8)
        tap('#shc [data-act=rqf][data-p=email]', after=0.8)
        tap('#shc [data-act=rqe][data-p=d7]', after=0.6)
        tap('#shc [data-act=rqYes]', after=1.2)
        tap('[data-act=req][data-p=event]', after=1.0)
        tap('#shc [data-act=rqYes]', after=1.2)
        ev("NW.ACT.connect(null,'share')"); hold(0.3); scroll(400, 1.6)

        # 17 radar
        scene(17, 'Radar', 'See who’s nearby with Radar on. You choose who sees you; distance is approximate.', ['Off, my circles only, or everyone', 'Lime dots match your beacon', 'Wave; they accept; you’re connected'])
        ev("NW.ACT.connect(null,'radar')"); hold(2.4)
        scroll(560, 1.2)
        tap('[data-act=wave]', 0, after=3.4)

        # 18 consent ledger
        scene(18, 'Consent ledger', 'Who has your details, which ones, and until when.', ['Extend, revoke or ask a business to delete', 'Revoking stops future access through your link', 'History of everything that expired'])
        ev("NW.go('ledger')"); hold(1.6)
        tap('[data-act=led]', 1, after=2.2)
        tap('#shc [data-act=revoke]', after=1.4)
        tap('[data-act=lt][data-p=hist]', after=1.6)

        # 19 identity
        scene(19, 'Identity wallet and personas', 'All your details in one place, encrypted on your phone. Personas decide what each person gets.', ['Verified fields, sensitive ones hidden by default', 'Professional, Event, Social, Minimal, Merchant', 'Make your own persona'])
        ev("NW.go('wallet')"); hold(1.6)
        tap('[data-act=reveal]', 0, after=1.0); scroll(500, 1.2)
        ev("NW.go('personas')"); hold(1.4)
        tap('[data-act=editPersona]', 1, after=2.0)
        ev("NW.closeSheet()")

        # 20 imports & portfolio
        scene(20, 'Imports and portfolio', 'Bring in what you’ve built elsewhere, and show your best work after a tap.', ['LinkedIn, Instagram, X, GitHub, Behance, Medium, YouTube', 'Contacts file (.vcf) and paper business cards', 'Portfolio items appear on your Professional card'])
        ev("NW.go('imports')"); hold(1.4)
        tap('[data-act=imp][data-p=github]', after=0.6); typ('#imh', 'github.com/pravin'); tap('#shc [data-act=doImp]', after=1.6)
        ev("NW.go('portfolio')"); hold(1.8)

        # 21 leads & crm
        scene(21, 'Leads and CRM', 'Turn connections into a pipeline, and sync it where your team works.', ['New → Contacted → Meeting → Proposal → Won', 'HubSpot, Zoho, Salesforce, Pipedrive, Sheets, Notion, webhook', 'Only fields people agreed to share are ever sent'])
        ev("NW.go('leads')"); hold(1.4)
        tap('[data-act=adv]', 0, after=1.2)
        ev("document.querySelector('.kb').scrollTo({left:500,behavior:'smooth'})"); hold(1.2)
        ev("NW.go('integ')"); hold(1.4); scroll(560, 1.6)

        # 22 productivity
        scene(22, 'Productivity', 'Follow-ups, notes, scheduling and event recaps, built around people.', ['Follow-ups by overdue, today and coming up', 'Share free slots; people book from your card', 'Recap a whole event and draft the follow-ups'])
        ev("NW.ACT.tt(null,'today');NW.go('tools')"); hold(1.6)
        tap('[data-act=tt][data-p=meet]', after=0.6); tap('[data-act=slot]', 1, after=0.8)
        tap('[data-act=tt][data-p=recap]', after=1.4); scroll(420, 1.4)

        # 23 shop merch
        scene(23, 'Shop: cards, rings, tags, covers', 'Every item is programmed with your link and tested before it ships.', ['Ready-made designs or your own logo and colours', 'Phone covers for your model; ring sizes; tag packs', 'Counter standees and team packs for businesses'])
        ev("NW.ACT.shop(null,'merch')"); hold(1.4)
        tap('[data-act=prod][data-p=card]', after=1.2)
        tap('#shc [data-act=pdO]', 2, after=0.8)
        tap('#shc [data-act=pdT][data-p=dusk]', after=0.8)
        tap('#shc [data-act=pdT][data-p=brand]', after=0.6)
        sf('#pdline', ''); typ('#pdline', 'netwarc.example/pravin')
        hold(0.5); scroll(900, 1.0, '#shc')
        tap('#shc [data-act=addBag]', after=1.0)
        tap('[data-act=bag]', after=2.0)
        ev("NW.closeSheet()")

        # 24 plans
        scene(24, 'Plans', 'Free to start. Paid plans for people who carry more than one identity.', ['Pro: unlimited personas, full history, signatures', 'Creator: up to 5 identities and analytics', 'Business: team admin, CRM sync, lead capture'])
        tap('[data-act=sht][data-p=plans]', after=1.4)
        tap('[data-act=bill][data-p=y]', after=1.0)
        scroll(700, 1.4); scroll(1500, 1.4)

        # 25 settings
        scene(25, 'Settings, names and dark mode', 'Light, dark or automatic. Try each working name across the app.', ['NetwArc, Radar Circle, Radar or Circle', 'Replay the welcome tour in any style', 'Watch this video any time from Me'])
        ev("NW.go('settings')"); hold(1.0)
        tap('[data-act=theme][data-p=dark]', after=1.4)
        tap('[data-act=brand][data-p=rc]', after=1.4)
        tap('[data-act=brand][data-p=netwarc]', after=0.6)
        ev("NW.tab('pulse')"); hold(2.4)
        ev("delete document.documentElement.dataset.theme;NW.tab('me')"); hold(0.6); scroll(1200, 1.4)

        # 26 outro
        scene(26, 'You own your information', 'You decide when it moves. Thanks for watching.', ['Pulse · Circle · Connect · Inbox · Me', 'Clickable prototype with sample data', 'Next: real NFC, real sign-ins, real sync'])
        hide(); ev("NW.tab('pulse')"); hold(5.0)
        print('ERRS', errs)
        b.close()
    json.dump([(d, fr, t) for d, fr, t in SCENES], open('/home/claude/vid/scenes.json', 'w'))

main()
