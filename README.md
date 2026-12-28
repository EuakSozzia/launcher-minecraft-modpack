# Launcher de modpack para servidor de amigos

Launcher para Windows que deixa um grupo de amigos com os mesmos mods e abre o jogo com um clique. Feito em Electron, para Minecraft 1.20.1 com Forge.

![Tela inicial](docs/inicio.png)

## O que ele faz

- Baixa os mods do Modrinth, confere cada arquivo e conserta os que estiverem quebrados.
- Mostra se o servidor está online e quem está jogando.
- Traz teclas, texturas e shader já ajustados, sem mudar o que o jogador escolheu.
- Pode instalar o Radmin VPN e entrar na rede do grupo sozinho (opcional).
- Usa o TLauncher instalado no computador para abrir o jogo, sem modificá-lo.

O pack incluído é só um exemplo pequeno. Troque pelos mods do seu grupo.

## Antes de começar

Você precisa de Windows, [Node.js](https://nodejs.org) 22 ou mais novo e [Python](https://www.python.org) 3.11 ou mais novo.

Quem for jogar precisa do TLauncher e do Forge 1.20.1-47.4.10. Se faltar o Forge, o launcher abre a página oficial.

## Como rodar

```powershell
npm install
python ferramentas/resolver_mods.py
npm start
```

O segundo comando baixa a versão mais nova de cada mod e refaz `pack/mods.lock.json`.

## Como deixar com a sua cara

| O que mudar | Onde |
|---|---|
| Nome do servidor e textos da aba Mods | `pack/launcher.json` |
| Lista de mods | `pack/mods.json`, depois rode `resolver_mods.py` |
| Teclas, texturas e shader | `pack/ajustes.json` |
| Opções do jogo na primeira instalação | `pack/options.txt` |
| Novidades | `pack/novidades.json` |
| Nome do programa e do instalador | `package.json` |
| Ícone e cenário | `build/icon.png`, `src/ui/icone.png` e `src/ui/cena.js` |
| Mods feitos por você | jars em `pack/proprios/` |

- Escolha `perfil` antes de distribuir. Mudar depois cria outra pasta de jogo, e cada pessoa começa sem os mundos e ajustes antigos. Mude também em `pack/perfil.json`: o valor de `id` e o fim de `--gameDir`.
- Para mudar algo de quem já joga, aumente `versao` em `ajustes.json`.
- A aba Skin fica escondida. Ela só aparece com `arquivoSkin` preenchido e um mod seu que leia esse arquivo dentro do jogo.

## Rede do Radmin (opcional)

Quem hospeda abre `Criar-rede-e-instalador.cmd`. Ele cria a rede, salva `pack/rede.json` e gera o instalador.

**A senha da rede fica em texto puro nesse arquivo e dentro do instalador.** O `.gitignore` já impede que o arquivo suba para o Git. Mande o instalador só para quem vai jogar.

## Gerar o instalador

```powershell
npm run instalador
```

O arquivo sai na pasta `saida`. Ele não tem assinatura digital, então o Windows pode mostrar um aviso ao abrir.

## Testes

```powershell
npm test
npx electron test/visual.js C:\pasta-de-teste
```

Rode `resolver_mods.py` antes. O segundo comando abre o launcher de verdade e salva fotos; ele apaga `mc` e `dados` dentro da pasta indicada.

## Avisos

Projeto independente, sem ligação com Mojang, Microsoft, Forge, Modrinth, TLauncher ou Radmin. Os mods pertencem aos seus autores e são baixados do Modrinth; nenhum vem neste repositório. As fontes Alegreya Sans e Grenze Gotisch usam a licença OFL, em `src/ui/fontes`.

O código usa a [licença MIT](LICENSE).
