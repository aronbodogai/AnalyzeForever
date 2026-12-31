---
title: Consumable spending
subtitle: Carry-over and duplicate applications
icon: inv_drink_05
group: Prices
---

## Where an item is paid for

Charge a consumable on the first pull where it was used or active. Show it as carried over on later pulls while it
stays active.

Sources: [AnalyzeForever rule](../../src/analysis/spend.ts), [AnalyzeForever decisions](../../docs/DECISIONS.md)

## Duration when the log is incomplete

{{durations}}

Sources: [AnalyzeForever rule](../../src/analysis/spend.ts), [AnalyzeForever decisions](../../docs/DECISIONS.md)

## Repeated applications

A burst of repeated buff applications can show buffs that were already active. A logged refresh still counts as a new
use.

Sources: [AnalyzeForever rule](../../src/analysis/spend.ts), [AnalyzeForever decisions](../../docs/DECISIONS.md)

## Two items, one buff

[[Winterfall Firewater]] and [[Distilled Firewater]] give the same buff, so the log cannot tell which it was. We count the
cheaper one.

Sources: [AnalyzeForever rule](../../src/analysis/spend.ts), [Wowhead](https://www.wowhead.com/forever/item=246948)

## Mage scrolls

Mages can read scrolls that no other class can. These have their own group:

- Familiars that follow the mage and add Intellect: [[Scroll of Rat Familiar]], [[Scroll of Frog Familiar]] and [[Scroll of Cat Familiar]].
- Weapon imbues, such as [[Scroll of Imbue Accuracy]] and [[Scroll of Imbue Precision]].
- Scrolls cast in a fight, such as [[Scroll of Greater Cryoblast]] and [[Scroll of Minor Evocation]].

Count a familiar when the log shows its buff during a fight. Warcraft Logs leaves out what happens between fights, and does
not list a familiar among the buffs at the start of a pull. A familiar that was summoned before the fight and stayed until
the end can therefore be missing here. Count a weapon imbue when it is on the weapon at the start of a pull.

Sources: [AnalyzeForever rule](../../src/analysis/spend.ts), [AnalyzeForever decisions](../../docs/DECISIONS.md), [Wowhead](https://www.wowhead.com/forever/item=277493)

## Conjured items

Count every [[Mana Ruby]], [[Mana Citrine]], [[Mana Jade]] and [[Mana Agate]] a mage uses, at no cost, because mages conjure
them. Healthstones cost nothing either and are not listed.

Sources: [AnalyzeForever rule](../../src/analysis/spend.ts), [AnalyzeForever decisions](../../docs/DECISIONS.md), [Wowhead](https://www.wowhead.com/forever/item=8008)
