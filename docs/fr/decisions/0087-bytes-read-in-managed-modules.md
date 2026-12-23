# Décision 0087 : un module géré lit des octets aussi vite que TypeScript

[English version](../../en/decisions/0087-bytes-read-in-managed-modules.md)

_Statut : protocole enregistré le 2026-12-23, avant tout prototype et toute mesure. Demandé par le propriétaire le même jour, l’appel à `encodeURIComponent` compris (idée I075)._

## Contexte

La décision 0086 a donné ses octets à un texte, `text.toUtf8()`. Dans un module possédé, ses programmes prennent 0,14 à 0,98 du temps de TypeScript ; dans un module géré, construit pour la production, 3,48 (T1, lignes), 2,22 (T2, jetons), 0,94 (T3, base64), 4,42 (T4, pourcent) et 2,42 (T5, clés).

Deux causes, vues dans le JavaScript écrit :

- **Une copie.** `TextEncoder` donne un `Uint8Array`, et le module le copie dans un tableau, puisqu’un `Array<u8>` peut grandir et un `Uint8Array` non. T1, T2 et T5 ne font que le lire.
- **T4 n’a pas d’équivalent.** TypeScript appelle `encodeURIComponent`, que le moteur fournit ; Peras n’a pas de nom pour elle, et écrit la boucle.

Un regard sur du code écrit à la main, pas une mesure, un processeur, 30 tours : sans la copie, T1, T2 et T5 prenaient 0,83, 1,17 et 0,75 du temps de TypeScript.

## Les options

**La copie.**

- **v0, aujourd’hui** : toujours une copie. Le compilateur de `349dd94`.
- **v1, gardés là où ils sont seulement lus** : le `Uint8Array` de l’encodeur lui-même, quand le programme ne peut que le lire : les octets parcourus aussitôt, `for (const b of text.toUtf8())`, ou un `const` dont chaque usage est sa `length`, un élément lu, un `for … of`, `includes`, `indexOf` ou `toText`. Tout autre usage, une écriture, `push`, un `return`, un argument, un champ, une copie sous un autre nom, garde le tableau d’aujourd’hui.
- **v2, non construite : chaque `Array<u8>` des modules gérés, un tableau typé agrandi à la main.** Elle change ce qui passe à JavaScript, chaque méthode des tableaux et chaque `push`. Son plancher, la boucle de T4 écrite ainsi à la main, prenait 2,3 fois le temps de TypeScript dans le même regard : elle n’amènerait pas T4 à TypeScript, et T1, T2 et T5 n’en ont pas besoin.

**Le retour au texte**, mesuré à part de v1 (M043) :

- **w1** : `toText()` remplit son `Uint8Array` par `set`, là où v0 donne le tableau au constructeur.

**L’encodage en pourcent.** Les deux sont l’`encodeURIComponent` de JavaScript à l’octet près ; un module géré appelle celle du moteur, un module possédé une fonction du runtime. Un texte de JavaScript avec une moitié de paire de substitution, sur lequel celle de JavaScript lève une erreur, donne `%EF%BF%BD`, le caractère que `toUtf8()` et un module possédé y mettent déjà.

- **e1, une méthode** : `text.encodeURIComponent()`.
- **e2, l’écriture de JavaScript** : `encodeURIComponent(text)`, sauf si le programme donne ce nom à quelque chose à lui.

`decodeURIComponent` ne fait pas partie de cette décision.

## Les programmes

T1 à T5 de la décision 0086, tels quels ; et

- **T6, textes courts** : 100 000 clés d’une dizaine de caractères, chacune hachée par une fonction qui prend ses octets, comme T5 le fait pour un seul texte. Ici un appel coûte plus que sa copie.
- **T4e** : T4 écrit avec `encodeURIComponent`, ligne par ligne comme le fait TypeScript.

## Les critères

Rapports de temps dans un même processus, 3 passages de 21 tours, ordre alterné, intervalles à 95 %, TypeScript et v1 chronométrés deux fois chacun (A/A) ; chaque module construit pour la production, `--allocator tlsf`, et le script échoue si l’un de ceux qu’il chronomètre vérifie une opération entière (M084). « Au plus » s’entend de la borne haute de l’intervalle.

- **K1, juste.** Chaque programme donne le résultat de TypeScript. Chaque usage laissé hors de la liste de v1, un par un, donne ce que donne un module possédé. 100 000 textes tirés d’une graine, avec des caractères d’un à quatre octets et des paires brisées, sont encodés comme l’`encodeURIComponent` du moteur les encode, en débogage, en production et en géré.
- **K2, v1 atteint TypeScript** : en géré, T1, T2 et T5 au plus 1,25 du temps de TypeScript, et au plus 0,80 de celui de v0.
- **K3, v1 ne ralentit rien** : en géré, T3, T4 et T6 au plus 1,05 de v0. **w1** de même sur T3 et T4, et sous 1,00 sur l’un d’eux.
- **K4, encodage en pourcent** : T4e géré au plus 1,25 du temps de TypeScript, et dans un module possédé au plus 1,00 de celui de T4 au même endroit.
- **K5, facilité** : T4e change moins de jetons du TypeScript que T4 (155) ; entre e1 et e2, celle qui en change le moins.
- **K6, aucune régression** : aucun module comparé ne grossit, sauf ceux qui prennent v1 ou `encodeURIComponent` ; le compilateur prend au plus 1,05 de son temps ; son budget est de 4 Kio pour v1 et w1 ensemble, de 4 Kio pour `encodeURIComponent`. Les deux méthodes de la décision 0086 et leur fonction du runtime, construites, pesaient 3 224.

**Le choix.** v1 atterrit sur K1, K2, K3 et K6 ; w1 sur sa part de K3 ; de e1 et e2, celle qui change le moins de jetons atterrit sur K1, K4, K5 et K6, l’autre si elle seule dépasse son budget. Chaque partie atterrit ou non sans les autres. Ce qui n’atterrit pas quitte le compilateur.

## Le premier passage, et ce qui est reconstruit (2026-12-23)

À `3044e5e`, [le premier passage](../../../bench/bytes/first/RESULTS.md) tient tous les critères sauf une part de K4 : dans un module possédé, T4e prend 1,014 (1,002 à 1,026) du temps de T4, là où 1,00 au plus était enregistré. e2 est celle que K5 choisit, 11 jetons changés contre 12 pour e1 et 155 pour la boucle.

La cause, cherchée à part : la fonction du runtime branche à chaque octet, gardé ou écrit `%` et deux chiffres, et un processeur ne peut pas deviner lequel. **Enregistré maintenant, avant d’être mesuré : la même fonction sans branchement sur le texte**, rien d’autre ne change ; son sens, ses tests et chaque critère restent. Si K4 est encore manqué, `encodeURIComponent` n’atterrit pas.
