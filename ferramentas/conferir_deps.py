"""Confere, sem abrir o jogo, se cada mod tem as dependencias obrigatorias, na versao pedida, e se ha ids repetidos."""
import json, zipfile, tomllib, pathlib, os, re, sys, io
sys.stdout.reconfigure(encoding='utf-8')
PERFIL = json.loads((pathlib.Path(__file__).resolve().parent.parent / 'pack/launcher.json').read_text(encoding='utf-8'))['perfil']
P = pathlib.Path(os.environ['APPDATA']) / '.minecraft/versions' / PERFIL / 'mods'
tem, deps, donos = {'minecraft': '1.20.1', 'forge': '47.4.10'}, [], {}
def num(s): return [int(x) for x in re.findall(r'\d+', s)]
def dentro(v, r):
    r = r.strip()
    if r in ('', '*'): return True
    if r[0] not in '[(': return True
    for lo_c, corpo, hi_c in re.findall(r'([\[(])([^\])]*)([\])])', r):
        partes = [x.strip() for x in corpo.split(',')]
        lo, hi = (partes[0], partes[-1]) if len(partes) > 1 else (partes[0], partes[0])
        a = not lo or num(v) > num(lo) or (lo_c == '[' and num(v) == num(lo))
        b = not hi or num(v) < num(hi) or (hi_c == ']' and num(v) == num(hi))
        if a and b: return True
    return False
def ler(z, nome, topo=True):
    ns = z.namelist()
    if 'META-INF/mods.toml' in ns:
        t = tomllib.loads(z.read('META-INF/mods.toml').decode('utf-8-sig'))
        mf = z.read('META-INF/MANIFEST.MF').decode('utf-8', 'replace') if 'META-INF/MANIFEST.MF' in ns else ''
        m = re.search(r'Implementation-Version: (\S+)', mf)
        for x in t.get('mods', []):
            ver = str(x.get('version', '')); ver = m.group(1) if '${' in ver and m else ver
            tem[x['modId']] = ver
            if topo: donos.setdefault(x['modId'], []).append(nome)
        for k, l in t.get('dependencies', {}).items():
            deps.extend((k, d['modId'], str(d.get('versionRange', ''))) for d in l if d.get('mandatory'))
    for n in ns:
        if n.startswith('META-INF/jarjar/') and n.endswith('.jar'): ler(zipfile.ZipFile(io.BytesIO(z.read(n))), n, False)
js = sorted(P.glob('*.jar'))
for j in js: ler(zipfile.ZipFile(j), j.name)
ruim = [(a, b, r, tem.get(b)) for a, b, r in deps if b not in tem or not dentro(tem[b], r)]
print(len(js), 'arquivos;', len(deps), 'dependencias; problemas:', ruim, '; repetidos:', {k: v for k, v in donos.items() if len(v) > 1})
