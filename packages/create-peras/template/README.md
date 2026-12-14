# Peras app

Made by `create-peras`: a function written in Peras, compiled to WebAssembly by
`vite-plugin-peras`, its tests run by Vitest through `vitest-peras`.

```sh
pnpm install
pnpm dev      # the page, rebuilt when you save
pnpm test     # the test blocks of src/*.peras
pnpm build    # dist/, failing on any error
```

`perasc`, the compiler, comes from the package `perasc`, which installs the binary of your
system; the `PERASC` environment variable names another. Write your Peras in `src/`; the guide is at
https://github.com/artkabis/Peras/blob/main/docs/en/guide/getting-started.md.
