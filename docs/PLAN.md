# Plano

> **Situação:** as etapas 0 a 7 estão implementadas, com inimigos feitos também no creature-creator. O critério de cada etapa ("é divertido", "dá para
> entender") ainda depende de pessoas jogando. Este é o plano original, com as regras atualizadas depois dos primeiros testes: os números que valem estão no
> código (`RULES`, armas e ataques).

**O que falta melhorar:** o pé de algumas criaturas desliza ao andar; a corda do arco cruza o rosto na puxada máxima; o agarrão do kraken é discreto;
controle físico e celular de verdade ainda não foram testados.

Os números de equilíbrio deste documento são pontos de partida, para ajustar jogando.

## 1. O que os packages já dão

Medido com character-creator 0.5.1, rig 0.4.0, engine 0.4.1 e world-creator `c362b35`. Os pontos de que o plano depende são conferidos em
`tests/packages.test.ts`.

| Precisamos de | Já existe | Falta |
|---|---|---|
| Armas medievais | 10: adaga, espada, montante, lança, machado, arco, besta, cajado, varinha, escudo | nada para começar; armas novas entram por `registerWeapon` |
| Combo | `Attack`, `Attack2`, `Attack3` por arma, com o contato em `userData.impact` | começo e fim da janela de acerto, janela de cancelamento |
| Esquiva em pulo | `DodgeLeft` e `DodgeRight`, 0,6 s, com `userData.airborne` | para a frente e para trás |
| Defesa | `Guard` em todas as armas, `Block` com escudo, versões andando e agachadas | parry, impacto na guarda, guarda quebrada |
| Reações | um `Hit` de 0,6 s e `Death` | reação por direção e força, atordoado, derrubado, lançado |
| Ataque no ar e agachado | `JumpAir`, `Crouch`, `CrouchWalk` | os ataques (agachado só existe para armas de fogo) |
| Magia | ataque de cajado e de varinha | conjurar com qualquer arma |
| Cenário | `CollisionWorld`: paredes, chão, teto, ponto dentro de sólido | linha de visão, para câmera, projéteis e inimigos |
| Inimigos | humanoides; o creature-creator tem `Attack`, `Hit` e `Death` com `impact` | inteligência |

**Três cuidados:**

1. **Os golpes atuais são lentos para o ritmo pedido.** Do início ao contato: adaga 0,18 s, espada 0,41 s, montante 0,46 s, machado 0,58 s, arco
   0,81 s. A meta é 0,12 a 0,20 s nas leves e 0,30 a 0,40 s nas pesadas, para o jogador. O inimigo pode manter a preparação longa: é o aviso do ataque.
2. **O solucionador de braços não é exportado.** É ele que mantém as duas mãos na arma em qualquer altura de corpo (`animations/weapons.js`). O melhor é
   exportá-lo numa versão nova do character-creator; copiá-lo criaria duas versões para manter.
3. **O tamanho varia.** De 1,20 m (anão, fada) a 1,58 m (elfo, orc), e o mundo é feito para 1,75 m. Alcance e volume de acerto usam a escala do personagem.

## 2. Arquitetura

As regras não conhecem Three.js. Elas recebem intenções, avançam em passos fixos de 1/60 s e emitem eventos. Isso permite testar sem tela, simular
lutas pelo MCP e trocar qualquer parte visual.

```
teclado/mouse, controle, toque ─► intenções ─► simulação ─► eventos ─► animação, câmera, efeitos, som, interface
                      inteligência ─► intenções ─┘
```

| Entrada do package | Conteúdo |
|---|---|
| `guigo-voxel-combat` | regras: combatentes, armas, golpes, defesa, recursos, efeitos, magias, mira, furtividade, inteligência |
| `/three` | clipes novos, mistura de animações, câmera, rastros, números de dano |
| `/input` | teclado e mouse, controle, toque; todos produzem as mesmas intenções |
| `/node` | servidor MCP e linha de comando |

O cenário entra por uma interface pequena (`chão`, `empurrar para fora`, `linha de visão`). O world-creator ganha um adaptador pronto e outro cenário
pode ter o seu.

**Personalizar** tem três níveis: mudar dados (`weapons.extend('sword1H', { id: 'rapier', … })`), registrar peças novas (arma, golpe, efeito, magia,
comportamento) ou ouvir eventos e trocar um módulo inteiro. `Registry` e `EventBus`, já no projeto, são a base disso.

## 3. Regras do combate

### Ritmo e proteção contra spam

Cada golpe tem preparação, contato e recuperação. A esquiva cancela a recuperação, nunca o contato.

- **Um só comando guardado.** Apertar dez vezes tem o mesmo efeito de apertar uma: o próximo golpe sai no fim da janela.
- **Ritmo recompensa.** Apertar dentro da janela encadeia mais cedo; antes dela, o golpe sai no tempo normal.
- **Stamina.** Bater, esquivar e defender gastam; a recuperação espera 0,6 s depois do último gasto. Zerada, o golpe sai fraco e lento.
- **Golpe pesado tem barra.** Segure até encher e solte. Soltar antes dá um golpe leve; esquivar ou levantar a guarda desiste; levar um golpe que interrompe
  também acaba com ele. A stamina só é gasta quando o golpe sai. Todos os inimigos têm um golpe assim, com a barra acima da cabeça.
- **Arco:** a barra decide a força e o alcance. Um toque dá 28% do dano e a flecha cai perto; cheia, vai longe e atravessa um alvo.
- **Cajado e varinha gastam mana.** Sem mana, batem com a própria arma, e esses golpes devolvem um pouco.
- **Final de combo** tem recuperação maior, então sempre há um momento de decisão.

### Hierarquia e parry

| Nível | Armas |
|---|---|
| 1 | adaga, varinha, arco, besta |
| 2 | espada curta (`sword1H`), lança, cajado |
| 3 | espada longa (`sword2H`) |
| 4 | machado (`axe2H`) |

| Quem defende | Dano evitado | Efeito no atacante |
|---|---|---|
| Escudo, contra qualquer arma | 100% | 100% |
| Arma contra nível menor | 85% | 75% |
| Arma contra o mesmo nível | 60% | 50% |
| Arma contra nível maior | 30% | 20% |

O **efeito** é o atordoamento do atacante e o dano na guarda dele. O parry vale nos primeiros 0,18 s ao levantar a guarda; repetir em menos de 0,5 s reduz a
janela, para não virar spam. Manter a guarda depois disso é defesa comum: evita menos e gasta stamina. O nível é um atributo, então magias podem alterá-lo.

Quem é aparado fica **desequilibrado**: não ataca por 0,8 s mais até 1,2 s, conforme a força do parry. Pode andar, defender e esquivar. Vale para os dois lados.

A guarda mantida com escudo evita 65% de um golpe leve e 45% de um pesado; com arma, de 25% a 50%. Só o parry com escudo evita tudo.

### Vários inimigos

`BRAIN_RULES` decide quantos atacam ao mesmo tempo (`meleeTokens`, `rangedTokens`), o intervalo mínimo entre dois ataques no mesmo alvo (`attackGap`), a pausa
extra em grupo (`crowdPause`) e se quem está pelas costas pode começar um ataque (`fromBehind`). O padrão espaça os ataques em 1 s, aumenta a pausa em 40% por
aliado e faz quem está atrás aparecer antes de atacar. Para o ritmo antigo: `0`, `0` e `true`.

### Quebra de guarda

Todos têm uma barra de **guarda**. Ela cai com golpes pesados, parry, ataques aéreos e batidas contra a defesa, e volta depois de alguns segundos sem pressão.
Zerada: guarda aberta por 2,5 s, com mais dano recebido e um golpe finalizador disponível.

### Pulo, esquiva e furtividade

- **Esquiva:** um salto curto na direção do comando, com invulnerabilidade só no trecho aéreo. Por um triz, dá mana e uma abertura para contra-atacar.
- **No ar:** golpe leve segura o personagem por um instante; golpe pesado desce com impacto em área. Um conjunto por pulo.
- **Furtividade:** inimigos têm visão, audição e um medidor de suspeita visível. Agachado, dano 1,5×; agachado e sem ser percebido, 2,5×; adaga, 3,5×.

### Mira

Sem trava, o golpe corrige um pouco a direção para o alvo mais provável. Com trava, a câmera enquadra os dois e o movimento passa a ser em volta do alvo. A
troca de alvo é por direção. Paredes e distância soltam a trava. Quando o alvo morre, ela passa para o inimigo mais perto dali; se nenhum estiver à vista,
procura por 2,5 s (`RULES.relock`; `0` desliga).

### Armas de fogo

- **Atirar não prende:** dá para andar, mirar e atirar ao mesmo tempo. Correr, esquivar ou levar um golpe forte interrompe; o golpe cancela a recarga.
- **Dispersão:** menor mirando, agachado e deitado; maior andando e no ar. Cada tiro abre um pouco a mira, e a cruz na tela mostra o cone real.
- **Mira:** o tiro vai para o que está sob a cruz, a qualquer distância. Sem mirar e com alvo travado, vai para o alvo.
- **Munição:** pente e reserva. Cada inimigo derrotado devolve meio pente; o jogo pode dar mais com `addAmmo`.
- **Deitar:** leva 0,6 s, deixa o corpo abaixo dos tiros na altura do peito, melhora a precisão e reduz a chance de ser visto. Rastejar é lento. Só armas de fogo
  atacam deitadas; as outras levantam antes.
- **Inimigos** atiram com ataques comuns: aviso, tiro mais lento e intervalo entre atacantes. As balas saem do pente da arma, e eles recarregam. O atirador de elite mostra uma linha vermelha antes do disparo.

Os números gerais ficam em `GUN_RULES`; os de cada arma, em `src/weapons/firearms.ts`.

### Cobertura

- **Entrar e sair:** um botão encosta na parede mais próxima (até 1,3 m). Andar para longe, correr, pular, esquivar ou apertar de novo sai.
- **Parede baixa:** o corpo se abaixa o quanto ela pedir e levanta para mirar ou atirar. **Parede alta:** dá um passo para o lado que tiver ângulo, e a câmera vai junto.
- **Depois do último tiro** o corpo se abaixa em cerca de 0,1 s (`COVER_RULES.linger` e `hide`).
- **Recarregar** sempre volta para trás da cobertura. Quem está para fora mostra a cabeça e pode ser atingido.
- Nada precisa ser marcado no cenário: as coberturas são medidas a partir das paredes que já existem.

O comportamento `gunner` usa as mesmas regras:

- escolhe um lugar escondido do alvo, com ângulo de tiro, na distância da arma dele e longe dos aliados, de preferência em outro lado do alvo;
- sai, atira e volta; recarrega escondido; muda de lugar quando é flanqueado, ferido, fica sem ângulo ou passa tempo demais no mesmo ponto;
- só um por vez troca de posição por vontade própria, enquanto os outros atiram;
- sabe onde você está enquanto alguém do grupo vê você ou ouve seus tiros, e por mais `gunMemory` segundos;
- foge de quem chega perto e, sem nenhuma cobertura, mantém distância.

Os números ficam em `COVER_RULES` e em `BRAIN_RULES` (`gunTokens`, `gunMemory`, `gunReload`); por inimigo, em `brainOptions` (`distance`, `stay`, `flank`, `suppress`).

### Granada

- Segurar mira; soltar lança. Um toque rápido não gasta nada, e defender ou mirar com a arma cancela. Pausar ou sair da janela também.
- A granada vai para o ponto do chão sob a cruz, de 2,5 a 20 m, ou para o alvo travado. O arco é calculado para a distância e passa por cima das coberturas.
- O desenho usa a mesma conta do lançamento, então a queda é a que foi mostrada. Vermelho quer dizer que alguém seria atingido.
- Explode ao tocar em algo, com 3,6 m de alcance e o mesmo dano com qualquer arma na mão. A explosão passa por paredes, como a do lança-míssil.
- Atrás de parede baixa lança abaixado; atrás de parede alta, dá um passo para o lado.

Os tipos ficam no registro `grenades`; os tempos, em `THROW_RULES`. O jogo dá mais com `addGrenades`.

### Aliados

- **Ameaça:** cada inimigo guarda o que cada personagem fez a ele. Dano, quebra de guarda e cura aumentam; o tempo diminui. A ameaça vale como distância: quem mais incomodou parece até 8 m mais
  perto. O nome do alvo aparece sob o nome do inimigo. O Guardião conta o triplo; o Assassino, metade.
- **Posturas:** Agressivo, Equilibrado, Defensivo, Apoio (só enfrenta quem ataca o grupo) e Só me siga.
- **Queda:** quem cai fica no chão até alguém passar 2,5 s ao lado, e volta com 40% da vida. Os aliados fazem isso sozinhos, com o Curandeiro primeiro. Só há derrota com todos no chão.
- **Habilidades:** o aliado se aproxima se precisar e usa no seu alvo, ou no dele. Ele nunca gasta a habilidade por conta própria. A recarga é uma só por personagem: trocar a habilidade ativa não a zera.
  Se for interrompida antes de acontecer, volta em 3 s. Não há dano entre aliados.

| Papel | Habilidade | O que faz | Recarga |
|---|---|---|---|
| **Guardião** ⛨ | Investida de escudo | Avança com o escudo e derruba quem estiver no caminho. | 14 s |
|  | Provocar | Todos os inimigos próximos passam a atacar só você, que sofre menos dano. | 18 s |
|  | Muralha | O grupo por perto sofre metade do dano e recupera a guarda. | 24 s |
|  | Impacto | Bate no chão, lança quem está perto e faz a terra tremer. | 18 s |
|  | Guarda-costas | Por alguns segundos, recebe no lugar dos aliados quase todo o dano deles. | 26 s |
| **Duelista** ⚔ | Redemoinho de aço | Gira a lâmina e acerta todos em volta, quatro vezes. | 14 s |
|  | Quebra-guarda | Um golpe que nenhuma defesa segura e que destrói a guarda. | 16 s |
|  | Corte relâmpago | Atravessa a linha inimiga cortando todos no caminho. | 13 s |
|  | Fúria | Bate mais forte e mais rápido, gastando menos fôlego. | 24 s |
|  | Execução | Salta sobre o alvo. Causa o dobro do dano em quem está com a guarda quebrada ou pouca vida. | 18 s |
| **Assassino** † | Emboscada | Some e reaparece nas costas do alvo com uma estocada. | 14 s |
|  | Sumir | Fica invisível e os inimigos se esquecem de você. O próximo golpe pega de surpresa. | 22 s |
|  | Lâmina envenenada | Cada golpe envenena, por dez segundos. | 20 s |
|  | Leque de facas | Sete facas em leque, que fazem sangrar. | 12 s |
|  | Bomba de fumaça | Os inimigos em volta deixam de enxergar por alguns segundos. | 22 s |
| **Atirador** ➶ | Tiro perfurante | Atravessa todos os inimigos em linha. | 12 s |
|  | Chuva de flechas | Cobre de flechas o lugar onde o alvo está. | 18 s |
|  | Marcar alvo | O alvo sofre 35% mais dano de todos. | 18 s |
|  | Tiro de rede | Prende no lugar o alvo e quem estiver colado nele. | 16 s |
|  | Tiro explosivo | Explode onde acerta e derruba quem está perto. | 17 s |
| **Curandeiro** ✚ | Cura | Cura 35% da vida de todo o grupo. | 22 s |
|  | Chamado à vida | Levanta de longe todos os aliados caídos. Sem ninguém no chão, cura metade da vida de quem mais precisa. | 45 s |
|  | Escudo de luz | Cada um do grupo ganha um escudo que absorve 45 pontos de dano. | 24 s |
|  | Purificar | Tira venenos e outros males do grupo, devolve fôlego e mana e regenera aos poucos. | 20 s |
|  | Aura de cura | Quem fica perto recupera vida a cada segundo, por oito segundos. | 26 s |
| **Mago** ✦ | Meteoro | Um meteoro cai sobre o alvo depois de um instante. | 18 s |
|  | Nova de gelo | Congela o chão em volta: os inimigos ficam presos e depois lentos. | 16 s |
|  | Corrente elétrica | Um raio salta do alvo para até quatro inimigos próximos. | 14 s |
|  | Vórtice | Puxa os inimigos para junto do alvo e estoura. | 20 s |
|  | Acelerar | O grupo se move, ataca e conjura mais rápido. | 26 s |

**Troca de personagem**

- Segurar a tecla deixa o jogo a 15% da velocidade e mostra o grupo. A barra azul dura 5 s e se recupera em cerca de 12 s. Com ela vazia ainda dá para trocar, sem câmera lenta.
- Quem você deixa continua lutando sozinho, com a arma que tem na mão. Se tiver arma de fogo e outra arma, guarda a de fogo. A cavalo, continua cavalgando.
- Quem você assume já vem com o alvo dele. Em mãos da IA, cada um tem 65% da força.
- Se o seu personagem cair, o controle passa sozinho para o próximo em 1,3 s.

**Táticas do grupo**

- Tocar Y: todos no seu alvo (Focar). Segurar abre a roda, com a mesma câmera lenta e a mesma barra azul da troca de personagem. Escolher a que está em uso a encerra.
- Focar: até o alvo cair. Dividir: cada um pega um inimigo. Reagrupar: todos voltam e só lutam a até 5 m de você. Segurar posição: defendem o lugar onde você estava, a até 7 m dele, mesmo que você saia.
- Flanquear: quem o inimigo não está olhando dá a volta e ataca pelas costas, com 30% mais dano. Fogo de cobertura: quem atira faz menos pausas e atrasa quem acerta; os outros só enfrentam quem está atrás do grupo. Emboscada: o grupo some e espera onde você estava; quando um inimigo chega a 4 m (ou depois de 25 s), cada um dá o primeiro golpe de surpresa. Depois, 25 s até poder repetir.
- A tática vale acima da postura. Levantar quem caiu, sair de áreas perigosas e usar a habilidade que você pediu vêm antes dela.

**Ataque combinado**

- A barra dourada enche com jogadas boas: guarda quebrada (20%), ressonância (16%), aparada (14%), levantar alguém (10%), esquiva perfeita (8%), golpe de surpresa ou inimigo derrubado (6%) e cada acerto (1,2%). O que os aliados fazem vale 40% disso.
- Cheia, tocar J ataca com o aliado mais perto do alvo; segurar escolhe com quem, em câmera lenta. O aliado abre e você finaliza. Durante o golpe, nada fere nem interrompe os dois, e o alvo fica preso.
- Cada papel tem uma abertura (quando é o aliado) e um final (quando é você): são 36 combinações.

| Papel | Abre | Finaliza |
| --- | --- | --- |
| Guardião | Investida: abre a guarda e derruba | Queda do escudo: salta e estoura o chão |
| Duelista | Quebra-guarda: destrói a guarda | Corte final: o golpe único mais forte |
| Assassino | Ponto fraco: o alvo sofre 35% mais | Pelas sombras: pelas costas, com sangramento |
| Atirador | Rede: prende o alvo e quem está perto | Tiro de misericórdia: atravessa a linha |
| Curandeiro | Bênção: cura 25% e dá força | Luz que cai: fere em volta e levanta caídos |
| Mago | Vórtice: junta os inimigos | Meteoro: grande área |

- Contra chefes, em 48 simulações com o golpe, cada uso tirou de 8% a 11% da vida, cerca de uma vez por luta. A IA no lugar do jogador quase não apara nem combina magias; quem faz isso enche a barra mais vezes.

**Regras "se… então…"**

- Cada aliado tem até três regras, escolhidas no menu: 12 condições (alguém com pouca vida, inimigos juntos, chefe, guarda quebrada…) e 6 respostas (usar a habilidade, atacar esse inimigo, proteger essa pessoa, recuar, postura defensiva ou agressiva).
- Vale a primeira que acontecer e puder ser cumprida. As de postura são à parte e não impedem as outras. Sem regras, a habilidade do aliado só é usada quando você pede.
- Cada papel tem uma sugestão pronta. As regras da sua personagem valem enquanto você joga com outra.

**Quem é quem**

- Com aliados na luta, inimigos têm contorno vermelho e quatro pontas no chão; aliados, contorno azul e um círculo; você, um círculo branco. Uma ponta maior aponta para você quando o inimigo está atrás de você.
- O nome do inimigo só aparece no alvo travado ou no alvo do grupo. `sides: false` em `CombatFx` desliga contornos e marcas.
- No painel da tecla K (Visual), dá para tirar a linha, mudar a suavidade dela (0% é sólida; perto de 100% fica fina e quase transparente) e tirar as marcas do chão. No código: `outline`, `softness` (0 a 1) e `marks` em `CombatFx`, que podem mudar durante a luta por `fx.options`.

**Chefes contra um grupo**

- Por aliado, o chefe ganha 50% de vida e 50% de guarda (dragão: 25% e 40%, com golpes 8% mais fracos, porque acertam vários de uma vez).
- Cercado, ele ataca com menos pausa, prefere golpes em área e muda de alvo. A cada fase (66% e 33% de vida) chama ajuda. Sozinho contra ele, nada disso acontece.
- Medido em 48 simulações, com a IA no lugar do jogador e sem táticas: cerca de 95 s de luta e 50% de vitórias. Antes eram 28 s (cavaleiro) e 42 s (dragão), com 96% a 100%.

### Grupo com armas de fogo

Vale para quem está com arma de fogo na mão; num grupo misto, cada um luta conforme a sua arma.

**Movimento**

- Cada aliado escolhe a própria cobertura perto de você, em um ângulo diferente em volta do inimigo. A postura diz até onde vai (agressiva 17 m, equilibrada 12 m, defensiva 8 m, apoio 10 m, seguir 5 m). Se ninguém acerta o alvo por alguns segundos, ele procura um ângulo ou avança.
- Ninguém atira com alguém do grupo na frente, nem escolhe um lugar entre você e o alvo.
- Avisos curtos aparecem sobre quem fala: "Recarregando!", "Granada! Saia daí!", "Flanco esquerdo!". No máximo um a cada 1,5 s.

**Supressão**

- Balas que passam a até 1,5 m, ou batem perto, enchem a barra de pressão. Cheia, a pessoa fica acuada: erra mais, demora a sair da cobertura e não se arrisca. Vale para inimigos, aliados e você. Esvazia em poucos segundos sem tiros.
- Tiro pelo lado ou por trás de quem está protegido causa 30% mais dano.

**Primeiros socorros**

- A vida tem quatro blocos. Depois de 4 s sem ser atingido, só o bloco atual se recupera; a parte clara da barra mostra até onde.
- Curativo: 3 s parado, recupera metade da vida. Mover-se, atirar ou ser atingido cancela. Cada um leva dois.
- Quem caiu pode ser arrastado para trás de uma cobertura antes de ser levantado. Os aliados fazem isso, ou jogam fumaça antes. O Médico cura e levanta 1,8 vez mais rápido.
- Fumaça: 3,4 m por 8 s. Ninguém enxerga através dela, e quem atira às cegas erra.

**Papéis**

| Papel | Arma | Habilidades (uma ativa por vez) |
| --- | --- | --- |
| Assalto | Fuzil | Assalto; Granada certeira; Invasão; Munição perfurante; Avançar! |
| Suporte | Minigun | Barragem; Posto de tiro; Munição para todos; Abaixem-se!; Placas balísticas |
| Batedor | Submetralhadora | Marcar inimigos; Corrida; Granada de luz; Pelos flancos; Mina |
| Franco-atirador | Rifle de precisão | Tiro certeiro; Através da parede; Alvo prioritário; Tiro na arma; Camuflagem |
| Médico | Pistola | Kit médico; Distribuir curativos; Adrenalina; Cortina de fumaça; Tratamento contínuo |
| Demolidor | Lança-míssil | Salva de foguetes; Morteiro; Expulsar; Campo minado; Fogo no esconderijo |

As habilidades não gastam o pente. As descrições completas estão no menu.

**Táticas** (a roda troca sozinha quando a maioria do grupo está com arma de fogo)

- Focar e Reagrupar, como antes.
- Fogo e movimento: metade atira para prender, metade avança; trocam a cada 6 s.
- Pinça: dois grupos, um de cada lado.
- Segurar linha: cada um cobre uma direção.
- Recuar com fumaça: fumaça à frente e todos 11 m para trás.
- Desentocar: granada no seu alvo, com os outros prontos para quando ele sair.
- Disparo sincronizado: cada um mira em um inimigo e só atira com você. Essa rajada causa 60% mais dano.

**Regras novas:** condições "um inimigo estiver protegido", "um inimigo estiver preso pelos tiros", "ele estiver sob pressão dos tiros" e "o pente dele acabar"; respostas "jogar granada nele", "jogar fumaça", "mudar de cobertura" e "trocar de arma".

**Ataque combinado:** a barra também enche com flancos (3%), tiros na cabeça (2%), inimigos acuados (7%) e resgates.

| Papel | Abre | Finaliza |
| --- | --- | --- |
| Assalto | Fogo cruzado: uma rajada que tira o alvo da cobertura | Pente inteiro: descarrega a arma no alvo |
| Suporte | Chuva de balas: prende o alvo e todos em volta | Muro de chumbo: varre o alvo e quem está perto dele |
| Batedor | Clarão: cega o alvo e quem está perto dele | Pelo flanco: aparece ao lado do alvo e atira à queima-roupa |
| Franco-atirador | Alvo exposto: o alvo sofre 50% mais dano | Um tiro só: atravessa paredes e todos na linha |
| Médico | Estimulante: recupera 20% da vida do grupo e dá força ao seu tiro | Último recurso: três tiros certeiros, e levanta quem caiu |
| Demolidor | Granada no colo: uma explosão que abre a guarda | Arraso: três explosões no alvo e em volta |

**Medido** em 8 lutas por grupo, com a IA no lugar do jogador:

| Grupo de aliados | Cerco | Batalha armada (8 inimigos) |
| --- | --- | --- |
| Suporte, Batedor, Médico | 88% de vitórias, 77 s | 50%, 85 s |
| Franco-atirador, Demolidor, Médico | 100%, 32 s | 100%, 57 s |
| Suporte, Franco-atirador, Assalto | 100%, 32 s | 100%, 74 s |
| Batedor, Demolidor, Suporte | 100%, 38 s | 100%, 82 s |

São poucas lutas: servem para achar exageros, não para comparar grupos parecidos. Aliados de espada e magia quase não ajudam contra oito atiradores.

O plano de aliados está completo.

### Aliados a cavalo

- Cada aliado pode ter a sua montaria. Eles montam quando você monta e descem quando você desce. Quem perde o cavalo segue a pé.
- **Cavalgando:** vão dos seus lados, no seu ritmo, contornam paredes, saltam obstáculos baixos e abrem espaço entre si.
- **Lutando:** com lâmina, passam golpeando, se afastam e voltam. Com arco, magia ou arma de fogo, circulam o alvo atirando.
- **Habilidade:** a que dá para fazer sentado sai da sela. A que precisa dos pés começa com um salto do cavalo, e depois eles montam de novo.
- **A pé quando precisa:** descem para levantar alguém, fazer curativo ou ficar atrás de um abrigo, e depois montam de novo.
- **Trocar de personagem** não derruba ninguém: quem você deixa continua a cavalo.
- **Ordem:** na visão tática, "Montaria" (L, ou segurar X no controle) manda montar ou descer quem está selecionado. "Voltar para mim" desfaz.

### Combate montado

- **Esquiva na sela:** Alt no teclado, toque curto no B do controle ou no botão de esquiva da tela (segurar esses dois galopa). Com direção para o lado, o cavalo pula para lá; sem direção, a personagem se abaixa. Os dois ficam livres de golpes por um instante, a esquiva perfeita vale, e ela gasta fôlego dos dois. Cavaleiros inimigos e aliados também usam.
- **Magia:** o que deixa quem cavalga lento, preso, pesado ou veloz faz o mesmo com o cavalo. Ressonâncias também ferem o cavalo. Fisgada e pânico derrubam da sela. Puxões movem o cavalo, menos do que alguém a pé.
- **Habilidade:** conjurar, atirar, arremessar e proteger saem da sela. Investidas, saltos e giros começam com um salto do cavalo.
- **Ataque combinado:** funciona a cavalo, com a mesma regra. Se o líder salta para atacar, os aliados só descem se ele ficar a pé por 6 segundos.
- **Metralhadora giratória:** fica mais alta na sela, para não atravessar o pescoço do cavalo.

### Cavalaria inimiga

- **Quatro cavaleiros:** o bandido passa golpeando e volta; o lanceiro investe com a lança em riste e derruba; a arqueira circula de longe; a batedora faz o mesmo com submetralhadora.
- **Derrubar:** golpe forte, matar o cavalo ou aparar no momento certo um golpe dado a galope. No chão, eles lutam a pé e tentam voltar ao cavalo se ninguém estiver perto.
- **O cavalo de quem morreu é seu:** chegue perto e monte. Cavalos soltos não atrapalham a vitória.
- **A pé contra o galope:** quem vê o cavalo vindo costuma correr para o lado ou rolar na última hora. Quem tem lança às vezes a firma e derruba quem vier de frente: contorne. Quem não viu é atropelado.
- **Aliados** fazem o mesmo contra os cavaleiros inimigos.
- **Tiros antecipados:** contra quem está a cavalo, a mira travada conta com a velocidade dele. Inimigos e aliados erram um pouco a conta.
- **Encontros:** Cavaleiros bandidos, Batedoras montadas e Cavalaria, todos no campo aberto.

Vitórias em lutas simuladas, com o líder também controlado pela máquina e três aliados (10 a 12 lutas cada, então são só uma ideia):

| Encontro | A pé | A cavalo |
| --- | --- | --- |
| Cavaleiros bandidos | 83% | 92% |
| Batedoras montadas (armas de fogo) | 80% | 100% |
| Cavalaria | 42% | 67% |

Parte do que falta para 100% são lutas que não terminaram, porque o líder simulado não vai atrás do último inimigo.

### Lobo e montarias que voam

- **Lobo gigante:** faz curvas fechadas, salta mais alto, pula mais longe na esquiva e morde sozinho quem está na frente. Aguenta menos que o cavalo e atropela mais fraco. Quando você desce, ele fica por perto e ataca quem luta com você.
- **Águia gigante:** pular decola; segurar pular sobe; Z (ou agachar) desce e pousa. Correr acelera. Sem apertar nada, ela paira.
- **Fôlego:** voar gasta o fôlego dela, e só o chão devolve. Quando acaba, ela plana até pousar.
- **Rasante:** mergulhar sobre alguém atropela com até 80% mais dano.
- **Saltar da sela no alto** não machuca, e dá para cair golpeando. Ser derrubado machuca mais quanto mais alto. Um ferimento forte na montaria a faz cair por um instante, e a magia Peso a traz ao chão.
- **Aliados** com a mesma montaria voam na altura do líder e pousam com ele.
- **Quem está a pé** sem arma de longe atira pedras em quem voa. Animais e inimigos montados que não voam não alcançam.
- **Inimigos:** cavaleiro de lobo, arqueira alada e lanceiro alado, os dois últimos em serpes. Encontros "Cavaleiros de lobo" e "Ataque aéreo". A serpe de quem morreu pode ser sua.

Simulações com três aliados de lâmina e magia (8 lutas cada, só uma ideia; as que não terminaram contam como não vencidas):

| Encontro | A pé | Montado |
| --- | --- | --- |
| Cavaleiros de lobo | 100% | 100% (lobo) |
| Ataque aéreo | 38% | 75% (águia) |
| Cavalaria | 42% (a pé, 12 lutas) | 100% (lobo), 75% (águia) |

Nenhuma dessas lutas a pé contra o ataque aéreo foi perdida: o líder simulado não vai atrás de quem sobra longe.

### Visão tática

M, Start ou o botão ⌖ levam a câmera para cima da luta. O tempo cai para 5% da velocidade, sem limite. Só aparecem os inimigos que alguém do grupo vê, ou viu há pouco.

**Ordens:** mover (e ficar lá), avançar lutando, atacar, flanquear, prender com tiros, granada, fumaça, habilidade, curativo, levantar, proteger alguém, proteger-se, trocar de arma, esperar aqui, ataque combinado e as táticas do grupo.
**Comportamento:** atirar à vontade, só responder ou não atacar; postura; jogar com aquele aliado.
**Encadear:** "em sequência" soma ordens, e "ao meu sinal" segura todas até você mandar, inclusive com a visão fechada (Y).

- **Previsão:** antes de confirmar, um boneco mostra onde cada aliado vai ficar, com o caminho até lá, o alvo, o papel dele ("avança", "atira sem parar", "vigia") e a área da granada ou da fumaça. Mouse: pare sobre o botão, ou mova o cursor quando a ordem pede um lugar. Controle: incline na roda, sem soltar. Celular: arraste o dedo e solte; táticas que não pedem lugar confirmam no segundo toque.
- Cantos quadrados marcam um lugar garantido, e os aliados vão para ele. Um círculo marca um lugar aproximado, que depende do que o inimigo fizer (espadas, por exemplo).
- A ordem mais recente vale. Uma tática do grupo ou a troca de personagem apaga as ordens individuais.
- Todos saem de perto de uma granada, mesmo com ordem de ficar, e depois voltam ao lugar.
- Uma ordem impossível é recusada na hora, com o motivo.

| Na visão tática | Mouse e teclado | Controle | Celular |
|---|---|---|---|
| Escolher aliado / todos | clique ou 1 a 3 / 4 ou Tab | direcional ← ↓ → / ↑ | tocar nele / em "Todos" |
| Escolher vários | arrastar, ou Shift | duas direções juntas | tocar nos cartões |
| Escolher inimigo ou lugar | apontar | RB e LB pulam de um para outro / analógico esquerdo | tocar |
| A ordem óbvia (mover, atacar, levantar, proteger) | botão direito | A | o mesmo toque |
| As outras ações | letra, com o cursor no alvo, ou a barra | segurar Y e inclinar o analógico; tocar Y usa a habilidade | barra, depois o alvo |
| Comportamento | letra ou barra | segurar X; tocar X manda esperar | barra |
| Táticas do grupo | barra | segurar Select | barra |
| Em sequência / ao meu sinal | Shift / Espaço | LT / RT | botões ⋯ e ⚐ |
| Voltar para mim | Z | segurar B | botão ⇲ |
| Mover, girar e aproximar a visão | WASD ou bordas, botão do meio, roda | analógicos | arrastar, dois dedos |
| Fechar | M | B ou Start | botão ✕ |

### Câmera

`FollowCamera` tem um conjunto de valores para cada situação: andando, com arma, mirando, alvo travado, deitado e na cobertura. O `CameraTuner` mostra todos em controles
deslizantes, com prévia de cada situação, pontos de partida e botão para copiar o resultado para o código.

Com arma de fogo na mão, P alterna entre terceira e primeira pessoa. Na primeira, aparecem só os braços e a arma, o corpo fica sempre virado para a mira e continua fazendo
sombra. Espada, magia sem arma de fogo e quedas usam a terceira pessoa; a primeira volta sozinha.

### Controles

| Ação | Teclado e mouse | Controle | Celular |
|---|---|---|---|
| Mover / câmera | WASD / mouse | analógicos | analógico à esquerda / arrastar à direita |
| Leve / pesado (ou puxar o arco) | clique / segurar clique | X / segurar Y | botão grande: tocar / segurar |
| Defesa e parry | botão direito | LB | botão |
| Esquiva / pulo | Alt / Espaço | B / A | botões |
| Correr | Shift | segurar B | segurar a esquiva |
| Agachar / deitar | Ctrl ou C: tocar / segurar (Z deita) | analógico esquerdo: tocar / segurar | botão: tocar / segurar |
| Travar / trocar alvo | botão do meio (ou Q) / roda | analógico direito | botão / deslizar nele |
| Magias | 1 a 4 | RB + A, B, X, Y | 4 botões em arco |
| Sua habilidade / as dos três aliados | 5 / 6, 7 e 8 | RB + direcional ↑ / ←, ↓ e → | 4 botões verdes |
| Táticas do grupo | Y: tocar foca no seu alvo; segurar escolhe com o mouse ou 1 a 8 | RB + LT, e analógico direito para escolher | botão ⚑: tocar / segurar e arrastar |
| Visão tática | M | Start | botão ⌖ |
| Ataque combinado | J: tocar usa o aliado mais perto; segurar escolhe com quem | RB + apertar o analógico direito | botão ⚭: tocar / segurar e arrastar |
| Fumaça | segurar U, soltar para lançar | RB + segurar Select | botão ☁: segurar e arrastar |
| Curativo, ou arrastar quem caiu | N | RB + apertar o analógico esquerdo | botão ✚ |
| Trocar de personagem | H: tocar vai para o próximo; segurar escolhe com o mouse ou 1 a 4 | RB + LB, e analógico direito para escolher | botão ⇆: tocar / segurar e arrastar |
| Levantar um aliado caído | E, ao lado dele | LB | botão da cobertura, que acende |
| Atirar / mirar | clique / botão direito | RT / LT | botão grande (arraste para mirar) / tocar no botão de defesa liga e desliga |
| Proteger-se / sair | E | LB (com arma de fogo) | botão, que acende perto de uma cobertura |
| Esquivar na sela | Alt | tocar no B | tocar no botão de esquiva |
| Montaria que voa: subir / descer | segurar Espaço / segurar Z | segurar A / segurar LB | segurar pular / segurar agachar |
| Montar, desmontar, chamar a montaria | T (ou E, ao lado dele) | Select | botão ♞ |
| Granada: segurar mira, soltar lança | G | RB + RT | botão (arraste para mirar) |
| Recarregar | R | X | botão |
| Trocar de mira / de arma | V / X | direcional ↓ / ↑ | botões |
| Escolher armas sem parar a luta | Tab (ou "Armas", na tela, e na pausa) | não tem | botão Armas |
| Coronhada | F | Y | não tem |
| Primeira ou terceira pessoa (com arma de fogo) | P | RB + Start | botão ◉ |
| Trocar de ombro / painel da câmera | B / K (ou "Ajustar câmera", no menu e na pausa) | não tem | botão Câmera |

Arco e besta miram com o botão de defesa; o arco também mira enquanto é puxado. Teclado e mouse são trocados na janela "Configurar botões"
(`ControlsPanel`); o controle, só pelo código. O navegador reconhece cinco botões do mouse: os demais precisam virar teclas no programa do mouse.

### Animação e feedback

- **Pernas separadas do tronco**, para atacar em movimento, e transições curtas a partir da pose atual.
- **Mais movimento:** avanço real no golpe, peso no quadril, antecipação e continuação com curvas; capa e saia acompanham.
- **Ao acertar:** pausa de 40 a 110 ms conforme o peso, rastro da lâmina, partículas, tremor leve da câmera, som e vibração.
- **Ao receber:** reação conforme direção e força, clarão, empurrão, número de dano e barras de vida e guarda.
- **Aviso do inimigo:** pose de preparação, brilho e som. Uma cor para o que aceita parry e outra, com formato diferente, para o que só se esquiva.
- Tremor, clarões e números podem ser reduzidos ou desligados.

## 4. Etapas

Cada etapa termina com algo que se pode jogar.

| # | Etapa | Pronto quando |
|---|---|---|
| 0 | Base do projeto e análise | feito |
| 1 | **Duelo:** simulação, espada e escudo, stamina, esquiva, parry, trava, um inimigo, teclado e mouse | uma luta de 2 minutos é divertida só com isso |
| 2 | **Movimento:** clipes novos, pernas separadas, pausa de impacto, rastros, câmera | dá para entender cada golpe sem interface |
| 3 | **Arsenal:** as 10 armas, hierarquia, quebra de guarda, finalizador, projéteis | cada arma pede um jeito diferente de jogar |
| 4 | **Ar e sombra:** ataques aéreos, furtividade, percepção, grupos de inimigos | dá para vencer um acampamento sem ser visto |
| 5 | **Magia:** mana, efeitos e a primeira versão de [MAGIC.md](MAGIC.md) | uma magia muda a decisão da luta |
| 6 | **Controle e celular** | a mesma luta funciona nos três |
| 7 | **Skill e MCP:** consultar e criar armas, efeitos e magias; simular lutas para equilibrar | a IA cria uma arma nova equilibrada |

As intenções do jogador nascem na etapa 1 independentes do aparelho, por isso controle e celular podem vir depois sem refazer nada.
