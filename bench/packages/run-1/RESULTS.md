# Decision 0073, packages: results

Machine: Intel(R) Xeon(R) Processor @ 2.10GHz, 4 cores; Node v24.22.3; pnpm 12.16.1; git version 2.43.0; commit `fdbf7ae`; 21 rounds of builds, the order turning, one call of warm-up each; 7 rounds of readiness. CPU and memory from a cgroup v1 each build runs in. Written by `scripts/bench-packages.mjs`.

## The bounds

Each option builds the project, and its variant with two versions of `geometry`, into the bytes p0 gives (B-1); the faults below were each refused.

## A build

| Version        |   ms | Ratio to p0 (95 %)     | CPU ms | CPU ratio to p0 (95 %) | Peak of memory |
| -------------- | ---: | ---------------------- | -----: | ---------------------- | -------------: |
| p0             | 7.97 | 1.000 (1.000 to 1.000) |   5.51 | 1.000 (1.000 to 1.000) |       1900 KiB |
| p0 again (A/A) | 7.71 | 1.026 (0.924 to 1.075) |   5.44 | 0.996 (0.967 to 1.054) |       1956 KiB |
| p1             | 8.27 | 1.067 (0.997 to 1.118) |   5.76 | 1.065 (1.005 to 1.097) |       1864 KiB |
| p2             | 8.30 | 1.038 (0.998 to 1.116) |   5.54 | 1.055 (0.935 to 1.108) |       1928 KiB |
| p3             | 8.36 | 1.030 (0.938 to 1.119) |   5.75 | 1.071 (0.964 to 1.198) |       1920 KiB |

## Ready

| Option |                                                            From an empty folder, ms | After palette 1.0.0 → 1.1.0, ms | On disk, bytes |
| ------ | ----------------------------------------------------------------------------------: | ------------------------------: | -------------: |
| p0     | by hand: copy 5 files of 3 packages into vendor/, edit the 5 imports that name them |                         by hand |           1855 |
| p1     |                                                                                 507 |                             503 |          11711 |
| p2     |                                                                                  12 |                              10 |           2152 |
| p3     |                                                                                 144 |                              55 |           2224 |

## What the user writes and reads

### p0

Typed: `copy 5 files of 3 packages into vendor/`, `edit the 5 imports that name them`. Written: the 5 files copied; 5 imports edited.

- missing:

  ```text
  error[E0244]: cannot import from `./vendor/noise/index.peras`
     = fix: import a `.peras` file by its relative path, such as `"./maths.peras"`, and fix its errors first
  ```

- name:

  ```text
  error[E0244]: `Vec3` is not an exported function, structure or enumeration of this module
     = fix: mark it `export` in its module, or check its spelling
  ```

- exposed:

  ```text
  no such fault: every file copied can be imported
  ```

- two:

  ```text
  builds once scene's copy imports geometry 1.0.0 from its own folder, by hand
  ```

### p1

Typed: `pnpm add geometry palette@1.0.0 scene`. Written: package.json, written by pnpm; pnpm-lock.yaml, written by pnpm; a package's package.json: "peras".

- missing:

  ```text
  error[E0244]: no package `noise` is installed for this file
     = fix: install it: `pnpm add noise`
  ```

- name:

  ```text
  error[E0244]: `Vec3` is not an exported function, structure or enumeration of this module
     = fix: mark it `export` in its module, or check its spelling
  ```

- exposed:

  ```text
  error[E0244]: `geometry/index.peras` is not a file its package exposes
     = fix: import its entry, `"geometry"`, or a file its package.json lists under `"peras"`; `index.peras` is not one
  ```

- two:

  ```text
  builds: geometry 1.0.0 for scene and 2.0.0 for the project, compiled side by side as two types, the module p0 gives with both copied
  ```

- hash:

  ```text
   ERR_PNPM_TARBALL_INTEGRITY  Got unexpected checksum for "http://127.0.0.1:42045/palette/-/palette-1.0.0.tgz". Wanted "sha512-QE9i0x+ZhvCIpZrXvTfFIYLxZunVR76GDtorYHvYtde7vZcyjOrbaNdCjeIMnButv9LolCfCQpLLRrAr/iAL4Q==". Got "sha512-2/CUYw5NdfS6F7XAoYw/MkgeUyc7jvco8PgYbF9EuusOKFW8RWEOVPoF+Icp2RcbO1t4m8Y40wvilM7qiFn3yA==".
  This error may happen when a package is republished to the registry with the same version.
  In this case, the metadata in the local pnpm cache will contain the old integrity checksum.
  ```

Tools: {"buildJson":7,"definition":"node_modules/.pnpm/geometry@2.0.0/node_modules/geometry/src/index.peras"}.

### p2

Typed: `perasc add geometry palette@1.0.0 scene`. Written: peras.toml, written by perasc add; peras.lock, written by perasc; a package's peras.toml: [exports].

- missing:

  ```text
  error[E0244]: no package `noise` is installed for this file
     = fix: add it: `perasc add noise`
  ```

- name:

  ```text
  error[E0244]: `Vec3` is not an exported function, structure or enumeration of this module
     = fix: mark it `export` in its module, or check its spelling
  ```

- exposed:

  ```text
  error[E0244]: `geometry/index.peras` is not a file its package exposes
     = fix: import its entry, `"geometry"`, or a file its peras.toml lists under `[exports]`; `index.peras` is not one
  ```

- two:

  ```text
  builds: geometry 1.0.0 for scene and 2.0.0 for the project, compiled side by side as two types, the module p0 gives with both copied
  ```

- hash:

  ```text
  error: `palette@1.0.0` does not match peras.lock: its files hash to sha256:d74bbfa499ef2f873bcf501cf01305c6ad9d10f7a50d91cc6fdcb333261cf1fd, the lock holds sha256:c5e18cf622452caf4d59821847faee3596db18ec84f3aff725ac1fb6ffcdc35c
  ```

Tools: {"buildJson":7,"definition":".peras/packages/geometry@2.0.0/src/index.peras"}.

### p3

Typed: `perasc add <geometry's repository>#v2.0.0 <palette's>#v1.0.0 <scene's>#v2.0.0`. Written: peras.toml, written by perasc add; peras.lock, written by perasc; a package's peras.toml: [exports], a tag a version.

- missing:

  ```text
  error[E0244]: no package `noise` is installed for this file
     = fix: add it: `perasc add <repository>#<tag>` for `noise`
  ```

- name:

  ```text
  error[E0244]: `Vec3` is not an exported function, structure or enumeration of this module
     = fix: mark it `export` in its module, or check its spelling
  ```

- exposed:

  ```text
  error[E0244]: `geometry/index.peras` is not a file its package exposes
     = fix: import its entry, `"geometry"`, or a file its peras.toml lists under `[exports]`; `index.peras` is not one
  ```

- two:

  ```text
  builds: geometry 1.0.0 for scene and 2.0.0 for the project, compiled side by side as two types, the module p0 gives with both copied
  ```

- hash:

  ```text
  error: `palette@1.0.0` does not match peras.lock: its files hash to sha256:d74bbfa499ef2f873bcf501cf01305c6ad9d10f7a50d91cc6fdcb333261cf1fd, the lock holds sha256:c5e18cf622452caf4d59821847faee3596db18ec84f3aff725ac1fb6ffcdc35c
  ```

Tools: {"buildJson":7,"definition":".peras/packages/geometry@2.0.0/src/index.peras"}.
