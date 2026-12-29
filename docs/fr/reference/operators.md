# Opérateurs

## Par priorité

Du plus prioritaire au moins prioritaire. Les opérateurs d’une même ligne ont la même priorité et se groupent de gauche à droite.

| Opérateurs        | Sens                                                                                                                                                                                                       |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `-x` `!x` `~x`    | négation, non logique, non bit à bit                                                                                                                                                                       |
| `*` `/` `%`       | multiplication, division, reste                                                                                                                                                                            |
| `+` `-`           | addition, soustraction ; `+` joint aussi les chaînes                                                                                                                                                       |
| `<<` `>>` `>>>`   | décalages ; `>>` garde le signe d’un entier signé, `>>>` fait entrer des zéros et donne un `u32` (un `u64` depuis 64 bits), comme TypeScript le lit ([décision 0079](../decisions/0079-unsigned-shift.md)) |
| `<` `<=` `>` `>=` | comparaison                                                                                                                                                                                                |
| `==` `!=`         | égalité                                                                                                                                                                                                    |
| `&`               | et bit à bit                                                                                                                                                                                               |
| `^`               | ou exclusif bit à bit                                                                                                                                                                                      |
| `\|`              | ou bit à bit                                                                                                                                                                                               |
| `&&`              | et logique, court-circuit                                                                                                                                                                                  |
| `\|\|`            | ou logique, court-circuit                                                                                                                                                                                  |

Les deux opérandes ont toujours le même type : il n’y a pas de conversion implicite ([E0210](../errors/E0210.md)). `==` compare ce que deux valeurs contiennent, pas où elles se trouvent : deux structures sont égales quand leurs champs le sont, deux tableaux quand leurs éléments le sont, de même deux options, résultats, énumérations ou tuples ; `NaN` n’est égal à rien, pas même à lui-même. Un opérateur qui ne s’applique pas à ses opérandes, comme `&&` sur des nombres, est refusé ([E0221](../errors/E0221.md)).

## Ce qui diffère de JavaScript

| JavaScript                  | Peras                                                                                               |
| --------------------------- | --------------------------------------------------------------------------------------------------- |
| `===`, `!==`                | n’existent pas : `==` et `!=` sont déjà stricts ([E0006](../errors/E0006.md))                       |
| `a < b < c`                 | refusé : écrire `a < b && b < c` ([E0108](../errors/E0108.md))                                      |
| `a ? b : c`                 | n’existe pas : `match (a) { true => b, false => c }` donne une valeur ([E0106](../errors/E0106.md)) |
| `a ?? b`                    | n’existe pas : `a.unwrapOr(b)`, `b` évalué seulement s’il le faut ([E0106](../errors/E0106.md))     |
| `a ** b`                    | n’existe pas : `Math.pow(a, b)` ([E0106](../errors/E0106.md))                                       |
| `a == b` sur deux objets    | compare ce qu’ils contiennent, là où JavaScript compare lequel c’est                                |
| `x++` dans une expression   | `++` et `--` sont des instructions seulement                                                        |
| `x = y` dans une expression | l’affectation est une instruction seulement                                                         |

## Affectation

`=`, `+=`, `-=`, `*=`, `/=`, `%=`, `++`, `--` sont des instructions ; les opérateurs bit à bit et de décalage n’ont pas de forme d’affectation (`>>=`, `&=`… sont refusés en les nommant, constat F360). Leur cible est une variable `let`, ou un champ de celle-ci ([E0205](../errors/E0205.md)).

## Emprunt

`&x` passe une variable à un paramètre `inout`, pour que la modification soit visible à l’appel. <span class="status compiled">compilé</span>
