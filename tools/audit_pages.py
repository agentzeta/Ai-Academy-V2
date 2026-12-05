"""Usage: python3 -m http.server 8000 & python3 tools/audit_pages.py http://localhost:8000/
Requires: pip install playwright && playwright install chromium
Automated checks on every page: JS errors, CSP violations, duplicate ids, unlabeled controls, images without alt, broken internal links."""
import re, os, glob
from playwright.sync_api import sync_playwright
import sys
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); B=(sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8000/')
pages=[os.path.relpath(p,ROOT) for p in glob.glob(ROOT+'/*.html')+[ROOT+'/admin/index.html'] if not p.endswith(('enterprise.html','404.html'))]
JS='''() => {
 const ids=[...document.querySelectorAll('[id]')].map(e=>e.id); const dup=[...new Set(ids.filter((x,i)=>ids.indexOf(x)!==i))];
 const name=e=>(e.getAttribute('aria-label')||e.textContent||e.title||'').trim() || (e.id && document.querySelector(`label[for="${e.id}"]`)) || e.closest('label');
 const unl=[...document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea')].filter(e=>e.offsetParent!==null && !name(e) && !(e.placeholder && e.tagName==='INPUT' && e.getAttribute('aria-label'))).map(e=>e.outerHTML.slice(0,80));
 const noalt=[...document.querySelectorAll('img:not([alt])')].map(e=>e.src);
 return {dup, unl: unl.slice(0,5), noalt};
}'''
bad={}
with sync_playwright() as p:
    b=p.chromium.launch()
    for pg_ in pages:
        pg=b.new_page(); errs=[]; csp=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: csp.append(m.text) if 'Content Security Policy' in m.text else None)
        pg.goto(B+pg_); pg.wait_for_timeout(900)
        r=pg.evaluate(JS)
        issues={k:v for k,v in dict(errors=errs, csp=csp, **r).items() if v}
        if issues: bad[pg_]=issues
        pg.close()
    b.close()
# internal links
for f in pages:
    s=open(os.path.join(ROOT,f)).read(); d=os.path.dirname(os.path.join(ROOT,f))
    for m in re.findall(r'(?:href|src)="(?!https?:|mailto:|data:)([^"#?]+)', s):
        if m.startswith(('/','mailto')): continue
        t=os.path.normpath(os.path.join(d,m)); t=os.path.join(t,'index.html') if m.endswith('/') else t
        if not os.path.exists(t): bad.setdefault(f,{}).setdefault('broken',[]).append(m)
import json; print(json.dumps(bad, indent=1)[:3000] if bad else 'ALL CLEAN', len(pages), 'pages')
