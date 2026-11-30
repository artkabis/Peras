# La source de Mnémosyne : la conversation et son Markdown

_Original anglais : [../en/mnemosyne.md](../en/mnemosyne.md)._

L’énoncé sur lequel repose la scène L3 de la [décision 0052](decisions/0052-beside-javascript.md) : la conversation que montre chaque version, et le sous-ensemble de Markdown que chaque version change en HTML. Il est écrit une fois, ici ; le TypeScript ([`examples/mnemosyne/src/markdown.ts`](../../examples/mnemosyne/src/markdown.ts)) et le Peras ([`examples/mnemosyne/src/markdown.peras`](../../examples/mnemosyne/src/markdown.peras)) sont tous deux écrits d’après lui, et doivent donner le même HTML, octet pour octet (ligne G8 de la grille de la [décision 0054](decisions/0054-method-of-the-benchmarks.md)).

## La conversation

[`examples/mnemosyne/src/conversation.ts`](../../examples/mnemosyne/src/conversation.ts) : le message `i` de la conversation de graine `s` est tiré de `lowbias32` (Wellons, 2018), le hachage du jardin, par un flux de tirages de graine `s × 1000003 + i`, pour qu’un message puisse être refait seul. Un message pair est une question, une ligne ; un impair est une réponse : un paragraphe, puis jusqu’à trois blocs parmi un bloc de code délimité, un tableau, une liste, une liste numérotée et un paragraphe. Son texte contient du code en ligne, du texte fort, les caractères `<`, `&` et `"` qu’il faut échapper, et des lettres hors de l’ASCII. La conversation de la scène est celle de la graine 54, à 500, 5 000 et 20 000 messages ; le JSON de ses 200 premiers messages a le SHA-256 `9552f8a3…0a2ee7`, que garde un test.

## Le sous-ensemble de Markdown

Un sous-ensemble de CommonMark (CommonMark Spec 0.31.2), énoncé pour pouvoir s’écrire de même dans un langage qui compte les chaînes en unités UTF-16 et dans un langage qui les compte en octets : un analyseur ne fait que couper sur des marqueurs ASCII, comparer des préfixes et rogner ; il n’indexe jamais une chaîne. Rogner, c’est ôter aux deux bouts les espaces, tabulations, retours chariot et sauts de ligne, et eux seuls.

Un message est coupé en lignes à chaque saut de ligne. Depuis la première ligne, chaque ligne ouvre un bloc :

1. **Un bloc de code délimité** : une ligne qui commence par trois accents graves. Ce qui les suit, rogné, est son langage, s’il y en a un. Les lignes d’après, jusqu’à une ligne qui vaut trois accents graves une fois rognée, ou jusqu’à la fin, sont son texte, joint par des sauts de ligne : `<pre><code class="language-L">texte</code></pre>`, le texte échappé, l’attribut écrit seulement quand il y a un langage.
2. **Un tableau** : une ligne qui commence par `|`, suivie d’une ligne de séparateurs. Les cellules d’une ligne sont ce qui se trouve entre ses `|`, chacune rognée, le premier morceau laissé de côté, et le dernier aussi quand la ligne rognée finit par `|`. Une ligne de séparateurs a au moins une cellule, et chaque cellule n’est pas vide et n’est faite que de `-` et de `:` une fois rognée. La première ligne donne la tête, `<th>` ; chaque ligne suivante qui commence par `|` donne une rangée, `<td>` : `<table><thead><tr>…</tr></thead><tbody><tr>…</tr>…</tbody></table>`. Une ligne qui commence par `|` et que ne suit pas une ligne de séparateurs est du texte.
3. **Une liste** : des lignes qui commencent par `- ` : `<ul><li>…</li>…</ul>`, chaque élément ce qui suit `- `, rogné.
4. **Une liste numérotée** : des lignes qui commencent par un nombre sous sa forme canonique, les chiffres d’un `i32` positif ou nul sans signe, sans espace et sans zéro de tête, suivis de `. ` : `<ol><li>…</li>…</ol>`, chaque élément ce qui suit le premier `. `, rogné. Une ligne vide entre deux éléments termine la liste.
5. **Une ligne vide**, vide une fois rognée, termine le paragraphe en cours.
6. **Toute autre ligne** est du texte : rognée, elle rejoint le paragraphe en cours, après une espace. Un paragraphe se termine à une ligne vide, à l’ouverture d’un autre bloc, ou à la fin : `<p>…</p>`.

Les blocs sont écrits l’un après l’autre, sans rien entre eux.

**Le texte en ligne**, dans un paragraphe, un élément ou une cellule. Il est coupé à chaque accent grave : les morceaux de rang impair sont du code, `<code>…</code>`, leur texte échappé ; les autres sont du texte, échappé, puis coupé à chaque `**`, dont les morceaux de rang impair sont `<strong>…</strong>`. Un marqueur sans sa paire, le dernier accent grave ou le dernier `**` quand leur nombre est impair, est écrit tel quel, son morceau comme du texte. Le texte fort ne traverse pas un code en ligne.

**Échapper**, c’est écrire `&` comme `&amp;`, puis `<` comme `&lt;`, `>` comme `&gt;` et `"` comme `&quot;`.

## Ce qui le tient

- [`examples/mnemosyne/test/cases.ts`](../../examples/mnemosyne/test/cases.ts) : 22 messages écrits à la main aux bords de cet énoncé, chacun avec le HTML qu’il donne ; [`test/markdown.test.ts`](../../examples/mnemosyne/test/markdown.test.ts) vérifie le TypeScript face à eux, et l’empreinte de la conversation.
- [`e2e/markdown.test.ts`](../../examples/mnemosyne/e2e/markdown.test.ts) : le module Peras, construit pour la production par le `perasc` de release, donne le même HTML que les cas et que le TypeScript, sur 3 000 messages de la conversation.
- Cassé exprès avant d’être gardé (constat M015) : `<strong>` écrit `<b>` dans le Peras a fait différer 2 835 des 3 020 messages ; la forme canonique d’un nombre laissée de côté en a fait différer 2, tous deux des cas écrits à la main, ce qui est pourquoi ils sont gardés.

## Écrit comme l’écrirait un utilisateur

Le Peras a d’abord été écrit avec un `.copy()` partout où une chaîne était donnée à une fonction, par prudence ; sans aucun, le vérificateur l’accepte, le HTML est le même, et le module est plus petit de 324 octets, 16 528 octets : le compilateur prête les chaînes de lui-même. La version gardée est celle sans. Aucun diagnostic n’a été rencontré ; les deux analyseurs ont la même structure, fonction pour fonction, sauf une : le `flush` du TypeScript est une fermeture qui écrit un `let` de sa fonction, ce que Peras refuse (E0251, comme le dit [Peras tel qu’il est aujourd’hui](../../agents/today.md)), aussi le Peras écrit-il à chaque endroit ce qu’il fait.
