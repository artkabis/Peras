# Messages français — traduction de en.ftl, qui fait foi.
# Chaque clé de en.ftl doit exister ici ; sinon la CI échoue.

cli-version = perasc { $version }
cli-usage =
    Utilisation : perasc <commande> [options]

    Commandes :
      check <fichier>... vérifie des fichiers .peras et .apeiron et signale toutes les erreurs
      build <fichier>    compile un fichier .peras en WebAssembly, ou un fichier .apeiron en JavaScript
      fmt <fichier>...   formate chaque fichier sur place, à une largeur de 100, comme Prettier le fait pour TypeScript ; avec --check, n’en change aucun et nomme ceux qu’il changerait
      serve              répond aux requêtes d’un éditeur ou d’un outil, en JSON ligne à ligne sur l’entrée et la sortie standard
      explain <code>     explique un code d’erreur, par exemple `perasc explain E0001`

    Options :
      --lang <en|fr>     langue des messages (par défaut : PERAS_LANG, puis la locale du système)
      --json             affiche les diagnostics de `check` et `build` en JSON sur la sortie standard
      --backend <nom>    générateur de `build` : direct (par défaut, aucun autre outil) ou rust (cargo, wasm-bindgen)
      --out <dossier>    dossier de sortie de `build` (par défaut : dist)
      --no-optimize      saute les optimisations de l’IR dans `build` (backend direct)
      --tests            un build des blocs `test` du fichier, pour vitest-peras (décision 0040)
      --allocator <nom>  le build : debug (défaut, chaque bug mémoire et chaque débordement d’entier attrapés) ou tlsf (production, temps borné, les entiers bouclent)
      --simd <on|off>    SIMD de WebAssembly dans les boucles et le runtime : on (par défaut, plus rapide) ou off (se charge sans lui, comme Safari avant 16.4)
      --threads <on|off> boucles `parallel for` sur plusieurs fils, là où la page est isolée entre origines : off (par défaut) ou on
      --link <on|off>    le runtime lié dans le .wasm du module, ses appels internes à un seul module (décision 0016) : on (par défaut) ou off
      --imports <mode>   imports de fichiers .peras dans un module .apeiron : built (par défaut, chacun compilé à côté) ou source (gardés pour un bundler comme Vite)
      --color <quand>    colore les diagnostics : auto (par défaut), always, never ; NO_COLOR est respecté
      -V, --version      affiche la version
      -h, --help         affiche cette aide
cli-unknown-argument = argument inconnu `{ $argument }`
cli-unknown-command = commande inconnue `{ $command }`
cli-missing-value = `{ $option }` attend une valeur
cli-invalid-value = valeur `{ $value }` invalide pour `{ $option }`
cli-no-files = `check` attend au moins un fichier
cli-fmt-no-files = `fmt` attend au moins un fichier
cli-fmt-refused = `{ $path }` est laissé tel quel : { $count ->
    [one] une erreur de syntaxe
   *[other] { $count } erreurs de syntaxe
}, que `perasc check { $path }` montre
cli-fmt-write-error = impossible d’écrire `{ $path }` : { $reason }
cli-fmt-too-large = `{ $path }` est trop grand pour être formaté
cli-no-build-file = `build` attend un fichier .peras ou .apeiron
cli-missing-code = `explain` attend un code d’erreur, par exemple E0001
cli-unknown-code = code d’erreur inconnu `{ $code }`
cli-not-a-source = `{ $path }` n’est pas un source Peras : l’extension doit être .peras ou .apeiron
cli-not-found = `{ $path }` n’existe pas
cli-not-utf8 = `{ $path }` n’est pas du texte UTF-8
cli-read-error = impossible de lire `{ $path }` : { $reason }
cli-hidden-errors = { $count ->
    [one] 1 autre erreur
   *[other] { $count } autres erreurs
} dans { $path }, non affichées : la limite est de { $limit } par fichier
cli-build-ok = { $file } compilé dans { $out } ({ $bytes } octets, { $ms } ms)
cli-write-error = impossible d’écrire la sortie : { $reason }
cli-tool-missing = `{ $tool }` est nécessaire au backend Rust mais n’est pas installé : installez-le, ou utilisez `--backend direct`
cli-vectors-simd-off = ce module calcule avec des vecteurs (`f32x4`, `i32x4`, `f64x2`), qui demandent le SIMD de WebAssembly : construisez-le sans `--simd off`
cli-tool-failed = `{ $tool }` a échoué sur du code généré par perasc : c’est un bug de perasc, signale-le avec la sortie ci-dessous
cli-internal-error = le vérificateur d’IR a refusé le code produit par perasc : c’est un bug de perasc, signale-le avec les lignes ci-dessous
cli-summary-ok = { $files ->
    [one] 1 fichier vérifié, aucune erreur
   *[other] { $files } fichiers vérifiés, aucune erreur
}
cli-summary-errors = { $errors ->
    [one] 1 erreur : la compilation est bloquée
   *[other] { $errors } erreurs : la compilation est bloquée
}

## Lexer (E0001–E0099)

# E0001
lex-invalid-character = { $count ->
    [one] caractère invalide { $character } ({ $codepoint })
   *[other] { $count } caractères invalides, à partir de { $character } ({ $codepoint })
}
lex-invalid-character-label = { $count ->
    [one] ce caractère n’est pas autorisé dans du code Peras
   *[other] ces caractères ne sont pas autorisés dans du code Peras
}
lex-invalid-character-why = Hors des chaînes et des commentaires, le code Peras n’utilise que des lettres ASCII, des chiffres, `_`, des espaces et les opérateurs du langage.
lex-invalid-character-fix-remove = { $count ->
    [one] supprimez ce caractère
   *[other] supprimez ces caractères
}
lex-invalid-character-fix-replace = remplacez { $character } par `{ $replacement }`, le caractère ASCII auquel il ressemble
lex-invalid-character-fix-identifier = les noms n’utilisent que des lettres ASCII, des chiffres et `_` : renommez-le, par exemple `cafe` au lieu de `café` ; pour afficher du texte, mettez-le dans une chaîne

# E0002
lex-unterminated-string = chaîne non terminée
lex-unterminated-string-label = cette chaîne n’est jamais fermée
lex-unterminated-string-end-label = la ligne s’arrête ici, avant le `{ $quote }` fermant
lex-unterminated-string-why = Une chaîne doit se fermer sur la ligne où elle commence ; pour y mettre un retour à la ligne, écrivez `\n`.
lex-unterminated-string-fix = fermez la chaîne avec `{ $quote }`

# E0003
lex-unterminated-block-comment = commentaire de bloc non terminé
lex-unterminated-block-comment-label = ce commentaire n’est jamais fermé
lex-unterminated-block-comment-why = Un commentaire `/*` court jusqu’au prochain `*/` ; sans lui, tout le reste du fichier est un commentaire.
lex-unterminated-block-comment-fix = fermez le commentaire avec `*/`

# E0004
lex-invalid-escape = séquence d’échappement invalide `{ $escape }`
lex-invalid-escape-unknown-label = `\{ $character }` n’est pas une séquence d’échappement
lex-invalid-escape-braces-label = Peras écrit le point de code entre accolades
lex-invalid-escape-unicode-label = échappement Unicode invalide
lex-invalid-escape-why = Les chaînes n’acceptent que `\n`, `\r`, `\t`, `\0`, `\\`, `\'`, `\"` et `\u{"{"}…{"}"}` avec 1 à 6 chiffres hexadécimaux désignant une valeur scalaire Unicode.
lex-invalid-escape-fix-backslash = pour écrire une barre oblique inverse, doublez-la : `\\`
lex-invalid-escape-fix-braces = écrivez `{ $replacement }`
lex-invalid-escape-fix-unicode = écrivez un point de code de `\u{"{"}0{"}"}` à `\u{"{"}10FFFF{"}"}`, hors substituts `\u{"{"}D800{"}"}` à `\u{"{"}DFFF{"}"}`

# E0005
lex-malformed-number = nombre mal formé `{ $literal }`
lex-number-no-digits-label = aucun chiffre après `{ $prefix }`
lex-number-no-digits-why = Un préfixe `0x`, `0o` ou `0b` doit être suivi d’au moins un chiffre.
lex-number-no-digits-fix = ajoutez des chiffres après le préfixe, par exemple `0xFF`
lex-number-invalid-digit-label = `{ $digit }` n’est pas un chiffre { $base ->
    [2] binaire
    [8] octal
   *[other] hexadécimal
}
lex-number-invalid-digit-why = Les nombres binaires (`0b`) utilisent les chiffres 0 et 1, les octaux (`0o`) de 0 à 7, les hexadécimaux (`0x`) de 0 à 9 et de a à f.
lex-number-invalid-digit-fix = supprimez ce chiffre, ou changez le préfixe pour la bonne base
lex-number-leading-zero-label = zéro en tête
lex-number-leading-zero-why = En JavaScript, `012` désignait autrefois un nombre octal ; Peras interdit cette ambiguïté et écrit les nombres octaux avec `0o`.
lex-number-leading-zero-fix = supprimez les zéros en tête
lex-number-leading-zero-fix-ambiguous = écrivez `{ $octal }` pour un nombre octal, ou `{ $decimal }` pour un nombre décimal
lex-number-underscore-label = `_` doit se trouver entre deux chiffres
lex-number-underscore-why = Les tirets bas séparent des groupes de chiffres, comme dans `1_000_000` ; ils ne peuvent ni commencer ni finir un nombre, ni toucher un `.` ou un préfixe, ni se suivre.
lex-number-underscore-fix = supprimez ce `_`
lex-number-exponent-label = l’exposant n’a aucun chiffre
lex-number-exponent-why = Un exposant demande des chiffres après `e`, comme dans `1e3` ou `2.5e-4`.
lex-number-exponent-fix = ajoutez des chiffres après `e`, ou supprimez le `e`
lex-number-suffix-label = `{ $suffix }` inattendu après le nombre
lex-number-suffix-why = Les nombres littéraux n’ont pas de suffixe d’unité ou de type : le type vient du contexte ou d’une annotation.
lex-number-suffix-fix = supprimez `{ $suffix }` ; pour choisir un type, annotez la variable, par exemple `let x: f32 = 5.0`
lex-number-radix-fraction-label = seuls les nombres décimaux peuvent avoir une partie fractionnaire
lex-number-radix-fraction-why = Les nombres hexadécimaux, octaux et binaires sont des entiers ; seuls les nombres décimaux ont une partie fractionnaire ou un exposant.
lex-number-radix-fraction-fix = écrivez le nombre en décimal

# E0006
lex-strict-equality = `{ $operator }` n’existe pas en Peras
lex-strict-equality-label = écrivez `{ $replacement }`
lex-strict-equality-why = Peras ne convertit jamais les types implicitement : `==` et `!=` comparent donc déjà strictement, comme `===` et `!==` en JavaScript.
lex-strict-equality-fix = remplacez `{ $operator }` par `{ $replacement }`

# E0007
lex-bidi-control = caractère invisible de contrôle bidirectionnel { $codepoint } ({ $name })
lex-bidi-control-label = ce caractère invisible change l’ordre dans lequel le code s’affiche
lex-bidi-control-why = Un caractère de contrôle bidirectionnel peut faire paraître le code différent de ce qu’il compile (l’attaque Trojan Source, CVE-2021-42574) : il est donc refusé partout, chaînes et commentaires compris.
lex-bidi-control-fix-remove = supprimez ce caractère
lex-bidi-control-fix-escape = écrivez-le sous forme d’échappement `{ $escape }`, qui reste visible

# E0008
lex-source-too-large = fichier source trop volumineux
lex-source-too-large-label = ce fichier fait { $size } octets
lex-source-too-large-why = Les positions dans le source sont des nombres sur 32 bits : un fichier source doit faire moins de 4 Gio.
lex-source-too-large-fix = découpez ce fichier en plusieurs modules

## Parser (E0100–E0199)

# E0100
parse-expected-expression = valeur attendue, trouvé { $eof ->
    [1] la fin du fichier
   *[other] `{ $found }`
}
parse-expected-expression-label = une valeur est attendue ici
parse-expected-expression-why = Une expression est attendue à cet endroit : un nombre, une chaîne, un nom, un appel comme `f(x)` ou un calcul comme `a + 1`.
parse-expected-expression-fix = écrivez la valeur manquante, ou supprimez ce qui précède cet endroit

# E0101
parse-missing-semicolon = `;` manquant
parse-missing-semicolon-label = l’instruction se termine ici
parse-missing-semicolon-why = Chaque instruction se termine par `;`. Peras ne devine pas où une instruction s’arrête, contrairement à l’insertion automatique de JavaScript, qui peut fusionner deux lignes en une seule instruction.
parse-missing-semicolon-fix = ajoutez `;`

# E0102
parse-expected-name = { $what ->
    [function] nom de fonction attendu
    [variable] nom de variable attendu
    [parameter] nom de paramètre attendu
    [field] nom de champ attendu
    [attribute] nom d’attribut attendu
    [struct] nom de structure attendu
    [enum] nom d’énumération attendu
    [variant] nom de variante attendu
    [type-parameter] nom de paramètre de type attendu
    [constraint] nom de contrainte attendu
    [type] nom de type attendu
    [interface] nom d’interface attendu
   *[other] nom attendu
}, trouvé { $eof ->
    [1] la fin du fichier
   *[other] `{ $found }`
}
parse-expected-name-label = un nom est attendu ici
parse-expected-name-why = Un nom commence par une lettre ou `_`, suivie de lettres, de chiffres ou de `_`. Les mots-clés comme `fn`, `let` ou `match` sont réservés.
parse-expected-name-fix = écrivez un nom ici
parse-expected-name-fix-keyword = `{ $keyword }` est un mot-clé : choisissez un autre nom, par exemple `{ $keyword }_`
parse-reserved-name-why = JavaScript réserve `{ $word }`, aucun programme TypeScript ne nomme donc rien ainsi. Peras le garde libre aussi : une version suivante pourra donner un sens à ce mot sans casser un programme. Un champ et une méthode peuvent le porter, `store.{ $word }`.
parse-reserved-name-fix = choisissez un autre nom, par exemple `{ $word }_`

# E0103
parse-unclosed = `{ $open }` non fermé
parse-unclosed-open-label = `{ $open }` ouvert ici
parse-unclosed-label = `{ $close }` attendu ici, avant { $eof ->
    [1] la fin du fichier
   *[other] `{ $found }`
}
parse-unclosed-why = Chaque `(`, `[`, `{"{"}` et `<` a besoin de son `)`, `]`, `{"}"}` ou `>` fermant ; l’analyse a atteint la fin de la construction avant.
parse-unclosed-fix = fermez-le avec `{ $close }`

# E0104
parse-unexpected = symbole inattendu : { $eof ->
    [1] la fin du fichier
   *[other] `{ $found }`
}
parse-unexpected-label = ceci ne peut pas apparaître ici
parse-unexpected-expected-label = `{ $expected }` attendu
parse-unexpected-separator-label = `,` ou `{ $close }` attendu
parse-unexpected-why = Chaque construction a une forme fixe, comme `fn nom(paramètre: Type): Type {"{"} … {"}"}` ou `let nom = valeur;`, et ce symbole n’y a pas sa place à cet endroit.
parse-unexpected-fix = vérifiez s’il manque un opérateur, un séparateur ou une parenthèse sur cette ligne
parse-compound-bitwise = `{ $operator }` n’est pas un opérateur de Peras
parse-compound-bitwise-label = pas de forme d’affectation de `{ $operator }`
parse-compound-bitwise-why = Peras affecte avec `=`, `+=`, `-=`, `*=`, `/=` et `%=` ; les opérateurs bit à bit et de décalage n’ont pas de forme d’affectation.
parse-compound-bitwise-fix = écrivez l’affectation en entier : `x = x { $operator } valeur`

parse-attribute = { $reason ->
    [unknown] `@{ $name }` n’est pas un attribut de Peras
   *[place] `@{ $name }` se trouve devant ce qui n’est pas une fonction
}
parse-attribute-label = ici
parse-attribute-why = Peras connaît un attribut, `@frame`, écrit devant une fonction : il prouve que la fonction ne fait ni n’agrandit aucun bloc du tas (décision 0081). Tout autre, ou un attribut devant une structure, une énumération ou une variable, ne serait lu par rien, et promettrait ce que rien ne tient.
parse-attribute-fix = écrivez `@frame` devant une fonction, ou retirez l’attribut
# E0105
parse-expected-type = type attendu, trouvé { $eof ->
    [1] la fin du fichier
   *[other] `{ $found }`
}
parse-expected-type-label = un type est attendu ici, par exemple `i32`
parse-expected-type-why = Un type suit `:` dans un paramètre, un type de retour ou une variable annotée : `i32`, `f64`, `bool`, `Array<f32>`, `Option<i32>`…
parse-expected-type-fix = écrivez un type, par exemple `i32`

# E0106
parse-removed-keyword = `{ $keyword }` n’existe pas en Peras
parse-removed-keyword-label = écrivez `{ $replacement }`
parse-removed-keyword-why = { $keyword ->
    [var] `var` porte sur toute la fonction et peut être déclaré deux fois ; Peras n’a que `let` et `const`, limités à leur bloc.
   *[other] Peras déclare les fonctions avec `fn`, qui n’a jamais de `this` dynamique.
}
parse-removed-keyword-fix = remplacez `{ $keyword }` par `{ $replacement }`

parse-foreign = { $form ->
    [conditional] `a ? b : c`
    [nullish] `a ?? b`
    [not-null] `x!`
    [as] `x as T`
    [power] `a ** b`
    [object] `{"{"} x: 1 {"}"}`, un objet écrit sur place,
    [spread] `...xs`
    [step] `++i`
    [regex] une expression régulière
    [async-arrow] une fonction fléchée `async`
    [new] `new`
    [typeof] `typeof`
    [delete] `delete`
    [function] `function` comme valeur
    [class] `class`
    [try] `try`
    [throw] `throw`
    [switch] `switch`
    [text-pattern] un texte comme cas d’un `match`
    [do] `do … while`
    [pair] `const [a, b] = paire`
    [fields] `const {"{"} x, y {"}"} = point`
    [array-type] `T[]`
    [union] `A | B`, une union de types,
    [literal-type] un texte comme type
    [object-type] `{"{"} x: T {"}"}`, un type écrit sur place,
    [readonly] `readonly`
    [function-type] un paramètre nommé dans un type de fonction
    [export-default] `export default`
    [export-list] `export {"{"} a {"}"}`
    [import-whole] un import sans `{"{ }"}`
    [import-type] `import type`
    [import-as] `import {"{"} a as b {"}"}`
    [interface-fields] une `interface` avec des champs
    [enum-value] une variante égale à une valeur
    [default-parameter] un paramètre avec une valeur par défaut
    [extends] `extends`
   *[arrow-item] une fonction déclarée avec `const`
} n’existe pas en Peras
parse-foreign-label = une forme de TypeScript
parse-foreign-why = { $form ->
    [conditional] `if` est une instruction ; un `match` donne une valeur.
    [nullish] Une valeur qui peut manquer est une `Option<T>` : `unwrapOr` la donne, ou ce qui suit, calculé seulement quand il n’y en a pas.
    [not-null] Une `Option<T>` vide n’a pas de valeur à donner : le programme dit ce qui se passe alors.
    [as] Un type écrit après une valeur ne la change pas. Un nombre se convertit par une méthode, qui dit en quoi, et une valeur lue dans du JSON est vérifiée par `T.fromJson(texte)`.
    [power] Une puissance est `Math.pow`, ou la méthode `pow`.
    [object] Une valeur aux champs nommés est une structure : son type se déclare une fois, `struct Point {"{"} x: f64; y: f64; {"}"}`, et son nom la construit, ses champs dans leur ordre.
    [object-type] Un type aux champs nommés est une structure, déclarée une fois et utilisée par son nom.
    [spread] Un tableau se copie et s’agrandit par ses méthodes, et une fonction prend le tableau lui-même.
    [step] `i++` et `i--` sont des instructions, écrites après la variable.
    [regex] Une `String` se lit par ses méthodes : `indexOf`, `split`, `startsWith`, `replaceAll`, `parseI32`.
    [async-arrow] Seule une fonction déclarée attend : une `async fn`.
    [new] Une structure se construit par son nom, une table et un ensemble par `Map.new()` et `Set.new()`, et une erreur est une valeur, `Err(…)`.
    [typeof] Une valeur a un seul type, connu à la compilation.
    [delete] Une structure garde ses champs, et une table perd une clé par sa méthode.
    [function] Une fonction écrite sur place est une fonction fléchée.
    [class] Une structure porte les données, `impl` ses méthodes, et une `interface` dit ce que plusieurs partagent ; rien n’hérite.
    [try] Une erreur est une valeur, pas un saut : une fonction qui peut échouer donne un `Result<T, E>`, et son appelant le lit.
    [throw] Une erreur est une valeur, pas un saut : une fonction qui peut échouer le dit dans son type, `Result<T, E>`, et la rend.
    [switch] `match` compare une valeur à chaque cas, vérifie qu’aucun n’est oublié, et ne passe jamais au suivant.
    [text-pattern] Un `match` sépare ce que le compilateur sait compter : les variantes d’une énumération, une option, `true` et `false`, des entiers.
    [do] `while` est la boucle à condition.
    [pair] Une déclaration nomme une seule valeur. Une boucle sépare une paire, `for (const [k, v] of m)`, comme le paramètre d’une fonction fléchée.
    [fields] Une déclaration nomme une seule valeur.
    [array-type] Le type d’un tableau s’écrit d’une seule façon, `Array<T>`.
    [union] Une valeur a un seul type. Une parmi plusieurs sortes est un `enum`, une qui peut manquer une `Option<T>`.
    [literal-type] Une valeur parmi quelques-unes est un `enum`, dont le `match` vérifie qu’aucune n’est oubliée.
    [readonly] Un paramètre ne peut qu’être lu, sauf s’il dit `inout`, et un `const` ne change jamais.
    [function-type] Un type de fonction donne les types de ses paramètres, pas leurs noms : `(i32) => i32`.
    [export-default] Un module exporte des noms, et chacun s’importe par le sien.
    [export-list] Ce qu’un module exporte se dit là où c’est déclaré.
    [import-whole] Ce qui est importé est nommé, entre accolades.
    [import-type] Une structure ou une énumération s’importe comme une fonction.
    [import-as] Un nom importé est celui que donne son module.
    [interface-fields] Un type avec des champs est un `struct` ; une `interface` liste les méthodes que plusieurs types partagent.
    [enum-value] Une variante est un cas, ni un nombre ni un texte ; elle peut porter des données, `Circle(f64)`.
    [default-parameter] Chaque paramètre reçoit exactement un argument.
    [extends] Ce qu’un paramètre de type doit savoir faire suit un deux-points : `T: Ord`.
   *[arrow-item] Une fonction d’un module se déclare avec `fn`, et son nom est une valeur.
}
parse-foreign-fix = { $form ->
    [conditional] écrivez un `match`, ou changez une variable dans un `if`
    [nullish] écrivez `unwrapOr`
    [not-null] `x.unwrapOr(repli)`, ou testez-la : dans le bloc de `if (x.isSome())`, `x` est sa valeur
    [as] convertissez un nombre avec `toF64()`, `toI32()` et les autres
    [power] écrivez `Math.pow`
    [object] construisez-la par son nom : `Point(1.0, 2.0)`
    [object-type] déclarez un `struct`, et écrivez son nom ici
    [spread] `xs.concat([x])` donne une copie plus longue, `xs.push(x)` agrandit un tableau sur place
    [step] écrivez-le après la variable, comme une instruction
    [regex] utilisez les méthodes de `String`, ou appelez celles de JavaScript dans un bloc `extern` d’un module managed
    [async-arrow] déclarez une `async fn`, et appelez-la dans la fonction fléchée
    [new] `Point(1.0, 2.0)`, `Map.new()`, `Set.new()` ou `Err("…")`
    [typeof] utilisez un `enum` pour une valeur de plusieurs sortes, et `match` pour les distinguer
    [delete] `m.delete(clé)` sur une table ; pour un champ, une `Option<T>` mise à `None`
    [function] écrivez `(x) => x + 1`
    [class] `struct Counter {"{"} count: i32; {"}"}`, puis `impl Counter {"{"} fn next(self): i32 {"{"} … {"}"} {"}"}`
    [try] `match (read()) {"{"} Ok(v) => …, Err(e) => … {"}"}`, ou transmettez l’erreur avec `?`
    [throw] `return Err("…");`, dans une fonction dont le résultat est un `Result<T, String>`
    [switch] `match (x) {"{"} 1 => …, 2 => …, _ => … {"}"}`
    [text-pattern] comparez le texte, `if (kind == "add") {"{"} … {"}"} else if …`, ou lisez-le une fois dans un `enum`, que chaque `match` couvre alors
    [do] `while (true) {"{"} …; if (fini) {"{"} break; {"}"} {"}"}`
    [pair] gardez la paire et lisez ses parties : `const p = minmax(xs);`, puis `p.0` et `p.1`
    [fields] lisez chaque champ : `const x = point.x;`
    [array-type] écrivez `Array<T>`
    [union] `enum Id {"{"} Number(i32), Text(String) {"}"}`, ou `Option<T>`
    [literal-type] `enum Mode {"{"} Light, Dark {"}"}`
    [readonly] supprimez `readonly`
    [function-type] supprimez les noms
    [export-default] supprimez `default`, et importez-la par son nom : `import {"{"} nom {"}"} from "./fichier.peras";`
    [export-list] écrivez `export` devant chaque déclaration
    [import-whole] nommez ce que vous importez : `import {"{"} a, b {"}"} from "./fichier.peras";`
    [import-type] supprimez `type`
    [import-as] importez-le sous son propre nom
    [interface-fields] remplacez `interface` par `struct`
    [enum-value] supprimez la valeur ; pour un nombre ou un texte par cas, écrivez une fonction avec un `match`
    [default-parameter] donnez l’argument à chaque appel, ou prenez une `Option<T>` et lisez-la avec `unwrapOr`
    [extends] écrivez un deux-points
   *[arrow-item] `fn nom(x: i32): i32 {"{"} … {"}"}`
}

# E0107
parse-number-too-large = le nombre `{ $literal }` est trop grand
parse-number-too-large-int-label = ne tient pas sur 64 bits
parse-number-too-large-float-label = est infini en flottant 64 bits
parse-number-too-large-why = Les entiers les plus larges font 64 bits (`i64` jusqu’à 9223372036854775807, `u64` jusqu’à 18446744073709551615), et un `f64` ne peut dépasser environ 1.8e308.
parse-number-too-large-fix = utilisez une valeur plus petite

# E0108
parse-chained-comparison = les comparaisons ne peuvent pas s’enchaîner
parse-chained-comparison-first-label = première comparaison
parse-chained-comparison-label = deuxième comparaison
parse-chained-comparison-why = En JavaScript, `a < b < c` compare le booléen `a < b` à `c`, ce qui n’est presque jamais voulu ; Peras le refuse.
parse-chained-comparison-fix = comparez chaque paire et reliez-les avec `&&` : `{ $suggestion }`
parse-chained-comparison-fix-mixed = découpez l’expression avec `&&`, ou ajoutez des parenthèses pour montrer ce qui est comparé

# E0109
parse-bitwise-mix = `{ $bitwise }` et `{ $comparison }` demandent des parenthèses
parse-bitwise-mix-label = opérateur bit à bit
parse-bitwise-mix-comparison-label = comparaison
parse-bitwise-mix-why = JavaScript lit `a & b == c` comme `a & (b == c)`, car `&`, `|` et `^` sont moins prioritaires que les comparaisons ; c’est rarement voulu, donc Peras demande d’écrire l’ordre.
parse-bitwise-mix-fix = ajoutez des parenthèses : `{ $suggestion }`

# E0110
parse-expected-item = déclaration attendue, trouvé { $eof ->
    [1] la fin du fichier
   *[other] `{ $found }`
}
parse-expected-item-label = seules des déclarations peuvent apparaître au niveau du module
parse-expected-item-why = Un module contient des déclarations : `fn`, `struct`, `let` et `const`, éventuellement précédées de `export` ou d’un attribut comme `@frame`. Les instructions vont dans le corps d’une fonction.
parse-expected-item-fix = déplacez ce code dans une fonction

# E0111
parse-too-deep = imbrication trop profonde
parse-too-deep-label = plus de { $limit } niveaux de profondeur
parse-too-deep-why = L’analyse s’arrête à { $limit } niveaux d’expressions ou de types imbriqués, pour qu’aucun fichier, même hostile ou généré, ne puisse épuiser la pile du compilateur.
parse-too-deep-fix = découpez l’expression en variables intermédiaires nommées

# E0112
parse-const-without-value = `{ $keyword }` sans valeur
parse-const-without-value-label = `{ $name }` a besoin d’une valeur
parse-const-without-value-why = Un `const` reçoit sa valeur une seule fois, là où il est déclaré, et ne change jamais.
parse-const-without-value-fix = donnez-lui une valeur avec `= …`, ou déclarez-le avec `let` pour l’affecter plus tard

# E0113
parse-assignment-in-expression = une affectation n’est pas une expression
parse-assignment-in-expression-label = `{ $operator }` affecte ici
parse-assignment-in-expression-why = En Peras, une affectation est une instruction à part entière et n’a pas de valeur : `if (a = b)` ou `x = y = 0` ne peuvent donc pas cacher une erreur.
parse-assignment-in-expression-fix-compare = pour comparer, écrivez `==`
parse-assignment-in-expression-fix = faites de l’affectation une instruction à part, sur sa propre ligne

# E0114
parse-invalid-target = impossible d’affecter cette expression
parse-invalid-target-label = ni une variable, ni un champ, ni un élément
parse-invalid-target-why = Seuls une variable (`x`), un champ (`p.x`) ou un élément (`a[i]`) peuvent être affectés, incrémentés ou décrémentés.
parse-invalid-target-fix = affectez plutôt une variable, un champ ou un élément

# E0115
parse-condition-parentheses = la condition de `{ $keyword }` demande des parenthèses
parse-condition-parentheses-label = cette condition
parse-condition-parentheses-why = Comme en TypeScript, la condition de `if` et de `while` s’écrit entre parenthèses : `if (x > 0)`.
parse-condition-parentheses-fix = mettez la condition entre parenthèses

# E0116
parse-for-in = `for…in` n’existe pas en Peras
parse-for-in-label = écrivez `of`
parse-for-in-why = En JavaScript, `for…in` parcourt les clés d’un objet, héritées comprises, sous forme de chaînes ; Peras n’a que `for…of`, qui parcourt les valeurs d’une collection.
parse-for-in-fix = remplacez `in` par `of`

# E0117
parse-jump-outside-loop = `{ $keyword }` hors d’une boucle
parse-jump-outside-loop-label = aucune boucle autour de ce `{ $keyword }`
parse-jump-outside-loop-why = `{ $keyword }` ne fonctionne qu’à l’intérieur d’un `for` ou d’un `while`, dans la même fonction.
parse-jump-outside-loop-fix = supprimez `{ $keyword }`, ou utilisez `return` pour quitter la fonction
parse-return-in-each = `return` dans une boucle à l’intérieur de `forEach`
parse-return-in-each-label = quitte la fonction donnée à `forEach`, et cette boucle avec elle
parse-return-in-each-why = `forEach` est compilé comme la boucle que c’est, où `return` passe à l’élément suivant. Depuis une boucle à l’intérieur, il faudrait quitter deux boucles à la fois.
parse-return-in-each-fix = écrivez la boucle extérieure en `for…of`, avec une variable testée après la boucle intérieure

# E0118
parse-optional-marker = `?:` n’existe pas en Peras
parse-optional-marker-label = marqueur optionnel
parse-optional-marker-why = Peras n’a pas de `undefined` ni de `null` implicites : une valeur qui peut manquer a le type `Option<T>`, et le compilateur oblige à traiter les deux cas.
parse-optional-marker-fix = écrivez le type `Option<{ $type }>`

# E0119
parse-empty-body = `;` juste après `{ $keyword }` le laisse vide
parse-empty-body-label = ce `;` termine le `{ $keyword }`
parse-empty-body-why = En JavaScript, `if (c); {"{"} … {"}"}` exécute le bloc à chaque fois : le `;` est tout le corps. Peras refuse cette erreur silencieuse ; un corps volontairement vide s’écrit `{"{"}{"}"}`.
parse-empty-body-fix = supprimez le `;`, ou écrivez `{"{"}{"}"}` pour un corps vide

## Noms et types (E0200–E0299)

check-did-you-mean = vouliez-vous dire `{ $name }` ?

# E0200
check-undefined = `{ $name }` n’est pas défini
check-undefined-label = introuvable dans cette portée
check-undefined-why = Un nom doit être déclaré avant d’être utilisé, dans cette portée ou une portée englobante : avec `let`, `const`, `fn` ou `struct`, ou comme paramètre.
check-js-global = { $kind ->
    [none] une valeur qui peut manquer est une `Option<T>` : `None`, ou `Some(valeur)`
    [console] `log(texte)` écrit dans la console, dans un module managed (`.apeiron`)
    [json] `T.fromJson(texte)` lit un `T`, une structure du programme, et `x.toJson()` en écrit une
    [random] le paquet `random-peras` tire des nombres depuis une graine ; celui de JavaScript s’appelle dans un bloc `extern` d’un module managed
    [string] `x.toString()`, ou un gabarit, écrit une valeur ; `octets.toText()` lit des octets
    [number] `texte.parseF64()` lit un nombre dans un texte ; `x.toF64()` et les autres en convertissent un
    [boolean] comparez-la : `x != 0`, `s.length > 0`
    [parse] `texte.parseI32()` et `texte.parseF64()` donnent une `Option` : `texte.parseI32().unwrapOr(0)`
    [nan] écrivez `x.isNaN()` ou `x.isFinite()`
    [object] une structure se copie par `copy()`, et ses champs sont connus ; une `Map` a `keys()`, `values()` et `entries()`
    [date] le paquet `dates-peras` a les dates et les fuseaux ; `Instant.now()` mesure un temps, dans un module managed
    [error] une erreur est une valeur : `return Err("…");`, dans une fonction qui donne un `Result<T, String>`
    [self] une méthode nomme sa valeur `self`, son premier paramètre
    [storage] `storage` est le `localStorage` de la page, dans un module managed (`.apeiron`)
    [clock] `Instant.now()`, ou `now()`, dans un module managed (`.apeiron`)
   *[extern] déclarez ce qu’il vous en faut dans un bloc `extern` d’un module managed (`.apeiron`)
}
check-undefined-fix = déclarez-le, ou vérifiez son orthographe
check-undefined-range = écrivez la boucle comptée, `for (let i = 0; i < n; i++)`
check-undefined-array = écrivez `new Array(n).fill(value)`, ou `Array.from({"{"} length: n {"}"}, (_, i) => value)`

# E0201
check-shadowing = `{ $name }` masque une autre déclaration
check-shadowing-label = ce `{ $name }` masque l’autre
check-shadowing-previous-label = déclaré d’abord ici
check-shadowing-why = Peras refuse le masquage : deux variables de même nom dans des portées imbriquées rendent facile de lire ou de modifier la mauvaise.
check-shadowing-fix = donnez un autre nom à ce `{ $name }`

# E0202
check-duplicate = `{ $name }` est déclaré deux fois
check-duplicate-label = déclaré à nouveau ici
check-duplicate-previous-label = déclaré d’abord ici
check-duplicate-why = Un nom se déclare une fois par portée : fonctions, structures et constantes du module partagent un même espace de noms, comme les champs d’une structure et les paramètres d’une fonction.
check-duplicate-fix = renommez ou supprimez l’un des deux `{ $name }`

# E0203
check-unused = { $what ->
    [parameter] le paramètre `{ $name }` n’est jamais lu
   *[other] la variable `{ $name }` n’est jamais lue
}
check-unused-label = jamais lu
check-unused-why = Une valeur jamais lue est du code mort, et souvent un bug : une faute de frappe, ou un usage oublié. Un nom qui commence par `_` marque un paramètre comme volontairement inutilisé.
check-unused-fix-parameter = s’il est inutilisé volontairement, nommez-le `_{ $name }`
check-unused-fix-variable = supprimez-la, ou utilisez sa valeur

# E0204
check-moved = `{ $name }` est utilisé après avoir été déplacé
check-moved-label = utilisé ici, après le déplacement
check-moved-given-label = `{ $name }` reçoit sa valeur ici
check-moved-here-label = déplacé ici
check-moved-loop-label = déplacé ici au tour précédent de la boucle
check-moved-why = Une valeur sur le tas, un tableau, une chaîne ou une structure qui en contient, a un seul propriétaire. L’affecter, la renvoyer ou la passer à un paramètre `sink` la déplace : l’ancien nom ne contient plus rien tant qu’il ne reçoit pas une nouvelle valeur.
check-moved-fix = donnez une nouvelle valeur à la variable avant de l’utiliser à nouveau
check-moved-part = `{ $name }` est utilisé en entier après que son champ `{ $field }` a été déplacé
check-moved-part-label = utilisé ici, sans son champ
check-moved-part-fix = donnez d’abord une nouvelle valeur à `{ $field }`, ou utilisez les autres champs un par un
check-fix-copy = déplacez plutôt une copie, avec `.copy()`

# E0205
check-immutable = impossible de modifier { $kind ->
    [parameter] le paramètre
    [given] ce que donne un `match`,
    [looped] ce que donne une boucle,
    [shared] une partie d’une valeur partagée,
   *[other] la constante
} `{ $name }`
check-immutable-label = modifié ici
check-immutable-declared-label = { $kind ->
    [parameter] paramètre en lecture seule
    [given] donné par ce motif
    [looped] donné par cette boucle
    [shared] donné ici, tiré d’une valeur partagée
   *[other] déclaré avec `const`
}
check-immutable-why = Un `const` ne change jamais, et un paramètre est en lecture seule sauf s’il est passé `inout`, ce qui montre à l’appelant que la fonction le modifie. Un nom que donne un motif désigne une partie de la valeur examinée, qui resterait comme elle était ; de même celui d’une boucle pour un élément qui possède quelque chose, et ce que contient une valeur partagée est vu par tous ceux qui la tiennent.
check-immutable-fix-const = déclarez `{ $name }` avec `let`
check-immutable-fix-parameter = passez `{ $name }` en `inout`
check-immutable-fix-given = changez une copie, dans une variable à part : `let changed = { $name };`
check-immutable-fix-part = écrivez dans la valeur elle-même, là où elle est tenue, ou changez une copie : `let changed = { $name }.copy();`
check-immutable-fix-copy = `{ $name }` est une copie de `{ $place }` : modifiée, elle laisserait `{ $place }` tel quel ; écrivez dans `{ $place }` lui-même, comme `{ $place }.x = …`

# E0206
check-inout-marker = { $kind ->
    [missing] un argument `inout` s’écrit avec `&`
   *[other] `&` ne marque que les arguments `inout`
}
check-inout-marker-label = { $kind ->
    [missing] passé à un paramètre `inout` sans `&`
   *[other] pas donné à un paramètre `inout`
}
check-inout-marker-why = `&` à l’appel montre que la fonction peut modifier la variable. Il est exigé pour un paramètre `inout`, et refusé partout ailleurs, pour qu’il veuille toujours dire cela.
check-inout-marker-fix-add = écrivez `&` devant l’argument
check-inout-marker-fix-remove = retirez le `&`

# E0207
check-alias = `{ $name }` est passé deux fois à `{ $callee }`, et l’un des deux le modifie
check-alias-label = atteint de nouveau la même variable
check-alias-other-label = atteinte une première fois ici
check-alias-why = Un paramètre `inout` modifie sa variable sur place. Un autre argument qui atteindrait la même variable la verrait changer pendant l’appel : Peras le refuse.
check-alias-fix = passez deux variables différentes
check-alias-loop = `{ $name }` change pendant qu’une boucle le parcourt
check-alias-loop-label = modifié ici
check-alias-loop-iterated-label = la boucle le parcourt
check-alias-loop-fix = parcourez une copie, `{ $name }.copy()`, pour modifier l’original

# E0209
check-move-out = impossible de déplacer { $what ->
    [parameter] le paramètre `{ $name }`, qui ne fait qu’emprunter sa valeur
    [field] un champ hors de sa structure
    [element] un élément hors de son tableau
    [binding] une valeur hors du `match`, de la boucle ou de la fonction fléchée qui ne fait que la prêter
   *[other] une valeur du niveau du module
}
check-move-out-label = déplacé ici
check-move-out-why = Seul le propriétaire d’une valeur peut la déplacer. Un paramètre qui n’est pas `sink` emprunte la valeur de l’appelant, et un champ ou un élément appartient à ce qui le contient.
check-move-out-fix = déplacez une copie, avec `.copy()`, ou déplacez le propriétaire en entier
check-move-out-fix-named = écrivez `const` pour le lire là où il est ; pour le changer, copiez-le dans une variable à l’intérieur de la boucle, avec `.copy()`
check-move-out-fix-sink = déclarez `{ $name }` en `sink` : la fonction prend alors la valeur

# E0210
check-mismatch = types incompatibles : `{ $expected }` attendu, `{ $found }` trouvé
check-mismatch-label = ceci est `{ $found }`
check-mismatch-why = Peras ne convertit jamais une valeur implicitement, pas même entre nombres : `i32 + f64` est une erreur, car une conversion silencieuse peut perdre de la précision ou déborder.
check-mismatch-fix-convert = convertissez-le explicitement avec `.{ $method }()`
check-mismatch-fix = utilisez une valeur de type `{ $expected }`
check-not-walked = `for…of` parcourt un tableau, une table ou un ensemble, pas `{ $found }`
check-not-walked-fix = { $kind ->
    [text] `split("")` donne ses caractères, un par un
    [number] comptez jusqu’à lui : `for (let i = 0; i < n; i++)`
    [option] sortez d’abord sa valeur : `match`, `unwrapOr` ou `if (x.isSome())`
   *[other] parcourez les éléments qu’elle contient
}
check-whole = un entier n’a pas de `{ $method }` : il est déjà entier
check-whole-label = un entier, déjà entier
check-whole-fix = enlevez `.{ $method }()`
check-whole-division = `{ $method }` d’une division entière : le quotient est tronqué avant d’être arrondi
check-whole-division-label = `{ $method }` d’une division entière, déjà tronquée
check-whole-division-fix = divisez les nombres en flottants, puis appliquez `{ $method }` à la fraction
check-truncated-label = ceci divise deux entiers : le quotient est tronqué, `5 / 2` vaut `2`
check-truncated-fix = divisez les nombres en flottants : convertissez chacun avec `.{ $method }()` avant de diviser

# E0211
check-integer-for-float = entier littéral là où `{ $expected }` est attendu
check-integer-for-float-label = `{ $literal }` est un entier
check-integer-for-float-why = Un entier littéral ne devient jamais un flottant implicitement ; le point décimal rend l’intention visible.
check-integer-for-float-fix = écrivez `{ $literal }`

# E0212
check-out-of-range = `{ $literal }` ne tient pas dans `{ $type }`
check-out-of-range-label = `{ $type }` contient les valeurs de { $min } à { $max }
check-out-of-range-why = Un littéral est vérifié par rapport à son type dès la compilation, pour qu’il ne déborde ni ne boucle jamais silencieusement.
check-out-of-range-fix = utilisez une valeur dans les bornes, ou un type plus large

# E0213
check-unknown-type = type `{ $name }` inconnu
check-unknown-type-label = n’est pas un type
check-unknown-type-why = Un type est soit intégré (`i32`, `f64`, `bool`, `String`, `Array<T>`, `Option<T>`…), soit une `struct` déclarée dans le module.
check-unknown-type-fix = déclarez une `struct` de ce nom, ou utilisez un type intégré

# E0214
check-argument-count = `{ $name }` prend { $expected ->
    [one] 1 argument
   *[other] { $expected } arguments
}, { $found } trouvé(s)
check-argument-count-label = { $found ->
    [one] 1 argument donné
   *[other] { $found } arguments donnés
}
check-argument-count-declared-label = { $expected ->
    [one] prend 1 argument
   *[other] prend { $expected } arguments
}
check-pad-fill-fix = écrivez aussi le remplissage : `padStart(width, " ")` complète avec des espaces, comme JavaScript quand il est omis
check-argument-count-why = Chaque paramètre reçoit exactement un argument, dans l’ordre : Peras n’a ni paramètres optionnels ni `undefined` implicite.
check-argument-count-fix = passez exactement { $expected ->
    [one] 1 argument
   *[other] { $expected } arguments
}

# E0215
check-unknown-member = `{ $type }` n’a ni champ ni méthode `{ $member }`
check-unknown-member-label = n’est pas un membre de `{ $type }`
check-unknown-member-why = Les champs d’une structure viennent de sa déclaration ; les types intégrés ont un ensemble fixe de membres, comme `length` ou `toF64()`.
check-unknown-member-list = il a `{ $members }`
check-beyond = `{ $type }` n’a pas de `{ $member }` : son contenu comprend `{ $part }`
check-beyond-label = { $kind ->
    [param] `{ $part }` est un autre type à chaque appel
    [copy] `{ $part }` ne peut pas être copié
   *[json] le JSON ne peut pas contenir `{ $part }`
}
check-beyond-why = { $kind ->
    [param] Le JSON s’écrit et se lit selon le type de chaque valeur, connu là où le programme le nomme. Dans une fonction générique, il ne l’est pas : `{ $part }` peut être un nombre, un texte ou une énumération, chacun écrit à sa façon.
    [copy] Une copie refait chaque partie d’une valeur. Un écouteur ou un minuteur a un seul propriétaire, qui le libère, et ce que donne le navigateur ou JavaScript est une place dans sa mémoire, qu’une copie ne ferait que nommer deux fois.
   *[json] Le JSON contient des nombres, des booléens, des textes, des listes et des objets. Une fonction, un vecteur, une promesse ou un élément de la page n’y a pas de texte, et rien ne pourrait en être relu.
}
check-beyond-fix = { $kind ->
    [param] écrivez la fonction pour un seul type, ou donnez-lui le texte déjà écrit
    [copy] copiez ses autres parties une à une, ou passez la valeur elle-même
   *[json] gardez `{ $part }` hors du type écrit en JSON, dans une structure à part
}
check-field-called = `{ $member }` est un champ de `{ $type }`, pas une méthode
check-field-called-fix = lisez-le sans parenthèses, `.{ $member }`
check-js-member = { $kind ->
    [part] `s.slice(début, fin)` donne une partie d’un texte, `s.split("")` ses caractères
    [bytes] `s.toUtf8()` donne les octets d’un texte, chacun un nombre
    [plus] écrivez `a + b`, ou un gabarit
    [pad-end] écrivez `s + " ".repeat(largeur - s.length)`
    [trim] `s.trim()` retire les blancs des deux bouts
    [order] `xs.sortBy((x) => x)` trie des textes par leurs caractères ; l’ordre d’une langue passe par `Intl.Collator`, dans un bloc `extern`
    [regex] utilisez `includes`, `indexOf`, `split` ou `replaceAll` : Peras n’a pas d’expression régulière
    [index] écrivez `xs[i]`, et `xs[xs.length - 1]` pour le dernier
    [fill] `new Array(n).fill(valeur)` crée un tableau rempli ; réécrivez un tableau existant dans une boucle
    [splice] `xs.shift()` et `xs.pop()` retirent un bout ; gardez le reste avec `slice` et `concat`
    [flat] ajoutez à un seul tableau dans une boucle, `for (const x of ligne) tout.push(x);`
    [copy] copiez-le, puis changez la copie : `let ys = xs.copy();`, `ys.sort();`
    [join] `join` est celui des textes : `xs.map((x) => x.toString()).join(", ")`
    [sort] `xs.sortBy((x) => x)` trie des textes ; pour le reste, donnez la clé, `xs.sortBy((x) => x.nom)`
    [option] `o.unwrapOr(repli)`, ou `match (o) {"{"} Some(v) => …, None => … {"}"}`
    [size] écrivez `size`
    [length] écrivez `length`
    [sign] écrivez `n.clamp(-1, 1)`, le signe d’un entier
    [float] cette fonction prend un flottant : écrivez `n.toF64()` pour l’entier `n`
    [clz32] rien en Peras ne compte les zéros par lesquels un nombre commence
    [imul] écrivez `a.wrappingMul(b)`
    [fround] écrivez `x.toF32()`
   *[format] `x.toFixed(2)` écrit ses décimales ; les autres formats passent par `Intl.NumberFormat`, dans un bloc `extern`
}
check-unknown-member-fix = vérifiez le nom du champ ou de la méthode
check-each = `forEach` est une boucle, pas une valeur
check-each-label = écrit comme une instruction, sa fonction prend l’élément, et sa place ou sa clé
check-each-fix = écrivez `xs.forEach((x) => {"{"} … {"}"});` seul sur sa ligne, ou un `for…of` ; pour faire un tableau, `map`
check-no-pair = `{ $type }` ne se défait pas en `[a, b]`
check-no-pair-label = pas de partie { $count } dedans
check-no-pair-fix = ne défaites qu’une paire, comme en donnent les entrées d’une map, `xs.entries()` ou `(a, b)` ; lisez un élément d’un tableau par son indice, `x[{ $count }]`

# E0216
check-type-argument-count = `{ $name }` prend { $expected } argument(s) de type, { $found } trouvé(s)
check-type-argument-count-label = { $expected } attendu(s)
check-type-argument-count-why = Un type ou une fonction prend autant d’arguments de type qu’il a de paramètres de type : un pour `Array` et `Option`, comme dans `Array<f32>`, deux pour `Result`, le nombre déclaré pour un générique, et aucun pour les autres.
check-type-argument-count-fix = écrivez `{ $name }` avec { $expected } argument(s) de type

# E0217
check-condition = condition de type `{ $found }`, `bool` attendu
check-condition-label = ceci est `{ $found }`, pas `bool`
check-condition-why = Peras n’a pas de « truthiness » : `0`, `""` et `None` ne valent pas faux. Une condition est un `bool`, pour que son sens soit toujours explicite.
check-condition-fix-compare = comparez explicitement : `{ $comparison }`
check-condition-fix = écrivez une comparaison qui donne un `bool`

# E0218
check-return = { $kind ->
    [value] cette fonction ne renvoie pas de valeur
   *[other] valeur de retour de type `{ $expected }` manquante
}
check-return-label = { $kind ->
    [value] valeur renvoyée ici
   *[other] `return` sans valeur
}
check-return-declared-label = la fonction renvoie `{ $expected }`
check-return-why = Une fonction renvoie exactement ce que dit son type de retour : une valeur de ce type à chaque `return`, ou rien quand il est `void`.
check-return-fix = { $kind ->
    [value] supprimez la valeur, ou déclarez un type de retour
   *[other] renvoyez une valeur du type déclaré
}

# E0219
check-missing-return = `{ $name }` peut se terminer sans renvoyer de valeur
check-missing-return-label = la fin de la fonction peut être atteinte ici
check-missing-return-declared-label = renvoie `{ $expected }`
check-missing-return-why = Une fonction avec un type de retour renvoie une valeur sur chaque chemin ; atteindre la fin de son corps ne renverrait rien.
check-missing-return-fix = terminez chaque chemin par un `return` de type `{ $expected }`

# E0220
check-missing-return-type = `{ $name }` n’a pas de type de retour
check-missing-return-type-label = { $reason ->
    [exported] une fonction exportée déclare son type de retour
   *[other] renvoie une valeur sans déclarer son type
}
check-missing-return-type-why = Les signatures publiques sont toujours écrites, pour que l’interface d’un module ne dépende jamais de ce que son corps renvoie ; une fonction qui renvoie une valeur déclare son type.
check-missing-return-type-fix = ajoutez le type de retour `{ $type }`

# E0221
check-operator = `{ $operator }` ne s’applique pas à `{ $type }`
check-operator-label = ceci est `{ $type }`
check-operator-why = Chaque opérateur s’applique à des types précis : l’arithmétique aux nombres, `+` aussi aux chaînes, `&`, `|`, `^`, `~`, `<<` et `>>` aux entiers, `!`, `&&` et `||` aux `bool`, le `-` unaire aux nombres signés, `[]` aux tableaux.
check-operator-fix = convertissez la valeur, ou utilisez une autre opération

## Génération de code (E0900–E0999)

# E0222
check-match-missing = ce `match` sur `{ $ty }` ne couvre pas { $missing }
check-match-missing-label = ajoutez un bras pour { $missing }
check-match-missing-match-label = toute valeur doit atteindre un bras
check-match-missing-why = Un `match` doit traiter chaque valeur qu’il peut recevoir : chaque variante d’une énumération ou d’une option, `true` et `false`, et pour les nombres ou les chaînes un `_` final. Oublier un cas est précisément le bug qu’un `match` exhaustif sert à attraper.
check-match-missing-fix = ajoutez les bras manquants, ou un bras final `_ => …` volontairement

# E0223
check-unknown-variant = `{ $ty }` n’a pas de variante `{ $name }`
check-unknown-variant-label = variante inconnue
check-unknown-variant-why = Les variantes d’une énumération sont celles que sa déclaration liste ; une option a `None` et `Some`.
check-unknown-variant-fix = utilisez l’une des variantes que liste la déclaration

# E0224
check-unreachable-arm = ce bras ne peut jamais être atteint
check-unreachable-arm-label = les bras précédents couvrent déjà ces valeurs
check-unreachable-arm-why = Les bras sont essayés dans l’ordre : après `_`, un nom, ou une variante déjà couverte, il ne reste aucune valeur pour celui-ci. C’est du code mort, ou des bras dans le mauvais ordre.
check-unreachable-arm-fix = retirez le bras, ou placez-le avant celui qui le couvre

# E0225
check-try-return = `?` sur { $kind ->
    [option] une option
   *[other] un résultat
} dans une fonction qui renvoie `{ $ret }`
check-try-return-label = renvoie tout de suite { $kind ->
    [option] `None`
   *[other] l’`Err`
}
check-try-return-why = `?` donne la valeur à l’intérieur, ou renvoie aussitôt ce qu’il ne peut pas donner : `None` pour une option, l’erreur pour un résultat. La fonction doit pouvoir renvoyer cela : une option, ou un résultat avec le même type d’erreur.
check-try-return-fix = { $kind ->
    [option] renvoyez une `Option`, ou traitez `None` avec `match` ou `unwrapOr`
   *[other] renvoyez un `Result` avec ce type d’erreur, ou traitez l’erreur avec `match`
}

# E0226
check-unknown-constraint = contrainte inconnue `{ $name }`
check-unknown-constraint-label = pas une contrainte
check-unknown-constraint-why = Un paramètre de type est contraint par ce que ses types doivent savoir faire : `Eq` (`==`), `Ord` (comparaisons), `Numeric` (arithmétique, pour entiers et flottants), `Integer`, `Float`, ou `Copy` (copié, pas déplacé).
check-unknown-constraint-fix = utilisez `Eq`, `Ord`, `Numeric`, `Integer`, `Float` ou `Copy`

# E0227
check-constraint = `{ $ty }` n’est pas `{ $bound }`
check-constraint-label = `{ $param }` est `{ $ty }` ici
check-constraint-declared = `{ $param }` doit être `{ $bound }`
check-constraint-why = Une fonction ou un type générique fonctionne pour tout type qui respecte les contraintes de ses paramètres, et seulement pour ceux-là : son corps s’appuie dessus, donc un type qui n’en respecte pas une le ferait échouer.
check-constraint-fix = donnez à `{ $param }` un type qui est `{ $bound }`

# E0228
check-missing-constraint = `{ $op }` sur `{ $param }`, qui peut ne pas le permettre
check-missing-constraint-label = `{ $op }` demande `{ $bound }`
check-missing-constraint-why = Un corps générique est vérifié une fois, pour tous les types que ses paramètres peuvent représenter. Sans contrainte, un paramètre de type peut être n’importe quel type, et tous les types ne permettent pas toutes les opérations ; la contrainte affirme que si, et chaque appel est vérifié par rapport à elle.
check-missing-constraint-fix = contraignez le paramètre : `{ $param }: { $bound }`

# E0229
check-cannot-infer = impossible de savoir quel type représente `{ $param }` de `{ $name }`
check-cannot-infer-label = `{ $param }` est inconnu ici
check-cannot-infer-declared = `{ $param }` déclaré ici
check-cannot-infer-why = Ce que représentent une fonction générique, un tableau vide ou `None` vient de leurs arguments, ou du type qu’ils doivent avoir. Ici, rien ne dit lequel.
check-cannot-infer-value-fix = écrivez son type là où il est déclaré, comme `const x: { $example } = …`
check-cannot-infer-fix = donnez un type au résultat, comme `let xs: Array<i32> = …`, ou passez une valeur de type `{ $param }`

# E0230
check-generic-export = la fonction exportée `{ $name }` est générique
check-generic-export-label = exportée, avec des paramètres de type
check-generic-export-why = Le code générique est compilé une fois par jeu d’arguments de type que le module utilise. JavaScript appelle une fonction exportée avec n’importe quelle valeur : il n’y a pas de copie unique à exporter.
check-generic-export-fix = exportez une fonction non générique qui appelle `{ $name }` avec les types voulus

# E0231
check-endless-instances = `{ $name }` demanderait des copies sans fin
check-endless-instances-label = instancié avec des types toujours plus grands
check-endless-instances-why = Chaque jeu d’arguments de type donne une copie du code générique. Ici, une copie en demande une autre avec un type plus grand, comme quand `f<T>` appelle `f<Array<T>>`, ou qu’une structure se contient avec un argument de type plus grand : cela ne finit pas.
check-endless-instances-fix = utilisez les mêmes paramètres de type dans l’appel ou le champ récursif

# E0232
check-alias-cycle = l’alias de type `{ $name }` se contient lui-même
check-alias-cycle-label = renvoie à lui-même, directement ou par d’autres alias
check-alias-cycle-why = Un alias est un autre nom pour un type : le remplacer par ce qu’il nomme doit finir. Un type qui se contient demande une structure ou une énumération, dont le compilateur sait calculer la taille.
check-alias-cycle-fix = faites-en une structure ou une énumération

# E0233
check-not-constant = la valeur d’une constante de module, ou la valeur initiale d’une variable de module dans un module owned, doit être connue à la compilation
check-not-constant-label = calculé quand le programme s’exécute
check-not-constant-why = Une `const` de module est écrite dans le code partout où elle sert, et un `let` de module d’un module owned est posé avant tout appel (décision 0023) : leurs valeurs sont faites de littéraux, d’autres constantes, d’opérateurs, de tableaux, de tuples, de structures, d’options et de variantes. Un appel ne s’exécute que quand le programme tourne.
check-not-constant-fix = calculez-la dans une fonction, ou écrivez sa valeur

# E0234
check-no-methods = `{ $ty }` ne peut pas avoir de méthodes ici
check-no-methods-label = pas une structure ni une énumération de ce module
check-no-methods-why = Un `impl` donne des méthodes à une structure ou une énumération déclarée dans le module. Les autres types ont les méthodes prédéfinies de la référence des méthodes.
check-no-methods-fix = enveloppez la valeur dans une structure du module, et donnez-lui les méthodes

# E0235
check-impl-missing = l’implémentation de `{ $interface }` pour `{ $ty }` n’a pas { $missing }
check-impl-missing-label = { $missing } manquant
check-impl-extra = `{ $name }` n’est pas une méthode de `{ $interface }`
check-impl-extra-label = `{ $interface }` ne déclare pas cette méthode
check-impl-mismatch = une implémentation qui ne correspond pas à son interface
check-impl-mismatch-why = Un `impl Interface for Type` fournit exactement les méthodes que l’interface déclare : le code qui s’appuie sur l’interface appelle chacune d’elles, et rien d’autre n’a sa place là.
check-impl-missing-fix = ajoutez les méthodes manquantes, avec les signatures que déclare `{ $interface }`
check-impl-extra-fix = déplacez `{ $name }` dans un `impl` du type lui-même

# E0236
check-signature = `{ $name }` ne correspond pas à `{ $interface }`
check-signature-label = attendu `{ $expected }`
check-signature-declared = déclarée dans `{ $interface }` ici
check-interface-self = la méthode d’interface `{ $name }` ne prend pas `self`
check-interface-self-label = `self` doit venir en premier
check-signature-why = Une méthode d’interface est appelée sur une valeur de n’importe quel type qui l’implémente : elle prend `self` en premier, et chaque implémentation a exactement ses paramètres, leurs conventions et son type de retour.
check-signature-fix = écrivez-la `{ $expected }`
check-interface-self-fix = écrivez `fn { $name }(self, …)`

# E0237
check-interface-as-type = l’interface `{ $name }` utilisée comme un type
check-interface-as-type-label = une interface, pas un type
check-interface-as-type-why = Une interface est une contrainte : elle dit ce qu’un type sait faire, pas quel type a une valeur. Le code qui marche pour tout type qui l’implémente est générique, et compilé une fois par type, sans coût à l’exécution.
check-interface-as-type-fix = utilisez un paramètre de type : `fn f<T: { $name }>(x: T)`

# E0238
check-arrow = une fonction fléchée n’est une valeur que dans un module managed
check-arrow-label = pas l’argument d’une méthode qui prend une fonction
check-arrow-expected = cette méthode prend une fonction fléchée
check-arrow-expected-label = attendu `(x) => …`
check-arrow-why = Dans un module owned, une fonction fléchée est compilée sur place, comme le corps d’une boucle, par les méthodes de tableaux qui en prennent une : `map`, `filter`, `reduce`, `find`, `findIndex`, `some` et `every`. Dans un module managed, une fonction fléchée est aussi une valeur : gardée dans une variable, passée à une fonction dont le paramètre a un type de fonction, `(Event) => void`, et appelée ; elle voit les variables autour d’elle, et change celles déclarées avec `let`. Ses paramètres ont alors leur type écrit, puisque rien d’autre ne le donne, et un type de fonction ne s’écrit que pour une variable, un paramètre ou un résultat, là où le vérificateur peut la suivre. Une fonction exportée ne peut pas encore en prendre ni en rendre : les valeurs que rendrait une fonction de JavaScript ne seraient pas vérifiées.
check-arrow-fix = passez-la à `map`, `filter`, `reduce`, `find`, `findIndex`, `some` ou `every`, ou écrivez une fonction avec `fn`
check-arrow-param = le type de `{ $name }` n’est pas écrit
check-arrow-param-label = un paramètre d’une fonction fléchée utilisée comme valeur
check-arrow-param-fix = écrivez son type : `({ $name }: Event) => …`
check-arrow-type = un type de fonction ne peut pas s’écrire ici
check-arrow-type-label = à l’intérieur d’un autre type
check-arrow-type-fix = n’écrivez un type de fonction que pour une variable, un paramètre ou un résultat
check-arrow-export = la fonction exportée `{ $name }` prend ou rend une fonction
check-arrow-export-label = un type de fonction, dans une fonction exportée
check-arrow-export-fix = gardez la fonction dans le module, et exportez-en une qui prend des données
check-arrow-expected-fix = écrivez la fonction sur place : `xs.map((x) => x * 2)`
check-template = un gabarit ne sait pas encore écrire un `{ $type }` en texte
check-template-label = un `{ $type }`
check-template-why = Un gabarit écrit chacune de ses valeurs en texte : une chaîne telle quelle, un nombre ou un booléen comme l’écrit `toString()`, comme le fait JavaScript. Une structure, un tableau ou une option n’a pas encore de texte à elle : quels champs, dans quel ordre, c’est au programme de le dire.
check-template-fix = mettez-y ses champs, une valeur chacun
check-map-key = un `{ $type }` ne peut pas encore être une clé de table ni un élément d’ensemble
check-map-key-label = une clé `{ $type }`
check-map-key-why = Une table retrouve ses clés par leur hachage et leur égalité, écrits dans son runtime pour les entiers, les booléens et les chaînes. Une structure, une énumération ou un flottant demande une règle pour les deux : un flottant, parce que `NaN` n’est pas égal à lui-même et que `-0` est égal à `+0`.
check-map-key-fix = utilisez un entier, un booléen ou une chaîne comme clé : un identifiant, ou une clé construite en texte
check-parallel = cette boucle ne peut pas tourner en parallèle : { $reason ->
    [shape] une boucle parallèle s’écrit `parallel for (let i = début; i < fin; i++)`
    [outer] elle affecte `{ $name }`, déclarée hors de la boucle
    [index] elle écrit un élément à un autre indice que celui de son compteur, hors des parts qu’elle prend
    [reads] elle lit, à un autre indice que celui de son compteur, un tableau qu’elle écrit
    [calls] elle appelle une valeur fonction
    [impure] elle appelle `{ $name }`, qui crée ou libère de la mémoire, écrit un élément ou une variable de module, ou appelle une valeur fonction
    [part] `part` se prend dans un tour de `parallel for`, à son compteur, d’une taille que le tour ne calcule pas
    [heap] elle crée, agrandit, déplace ou libère une chaîne, un tableau ou une table
    [exits] elle sort de la boucle par `break` ou `return`
    [global] elle lit ou écrit une variable de module, dont chaque thread a sa propre copie
   *[other] ses tours pourraient se voir
}
check-parallel-label = des tours qui peuvent tourner en même temps
check-parallel-why = Les tours d’une boucle parallèle tournent sur plusieurs fils à la fois, dans n’importe quel ordre. Chaque tour peut lire tout ce que la boucle ne change pas, appeler une fonction qui ne change rien, et n’écrire que les éléments à son propre indice ou dans sa propre part, `xs.part(i, k)`, pour qu’aucun tour n’en voie un autre : les résultats sont alors ceux de la boucle exécutée dans l’ordre, bit pour bit.
check-parallel-fix = ne gardez dans chaque tour que ce qui lit les entrées, appelle des fonctions qui ne changent rien, et écrit `xs[i]` ou sa part, `let band = xs.part(i, k)` ; calculez une somme ou ce qui demande de la mémoire dans une boucle ordinaire après

# E0242
check-managed-only = { $what ->
    [async] une fonction `async`
    [await] `await`
    [await-sync] `await` hors d’une fonction `async`
    [number] le type `number`
    [promise] le type `Promise`
    [browser] l’API du navigateur
    [extern] un bloc `extern`
    [arrow-block] une fonction fléchée à instructions
    [function-type] un type de fonction
   *[other] ceci
} { $what ->
    [await-sync] ne peut pas attendre
   *[other] appartient aux modules managed (`.apeiron`)
}
check-managed-only-label = { $what ->
    [await-sync] attend dans une fonction qui n’attend pas
   *[other] seulement dans un module `.apeiron`
}
check-managed-only-why = Un module owned (`.peras`) se compile en WebAssembly, où rien n’attend : il calcule et rend. Un module managed (`.apeiron`) se compile en JavaScript, pour ce qui parle au navigateur : il attend avec `async` et `await`, compte avec `number`, et appelle les modules owned en les important. `await` attend une promesse ; seule une fonction qui rend elle-même une promesse, une fonction `async`, peut donc l’utiliser.
check-managed-only-fix = { $what ->
    [await-sync] marquez la fonction `async`, et son résultat `Promise<T>`
    [number] utilisez `f64`, que `number` nomme dans un module managed
    [browser] utilisez le navigateur dans un module `.apeiron`, et donnez les données à ce module
   *[other] déplacez ce code dans un module `.apeiron`, qui peut importer celui-ci
}

# E0243
check-owned-only = { $what ->
    [inout] `inout` sur une valeur que JavaScript copie
    [inout-assign] remplacer un paramètre `inout`
    [sink] `sink`
    [parallel] `parallel for`
    [frame-array] une fonction `@frame` qui prend un tableau, appelée depuis un module géré,
    [frame] `@frame`
   *[other] ceci
} appartient aux modules owned (`.peras`)
check-owned-only-label = seulement dans un module `.peras`
check-owned-only-why = Les valeurs d’un module managed appartiennent au ramasse-miettes de JavaScript : rien n’est déplacé, rien n’est prêté. Un tableau, une table, un ensemble ou une structure est partagé avec l’appelant : un `inout` peut donc être changé, et l’appelant le voit ; un nombre, un booléen, une chaîne ou une option est copié, et un `inout` ne pourrait pas atteindre son appelant, pas plus qu’un paramètre remplacé par une autre valeur. Donner une valeur avec `sink`, et les boucles qui partagent le travail entre fils sur une mémoire commune, sont propres aux modules owned, compilés en WebAssembly, tout comme `@frame`, la preuve qu’une fonction n’agrandit pas une mémoire que le ramasse-miettes ne tient pas.
check-owned-only-fix = { $what ->
    [parallel] écrivez la boucle dans un module `.peras` et importez sa fonction
    [frame-array] gardez le tableau dans le module `.peras`, dans une variable de module, et passez-lui des nombres
    [frame] écrivez la fonction dans un module `.peras`, où `@frame` est prouvé, et importez-la
    [inout-assign] changez ses éléments ou ses champs, ou rendez la nouvelle valeur
   *[other] retirez la convention : rendez la nouvelle valeur au lieu de changer l’argument
}

# E0244
check-import = { $reason ->
    [module] impossible d’importer depuis `{ $name }`
    [managed-module] impossible d’importer depuis `{ $name }`
    [name] `{ $name }` n’est pas une fonction, une structure ou une énumération exportée de ce module
    [signature] `{ $name }` prend ou rend une valeur qui ne passe pas encore d’un module à l’autre
    [clash] `{ $name }` est déjà un nom de ce module, déclaré ici ou importé
    [generic] `{ $name }` est générique, et les génériques ne s’importent pas encore
    [argument] `{ $name }` est fabriqué dans son propre fichier, et l’un de ses arguments de type ne peut pas lui être décrit
    [managed] un module owned ne peut pas importer un module managed, `{ $name }`
    [package] aucun paquet `{ $name }` n’est installé pour ce fichier
    [exposed] `{ $name }` n’est pas un fichier que son paquet expose
   *[other] impossible d’importer `{ $name }`
}
check-import-label = { $reason ->
    [module] pas un module owned qui se compile
    [managed-module] pas un module managed qui se vérifie
    [name] non exporté ici
    [signature] importée ici
    [clash] importé ici
    [generic] générique
    [argument] utilisé ici
    [managed] un fichier `.apeiron`
    [package] pas installé
    [exposed] pas exposé
   *[other] ici
}
check-import-why = Un module owned importe les fonctions, structures et énumérations que d’autres modules owned exportent, et ils sont compilés ensemble en un seul module WebAssembly (décision 0022), une structure ou une énumération avec ses méthodes ; une structure ou une énumération générique sans contrainte est refaite pour chaque type où elle sert, les structures et énumérations de ce fichier comprises, que son fichier reprend de leurs champs, et les fonctions génériques ne s’importent pas encore (décision 0059). Un nom nu, `"geometry"` ou `"geometry/shapes.peras"`, importe un paquet, trouvé comme Node en trouve un dans un dossier `node_modules`, depuis ce que son `package.json` liste sous `"peras"` (décision 0073). Un module managed importe des fonctions, des structures et des énumérations de modules owned (`.peras`), dans le même dossier ou en dessous, et appelle les fonctions à travers des conversions vérifiées : les nombres, les booléens, les chaînes, les structures et énumérations du module owned, et les tableaux, options, résultats, tables et ensembles de ceux-ci passent de l’un à l’autre. Une structure générique, une fonction ou un type du navigateur ne passe pas. Une structure ou une énumération importée est celle du module owned, sous son nom : ce module ne peut pas en déclarer une autre de ce nom. Un module managed importe aussi les fonctions, structures, énumérations et leurs méthodes d’un autre module managed (`.apeiron`), JavaScript des deux côtés, si bien que toute valeur d’un module managed passe (décision 0080) ; les deux ne peuvent pas s’importer l’un l’autre, par d’autres fichiers ou non.
check-import-fix = { $reason ->
    [module] importez un fichier `.peras` par son chemin relatif, comme `"./maths.peras"`, et corrigez d’abord ses erreurs
    [managed-module] importez un fichier `.apeiron` ou `.peras` de ce dossier ou en dessous par son chemin relatif, comme `"./store.apeiron"`, et corrigez d’abord ses erreurs : `perasc check` les nomme
    [name] marquez-la `export` dans son module, ou vérifiez son orthographe
    [signature] donnez à la fonction des valeurs qui passent : des nombres, des chaînes, des structures et énumérations non génériques, et des tableaux de ceux-ci
    [clash] renommez la déclaration propre de ce module, ou n’importez que l’un des deux
    [generic] écrivez-en une version pour les types dont ce module a besoin, dans son module ou dans celui-ci
    [argument] donnez-lui des nombres, des booléens, des chaînes, des structures, des énumérations ou des collections de ceux-ci
    [managed] déplacez ce dont les deux modules ont besoin dans un fichier `.peras`, que chacun peut importer
    [package] installez-le, `pnpm add { $package }` : un paquet est cherché dans le `node_modules` du dossier de ce fichier ou d’un dossier au-dessus
    [exposed] importez son entrée, `"{ $package }"`, ou un fichier que son `package.json` liste sous `"peras"`
   *[other] vérifiez l’import
}

# E0250
check-import-cycle = ces modules s’importent l’un l’autre : { $path }
check-import-cycle-label = cet import fait partie du cycle
check-import-cycle-why = Chaque module est vérifié contre ce qu’exportent les modules qu’il importe, donc ceux-ci sont vérifiés d’abord : un module ne peut pas dépendre, même par d’autres, de lui-même. Un cycle d’imports est refusé plutôt que résolu, pour que l’ordre de vérification soit l’ordre des fichiers et qu’un lecteur sache toujours quel fichier dépend de quel autre (décision 0022).
check-import-cycle-fix = déplacez ce que les modules du cycle partagent dans un nouveau fichier, que chacun d’eux importe

# E0251
check-closure-capture = { $kind ->
    [inout] la fonction fléchée capture `{ $name }`, un paramètre `inout`, qui peut changer après qu’elle est faite
   *[let] la fonction fléchée capture `{ $name }`, un `let`, qui peut changer après qu’elle est faite
}
check-closure-capture-label = capturé ici
check-closure-capture-why = Dans un module owned, une fonction fléchée utilisée comme valeur copie ce qu’elle capture quand elle est faite, dans son environnement, qui ne change jamais ensuite (décision 0026). JavaScript lirait la variable quand la fonction est appelée, si bien qu’une variable qui peut changer après donnerait deux résultats, un par mode. Un `const` ou un paramètre ne peut pas changer : le copier donne ce que le lire plus tard donnerait.
check-closure-capture-fix = { $kind ->
    [inout] copiez le paramètre dans un `const` avant la fonction fléchée, et capturez celui-ci
   *[let] déclarez-la avec `const`, ou copiez sa valeur dans un `const` avant la fonction fléchée, et capturez celui-ci
}

# E0245
check-resource = { $reason ->
    [dropped] cette ressource est libérée dès qu’elle est créée
    [moved] `{ $name }` est utilisé après avoir été donné
    [loop] `{ $name }` est donné dans une boucle
    [capture] `{ $name }` est une ressource, et une fonction fléchée ne peut pas la garder
    [holder] une ressource ne peut pas être gardée dans une structure, un tableau, une option ou une table
    [lent] `{ $name }` est prêté à cette fonction, qui ne peut pas le donner
    [reassign] `{ $name }` est prêté à cette fonction, qui ne peut pas le remplacer
    [global] `{ $name }` est une variable de module : rien ne libérerait la ressource qu’elle tient
   *[other] cette ressource ne peut pas être utilisée ici
}
check-resource-label = { $reason ->
    [dropped] créée ici, gardée par rien
    [moved] utilisé ici
    [loop] donné à chaque tour
    [capture] gardé par la fonction fléchée
    [holder] gardée ici
    [lent] donné ici
    [reassign] remplacé ici
    [global] gardée aussi longtemps que la page
   *[other] ici
}
check-resource-why = Un écouteur, un minuteur et un groupe sont des ressources : chacun appartient à une variable, et est libéré quand cette variable sort de sa portée, pour que rien ne continue d’écouter ou de battre une fois son propriétaire parti. Une ressource peut être donnée une fois : rendue, ajoutée à un `Group`, placée dans un `Slot`, ou libérée par `release()` ; ensuite, sa variable ne tient plus rien. Remplacer la ressource d’une variable `let` libère celle qu’elle tenait. Une ressource que rien ne garde serait libérée aussitôt, et une ressource gardée par une structure, un tableau ou une fonction fléchée n’aurait pas de propriétaire pour la libérer.
check-resource-fix = { $reason ->
    [dropped] gardez-la dans une variable, `const listener = …`, ajoutez-la à un `Group`, ou rendez-la
    [moved] donnez-la en dernier, ou gardez-la dans un `Group` et utilisez le groupe
    [loop] ajoutez chacune à un `Group` déclaré avant la boucle
    [capture] gardez-la dans un `Slot` d’un groupe, qu’une fonction fléchée peut utiliser : `const pending = group.slot();`, puis `pending.set(…)`
    [holder] gardez-la dans une variable ou un `Group`
    [lent] rendez-la depuis la fonction qui l’a créée, ou ajoutez-la à un `Group` là-bas
    [reassign] rendez la nouvelle ressource, ou gardez la ressource dans un `Slot` d’un groupe : `slot.set(…)` la remplace
    [global] gardez-la dans une fonction qui la rend, ou dans un `Group` que l’une rend
   *[other] gardez la ressource dans une variable
}

# E0246
check-read-only = `{ $member }` de `{ $type }` ne peut qu’être lu
check-read-only-label = affecté ici
check-read-only-why = { $kind ->
    [browser] Le navigateur fixe lui-même cette propriété : le type et la touche d’un évènement, le statut d’une réponse, le corps d’une page. Une page ne peut pas la changer.
    [constant] Une constante de `Math` ou de `Number` est le même nombre partout.
   *[other] Ce nombre compte ce que la valeur contient : il change avec son contenu, jamais seul. En JavaScript, `xs.length = 0` vide un tableau ; en Peras, un tableau se vide en recevant une nouvelle valeur.
}
check-read-only-fix = { $kind ->
    [browser] lisez-la dans une variable à vous, et changez celle-ci
    [constant] nommez une constante à vous
    [array] `xs = [];` vide un tableau, `xs = xs.slice(0, n);` garde ses `n` premiers éléments, `xs.pop()` retire le dernier
    [text] gardez la partie voulue : `s = s.slice(0, n);`
   *[map] `clear()` la vide, `delete(clé)` retire une clé
}

# E0247
check-extern = { $reason ->
    [resource] `{ $name }` donnerait une ressource à JavaScript, qui ne peut pas la libérer
    [callback] un type fonction n’est permis que pour un paramètre d’une fonction `extern`
    [self] `self` doit être d’un type que déclare ce bloc `extern`
    [async] `{ $name }` est `async` : son résultat doit être une `Promise`
   *[other] cette déclaration `extern` ne peut pas être gardée
}
check-extern-label = { $reason ->
    [resource] une ressource ici
    [callback] un type fonction ici
    [self] pas un type de ce bloc
    [async] pas une `Promise`
   *[other] ici
}
check-extern-why = Un bloc `extern` déclare le JavaScript qu’appelle un module managed, avec des types Peras : à chaque appel, chaque valeur que JavaScript rend est vérifiée contre eux. Une ressource appartient à une variable de Peras, qui la libère : JavaScript la garderait sans la libérer. Un type fonction au premier niveau d’un paramètre est un rappel, que Peras donne et que JavaScript appelle ; dans un autre type, ou comme résultat, ce serait une fonction de JavaScript dont rien ne vérifie les valeurs. Une méthode se déclare avec un `self` d’un type du bloc, les valeurs que crée JavaScript. Une fonction `async` rend une promesse.
check-extern-fix = { $reason ->
    [resource] donnez plutôt les données à JavaScript, et gardez la ressource en Peras
    [callback] déclarez le rappel comme paramètre d’une fonction `extern`, et passez-y une fonction fléchée
    [self] déclarez le type dans ce bloc, `type Chart;`, et écrivez `self: Chart`
    [async] déclarez son résultat comme `Promise<T>`
   *[other] vérifiez la déclaration
}

# E0248
check-floating-promise = cette promesse n’est jamais attendue
check-floating-promise-label = s’exécute plus tard, et rien ne l’attend
check-floating-promise-why = Appeler une fonction `async` lance son travail et rend une promesse de son résultat. Sans `await`, les instructions qui suivent l’appel s’exécutent avant que ce travail soit fini, et une erreur qu’il lève est perdue. Oublier `await` est l’un des bugs les plus courants du code asynchrone.
check-floating-promise-fix = écrivez `await` devant l’appel, dans une fonction `async` ; pour la laisser tourner exprès, gardez-la : `const _saving = save();`

# E0253
check-lost-result = ce résultat n’est jamais lu
check-lost-result-label = une erreur qu’il contient serait perdue
check-lost-result-why = Un `Result` est `Ok(valeur)` ou `Err(erreur)`. Laissé là, le programme continue comme si l’appel avait réussi, et personne n’apprend qu’il a échoué.
check-lost-result-fix = testez-le, `if (r.isErr()) {"{"} … {"}"}`, séparez ses cas avec `match`, ou rendez son erreur à l’appelant avec `?` ; pour le laisser exprès, gardez-le : `const _laisse = save();`

# E0249
check-sort-key = un tableau ne peut pas être trié par un `{ $type }`
check-sort-key-label = un `{ $type }`, ni un nombre ni une chaîne
check-sort-key-why = `sortBy` et `sortByDescending` calculent une clé par élément, une fois, puis trient les clés : les nombres dans l’ordre de `sort()`, -0 avant +0 et NaN en dernier, les chaînes dans l’ordre de leurs points de code Unicode. Les deux modes les trient sans appeler de fonction à chaque comparaison, en un temps proportionnel à la longueur pour les nombres. Une clé d’un autre type n’a pas d’ordre propre : quel champ d’abord, dans quel ordre, c’est au programme de le dire.
check-sort-key-fix = triez par un nombre ou une chaîne : un champ, `(o) => o.amount`, ou une clé construite en texte

# E0900
gen-frame-allocates = `{ $name }` est marquée `@frame`, et fait ou agrandit un bloc du tas
gen-frame-allocates-through = `{ $name }` est marquée `@frame`, et fait ou agrandit un bloc du tas, par `{ $through }`, qu’elle appelle
gen-frame-allocates-label = marquée `@frame`
gen-frame-allocates-why = Une fonction marquée `@frame` dessine une image : la mémoire où elle dessine ne doit pas grandir pendant qu’elle le fait, sinon chaque vue que JavaScript tient sur cette mémoire devient périmée (décision 0081). Un tableau, une chaîne ou une table faits, un `push`, une copie, une valeur de fonction appelée, tous peuvent agrandir le tas ; toute fonction qu’une telle fonction appelle aussi.
gen-frame-allocates-fix = faites ce dont l’image a besoin avant elle, une fois, et donnez-le comme tableau `inout` ; ou retirez `@frame` de cette fonction
gen-unsupported = la génération de code ne prend pas encore en charge { $feature ->
    [struct] les structures
    [global] les constantes et variables de module
    [global-heap] les variables de module qui tiennent une chaîne, une table, un ensemble, ou un tableau de ceux-ci
    [global-replace] un nouveau tableau donné à une variable de module, qui garde le sien : changez ses éléments, ajoutez-les par `push` et retirez-les par `pop`
    [global-init] cette valeur initiale d’une variable de module
    [global-inout] une variable de module passée en `inout`
    [place] les affectations de champs et d’éléments
    [function-value] les fonctions utilisées comme valeurs
    [closure] les fonctions fléchées qui capturent une variable, utilisées comme valeurs
    [borrow] l’opérateur d’emprunt `&`
    [string] les chaînes
    [array] les tableaux
    [array-element] les tableaux d’autre chose que des nombres et des booléens
    [inout-string] les chaînes `inout` des fonctions exportées, que JavaScript ne peut pas modifier
    [inout-export] les nombres et options `inout` des fonctions exportées : JavaScript les passe par valeur
    [inout-replace] un nouveau tableau, une nouvelle chaîne, table ou ensemble entier donné à un paramètre `inout` ou à l’un de ses champs (son contenu peut changer sur place)
    [rc-write] une écriture à travers une valeur partagée que tient un paramètre `inout`
    [rc-export] une valeur partagée, `Rc`, dans une fonction exportée
    [deep-equality] `==` sur des tables, des ensembles et des valeurs partagées, ou sur des tableaux de ceux-ci, ou d’options et d’énumérations qui contiennent des chaînes ou des tableaux
    [field] les champs
    [index] l’indexation
    [try] l’opérateur `?`
    [option] les valeurs `Option`
    [method] cette méthode
    [integer-type] les types entiers autres que `i32` et `i64`
    [recursive-type] les types qui se contiennent eux-mêmes
    [map-value] les tables dont les valeurs ont plus de 24 scalaires
    [nested-option] dans un module managed, les options d’options, dont JavaScript ne distingue pas `Some(None)` de `None`
    [json-u64] le JSON d’un `u64`, dans un module owned
    [json-enum-data] le JSON d’une énumération dont les variantes contiennent des valeurs, dans un module owned
    [json-type] le JSON d’une table, d’un ensemble, d’un résultat ou d’une valeur partagée, dans un module owned
    [vector] un vecteur ailleurs que dans une variable d’une fonction, dans un module managed
    [enum] cette énumération
    [rc] cette valeur partagée
   *[other] cette construction
}
gen-unsupported-label = du Peras valide, pas encore compilé
gen-unsupported-why = Le programme est correct : les vérifications l’ont accepté. La génération de code se construit par étapes, et cette construction n’est pas encore prise en charge ; la page « Ce qui fonctionne aujourd’hui » de la documentation dit, fonctionnalité par fonctionnalité, ce qui est compilé.
gen-unsupported-fix = n’utilisez pour l’instant que les constructions prises en charge dans ce module, ou limitez-le à `perasc check`

## Rendu des diagnostics

diag-error = erreur
diag-why = pourquoi
diag-fix = correction
diag-details = détails

## Exécution : bugs mémoire détectés par l’allocateur de débogage
# Complétés par le JavaScript généré : { $alloc } et { $release } sont des sites,
# comme `f (alloc 1)` ; { $count } et { $size } sont des nombres.

runtime-out-of-memory = mémoire épuisée : le bloc alloué à { $alloc } ne tient pas
runtime-too-large = { $alloc } demande { $size } octets d’un coup, plus de 1 Gio
runtime-overflow = des octets ont été écrits après la fin du bloc alloué à { $alloc } ; vu quand { $release } l’a libéré
runtime-invalid-release = { $release } libère quelque chose qui n’est pas un bloc vivant
runtime-double-release = le bloc alloué à { $alloc } est libéré une seconde fois, à { $release }
runtime-use-after-release = le bloc alloué à { $alloc } a été utilisé après que { $release } l’a libéré
runtime-leak = { $count } bloc(s) encore vivant(s) à la fin ; le premier a été alloué à { $alloc }
runtime-index = l’indice { $index } est hors limites : la longueur est { $length }
runtime-integer-overflow = un entier a débordé : son type ne peut pas contenir le résultat. Pour boucler exprès, utilisez `wrappingAdd`, `wrappingSub` ou `wrappingMul` ; un build de production boucle
runtime-misfit = `{ $name }` vaut { $value }, que `{ $type }` ne peut pas contenir : JavaScript l’a donné, et un build de production ne le dirait pas
runtime-simd = ce module utilise le SIMD de WebAssembly, que ce navigateur n’a pas : Chrome ou Edge 91, Firefox 89 et Safari 16.4 l’ont. Compilez-le avec `--simd off` pour le charger partout.
check-time-number = un nombre n’est pas une `{ $ty }` : il ne dit aucune unité
check-time-number-label = un nombre, sans unité
check-time-number-fix = dites son unité : `Duration.ms({ $written })`, ou `Duration.seconds`, `Duration.minutes`, `Duration.hours`
check-time-operator = `{ $op }` ne peut pas prendre `{ $left }` et `{ $right }`
check-time-operator-label = ces deux temps ne se combinent pas ainsi
check-time-operator-fix = deux instants donnent le temps entre eux, `b - a` ; un instant avance d’une durée, `start + Duration.seconds(30)`
check-time-either = un nombre ôté d’un `Instant` : il n’est ni une durée ni un instant
check-time-either-fix = un temps écoulé dit son unité, `Duration.seconds(30)` ; un instant vient de `Instant.now()`, un nombre d’une autre horloge, comme `Date.now()`, n’en est pas un
