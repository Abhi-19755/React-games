# Combat

Times are in ticks, 60 to a second. The numbers are in `packages/game-config/src`: `rules.ts` for everyone, `moves.ts` for blows, `warriors.ts` for abilities, `reactions.ts`, `arenas.ts`, `ai.ts`.

**States:** idle, walk, run, sprint, jump, fall, land, attack, heavy attack, block, parry, dodge, dash, cast, ultimate, stagger, knockdown, recovery, dead.

**Blows** have a start-up, an active part and a recovery. A blow that lands can be cut short by the next one, a dodge or an ability. An early press is remembered for 11 ticks.

**Defence.** Blocking costs stamina, and an empty bar breaks the guard. A block raised within 9 ticks of the blow parries and staggers the attacker. A dodge is safe from ticks 2 to 14; dodging at the last moment gives energy.

**Nothing lasts for ever.** Each hit of a combo does less, down to 38%. Stun shortens. A juggle ends after 4 lifts. Repeated control lasts 100%, 60%, 30%, then nothing.

**Elements** leave zones: flame, water, rubble, wind. Two that meet react once. The table is in the pause menu under “How elements meet”.

**The computer** sees through the same rules and presses the same buttons. Levels differ in reaction time, mistakes, how often they defend and how well they use abilities. They never get extra health or damage, except that a survival boss begins with 30% armour for a minute.
