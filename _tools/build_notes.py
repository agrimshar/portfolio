#!/usr/bin/env python3
"""Build the notes for agrimshar.com. No dependencies, Python 3.8+.

How to add a note
  1. Create _notes/YYYY-MM-DD.md. Write plain text. Leave a blank line between paragraphs.
  2. If you want, pick the sentence people see before they open it. Add a line to _notes/picks.json with the
     date and the sentence, copied from the note exactly, typos included. Without one, the first sentence is used.
  3. Run:  python3 _tools/build_notes.py
  4. Commit and push everything it changed.

What it writes
  notes/YYYY-MM-DD/index.html   one page per note, at https://agrimshar.com/notes/YYYY-MM-DD/
  notes/index.html              all the notes on one page, at https://agrimshar.com/notes/
  index.html                    the Notes section, between the notes:start and notes:end markers
  sitemap.xml                   the home page, the game at /mars/ and every note
  llms.txt                      the "## Notes" section

If you delete a note from _notes, its page is deleted too. The text of a note is never changed.
The menu on the note pages is copied from the one in index.html, so they always match.
_notes and _tools start with an underscore, so GitHub Pages does not publish them.
"""
import datetime, html, json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://agrimshar.com"
MONTHS = "January February March April May June July August September October November December".split()

E = lambda s: html.escape(s, quote=False)
A = lambda s: html.escape(s, quote=True)

# ---- reading the notes

def label(d):
    return "%s %d, %d" % (MONTHS[d.month - 1], d.day, d.year)

def load_picks():
    f = ROOT / "_notes" / "picks.json"
    if not f.exists():
        return {}
    try:
        picks = json.loads(f.read_text(encoding="utf-8"))
    except ValueError as e:
        sys.exit("_notes/picks.json can't be read: %s. Check the quotes, and the comma at the end of every line but the last." % e)
    if not isinstance(picks, dict) or not all(isinstance(v, str) for v in picks.values()):
        sys.exit('_notes/picks.json should look like {"2026-01-04": "A sentence from that note."}')
    return picks

def check_pick(iso, pick, paras):
    """Stop if the picked sentence is not in the note, word for word."""
    if pick.strip() and any(pick in p for p in paras):
        return pick
    plain = lambda s: s.translate({0x2018: "'", 0x2019: "'", 0x201c: '"', 0x201d: '"'})
    why = "Only the quotes or apostrophes are different (straight ' or curly \u2019)." if pick.strip() and any(plain(pick) in plain(p) for p in paras) else \
          "Copy one sentence out of the note exactly, typos included. It can't run over two paragraphs."
    sys.exit('Nothing was built. The line picked for %s in _notes/picks.json is not in _notes/%s.md word for word:\n  "%s"\n%s' % (iso, iso, pick, why))

def load():
    notes, picks = [], load_picks()
    for f in sorted((ROOT / "_notes").glob("*.md"), reverse=True):
        try:
            d = datetime.date.fromisoformat(f.stem)
        except ValueError:
            sys.exit("Nothing was built. %s is not named YYYY-MM-DD.md, fix the name and run again." % f.name)
        paras = [" ".join(p.split()) for p in re.split(r"\n\s*\n", f.read_text(encoding="utf-8-sig").strip()) if p.strip()]
        if not paras:
            sys.exit("Nothing was built. %s is empty." % f.name)
        iso, first = d.isoformat(), paras[0]
        cut = first.find(". ")
        tease = check_pick(iso, picks.pop(iso), paras) if iso in picks else first[:cut + 1] if cut > 0 else first
        notes.append({"iso": iso, "label": label(d), "paras": paras, "tease": tease, "url": "%s/notes/%s/" % (SITE, iso)})
    if not notes:
        sys.exit("No notes found in _notes/.")
    if picks:
        sys.exit("Nothing was built. _notes/picks.json has a line for %s, but there is no note with that date." % ", ".join(sorted(picks)))
    return notes

def minutes(notes):
    n = max(1, round(sum(len(p.split()) for x in notes for p in x["paras"]) / 220))
    return "about a minute" if n == 1 else "about %d minutes" % n

# ---- the section on the home page

def home_rows(notes):
    out = []
    for n in notes:
        tease, ps, found = E(n["tease"]), [], False
        for p in n["paras"]:
            p = E(p)
            if not found and tease in p:
                p, found = p.replace(tease, "<mark>%s</mark>" % tease, 1), True
            ps.append("          <p>%s</p>" % p)
        out.append('''      <article class="note" id="note-%(iso)s">
        <h3><button class="note-head" type="button" aria-expanded="false" aria-controls="note-%(iso)s-body"><time datetime="%(iso)s">%(label)s</time> <span class="note-tease"><span>%(tease)s</span></span><span class="note-x" aria-hidden="true"></span></button></h3>
        <div class="note-body" id="note-%(iso)s-body"><div class="note-in">
%(ps)s
          <p class="note-link"><a href="/notes/%(iso)s/">Open this note on its own page</a></p>
        </div></div>
      </article>''' % {"iso": n["iso"], "label": n["label"], "tease": tease, "ps": "\n".join(ps)})
    out.append('      <p class="notes-all"><a href="/notes/">Read them all on one page</a> <span class="mono">%s</span></p>' % minutes(notes))
    return "\n".join(out)

# ---- the note pages. One shell, two kinds of page inside it. They work without script.

SHELL = '''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>%%TITLE%%</title>
<meta name="description" content="%%DESC%%">
<link rel="canonical" href="%%URL%%">
<meta property="og:type" content="%%TYPE%%">
<meta property="og:title" content="%%TITLE%%">
<meta property="og:description" content="%%DESC%%">
<meta property="og:url" content="%%URL%%">
<meta property="og:image" content="https://agrimshar.com/og-2.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="https://agrimshar.com/og-2.png">
<meta name="theme-color" content="#0c0b0a">
%%HEAD%%<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon-32.png" type="image/png" sizes="32x32">
<link rel="icon" href="/favicon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/host-grotesk.woff2" as="font" type="font/woff2" crossorigin>
<style>
@font-face{font-family:"Host Grotesk";src:url(/fonts/host-grotesk.woff2) format("woff2");font-weight:300 700;font-display:swap}
@font-face{font-family:"Martian Mono";src:url(/fonts/martian-mono.woff2) format("woff2");font-weight:300 600;font-display:swap}
/* the same tokens, menu and columns as the home page: dates on the left, words on the right */
:root{--void:#0c0b0a;--rule:#2a2622;--border:#6e655c;--ink:#f3efe9;--read:#d6d0c8;--ash:#9a938b;--oxide:#e4572e;--oxide-bright:#ff7a4d;
  --font-sans:"Host Grotesk","Helvetica Neue",Arial,sans-serif;--font-mono:"Martian Mono",ui-monospace,"SF Mono",Menlo,Consolas,monospace;
  --when:324px;--gutter:48px;--nav:56px;color-scheme:dark}
@media (max-width:1100px){:root{--when:236px}}
@media (max-width:820px){:root{--gutter:20px}}
*,*::before,*::after{box-sizing:border-box}
html{background:var(--void);overflow-y:scroll;-webkit-text-size-adjust:100%}
body{margin:0;min-height:100vh;min-height:100svh;display:flex;flex-direction:column;background:var(--void);color:var(--ink);font:400 16px/1.6 var(--font-sans);-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
h1,h2,p,ul{margin:0;padding:0;font-weight:400}
ul{list-style:none}
a{color:inherit;text-decoration-color:var(--border);text-underline-offset:3px}
a:hover{text-decoration-color:var(--oxide)}
:focus-visible{outline:2px solid var(--oxide-bright);outline-offset:3px;border-radius:2px}
::selection{background:var(--oxide);color:var(--void)}
.mono{font:400 12px/1.5 var(--font-mono);letter-spacing:-.01em;color:var(--ash)}
.skip{position:fixed;left:12px;top:-60px;z-index:70;padding:11px 16px;background:var(--ink);color:var(--void);border-radius:6px;font-size:14px;text-decoration:none}
.skip:focus{top:11px}
@media print{.skip{display:none}}
.nav{position:sticky;top:0;z-index:5;flex:none;height:var(--nav);background:rgba(12,11,10,.82);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-bottom:1px solid var(--rule)}
.nav-in,.frame,.foot{width:100%;max-width:1240px;margin:0 auto;border-inline:1px solid var(--rule)}
.nav-in{height:100%;padding:0 var(--gutter);display:flex;align-items:center;gap:32px}
.mark{font:500 16px/var(--nav) var(--font-sans);letter-spacing:-.02em;text-decoration:none;white-space:nowrap}
.nav nav{margin-right:auto}
.nav ul{display:flex;gap:24px}
.nav ul a{position:relative;display:block;font-size:14px;line-height:var(--nav);color:var(--ash);text-decoration:none}
.nav ul a:hover,.nav ul a[aria-current]{color:var(--ink)}
.nav ul a[aria-current]::after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;background:var(--oxide)}
.btn{display:inline-flex;align-items:center;height:42px;padding:0 16px;border-radius:6px;font:500 14px/1 var(--font-sans);text-decoration:none;border:1px solid transparent;transition:background .15s,border-color .15s}
.btn-primary{background:var(--oxide);color:var(--void)}
.btn-primary:hover{background:var(--oxide-bright)}
.btn-quiet{border-color:var(--border)}
.btn-quiet:hover{border-color:var(--ink)}
@media (pointer:coarse){.btn{height:44px}}
.nav .btn{position:relative;height:34px;min-width:122px;justify-content:center;padding:0 12px;font-size:13px}
.nav .btn::before{content:"";position:absolute;inset:-6px 0}
.frame{position:relative;flex:1}
.row{position:relative;display:grid;grid-template-columns:var(--when) minmax(0,1fr);align-items:baseline;padding-inline:var(--gutter);border-top:1px solid var(--rule)}
/* the date, or the way back, stays beside the text while you read */
.when{position:sticky;top:calc(var(--nav) + 28px);align-self:start;font-size:18px;line-height:30.6px;letter-spacing:-.01em;color:var(--ash)}
.when a{color:var(--ink);text-decoration-color:var(--border)}
.when a:hover{text-decoration-color:var(--oxide)}
svg{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;transition:transform .3s cubic-bezier(.2,.8,.2,1)}
.text{max-width:35em;font-size:18px;line-height:1.7;color:var(--read)}
.text p{text-wrap:pretty;overflow-wrap:break-word}
.text p+p{margin-top:1.05em}
h1{font:400 clamp(28px,min(9.4vw,2.4vw + 28px),62px)/1.04 var(--font-sans);letter-spacing:-.04em;text-wrap:balance}
.one{grid-template-columns:var(--when) minmax(0,630px);border-top:0;padding-block:clamp(56px,8vw,104px) clamp(56px,6vw,80px)}
.one .when{grid-row:1/4;align-self:baseline}
.one h1{grid-area:1/2;font-size:min(5vw,54px)}
.one .text{grid-area:2/2;margin-top:clamp(28px,3.4vw,46px)}
/* previous and next: two arrow buttons on the date's line, always in the same spot, and a row under the text that says where they lead */
.flip{grid-area:1/2;place-self:center end;display:flex;gap:8px}
.flip>*{display:grid;place-items:center;width:42px;height:42px;border:1px solid var(--border);border-radius:6px;transition:border-color .15s}
.flip a:hover{border-color:var(--ink)}
.flip span{border-color:var(--rule);color:#4a443e}
.turn{grid-area:3/2;display:flex;flex-wrap:wrap;justify-content:space-between;margin-top:clamp(44px,5vw,64px);padding-top:16px;border-top:1px solid var(--rule)}
.turn a{padding-block:6px;font-size:20px;line-height:1.4;letter-spacing:-.015em}
.turn [rel]{text-decoration:none}
.turn [rel] span{display:flex;align-items:center;gap:10px}
.turn time{display:block;margin-top:2px;font-size:15px;letter-spacing:0;color:var(--ash)}
.turn [rel=next]{margin-left:auto;text-align:right}.turn [rel=next] span{justify-content:flex-end}
.turn .up{display:none}
[rel=prev]>span>svg{margin-left:-3px}[rel=next]>span>svg{margin-right:-3px}
[rel]:hover>svg,[rel]:hover>span>svg{color:var(--oxide-bright)}
[rel=prev]:hover svg{transform:translateX(-3px)}[rel=next]:hover svg{transform:translateX(3px)}
.all-head{padding:clamp(56px,8vw,104px) var(--gutter) clamp(40px,5vw,64px)}
.all-head p{margin-top:24px;max-width:34em;font-size:18px;line-height:1.6;color:var(--ash)}
@media (min-width:821px){.all-head p{text-wrap:pretty}}
.all{padding-block:44px 64px}
.me{padding-block:48px 56px}
.me div{grid-column:2}
.me p{max-width:27em;font-size:clamp(19px,1.7vw,22px);line-height:1.45;letter-spacing:-.012em;text-wrap:pretty}
.go{display:flex;flex-wrap:wrap;gap:12px;margin-top:24px}
.foot{flex:none;padding:24px var(--gutter);border-top:1px solid var(--rule);display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px 24px}
.foot a:hover{color:var(--ink)}
/* survey ticks where the lines cross the frame, like the home page */
@media (min-width:1271px){.tick::before,.tick::after{content:"";position:absolute;top:-6px;width:11px;height:11px;z-index:3;pointer-events:none;background:linear-gradient(var(--border),var(--border)) center/100% 1px no-repeat,linear-gradient(var(--border),var(--border)) center/1px 100% no-repeat}.tick::before{left:-6px}.tick::after{right:-6px}}
@media (max-width:820px){
  .nav nav{display:none}.nav-in{justify-content:space-between}
  .row{grid-template-columns:minmax(0,1fr)}
  .me div{grid-column:1}
  .one{grid-template-columns:minmax(0,595px);padding-block:20px 40px}
  .one .when{grid-area:1/1;align-self:center}
  .one h1{grid-area:2/1;margin-top:12px;font-size:min(8.8vw,2.4vw + 28px)}
  .one .text{grid-area:3/1}
  .flip{grid-area:2/1;margin-top:12px}.flip>*{width:44px;height:44px}
  .turn{grid-area:4/1;padding-top:12px}
  .turn time{font-size:clamp(13px,3.9vw,15px)}
  .turn .up{display:flex;align-items:center;flex-basis:100%;min-height:44px;margin-top:12px;font-size:16px;text-decoration-color:var(--border)}
  .when{position:static}
  .when a{min-height:44px;display:inline-flex;align-items:center}
  .one .when{font-size:16px}
  .all{padding-block:22px 44px}
  .all .when{position:sticky;top:var(--nav);z-index:1;margin-inline:calc(var(--gutter)*-1);padding-inline:var(--gutter);background:linear-gradient(var(--void) 78%,transparent);padding-bottom:12px;line-height:1.3}
  .btn{height:44px}
  .foot{flex-direction:column}.foot a{padding-block:13px;margin-block:-9px 0;align-self:flex-start}
}
@media (max-width:820px){.text{font-size:17px;line-height:1.65}}
@media (max-width:560px){.flip{grid-area:1/1;margin-top:0}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important}}
/* high contrast themes: the menu keeps its line, and the arrow with nowhere to go stays the faint one */
@media (forced-colors:active){.nav ul a[aria-current]::after{forced-color-adjust:none}.flip span{border-color:GrayText;color:GrayText}}
</style>
</head>
<body>
<a class="skip" href="#read">Skip to the text</a>
<header class="nav"><div class="nav-in">
  <a class="mark" href="/">Agrim Sharma</a>
  <nav aria-label="Sections"><ul>
%%NAV%%
  </ul></nav>
  <a class="btn btn-primary" href="/#contact">Contact me</a>
</div></header>
<main class="frame" id="read">
%%MAIN%%
  <section class="row tick me" aria-label="About me"><div>
    <p>I'm Agrim. I finish computer engineering at U of T in April&nbsp;2027, and I'm looking for a job after that.</p>
    <div class="go"><a class="btn btn-primary" href="/#projects">See my projects</a><a class="btn btn-quiet" href="/#contact">Get in touch</a></div>
  </div></section>
</main>
<footer class="foot mono"><span>Agrim Sharma. Toronto, Earth.</span><a href="/">agrimshar.com</a></footer>
%%KEYS%%</body>
</html>
'''

NOTE_HEAD = '''<meta property="article:published_time" content="%%ISO%%">
<script type="application/ld+json">
{"@context":"https://schema.org","@type":"BlogPosting","headline":"Note, %%LABEL%%","datePublished":"%%ISO%%","dateModified":"%%ISO%%","url":"%%URL%%","mainEntityOfPage":"%%URL%%","inLanguage":"en","author":{"@type":"Person","@id":"https://agrimshar.com/#person","name":"Agrim Sharma","url":"https://agrimshar.com/"},"isPartOf":{"@id":"https://agrimshar.com/#website"},"image":"https://agrimshar.com/og-2.png"}
</script>
'''

# The next note is loaded ahead of time where the browser can do that, so it opens at once.
AHEAD = '''<script type="speculationrules">{"prerender":[{"urls":[%s]}]}</script>
'''

KEYS = '''<script>
/* The left and right arrow keys go to the previous and next note too. They are left alone while you type, with another key held, and when the page can scroll sideways. */
addEventListener('keydown',e=>{
  const rel={ArrowLeft:'prev',ArrowRight:'next'}[e.key],a=rel&&document.querySelector('a[rel='+rel+']'),R=document.documentElement;
  if(!a||e.repeat||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.target.closest?.('input,textarea,select,[contenteditable]')||R.scrollWidth>R.clientWidth||self.visualViewport?.scale>1.01)return;
  a.click();
});
</script>
'''

LEFT = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M15 9H3.5M8 4.5L3.500 9 8 13.500"/></svg>'
RIGHT = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 9h11.500M10 4.500L14.500 9 10 13.500"/></svg>'

def fill(template, **words):
    for k, v in words.items():
        template = template.replace("%%" + k + "%%", v)
    return template

def paragraphs(n, pad):
    return "\n".join("%s<p>%s</p>" % (pad, E(p)) for p in n["paras"])

def describe(n):
    """For search results and link previews: the note itself, from the picked sentence on."""
    text = " ".join(n["paras"])
    text = text[text.index(n["tease"]):]
    if len(text) <= 155:
        return text
    whole = [m.end() for m in re.finditer(r"[.!?](?= )", text[:156]) if m.end() >= 70]  # stop at the end of a sentence if one ends in time
    return text[:whole[-1]] if whole else text[:155].rsplit(" ", 1)[0].rstrip(",.;") + "..."

def home_menu(home):
    """The links in the home page's menu, pointed back at the home page."""
    m = re.search(r'<nav aria-label="Sections">(.*?)</nav>', home, re.S)
    links = re.findall(r'<a href="#([\w-]+)">([^<]+)</a>', m.group(1)) if m else []
    if not links:
        sys.exit('Nothing was built. index.html has no <nav aria-label="Sections"> to copy the menu from.')
    return "\n".join('    <li><a href="/#%s"%s>%s</a></li>' % (i, ' aria-current="true"' if i == "notes" else "", t) for i, t in links)

def note_page(n, newer, older, menu):
    ways = [(older, "prev", "Previous", LEFT), (newer, "next", "Next", RIGHT)]
    link = lambda x, rel, word, inside: '<a href="/notes/%s/" rel="%s" aria-label="%s note, %s">%s</a>' % (x["iso"], rel, word, x["label"], inside)
    flip = turn = ahead = ""
    if newer or older:
        # up by the date, an arrow with nowhere to go is only drawn faintly, so the other one never moves
        flip = '    <nav class="flip" aria-label="Flip through the notes">%s</nav>\n' % "".join(
            link(x, rel, word, arrow) if x else '<span aria-hidden="true">%s</span>' % arrow for x, rel, word, arrow in ways)
        turn = '    <nav class="turn" aria-label="Previous and next note">\n%s      <a class="up" href="/notes/">All notes</a>\n    </nav>\n' % "".join(
            "      %s\n" % link(x, rel, word, '<span>%s</span><time datetime="%s">%s</time>' % (arrow + word if rel == "prev" else word + arrow, x["iso"], x["label"])) for x, rel, word, arrow in ways if x)
        ahead = AHEAD % ",".join('"/notes/%s/"' % x["iso"] for x, *_ in ways if x)
    main = '''  <article class="row one">
    <p class="when"><a href="/notes/">All notes</a></p>
    <h1><time datetime="%s">%s</time></h1>
%s    <div class="text">
%s
    </div>
%s  </article>''' % (n["iso"], n["label"], flip, paragraphs(n, "      "), turn)
    return fill(SHELL, TITLE=n["label"] + ", a note by Agrim Sharma", DESC=A(describe(n)), TYPE="article",
                HEAD=NOTE_HEAD + ahead, URL=n["url"], ISO=n["iso"], LABEL=n["label"], NAV=menu, KEYS=KEYS if ahead else "", MAIN=main)

def index_page(notes, menu):
    main = '''  <header class="all-head">
    <h1>Notes</h1>
    <p>I don't really take notes, but I want to start documenting my thoughts and ideas. Might as well document them publicly. What's the worst that could happen?</p>
  </header>
''' + "\n".join('''  <article class="row tick all" id="%s">
    <h2 class="when"><a href="/notes/%s/"><time datetime="%s">%s</time></a></h2>
    <div class="text">
%s
    </div>
  </article>''' % (n["iso"], n["iso"], n["iso"], n["label"], paragraphs(n, "      ")) for n in notes)
    return fill(SHELL, TITLE="Notes by Agrim Sharma", DESC="My notes on local AI models, building with AI, and what I'm making.",
                TYPE="website", HEAD="", KEYS="", URL=SITE + "/notes/", NAV=menu, MAIN=main)

# ---- writing it all out

changed = []

def write(name, text):
    f = ROOT / name
    if f.exists() and f.read_text(encoding="utf-8") == text:
        return
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(text, encoding="utf-8")
    changed.append(name)

def between(text, start, end, new, name):
    a, b = text.find(start), text.find(end)
    if a < 0 or b < a:
        sys.exit("Nothing was built. %s is missing the %s / %s markers." % (name, start, end))
    return text[:a + len(start)] + "\n" + new + "\n      " + text[b:]

def remove_deleted(notes):
    """A note that is gone from _notes should not stay online."""
    keep = {n["iso"] for n in notes}
    for page in (ROOT / "notes").glob("*/index.html"):
        if re.fullmatch(r"\d{4}-\d\d-\d\d", page.parent.name) and page.parent.name not in keep:
            page.unlink()
            changed.append("notes/%s/ (deleted, the note is gone)" % page.parent.name)
            if not any(page.parent.iterdir()):
                page.parent.rmdir()

def main():
    notes = load()
    home = (ROOT / "index.html").read_text(encoding="utf-8")
    menu = home_menu(home)

    # The home page says when it last changed. That date moves to today if the notes on it changed, and the sitemap repeats it.
    new = between(home, "<!-- notes:start -->", "<!-- notes:end -->", home_rows(notes), "index.html")
    stamp = re.compile(r'("dateModified": ?")(\d{4}-\d\d-\d\d)(")')
    if new != home:
        new = stamp.sub(lambda m: m.group(1) + datetime.date.today().isoformat() + m.group(3), new, count=1)
    write("index.html", new)
    m = stamp.search(new)

    for i, n in enumerate(notes):
        write("notes/%s/index.html" % n["iso"], note_page(n, notes[i - 1] if i else None, notes[i + 1] if i + 1 < len(notes) else None, menu))
    write("notes/index.html", index_page(notes, menu))
    remove_deleted(notes)

    urls = [("/", m and m.group(2)), ("/mars/", None), ("/notes/", notes[0]["iso"])] + [("/notes/%s/" % n["iso"], n["iso"]) for n in notes]
    write("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
          + "\n".join("  <url><loc>%s%s</loc>%s</url>" % (SITE, u, "<lastmod>%s</lastmod>" % d if d else "") for u, d in urls) + "\n</urlset>\n")

    llms = ROOT / "llms.txt"
    if llms.exists():
        t = llms.read_text(encoding="utf-8")
        sec = "## Notes\n\n" + "\n".join("- [%s](%s): %s" % (n["label"], n["url"], n["tease"]) for n in notes) + "\n"
        t = re.sub(r"## Notes\n.*?(?=\n## |\Z)", lambda _: sec, t, flags=re.S) if "## Notes\n" in t else t.replace("## Contact\n", sec + "\n## Contact\n")
        write("llms.txt", t)

    print("Built %d notes: %s" % (len(notes), ", ".join(n["iso"] for n in notes)))
    print("Changed: " + ", ".join(changed) if changed else "Nothing changed.")

if __name__ == "__main__":
    main()
