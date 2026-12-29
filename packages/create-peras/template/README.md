# Peras app

Made by `create-peras`: a function written in Peras, `src/hello.peras`, compiled to WebAssembly by
`vite-plugin-peras`, its tests run by Vitest through `vitest-peras`.

```sh
npm install
npm run dev      # the page, built again when you save
npm test         # the test blocks of src/*.peras
npm run build    # dist/, failing on any error
npm run check    # the build, the types of the TypeScript, then the tests
```

With pnpm the names are the same: `pnpm install`, `pnpm dev`.

`perasc`, the compiler, comes from the package `perasc`, which installs the binary of your
system; the `PERASC` environment variable names another. Write your Peras in `src/`; the guide is at
https://artkabis.github.io/Peras/.
