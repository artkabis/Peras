# Publishing on npm

_French translation: [../fr/publishing.md](../fr/publishing.md)._

How the packages of Peras reach npm, for the one who owns them ([decision 0062](decisions/0062-perasc-through-npm.md)). The CI builds and tries everything, then puts it aside on npm; nobody can install it before you approve it there, with your second factor. No password and no code is ever asked for outside npmjs.com and github.com.

## What is published

| Package                                                                                      | What it is                                                                         |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `@peras-lang/perasc-linux-x64`, `-linux-arm64`, `-darwin-x64`, `-darwin-arm64`, `-win32-x64` | the native compiler, one for each system                                           |
| `perasc`                                                                                     | what people install: it takes the compiler of their system                         |
| `vite-plugin-peras`, `vitest-peras`                                                          | the plugins of Vite and Vitest                                                     |
| `dates-peras`, `framebuffer-peras`, `random-peras`                                           | the libraries                                                                      |
| `create-peras`                                                                               | the starter, `npm create peras my-app`                                             |
| `peras`                                                                                      | the name of the language, kept: its page on npm, and the compiler for who types it |

All carry the version of the compiler ([decision 0063](decisions/0063-versions.md)). `scripts/npm-stage.mjs` writes what each holds, and refuses one that lacks its README, its licences or its repository.

## Once, before the first version

1. **An account** on [npmjs.com](https://www.npmjs.com/signup). Its name is public, and so is its e-mail address, which npm gives with each package: take one made for this, and confirm it from the message npm sends, or it refuses to publish.
2. **The second factor**, in the account's settings: a passkey or an application of codes. Keep the recovery codes; without them an account lost stays lost.
3. **The organization `peras-lang`**, free for public packages: _Add Organization_, name `peras-lang`, plan _Unlimited public packages_. Nobody ever types this name: it only holds the five binaries, which `perasc` installs by itself. `peras` belongs to someone else on npm; `https://registry.npmjs.org/-/org/<name>/package` says `Scope not found` for a name still free. Another name is changed in one place, `npm/perasc/package.json`.
4. **A token that can only put aside**: _Access Tokens_, _Generate New Token_, permission _Read and write (stage only)_ on _All packages_, for the packages do not exist yet and cannot be named; no access to organizations; an expiry of a week. Such a token can publish nothing, even stolen.
5. **On GitHub**, in the settings of the repository:
   - _Environments_, _New environment_, `npm`; tick _Required reviewers_ and add yourself, and leave _Prevent self-review_ unticked, or you could not approve what you start; then, in the same page, add the secret `NPM_STAGE_TOKEN` with the token;
   - _Secrets and variables_, _Actions_, _Variables_: add `NPM_PUBLISH`, value `true`.

## A version

1. _Actions_, _Release_, _Run workflow_, on `main`, without ticking anything. It builds the five compilers, then installs and uses the packages on the five systems with npm and pnpm, from a registry of its own. Nothing leaves GitHub.
2. When all is green, the same again with _publish_ ticked. GitHub asks you to let the job `npm` start; it puts the thirteen packages aside. **From there the names are public**: npm shows a new package at once, with an empty version `0.0.0-stage`. What it holds stays hidden.
3. On npmjs.com, _Staged Packages_: check the names and the version, then approve. Where npm offers to approve several at once, take the thirteen; otherwise follow the order of the table above, so that nothing is online before what it installs. The button waits for npm's scan of each package.
4. Try what is online, from any computer with Node: `npm create peras my-app`. In the repository, `node scripts/npm-trial.mjs --registry https://registry.npmjs.org --managers npm` does the whole trial with the packages of npm.
5. The day it is online, take out of the pages what says it is not: `grep -rl "not published -->"` finds the READMEs, and [getting started](guide/getting-started.md), the README of the repository, [what works today](reference/status.md) and `agents/today.md` say it too.

**Announce it the day after.** pnpm refuses a package published less than a day ago, and so does the project `create-peras` writes.

## After the first version: no token at all

Delete the token on npm and the secret on GitHub. The day of the next version, just before it, tell npm to trust the workflow, for each package:

```sh
npm login
npm trust github perasc --file release.yml --repo artkabis/Peras --env npm --allow-stage-publish
```

npm drops a trust that was not used within two days, hence the day of the version. For the thirteen, npm's page lets you pass the second factor once for five minutes. Then, in the settings of each package, _Require two-factor authentication and disallow tokens_.

## If something goes wrong

- **A package put aside is wrong**: reject it on npm. Nobody could install it.
- **A version online is wrong**: it is never replaced. Publish the next one, and `npm deprecate perasc@0.7.0 "use 0.7.1"` says so to those who install the old one.
- **The workflow stopped half way**: run it again; it leaves alone the versions npm already gives, and npm refuses to put the same version aside twice: reject the ones put aside first.

npm's own pages: [staged publishing](https://docs.npmjs.com/staged-publishing), [access tokens](https://docs.npmjs.com/about-access-tokens), [trusted publishers](https://docs.npmjs.com/trusted-publishers).
