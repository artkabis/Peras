// The photographs, each a file beside the page: asked for when the ring comes
// near the scene that shows them, given back when it is far. A picture never
// appears at once: it comes over what is under it in half a second.

export interface Pictures {
  /** The texture, or one grey point while it is on its way. */
  get(name: string): WebGLTexture;
  /** How far it has come, from 0 to 1. */
  here(name: string): number;
  /** Keeps these and no other. */
  want(names: Iterable<string>): void;
  step(dt: number): void;
  /** Whether one asked for is still on its way. */
  readonly waiting: boolean;
}

export function pictures(gl: WebGL2RenderingContext, most: number): Pictures {
  interface Held {
    texture: WebGLTexture | null;
    here: number;
    failed: boolean;
  }
  const held = new Map<string, Held>();
  const grey = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, grey);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([0, 0, 0, 255]),
  );
  const finer = gl.getExtension("EXT_texture_filter_anisotropic");
  const load = async (name: string, mine: Held): Promise<void> => {
    const answer = await fetch(new URL(`./${name}.webp`, document.baseURI));
    if (!answer.ok) throw new Error(`${name}: ${String(answer.status)}`);
    const blob = await answer.blob();
    let image = await createImageBitmap(blob, {
      colorSpaceConversion: "none",
      premultiplyAlpha: "none",
    }).catch(() => createImageBitmap(blob));
    // What is kept there point by point is never made smaller.
    const exact = name.startsWith("light-");
    if (image.width > most && !exact) {
      const smaller = await createImageBitmap(image, {
        resizeWidth: most,
        resizeHeight: Math.round((image.height * most) / image.width),
        resizeQuality: "high",
      });
      image.close();
      image = smaller;
    }
    if (held.get(name) !== mine) {
      image.close();
      return;
    }
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    // What is measured is read as it is, what is seen as light.
    const measured = exact || name.endsWith("-shape") || name.endsWith("-normals");
    const kind = measured ? gl.RGBA8 : gl.SRGB8_ALPHA8;
    gl.texImage2D(gl.TEXTURE_2D, 0, kind, gl.RGBA, gl.UNSIGNED_BYTE, image);
    image.close();
    if (!exact) gl.generateMipmap(gl.TEXTURE_2D);
    const less = exact ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, less);
    const round = /^(earth|planck|planet|sky)/.test(name);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, round ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (finer !== null && !exact)
      gl.texParameteri(gl.TEXTURE_2D, finer.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    mine.texture = texture;
  };
  return {
    get: (name) => held.get(name)?.texture ?? grey,
    here: (name) => {
      const t = held.get(name)?.here ?? 0;
      return t * t * (3 - 2 * t);
    },
    want(names) {
      const wanted = new Set(names);
      for (const [name, h] of held)
        if (!wanted.has(name)) {
          if (h.texture !== null) gl.deleteTexture(h.texture);
          held.delete(name);
        }
      for (const name of wanted) {
        if (held.has(name)) continue;
        const mine: Held = { texture: null, here: 0, failed: false };
        held.set(name, mine);
        // A scene without its photograph is still a scene: drawn, not black.
        load(name, mine).catch(() => {
          mine.failed = true;
        });
      }
    },
    step(dt) {
      for (const h of held.values())
        if (h.texture !== null) h.here = Math.min(1, h.here + dt * 1.8);
    },
    get waiting() {
      return [...held.values()].some((h) => h.texture === null && !h.failed);
    },
  };
}
