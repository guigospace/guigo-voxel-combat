# Magia: a Trama

> Implementada inteira: cinco fios, dez efeitos e dez ressonâncias, em `src/magic/`.

**Magia prepara, arma conclui.** Nenhuma magia é um projétil de dano. Cada uma muda uma regra da luta (peso, tempo, percepção, ligação, fôlego), e o
ganho grande vem de aproveitar essa mudança com a arma.

## 1. Cada fio tem dois lados

São cinco **fios**. Tocar no botão lança no **alvo** (debuff); segurar lança em **você** (buff). São dez efeitos com poucos botões, o que cabe no celular.

| Fio | No inimigo | Em você |
|---|---|---|
| **Peso** | **Pesado:** esquiva curta, não pula, a arma dele perde 1 nível na hierarquia | **Lastro:** sua arma ganha 1 nível e golpes leves não interrompem você |
| **Eco** | **Memória:** 30% do dano recebido em 4 s volta de uma vez no fim | **Repique:** seus próximos 3 golpes se repetem 0,4 s depois, com metade do dano |
| **Véu** | **Cego:** perde você de vista e ataca onde você estava | **Oculto:** invisível até atacar, com passos silenciosos |
| **Laço** | **Atado:** preso ao inimigo mais próximo; os dois dividem dano e atordoamento | **Fisgada:** um fio até o alvo; o mais leve dos dois é puxado |
| **Fôlego** | **Exausto:** stamina volta pela metade e defender custa o dobro | **Fervor:** por 6 s, acertar devolve stamina e um pouco de vida |

Todos usam o que o combate já tem. *Lastro* deixa uma adaga aparar uma espada como igual, *Exausto* abre caminho para quebrar a guarda e *Cego* permite um
ataque furtivo no meio da luta.

## 2. Ressonância

Um alvo com **dois debuffs diferentes** entra em ressonância. O próximo golpe pesado, aéreo, furtivo ou finalizador consome os dois e dispara o efeito do par:

| Par | Efeito |
|---|---|
| Peso + Eco | **Colapso:** o dano guardado estoura em área e puxa quem está perto |
| Peso + Véu | **Queda:** o alvo desaba no chão |
| Peso + Laço | **Âncora:** todos os atados são arrastados para o mesmo ponto |
| Peso + Fôlego | **Esmagar:** grande dano na guarda |
| Eco + Véu | **Duplo:** surge uma cópia sua que atrai os inimigos |
| Eco + Laço | **Ricochete:** o golpe se repete em todos os atados |
| Eco + Fôlego | **Refluxo:** você recupera a stamina gasta nos últimos 3 s |
| Véu + Laço | **Pânico:** os atados atacam uns aos outros por 3 s |
| Véu + Fôlego | **Torpor:** o alvo para; o próximo golpe conta como furtivo |
| Laço + Fôlego | **Dreno:** você se cura por cada inimigo atado |

Exemplo: *Atado* em dois guardas, *Memória* em um deles, combo de espada e golpe pesado. O **Ricochete** repete o golpe no outro.

## 3. Mana e ritmo

- **Lutar bem gera mana:** acerto +3, esquiva por um triz +10, parry +15, de um total de 100. A recuperação passiva é lenta. Ficar longe lançando magia não se sustenta.
- **Custo de 20 a 40** e recarga curta por fio. A mana só é gasta quando a magia sai.
- **Entra no combo:** lançar leva cerca de 0,25 s e pode cancelar a recuperação de um golpe. Ser atingido antes disso interrompe.
- **Quatro fios equipados** de cada vez. Escolher qual fica de fora é parte da estratégia.
- **Sem travar o inimigo para sempre:** repetir o mesmo debuff em 10 s dura metade. Em chefes, o controle dura menos e vira dano na guarda.
- **Inimigos também usam.** Você pode ficar *Pesado* ou *Exausto*; uma esquiva por um triz encurta o efeito.

| Arma | Papel na magia |
|---|---|
| Cajado | o debuff pega em área e dura mais |
| Varinha | lança mais rápido e custa menos |
| As outras | lançam normalmente e aproveitam melhor a ressonância, porque batem mais forte |

## 4. Leitura visual

Cada fio tem cor, **forma e movimento** próprios, para funcionar também sem distinguir cores: Peso, blocos que afundam; Eco, contornos atrasados; Véu, fumaça
quadriculada; Laço, linhas entre corpos; Fôlego, partículas que sobem ou caem. No inimigo, até dois símbolos sobre a barra de vida; quando há ressonância, eles se
juntam e pulsam.

## 5. Como o usuário cria a sua

Um efeito é um conjunto de dados com reações opcionais. Uma magia aponta para um ou dois efeitos. O esboço abaixo mostra a ideia; a API real está em [EXTENDING.md](EXTENDING.md):

```ts
effects.register({
  id: 'heavy', duration: 6, stacking: 'refresh', tags: ['debuff', 'weight'],
  modifiers: { weaponTier: -1, dodgeDistance: 0.6, canJump: false },
});
spells.register({ id: 'weight', cost: 30, castTime: 0.25, onTarget: 'heavy', onSelf: 'ballast' });
resonances.register({ id: 'collapse', pair: ['weight', 'echo'], trigger: ({ target, area }) => area(target, 4).pull().damage(target.stored) });
```

Efeitos podem reagir a `onHit`, `onHurt`, `onParry`, `onDodge`, `onTick` e `onExpire`. Elementos clássicos cabem como fios extras de quem quiser: gelo seria um
fio que congela o chão, não uma bola azul.

## 6. O que mudou ao implementar

- **Atado:** o parceiro recebe metade do dano como extra; quem foi atingido continua recebendo tudo. Sem outro inimigo por perto, o alvo fica preso a você.
- **Exausto** também reduz à metade a volta da guarda.
- **Oculto** dura até o golpe acertar, não até começar.
- **Ressonância** só dispara com acerto de verdade; golpe defendido não conta.
- **Contra o jogador**, Pânico vira 2 s de Cego e Torpor dura 1,2 s, para não tirar o controle por muito tempo.
