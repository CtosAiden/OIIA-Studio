"""Build OIIA.html from local sources, using only the Python standard library."""
import base64
import html
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'src'
OUT = ROOT / 'OIIA.html'

def encoded(path):
    return base64.b64encode((SRC / path).read_bytes()).decode('ascii')

def read(name):
    return (SRC / name).read_text(encoding='utf-8')

def script(text):
    if '</script' in text.lower():
        raise ValueError('Unexpected end tag in a source file')
    return '<script>\n'+text+'\n</script>\n'

def build():
    doc = read('index.html')
    doc = re.sub(r'<link rel="stylesheet" href="style.css[^"]*">',lambda _: '<style>\n'+read('style.css')+'\n</style>',doc)
    for name, mime in [('logo.svg','image/svg+xml'),('record.webp','image/webp'),('cat.webp','image/webp')]:
        doc = doc.replace('"'+name+'"','"data:'+mime+';base64,'+encoded(name)+'"')
    # Each script is inserted as plain text once. No worker/module URL uses file://.
    code = []
    for name in ('ort.js','pronunciation.js','separate.js','analyze.js'):
        text = re.sub(r'(?m)^//# sourceMappingURL=.*$', '', read(name))
        code.append(text)
    worker='\n;\n'.join(code)
    if '</script' in worker.lower():
        raise ValueError('Worker source has an unexpected end tag')
    resources = '<script id="workerSource" type="text/plain">\n'+worker+'\n</script>\n'
    files = ['demo.mid','never-gonna-give-you-up.mid','mask.onnx','ort-wasm-simd.wasm']+[p.name for p in sorted(SRC.glob('*.wav'))]
    resources += ''.join('<script type="application/octet-stream" id="data-'+n+'">'+encoded(n)+'</script>\n' for n in files)
    resources += script((ROOT/'tools'/'portable.js').read_text(encoding='utf-8'))
    resources += '<template id="offlineCredits">'+''.join('<details><summary>'+n+'</summary><pre style="white-space:pre-wrap">'+html.escape(read(n))+'</pre></details>' for n in ['Midi-License.txt','Spleeter-license.txt','ORT-license.txt'])+'</template>'
    doc = doc.replace('<script src="stage.js',resources+'<script src="stage.js',1)
    def include(match):
        return script(read(match.group(1)))
    doc = re.sub(r'<script src="([a-zA-Z0-9_-]+\.js)(?:\?[^"]*)?"></script>',include,doc)
    doc = doc.replace('<head>',"""<head>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src blob:; style-src 'unsafe-inline'; img-src data: blob:; connect-src blob: data:; media-src blob: data:; object-src 'none'; base-uri 'none'; form-action 'none'">""",1)
    if '<script src=' in doc or '<link rel="stylesheet"' in doc:
        raise ValueError('External dependencies remain')
    tmp=OUT.with_suffix('.tmp')
    tmp.write_bytes(doc.encode('utf-8'))
    tmp.replace(OUT)
    print('Built', OUT, 'bytes', OUT.stat().st_size)
if __name__ == '__main__':
    build()
