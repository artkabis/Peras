# Publier sur npm

_Version anglaise : [../en/publishing.md](../en/publishing.md)._

Comment les paquets de Peras arrivent sur npm, pour la personne à qui ils appartiennent ([décision 0062](decisions/0062-perasc-through-npm.md)). La CI construit et essaie tout, puis le met de côté sur npm ; personne ne peut l’installer avant que vous l’approuviez là-bas, avec votre second facteur. Aucun mot de passe ni aucun code n’est jamais demandé ailleurs que sur npmjs.com et github.com.

## Ce qui est publié

| Paquet                                                                                       | Ce que c’est                                                                   |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `@peras-lang/perasc-linux-x64`, `-linux-arm64`, `-darwin-x64`, `-darwin-arm64`, `-win32-x64` | le compilateur natif, un par système                                           |
| `perasc`                                                                                     | ce que les gens installent : il prend le compilateur de leur système           |
| `vite-plugin-peras`, `vitest-peras`                                                          | les greffons de Vite et de Vitest                                              |
| `dates-peras`, `framebuffer-peras`, `random-peras`                                           | les bibliothèques                                                              |
| `create-peras`                                                                               | le projet de départ, `npm create peras mon-app`                                |
| `peras`                                                                                      | le nom du langage, gardé : sa page sur npm, et le compilateur pour qui le tape |

Tous portent la version du compilateur ([décision 0063](decisions/0063-versions.md)). `scripts/npm-stage.mjs` écrit ce que chacun contient, et refuse un paquet sans README, sans licences ou sans dépôt.

## Une seule fois, avant la première version

1. **Un compte** sur [npmjs.com](https://www.npmjs.com/signup). Son nom est public, et son adresse e-mail aussi, que npm donne avec chaque paquet : prenez-en une créée pour cela, et confirmez-la depuis le message que npm envoie, sans quoi il refuse de publier.
2. **Le second facteur**, dans les réglages du compte : une clé d’accès (_passkey_) ou une application de codes. Gardez les codes de secours ; sans eux, un compte perdu le reste.
3. **L’organisation `peras-lang`**, gratuite pour des paquets publics : _Add Organization_, nom `peras-lang`, offre _Unlimited public packages_. Personne ne tape jamais ce nom : il ne contient que les cinq binaires, que `perasc` installe tout seul. `peras` appartient à quelqu’un d’autre sur npm ; `https://registry.npmjs.org/-/org/<nom>/package` répond `Scope not found` pour un nom encore libre. Un autre nom se change à un seul endroit, `npm/perasc/package.json`.
4. **Un jeton qui ne peut que mettre de côté** : _Access Tokens_, _Generate New Token_, permission _Read and write (stage only)_ sur _All packages_, car les paquets n’existent pas encore et ne peuvent pas être nommés ; aucun accès aux organisations ; une expiration d’une semaine. Un tel jeton ne peut rien publier, même volé.
5. **Sur GitHub**, dans les réglages du dépôt :
   - _Environments_, _New environment_, `npm` ; cochez _Required reviewers_ et ajoutez-vous, et laissez _Prevent self-review_ décoché, sans quoi vous ne pourriez pas approuver ce que vous lancez ; puis, sur la même page, ajoutez le secret `NPM_STAGE_TOKEN` avec le jeton ;
   - _Secrets and variables_, _Actions_, _Variables_ : ajoutez `NPM_PUBLISH`, valeur `true`.

## Une version

1. _Actions_, _Release_, _Run workflow_, sur `main`, sans rien cocher. Le workflow construit les cinq compilateurs, puis installe et utilise les paquets sur les cinq systèmes avec npm et pnpm, depuis un registre à lui. Rien ne sort de GitHub.
2. Quand tout est vert, la même chose en cochant _publish_. GitHub vous demande de laisser partir la tâche `npm` ; elle met les treize paquets de côté. **À partir de là, les noms sont publics** : npm montre aussitôt un paquet nouveau, avec une version vide `0.0.0-stage`. Ce qu’il contient reste caché.
3. Sur npmjs.com, _Staged Packages_ : vérifiez les noms et la version, puis approuvez. Là où npm propose d’en approuver plusieurs à la fois, prenez les treize ; sinon suivez l’ordre du tableau ci-dessus, pour que rien ne soit en ligne avant ce qu’il installe. Le bouton attend que npm ait analysé chaque paquet.
4. Essayez ce qui est en ligne, depuis n’importe quel ordinateur avec Node : `npm create peras mon-app`. Dans le dépôt, `node scripts/npm-trial.mjs --registry https://registry.npmjs.org --managers npm` fait tout l’essai avec les paquets de npm.
5. Le jour où c’est en ligne, retirez des pages ce qui dit le contraire : `grep -rl "not published -->"` trouve les README, et [premiers pas](guide/getting-started.md), le README du dépôt, [ce qui marche aujourd’hui](reference/status.md) et `agents/today.md` le disent aussi.

**Annoncez-le le lendemain.** pnpm refuse un paquet publié depuis moins d’un jour, et le projet qu’écrit `create-peras` aussi.

## Après la première version : plus aucun jeton

Supprimez le jeton sur npm et le secret sur GitHub. Le jour de la version suivante, juste avant elle, dites à npm de faire confiance au workflow, pour chaque paquet :

```sh
npm login
npm trust github perasc --file release.yml --repo artkabis/Peras --env npm --allow-stage-publish
```

npm oublie une confiance qui n’a pas servi dans les deux jours, d’où le jour de la version. Pour les treize, la page de npm permet de passer le second facteur une fois pour cinq minutes. Ensuite, dans les réglages de chaque paquet, _Require two-factor authentication and disallow tokens_.

## Si quelque chose se passe mal

- **Un paquet mis de côté est mauvais** : rejetez-le sur npm. Personne n’a pu l’installer.
- **Une version en ligne est mauvaise** : elle ne se remplace jamais. Publiez la suivante, et `npm deprecate perasc@0.7.0 "use 0.7.1"` le dit à ceux qui installent l’ancienne.
- **Le workflow s’est arrêté à mi-chemin** : relancez-le ; il laisse les versions que npm donne déjà, et npm refuse de mettre deux fois la même version de côté : rejetez d’abord celles qui y sont.

Les pages de npm : [mise de côté](https://docs.npmjs.com/staged-publishing), [jetons](https://docs.npmjs.com/about-access-tokens), [éditeurs de confiance](https://docs.npmjs.com/trusted-publishers).
