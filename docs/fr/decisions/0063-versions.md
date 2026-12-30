# 0063 : Des versions qui suivent la feuille de route

_Original anglais : [../../en/decisions/0063-versions.md](../../en/decisions/0063-versions.md)._

_Statut : décidée par le propriétaire le 2026-12-02. Peras était alors en 0.3.0. Amendée le 2026-12-30 par la [décision 0096](0096-what-a-version-may-change.md) : la politique vient avec la première publication, pas avec la 1.0, et un changement qui casse un programme est un élément d’une phase._

## Contexte

Peras était en 0.0.1 depuis la première entrée de son journal des modifications, le 2026-11-04, pendant que 62 décisions aboutissaient et que trois phases de la [feuille de route](../reference/roadmap.md) étaient faites. Le propriétaire, 2026-12-02 : la version avait pris du retard ; elle doit dire, d’aussi près que possible, où en est le langage, et ne plus prendre de retard.

Ce que dit un numéro de version, selon le [versionnage sémantique](https://semver.org/lang/fr/) et comme npm et Cargo le lisent : avant la 1.0, un nouveau chiffre du milieu peut casser un programme, et le dernier ne fait que corriger (`^0.3.0` prend 0.3.1, jamais 0.4.0). Le langage est encore en développement, et une revue extérieure a déconseillé la production en novembre 2026 : sa place est sous la 1.0.

Comme pour la décision 0060, une version revient au choix du propriétaire, et rien n’a été mesuré ici.

## Décision

1. **`0.N.x`, où N est le nombre de phases faites de la feuille de route.** Les phases 1, 2 et 4 sont faites aujourd’hui, Peras est donc en 0.3.0. Le jour où une phase est marquée faite dans la feuille de route, N augmente, avec une entrée dans le journal des modifications.
2. **Seul N peut casser un programme.** Un changement qui en casse un attend le N suivant, ou l’apporte ; le dernier chiffre prend les corrections et ce qui ajoute sans casser. Chaque changement qui casse un programme est dit dans le journal des modifications.
3. **Un contrôle le tient** : `scripts/check-version.mjs`, lancé par `pnpm run check`, lit la feuille de route en anglais et en français, compte les phases dont chaque élément est fait, et échoue quand la version du compilateur (`Cargo.toml`) n’a pas ce chiffre du milieu, quand les deux langues ne s’accordent pas, ou quand un paquet du langage (`create-peras`, `vite-plugin-peras`, `vitest-peras`) porte une autre version que celle du compilateur.
4. **Deux canaux sur npm, une fois quelque chose publié** ([décision 0062](0062-perasc-through-npm.md)) : `latest` reçoit les versions coupées à la main (0.3.0, 0.3.1…) ; `next` reçoit les préversions construites depuis `main` (`0.4.0-next.<date>`), pour qui veut le plus récent. Rien n’est étiqueté ni publié sans le propriétaire.
5. **La 1.0** vient avec la politique de stabilité que la feuille de route demande avant tout utilisateur extérieur : ce qui peut changer, et comment un changement est annoncé.

## Ce que veut dire une phase faite

Une phase est faite quand elle a des éléments et que chacun est fait : un élément de liste barré ou qui dit « fait » (« done » en anglais), une ligne de tableau à laquelle il ne reste rien une fois retirés ses parties barrées et ses parenthèses. La définition a été essayée sur la feuille de route avant d’être écrite ici (M003) : elle trouve les phases 1, 2 et 4 faites dans les deux langues, la phase 3 avec cinq lignes restantes, la 5 avec un élément, la 6 avec cinq, la 7 avec quatre. Lancé sur la 0.0.1, le contrôle échoue, comme il le doit.

## Conséquences

- `perasc --version` affiche `perasc 0.3.0`. La version n’est écrite dans aucun module : chaque module reste tel qu’il était. `check-regression` contre `c130682`, le commit d’avant les décisions 0060 à 0063 : 333 modules comparés, aucun changé ; le temps du compilateur 0,991 fois celui d’avant (0,933 à 1,071, médiane de 11 tours) ; sa taille 5 048 392 → 5 048 192 octets (−200).
- Les exemples et le site gardent leurs propres versions : ce sont des programmes qui utilisent Peras, pas Peras.
- L’entrée 0.3.0 du journal des modifications contient tout depuis la 0.0.1 ; aucune version entre les deux n’est inventée.
