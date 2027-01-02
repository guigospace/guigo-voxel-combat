# guigo-voxel-combat

Sistema de batalha em terceira pessoa para jogos voxel em Three.js: tempo real, rápido, modular e personalizável. É um package TypeScript, uma skill e
um servidor MCP. Usa [guigo-voxel-engine](https://github.com/guigospace/guigo-voxel-engine),
[guigo-voxel-character-creator](https://github.com/guigospace/guigo-voxel-character-creator) para pessoas,
[guigo-voxel-creature-creator](https://github.com/guigospace/guigo-voxel-creature-creator) para criaturas e, para cenários,
[guigo-voxel-world-creator](https://github.com/guigospace/guigo-voxel-world-creator).

## Jogar a arena

```powershell
npm install
npm run dev
```

Abra `http://localhost:5178/arena/`, escolha até duas armas, magias, aliados e adversários. A tecla `K` abre o painel para ajustar a câmera e a linha em volta dos personagens durante a luta. Em `/lab/` dá para ver cada animação quadro a quadro.

## Usar em um jogo

Instale junto com os outros pacotes. Eles não estão no npm, então instalar só este dá erro:

```powershell
npm install github:guigospace/guigo-voxel-combat#v0.1.0 github:guigospace/guigo-voxel-character-creator#v0.5.1 github:guigospace/guigo-voxel-creature-creator#v0.2.0 github:guigospace/guigo-voxel-engine#v0.4.1 github:guigospace/guigo-voxel-rig#v0.4.0 three@0.187.0
```

Para ligar o combate ao seu jogo, siga o [guia de integração](skills/voxel-combat/references/game-integration.md) (em inglês).

## O que vem pronto

- **Combate:** combos sem recompensa para spam, golpes pesados e arco com barra de carga, esquiva em salto, parry com hierarquia de armas, quebra de guarda, trava de mira, ataques no ar, furtividade,
  stamina e mana.
- **10 armas medievais** e **174 ataques** reutilizáveis. O mesmo ataque serve para uma pessoa, um lobo ou um dragão, porque dano e alcance são relativos a quem usa.
- **30 inimigos**, dois deles chefes, em **20 encontros** e um campo de tiro: bandidos, cavaleiros, atiradores, orcs, feiticeiros, lobos, serpentes, aves, kraken e dragões.
- **Armas de fogo:** pistola, submetralhadora, fuzil, escopeta, rifle de precisão, lança-míssil e minigun, com munição, recarga, coice, dispersão, tiro na
  cabeça, quatro miras (duas com luneta) e troca entre duas armas. Dá para atirar andando, agachado e deitado.
- **Primeira ou terceira pessoa:** com arma de fogo, a tecla `P` alterna entre as duas a qualquer momento, também na cobertura, deitado e a cavalo.
- **Cobertura:** você encosta em qualquer parede baixa ou alta, sai para atirar e volta. Os atiradores inimigos fazem o mesmo: cada um acha o seu
  esconderijo, eles se espalham para cercar você e recarregam escondidos.
- **Granada:** segure para mirar, solte para lançar. O arco, o ponto de queda e a área da explosão aparecem antes, em vermelho se alguém for atingido.
- **Montaria:** cavalos, lobo e águia, com vida e fôlego próprios. Você cavalga, salta cercas, atropela, luta e atira da sela, e cai se levar um golpe forte ou se o
  cavalo morrer. Dá para esquivar na sela e usar a sua habilidade e o ataque combinado a cavalo. Assobie e ele vem. Cada aliado pode ter o seu: monta com você, galopa ao lado e luta da sela.
  Além dos cavalos, há um lobo gigante, que morde sozinho e luta ao seu lado quando você desce, e uma águia gigante, que voa: suba, paire, mergulhe sobre alguém ou salte dela golpeando.
  Os inimigos também cavalgam: espadachins, lanceiros, arqueiras e batedoras. Quem está a pé rola para fora do caminho de um galope, ou firma a lança contra ele.
- **Aliados:** até três companheiros lutam sozinhos ao seu lado, entre seis papéis: Guardião, Duelista, Assassino, Atirador, Curandeiro e Mago. Cada um tem cinco
  habilidades, com uma ativa por vez, que você dispara por atalho; você também tem a sua. Os inimigos escolhem quem atacar pela ameaça, e quem cai pode ser levantado. Você pode passar a jogar com qualquer um do grupo no meio da luta, com câmera lenta para escolher, e dar táticas ao grupo todo: focar, dividir, reagrupar, segurar posição, flanquear, fogo de cobertura ou emboscada. Cada aliado também segue até três regras "se… então…" que você escolhe. Jogadas boas enchem a barra do ataque combinado: um aliado abre a guarda e você finaliza, de um jeito para cada par de papéis.
- **Magia:** cinco fios, cada um com um debuff no inimigo e um buff em você, e dez ressonâncias. Veja [docs/MAGIC.md](docs/MAGIC.md).
- **Grupo com armas de fogo:** mais seis papéis (Assalto, Suporte, Batedor, Franco-atirador, Médico e Demolidor), com cinco habilidades cada. Eles se protegem, cercam o inimigo, jogam granada e fumaça e arrastam quem caiu para longe dos tiros.
  Tiros que passam perto deixam qualquer um acuado. A cura é por curativos, e a vida tem blocos. No menu da arena, "Grupos prontos" monta tudo com um clique.
- **Visão tática:** um botão mostra a luta de cima, quase parada, para dar ordens a um aliado, a vários ou a todos: mover, atacar, flanquear, prender, granada, esperar e outras, em sequência ou ao seu sinal. Antes de confirmar, bonecos mostram onde cada um vai ficar, o caminho e em quem vai atirar. No controle, uma ordem de ataque são três toques: quem, em quem, confirmar.
- **Apresentação:** animações, câmera, rastros, partículas, som e interface; teclado e mouse, controle e toque.
- **Botões:** uma janela para trocar teclas e botões do mouse, inclusive os laterais. As dicas na tela acompanham a escolha.
- **Armas a qualquer momento:** Tab abre a lista e troca a que está na mão ou a guardada, sem recomeçar a luta.

## Usar no seu jogo

| Entrada | Conteúdo |
|---|---|
| `guigo-voxel-combat` | regras, ataques, armas, magias, inimigos e inteligência, sem Three.js |
| `/three` | corpos animados, câmera, efeitos, som e interface |
| `/input` | teclado e mouse, controle e toque |
| `/scenery` | chão, paredes e linha de visão de um cenário do world-creator |
| `/node` | servidor MCP |

O exemplo completo é [app/arena/main.ts](app/arena/main.ts). Nele, "Mapa aberto, sem inimigos" serve para cavalgar, testar armas e ajustar a câmera. Para criar ataques, armas, inimigos, efeitos e magias, veja
[docs/EXTENDING.md](docs/EXTENDING.md).

## Skill e MCP

O repositório é um plugin do Claude Code: traz a skill `voxel-combat` e o servidor MCP, que consulta o catálogo, cria conteúdo, simula lutas para
equilibrar e exporta. As mesmas funções existem na linha de comando:

```powershell
node bundle/cli.mjs simulate wolf:3 --weapon spear --runs 20
```

## Desenvolvimento

```powershell
npm test
npm run typecheck
npm run build
npm run build:bundle
```

Rode `build:bundle` depois de mudar as regras ou o conteúdo: a skill e o MCP usam esse arquivo. O código e os comentários são em inglês; a documentação
para pessoas é em português. O plano original está em [docs/PLAN.md](docs/PLAN.md).
