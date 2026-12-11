# Peras app

Made by `create-peras`: a function written in Peras, compiled to WebAssembly by
`vite-plugin-peras`, its tests run by Vitest through `vitest-peras`.

```sh
pnpm install
pnpm dev      # the page, rebuilt when you save
pnpm test     # the test blocks of src/*.peras
pnpm build    # dist/, failing on any error
```

`perasc` is read from the `PERASC` environment variable, else from `vite.config.ts` and
`vitest.config.ts`. Write your Peras in `src/`; the guide is at
https://github.com/artkabis/Peras/blob/main/docs/en/guide/getting-started.md.
