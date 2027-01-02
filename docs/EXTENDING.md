# Como estender

Há três níveis, do mais simples ao mais livre. Comece pelo primeiro que resolver.

| Nível | Para quê | Onde |
|---|---|---|
| 1. Dados | ataques, armas, efeitos e inimigos sem código | `combat-content.json`, pelo MCP ou à mão |
| 2. Registros | reações, magias, comportamentos e passos novos | TypeScript, com `register` |
| 3. Módulos | trocar câmera, interface, animação ou regras | ouvir `world.events` ou usar seu próprio módulo |

## 1. Dados

```json
{
  "version": 1,
  "attacks": [
    { "id": "mordida_rato", "mold": "swing", "params": {
      "motion": "bite", "windup": 0.45, "recovery": 0.5, "range": 1.2, "angle": 70, "damage": 0.8, "lunge": 0.6,
      "extra": { "telegraph": "parry", "ai": { "min": 0, "max": 1.6, "cooldown": 1.5 } } } }
  ]
}
```

```ts
import { loadContent } from 'guigo-voxel-combat';
import content from './combat-content.json';
loadContent(content);   // confere tudo antes; se houver erro, nada é registrado e a mensagem lista cada problema
```

Usar um id que já existe troca a definição do pacote só no seu jogo.

**Moldes de ataque:** `swing`, `thrust`, `flurry`, `slam`, `charge`, `leap`, `shot`, `barrage`, `breath`, `quake`, `ground`, `vortex`. Os
parâmetros de cada um estão em [attacks.md](../skills/voxel-combat/references/attacks.md).

## 2. Registros

**Combinar um ataque pronto com outro passo:**

```ts
import { attacks, combine, leap, shockwaveStep } from 'guigo-voxel-combat';

attacks.register(combine(
  leap('salto_sismico', { windup: 1, air: 0.7, height: 2.5, distance: 7, radius: 2, damage: 2 }),
  shockwaveStep({ damage: 1, radius: 6, speed: 7 }),
));
```

**Um golpe com barra:** acrescente `charge: { seconds: 0.8 }` em `extra`. Com `draw: { damage: 0.3, speed: 0.4 }`, soltar antes também dispara, com essa parte do
dano e da velocidade quando a barra está vazia. `mana: 5` faz o golpe gastar mana. Inimigos soltam sozinhos quando a barra enche.

**Um passo novo**, que qualquer ataque passa a poder usar:

```ts
import { registerStep } from 'guigo-voxel-combat';

declare module 'guigo-voxel-combat' {
  interface StepTypes { roubarMana: { amount: number; range: number } }
}
registerStep('roubarMana', {
  start({ world, attacker, step }) {
    const alvo = attacker.lock;
    if (!alvo) return;
    const levou = Math.min(alvo.mana, step.amount);
    alvo.mana -= levou; world.addMana(attacker, levou);
  },
});
```

**Um efeito com reação:**

```ts
effects.register({
  id: 'espinhos', name: 'Espinhos', kind: 'buff', tags: ['espinhos'], duration: 8,
  onHurt: ({ world, owner }, golpe) => world.damage(golpe.attacker, golpe.damage * 0.3, owner),
});
```

**Um comportamento:** `registerBrain('meu', (definicao) => ({ think(world, eu, dt) { … } }))`. Ele só escreve em `eu.intent`, trava a mira com
`world.setLock` e chama `eu.press`. Assim segue as mesmas regras do jogador. Para ajustar um que já existe, use `brainOptions`.
Um atirador novo precisa de uma arma com `gun`, de ataques como `gun_burst` e de `brain: 'gunner'`.

**Uma arma a partir de outra:** `weapons.extend('sword1H', { id: 'florete', name: 'Florete', stats: { tier: 1, power: 9, reach: 1.2 } })`. O campo
`stats` é trocado inteiro, então repita o que quiser manter.

**Uma arma de fogo a partir de outra:** o campo `gun` também é trocado inteiro.

```ts
import { sights, weapons } from 'guigo-voxel-combat';

const fuzil = weapons.get('rifle');
sights.register({ id: 'luneta2x', name: 'Luneta 2×', fov: 26, time: 0.22, spread: 0.6, scope: { sway: 0.15 } });
weapons.extend('rifle', { id: 'carabina', name: 'Carabina', gun: { ...fuzil.gun!, magazine: 20, rate: 6, sights: ['iron', 'luneta2x'] } });
```

O jogador carrega várias armas com `world.spawn({ loadout: [{ weapon: fuzil }, { weapon: espada, offhand: escudo }] })`.

**Uma granada nova:**

```ts
import { grenades } from 'guigo-voxel-combat';

grenades.register({ id: 'forte', name: 'Granada forte', carry: 2, range: 16, radius: 5, damage: 90, guard: 80, gravity: 18, look: 'grenade' });
```

Quem carrega nasce com `world.spawn({ grenades: 2, grenade: 'forte' })`.

## 3. Módulos

- **Câmera:** abra o painel, ajuste jogando e copie o resultado para o código.

```ts
import { CameraTuner, FollowCamera, loadCameraOptions } from 'guigo-voxel-combat/three';

const follow = new FollowCamera(camera, arena, loadCameraOptions('meu-jogo'));   // ou { distance: 4, gunShoulder: 0.8 }
const painel = new CameraTuner(follow, { container: document.body, storage: 'meu-jogo' });
input.onView = (acao) => { if (acao === 'camera') painel.open = !painel.open; };
```

- **Primeira pessoa:** só com arma de fogo na mão. Com outras armas, ou derrubado, a câmera vai para trás e volta sozinha.

```ts
input.onView = (acao) => { if (acao === 'view') follow.toggleView(); };          // ou follow.view = 'first'
// a cada quadro, depois da câmera: troca o corpo pelos braços
follow.update(dt, player); actorOf(player)?.look?.(follow.eye, dt);
```

  Quando o jogador passa para outro personagem, chame `look(null, 0)` no anterior. A posição de cada arma na tela fica em `VIEW_HOLDS`; altura dos olhos, campo de visão e balanço, no painel da câmera.

- **Botões:** a janela troca teclas e botões do mouse, guarda a escolha e atualiza as dicas da tela.

```ts
import { ControlsPanel, loadBindings } from 'guigo-voxel-combat/input';

Object.assign(input.bindings, loadBindings('meu-jogo-teclas')); input.rebind();
const botoes = new ControlsPanel(input, { container: document.body, storage: 'meu-jogo-teclas' });
botoes.open = true;
```

- **Troca de armas no meio do jogo:** `world.equip(player, { weapon, offhand }, lugar)` muda o que se carrega. Devolve `false` no meio de um golpe ou de uma
  queda: tente de novo no quadro seguinte. A janela `Arsenal` (em `/three`) mostra a lista; ligue-a à ação `arsenal`, a tecla Tab.
- **Regras gerais:** mude `RULES` (janela do parry, tabela de hierarquia, desequilíbrio, guarda, tempos).
- **Armas de fogo:** mude `GUN_RULES` (dispersão por postura, munição por inimigo, tempos de deitar e trocar).
- **Lutas em grupo:** mude `BRAIN_RULES` (`meleeTokens`, `attackGap`, `crowdPause`, `fromBehind`).
- **Cobertura:** mude `COVER_RULES`. Se o cenário mudar durante o jogo (uma parede cai, uma porta abre), chame `forgetCover(arena)`. Para testes, `boxArena([{ x, z, w, d, h }])`
  cria um campo com blocos.
- **Regras extras:** `world.use({ start(world) { … }, update(world, dt) { … } })`.
- **Aparência e som:** ouça `world.events` (`hit`, `parry`, `guardBreak`, `resonance`…). Nada visual precisa mexer na simulação.
- **Cenário:** qualquer objeto com `floor`, `pushOut` e `clear` serve de arena.

## Conferir e equilibrar

```powershell
npx guigo-voxel-combat simulate wolf:2 --weapon sword1H --policy defensive
```

O resultado traz vitórias, tempo, dano e o desempenho de cada ataque. O jogador simulado é simples. A arena é plana, ou um campo com coberturas
quando há atiradores (`gunner`): serve para comparar números, e a
diversão se confere jogando. Com a mesma semente (`--seed`), o resultado é o mesmo.

## Usar com a IA

O plugin junta a skill e o servidor MCP num arquivo só (`bundle/cli.mjs`), sem `npm install`:

```powershell
claude --plugin-dir caminho\para\guigo-voxel-combat
```

O conteúdo criado fica em `combat-content.json`, na pasta do jogo. Depois de mudar o código do pacote, gere tudo de novo com `npm run build:bundle`.

## Aliados

Três registros: `roles` (quem são), `postures` (como lutam) e `abilities`. Uma habilidade é um ataque comum, com os mesmos passos, mais recarga e alcance:

```ts
import { abilities, hitOf, Party, roles } from 'guigo-voxel-combat';

abilities.register({
  id: 'mage_spark', role: 'mage', name: 'Centelha', description: 'Explode em volta do alvo.', cooldown: 10, aim: 'enemy', range: 14,
  attack: { id: 'mage_spark', name: 'Centelha', motion: 'cast', windup: 0.3, active: 0.1, recovery: 0.4, stamina: 0, steps: [
    { do: 'zone', time: 0, place: 'target', zone: { radius: 2, duration: 0.1, look: 'lightning', hit: { ...hitOf({ damage: 2, kind: 'magic' }), power: 10 } } },
  ] },
});
const party = new Party(world, player);
party.add('mage', { ability: 'mage_spark', posture: 'aggressive' });
party.order(0);                       // o primeiro aliado usa a habilidade
party.setPosture(0, 'defensive');
```

Para trocar de personagem, crie `const troca = new PartySwitcher(party, input)`, chame `world.update(dt * troca.update(dt))` depois de `input.update(dt)`, passe `switcher: troca` ao `CombatHud`
e ouça `control`. A câmera lenta (`SlowMotion`, números em `SLOW_RULES`) também serve sozinha. `ARMS` diz como a IA luta com cada arma: inclua as suas.

Táticas são dados: `tactics.register({ id, name, description, icon, focus | spread | around, leash, range })`; `flank`, `suppress`, `ambush` e `cooldown` também são opções; as oito primeiras vão para a roda, e `party.command(id)` usa qualquer uma (evento `tactic`).

Ordens: `party.assign('move', { who: [aliado], at, queue, signal })` devolve `{ who, reason }`: quem aceitou, ou por que ninguém aceitou. Sem `who`, vale para todos. `party.stay()`, `setFire(quem, 'free' | 'return' | 'hold')`, `recall()` e `go()` (dá o sinal) completam. Ordens novas entram no registro `orders`; o evento é `order` (`given`, `done`…).

Previsão: `foreseeTactic(party, 'pincer', { target, at })` e `foreseeOrder(party, 'flank', { who, target })` devolvem `{ moves, areas, ends }` sem mudar nada, ou `null` se ninguém puder. `command` e `assign` mandam os aliados para os mesmos abrigos.

Visão tática pronta: `createCommandMode({ party, input, camera, scene, element, container, actors, yaw, hud })`, de `/three`. A cada quadro: `const tempo = dt * visao.update(dt)` depois de `input.update(dt)`, e `visao.draw(dt)` depois da câmera e dos corpos. Chame `visao.toggle()` quando `input.onView` receber `command`. Os textos estão em `COMMAND_TEXT`, os números em `VIEW_RULES` e `COMMAND_INPUT`. Para outra interface, use só `CommandView`, que não depende de Three.js.

Ataque combinado: `party.union.strike(aliado?)`, com a barra em `party.union.value` (0 a 1). O que cada papel faz está no registro `duos`, com o id do papel: `{ id, name, opener, finisher }`, e cada parte tem um ataque comum. Um papel sem registro usa o do Duelista. `DUO_RULES` tem os ganhos da barra; os eventos são `union` (encheu) e `duo` (`start`, `finish`, `end`).

Armas de fogo: os papéis `assault`, `support`, `scout`, `sniper`, `medic` e `demolisher` usam `kit` (`grenades`, `smokes`, `bandages`, `sidearm`) e `aid` (rapidez para curar e levantar). Para a vida em blocos, crie o jogador com `blocks: 4, bandages: 2, smokes: 1`: os aliados seguem o líder. Os números estão em `PRESSURE_RULES`, `AID_RULES`, `SQUAD_RULES` e `GUN_RULES.flank`.
Num ataque, `projectile.pressure` diz quanto a bala pressiona, `ghost` atravessa paredes, `zone.smoke` é fumaça, `zone.trigger` é armadilha, `free` não gasta munição e `arc` dispensa linha de tiro. Granadas novas aceitam `zone`. Nas táticas, `for: 'guns' | 'blades'` escolhe a roda. Eventos: `pinned`, `aid` e `callout` (as frases ficam em `CALLOUTS`).

Regras de aliados: `party.setRules(0, [{ when: 'group_hurt', then: 'ability' }])`. As partes são dados nos registros `conditions` (`find` devolve quem achou, `true` ou `false`) e `responses` (`act` devolve `false` quando não dá agora, e a próxima regra tem a vez). `ruleFits` diz se combinam e `RULE_ADVICE` tem a sugestão de cada papel.

Um inimigo com `boss: true` cresce com o grupo: `PARTY_RULES.boss` diz quanto por aliado, e `group: { health, guard, power }` muda isso para ele. Em `brainOptions`, `outnumbered` encurta as pausas quando está cercado, `restless` é a chance de mudar de alvo depois de um ataque e `reinforce` é o ataque que chama ajuda a cada fase.

- `power: 10` no golpe faz o dano não depender da arma na mão: `damage: 1` vale 10 pontos.
- `aim: 'self'` com `near: 2` faz o aliado chegar a 2 m de um inimigo antes de usar.
- Passos novos, úteis em qualquer ataque: `mend`, `taunt`, `gather`, `chain`, `execute` e `forgotten`.
- O que cada papel prefere atacar fica em `taste`; o peso da ameaça, em `BRAIN_RULES.threatMetres` e no atributo `threat`; o ritmo do grupo, em `partyTokens` e `partyGap`.

## Montarias

`mounts` é o registro. Parta de uma que existe e mude o que quiser:

```ts
import { mounts, spawnMount } from 'guigo-voxel-combat';

mounts.extend('horse', {
  id: 'pony', name: 'Pônei',
  trot: 3.8, gallop: 6.5,        // m/s
  turn: [3.8, 2.2],              // radianos por segundo, parado e no galope: menor abre mais a curva
  jump: 0.9,                     // metros
  trample: { damage: 10, guard: 30, push: 4, speed: 5 },   // speed: a partir de quando derruba
});
spawnMount(world, 'pony', { x: 2 }, { owner: player });
```

- O corpo `horse` é deste pacote e anda sem clipes: as patas pisam conforme a distância percorrida, a passo, trote ou galope (`GAITS`). Em `body.config`:
  `build` (`light`, `sturdy`, `heavy`), `fur`, `coat` (`plain`, `pinto`, `dapple`), `socks`, `blaze`, `feathers`, `mane`, `maneColor`, `barding`, `cloth` e `trim`.
- `body` também aceita qualquer corpo do criador de criaturas que tenha o encaixe `costas`; a sela é posta sozinha. Ao mudar a escala, ajuste também `height`,
  `radius`, `back` (do chão à sela) e `seat.height` (onde ficariam os pés de quem monta, em pé na sela).
- `RIDE_RULES` guarda o que vale para todas: distância para montar, custo do galope, bônus de dano com a velocidade, parte do dano que o cavalo recebe e
  dano da queda.
- `party.add('guardian', { mount: 'horse' })` ou `party.giveMount(aliado, 'pony')` dá uma montaria a um aliado. Ele segue o líder; `party.ride(quem, true | false | null)` decide por ele, e `null` devolve a decisão ao líder.
- Qualquer inteligência de luta (`FighterBrain`, `GunnerBrain`) sabe cavalgar: basta o combatente estar montado. As distâncias ficam em `SADDLE_RULES`.
- Um inimigo com `mount: 'raid_horse'` já chega montado, com o cavalo do lado dele. `spawnEnemy` cuida de tudo.
- Em `tags` de um ataque: `saddle` só sai a cavalo, e `brace` é o golpe que firma contra quem vem a galope (nunca é escolhido fora disso; use `weight: 0`).
- `CHARGE_RULES` diz com que antecedência e com que frequência quem está a pé reage a um galope, e quando quem caiu volta ao cavalo. `RIDE_RULES.lead` é quanto as inteligências antecipam o tiro em quem cavalga.
- `strike` faz a montaria morder sozinha quem está na frente. `loyal: true` faz ela seguir e defender o dono a pé. `hop` muda o pulo da esquiva. `voice` escolhe os sons (`horse`, `wolf`, `bird`, `dragon`).
- `fly: { speed, climb, dive, ceiling, cost }` faz a montaria voar. Quem a conduz usa `intent.rise` (1 sobe, -1 desce). `mount.ride.aloft` diz se está no ar e `heightOf(world, c)` a altura. O corpo precisa do clipe `Fly`; `Glide` é opcional.
- A altura de voo das inteligências fica em `SADDLE_RULES.above`, e `cruise` diz a altura fora da luta. O ataque `stone_throw` é o que usam a pé contra quem voa.
- `seated(ataque)` diz se uma habilidade sai da sela. As outras (`lunge`, salto, giro) começam com `vault`, um salto do cavalo.
- Efeitos com `moveSpeed`, `noMove` ou `noJump` em quem cavalga valem também para o cavalo. Para mover alguém com uma magia, mova `bodyOf(alvo)`: é o cavalo, se houver um.
- `RIDE_RULES.hop` e `hopCost` ajustam a esquiva na sela. Arma grande que atravessa o pescoço do cavalo: `saddle` em `GUN_POSES`.
- Da sela, só saem golpes sem salto, giro ou chute. Uma arma precisa ter pelo menos um golpe leve assim.
