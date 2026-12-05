"""Builds the website's HTML pages from tools/pages/*.html templates.
Each template starts with @key: value metadata, then "---", then the page body.
Shared header, footer, Content Security Policy, fonts and FAQ structured data are added here.
Usage (from the repo root):  python3 tools/build_pages.py            # all pages
                             python3 tools/build_pages.py tools/pages/pricing.html"""
import sys, re, os, glob
HERE=os.path.dirname(os.path.abspath(__file__))
ROOTDIR=os.path.dirname(HERE)
MARK=open(os.path.join(HERE,'pages','_mark.svgfrag')).read().strip()
BASE="https://agentzeta.github.io/Ai-Academy-V2/"
CHECK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-11"/></svg>'
HEADER=f'''<a class="skip" href="#main">Skip to content</a>
<div class="announce">Pilot cohort starts February 2027 with 30 seats. <a href="signup.html#plan=cohort">Reserve your seat</a></div>
<header class="site-header">
  <div class="wrap">
    <a class="brand" href="./" aria-label="AI Academy by AK, home">
      <svg viewBox="0 0 64 64" aria-hidden="true">{MARK}</svg>
      <span><span class="brand-name">AI Academy</span> <span class="brand-by">by AK</span></span>
    </a>
    <button class="nav-toggle" aria-expanded="false" aria-controls="nav" aria-label="Open menu">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
    </button>
    <nav class="nav" id="nav" aria-label="Main">
      <a href="learners.html">Learners</a>
      <a href="companies.html">Companies</a>
      <a href="small-business.html">Small business</a>
      <a href="builders.html">Learn by building</a>
      <a href="resources.html">Learning materials</a>
      <a href="pricing.html">Pricing</a>
      <span class="nav-cta"><a class="btn btn-quiet btn-sm" href="login.html">Log in</a><a class="btn btn-primary btn-sm" href="signup.html">Start free trial</a></span>
    </nav>
  </div>
</header>'''
FOOTER=f'''<footer class="site-footer">
  <div class="wrap">
    <div class="cols">
      <div>
        <a class="brand" href="./"><svg viewBox="0 0 64 64" width="32" height="32" aria-hidden="true">{MARK}</svg><span><span class="brand-name">AI Academy</span> <span class="brand-by">by AK</span></span></a>
        <p class="mt-1" style="max-width:30ch">Take control of your career while hiring changes. Bengaluru and online.</p>
      </div>
      <div><h4>Learn</h4><ul><li><a href="learners.html">For learners</a></li><li><a href="curriculum.html">Curriculum</a></li><li><a href="builders.html">Learn by building</a></li><li><a href="resources.html">Learning materials</a></li><li><a href="app.html">Learner app</a></li></ul></div>
      <div><h4>Business</h4><ul><li><a href="companies.html">For companies</a></li><li><a href="small-business.html">Small business</a></li><li><a href="companies.html#teams">Team plans</a></li></ul></div>
      <div><h4>Plans</h4><ul><li><a href="pricing.html">Pricing</a></li><li><a href="signup.html">7-day free trial</a></li><li><a href="signup.html#plan=pro">Go Pro</a></li></ul></div>
      <div><h4>Company</h4><ul><li><a href="mailto:hello@aiacademy.in">hello@aiacademy.in</a></li><li><a href="privacy.html">Privacy</a></li><li><a href="terms.html">Terms</a></li></ul></div>
    </div>
    <div class="legal"><span>© <span data-year>2026</span> AI Academy by AK</span><span>Made in Bengaluru</span></div>
  </div>
</footer>
<div class="sticky-cta" id="sticky-cta"><a class="btn btn-quiet btn-sm" href="app.html#/tutor">Try now</a><a class="btn btn-primary btn-sm" href="signup.html">Start free trial</a></div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>'''
CSP = ("default-src 'self'; script-src 'self' https://checkout.razorpay.com; "
       "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; "
       "img-src 'self' data: https:; connect-src 'self' https://openrouter.ai https://api.aiacademy.in https://lumberjack.razorpay.com; "
       "frame-src https://www.youtube-nocookie.com https://api.razorpay.com; object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests")
import json as _json, html as _html
def faq_ld(body):
    qs = re.findall(r'<details><summary>(.*?)</summary><p class="prose">(.*?)</p></details>', body, re.S)
    if not qs: return ''
    strip = lambda t: _html.unescape(re.sub(r'<[^>]+>', '', t)).strip()
    data = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": strip(q), "acceptedAnswer": {"@type": "Answer", "text": strip(a)}} for q, a in qs]}
    return '<script type="application/ld+json">' + _json.dumps(data, ensure_ascii=False) + '</script>'
FONTS='''<link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,400..800&family=Literata:ital,opsz,wght@0,7..72,400..600;1,7..72,400..500&display=swap" rel="stylesheet">'''
def fix_root(html, root):
    if root=='.': return html
    return re.sub(r'(href|src)="(?!https?:|mailto:|#|data:)([^"]*)"', lambda m: f'{m.group(1)}="{root}/{"" if m.group(2)=="./" else m.group(2)}"', html)
for f in (sys.argv[1:] or sorted(glob.glob(os.path.join(HERE,'pages','*.html')))):
    src=open(f).read()
    head,body=src.split('\n---\n',1)
    meta=dict(re.findall(r'^@(\w+):[ \t]*(.*)$', head, re.M))
    root=meta.get('root','.')
    chrome=meta.get('chrome','yes')=='yes'
    hdr=fix_root(HEADER,root) if chrome else ''
    ftr=fix_root(FOOTER,root) if chrome else ''
    cur=meta.get('current')
    if cur: hdr=hdr.replace(f'<a href="{cur}">', f'<a href="{cur}" aria-current="page">')
    body=body.replace('{{CHECK}}',CHECK).replace('{{MARK}}',MARK)
    css=''.join(f'<link rel="stylesheet" href="{root}/assets/css/{c}">' for c in meta.get('css','site.css').split(','))
    jsonld=meta.get('jsonld','')
    out=f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{meta['title']}</title>
  <meta name="description" content="{meta['desc']}">
  <meta http-equiv="Content-Security-Policy" content="{CSP}">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <meta name="aia-root" content="{root}">
  <meta name="theme-color" content="#EEEBFC">
  {'<meta name="robots" content="noindex">' if meta.get('robots')=='noindex' else ''}
  <link rel="canonical" href="{BASE}{meta.get('path','')}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="{meta['title']}">
  <meta property="og:description" content="{meta['desc']}">
  <meta property="og:image" content="{BASE}assets/img/og.png">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="{root}/assets/img/favicon.svg" type="image/svg+xml">
  <link rel="manifest" href="{root}/manifest.webmanifest">
  {FONTS}
  {css}
  {jsonld}
  {faq_ld(body)}
</head>
<body{' class="has-sticky"' if chrome else ''}>
{hdr}
{body.replace('<!--FOOTER-->',ftr)}
</body>
</html>
'''
    dest=os.path.join(ROOTDIR, meta['out']); os.makedirs(os.path.dirname(dest),exist_ok=True)
    open(dest,'w').write(out); print('wrote',meta['out'])
