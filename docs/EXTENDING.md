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
