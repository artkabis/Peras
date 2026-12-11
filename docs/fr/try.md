# Essayer Peras

_Version anglaise, qui fait foi : [../en/try.md](../en/try.md)._

Écrivez du Peras ci-dessous : le compilateur lui-même, compilé en WebAssembly, le vérifie pendant la frappe et donne ses diagnostics comme `perasc` en ligne de commande ; **Exécuter** appelle chaque fonction exportée sans paramètre et montre ce que chacune renvoie. Rien n’est installé et rien ne quitte la page : le compilateur tourne dans un worker de cette page, le module qu’il construit dans un autre, arrêté après cinq secondes.

<div id="peras-try"><p>Cette page a besoin de JavaScript et de WebAssembly pour faire tourner le compilateur.</p></div>

Le compilateur donne ici le même module, octet pour octet, que `perasc build` en ligne de commande, pour chaque exemple du guide et du dépôt ([décision 0072](decisions/0072-playground.md)). Seuls les modules possédés sont compilés ici, le défaut de `perasc build` ; les modules gérés, `.apeiron`, sont une étape suivante. Pour installer Peras sur une machine, voir [les premiers pas](guide/getting-started.md).
