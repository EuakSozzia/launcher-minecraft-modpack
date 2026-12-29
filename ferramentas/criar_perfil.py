"""Gera o perfil do pack (Mojang 1.20.1 + Forge, so enderecos oficiais) e instala em .minecraft/versions/<NOME>.
Nao toca em nenhum outro perfil. Uso: criar_perfil.py <instalador-do-forge.jar>"""
import json, os, pathlib, shutil, sys, urllib.request, zipfile, hashlib
mc = pathlib.Path(os.environ['APPDATA']) / '.minecraft'
pack = pathlib.Path(__file__).resolve().parent.parent / 'pack'
NOME = json.loads((pack / 'launcher.json').read_text(encoding='utf-8'))['perfil']
dest = mc / 'versions' / NOME
def pegar(u): return urllib.request.urlopen(u, timeout=60).read()

man = json.loads(pegar('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'))
e = next(x for x in man['versions'] if x['id'] == '1.20.1')
v = json.loads(pegar(e['url']))
forge = json.loads(zipfile.ZipFile(sys.argv[1]).read('version.json'))

def chave(l):
    p = l['name'].split(':'); return (p[0], p[1], p[3] if len(p) > 3 else '')
novas = {chave(l) for l in forge['libraries']}
v['libraries'] = forge['libraries'] + [l for l in v['libraries'] if chave(l) not in novas]
# Pelo nome, o TLauncher troca estas duas por versoes dele, que ficam num site fora do ar. Os arquivos sao os originais da Mojang.
for l in v['libraries']:
    if l['name'].startswith(('com.mojang:authlib:', 'com.mojang:patchy:')): l['name'] = l['name'].replace('com.mojang:', 'mojang:')
v['mainClass'] = forge['mainClass']
for k in ('game', 'jvm'): v['arguments'][k] += forge['arguments'].get(k, [])
g = v['arguments']['game']; i = g.index('${game_directory}')
g[i] = '${game_directory}/versions/' + NOME      # mods, saves e configs isolados no perfil
v['id'] = NOME; v['type'] = 'release'
txt = json.dumps(v, indent=2)
assert 'tlauncher' not in txt
(pack / 'perfil.json').write_text(txt, encoding='utf-8')

dest.mkdir(exist_ok=True); (dest / 'mods').mkdir(exist_ok=True)
shutil.copy2(pack / 'perfil.json', dest / f'{NOME}.json')
(dest / 'TLauncherAdditional.json').write_text(json.dumps(dict(activateSkinCapeForUserVersion=False, skipHashsumValidation=False,
    tlauncherVersion=0, source='local_version_repo', skinVersion=False)), encoding='utf-8')
jar = dest / f'{NOME}.jar'; c = v['downloads']['client']
if not jar.exists() or hashlib.sha1(jar.read_bytes()).hexdigest() != c['sha1']:
    b = pegar(c['url']); assert hashlib.sha1(b).hexdigest() == c['sha1']; jar.write_bytes(b)
lock = json.loads((pack / 'mods.lock.json').read_text(encoding='utf-8'))
for m in lock:
    p = m.get('pasta', 'mods'); (dest / p).mkdir(exist_ok=True); shutil.copy2(pack / p / m['arquivo'], dest / p / m['arquivo'])
for j in (pack / 'proprios').glob('*.jar'): shutil.copy2(j, dest / 'mods' / j.name)   # mods feitos por nos
sem = [l['name'] for l in v['libraries'] if not l.get('downloads', {}).get('artifact', {}).get('url')]
falta = [l['name'] for l in v['libraries'] if not (mc / 'libraries' / l['downloads']['artifact']['path']).exists() and 'natives-' not in l['name']]
print(dest, len(v['libraries']), 'bibliotecas; sem url:', sem, '; faltando no disco:', falta)
