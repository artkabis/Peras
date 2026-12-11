# Try Peras

_French translation: [../fr/try.md](../fr/try.md)._

Write Peras below: the compiler itself, compiled to WebAssembly, checks it as you type and gives its diagnostics as `perasc` does on the command line; **Run** calls every exported function without parameters and shows what each returns. Nothing is installed and nothing leaves the page: the compiler runs in a worker of this page, the module it builds in another, stopped after five seconds.

<div id="peras-try"><p>This page needs JavaScript and WebAssembly to run the compiler.</p></div>

The compiler gives here the same module, byte for byte, as `perasc build` on the command line, for every example of the guide and of the repository ([decision 0072](decisions/0072-playground.md)). Only owned modules are compiled here, the default of `perasc build`; managed modules, `.apeiron`, are a later step. To install Peras on a machine, see [getting started](guide/getting-started.md).
