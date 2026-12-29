"""Resolve os mods do pack (com dependencias) no Modrinth, baixa e grava pack/mods.lock.json."""
import json, urllib.request, urllib.parse, hashlib, sys, pathlib
from concurrent.futures import ThreadPoolExecutor
sys.stdout.reconfigure(encoding='utf-8')
RAIZ = pathlib.Path(__file__).resolve().parent.parent / 'pack'
API = 'https://api.modrinth.com/v2/'
# pack/mods.json: nomes que aparecem no endereco de cada mod no Modrinth. Shader e texturas vao em outras pastas do jogo.
LISTA = json.loads((RAIZ / 'mods.json').read_text(encoding='utf-8')); MODS = LISTA['mods']
FIXAS = LISTA.get('versoes', {})   # mods presos numa versao, ex.: a mais nova pede um Forge mais novo que o nosso
OUTROS = {n: p for p in ('resourcepacks', 'shaderpacks') for n in LISTA.get(p, [])}
for p in ('mods', 'resourcepacks', 'shaderpacks'): (RAIZ / p).mkdir(exist_ok=True)
# --so-novos: quem ja esta no pack fica na versao em que esta
ATUAIS = {k: m for m in json.loads((RAIZ / 'mods.lock.json').read_text(encoding='utf-8')) for k in (m['id'], m['slug'])} if '--so-novos' in sys.argv else {}

def baixar(u):
    r = urllib.request.Request(u, headers={'User-Agent': 'pack-resolver/1.0'})
    return urllib.request.urlopen(r, timeout=60).read()
def api(c): return json.loads(baixar(API + c))
F = urllib.parse.quote('["forge"]'); V = urllib.parse.quote('["1.20.1"]')

def escolher(pid, pasta='mods', fixa=None):
    vs = api(f'project/{pid}/version?game_versions={V}' + (f'&loaders={F}' if pasta == 'mods' else ''))
    if not vs: return None
    if fixa: return next((v for v in vs if v['version_number'] == fixa), None)
    # prefere release; se so houver beta/alpha, usa a mais nova
    return next((v for v in vs if v['version_type'] == 'release'), vs[0])

def garantir(m):
    dest = RAIZ / m['pasta'] / m['arquivo']
    if dest.exists() and hashlib.sha512(dest.read_bytes()).hexdigest() == m['sha512']: return
    b = baixar(m['url']); assert hashlib.sha512(b).hexdigest() == m['sha512'], m['arquivo']; dest.write_bytes(b)

def tratar(item):
    """Resolve e baixa um mod. Roda em paralelo; devolve (registro, dependencias, avisos)."""
    pid, motivo = item
    if pid in ATUAIS: garantir(ATUAIS[pid]); return ATUAIS[pid], [], []
    p = api('project/' + pid)
    pasta = OUTROS.get(p['slug'], 'mods'); (RAIZ / pasta).mkdir(exist_ok=True)
    v = escolher(p['id'], pasta, FIXAS.get(p['slug']))
    if not v: return None, [], [f"!! sem versao: {p['slug']} ({motivo})"]
    f = next((x for x in v['files'] if x['primary']), v['files'][0])
    dest = RAIZ / pasta / pathlib.PurePath(f['filename']).name
    if not (dest.exists() and hashlib.sha512(dest.read_bytes()).hexdigest() == f['hashes']['sha512']):
        b = baixar(f['url'])
        assert hashlib.sha512(b).hexdigest() == f['hashes']['sha512'], f['filename']
        dest.write_bytes(b)
    deps = [(d['project_id'], 'dependencia de ' + p['title']) for d in v['dependencies']
            if d['dependency_type'] == 'required' and d['project_id'] and pasta == 'mods']
    avisos = [f"   {p['slug']} e incompativel com {d['project_id']}" for d in v['dependencies'] if d['dependency_type'] == 'incompatible']
    return dict(slug=p['slug'], id=p['id'], titulo=p['title'], descricao=p['description'], icone=p['icon_url'],
        versao=v['version_number'], tipo=v['version_type'], motivo=motivo, cliente=p['client_side'], servidor=p['server_side'],
        arquivo=dest.name, pasta=pasta, url=f['url'], sha512=f['hashes']['sha512'], tamanho=f['size']), deps, avisos

lock, fila, vistos = [], [(m, 'escolhido') for m in [*MODS, *OUTROS]] + [(m['id'], '') for m in {x['id']: x for x in ATUAIS.values()}.values() if m['motivo'] != 'escolhido'], set()
with ThreadPoolExecutor(8) as ex:
    while fila:  # uma rodada por nivel de dependencia
        rodada, fila = fila, []
        for m, deps, avisos in ex.map(tratar, rodada):
            for a in avisos: print(a)
            if not m or m['id'] in vistos: continue
            vistos.add(m['id']); lock.append(m)
            print(f"{m['slug']:36}{m['versao']:28}{m['tipo']:8}{m['motivo']}")
            fila += [d for d in deps if d[0] not in vistos and d[0] not in {x[0] for x in fila}]
(RAIZ / 'mods.lock.json').write_text(json.dumps(lock, ensure_ascii=False, indent=1), encoding='utf-8')
print(len(lock), 'mods,', round(sum(m['tamanho'] for m in lock) / 1e6), 'MB')
for velho in {p.name for p in (RAIZ / 'mods').glob('*.jar')} - {m['arquivo'] for m in lock}:
    (RAIZ / 'mods' / velho).unlink(); print('removido do pack:', velho)
