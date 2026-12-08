/**
 * Which floating surface Esc closes: the one opened last. Surfaces that close with Esc (the answer
 * to a question, the walkthrough) open a place here and close only while theirs is on top, so the
 * order never depends on which of their key listeners happens to run first.
 */
const openSurfaces: symbol[] = [];

export interface EscapeSurface {
  /** True while this is the newest open surface. */
  isTop: () => boolean;
  /** Moves this surface to the top again (it was opened anew, e.g. a new question). */
  raise: () => void;
  close: () => void;
}

export function openEscapeSurface(): EscapeSurface {
  const id = Symbol("surface");
  openSurfaces.push(id);
  const remove = () => {
    const at = openSurfaces.indexOf(id);
    if (at >= 0) openSurfaces.splice(at, 1);
  };
  return {
    isTop: () => openSurfaces[openSurfaces.length - 1] === id,
    raise: () => {
      remove();
      openSurfaces.push(id);
    },
    close: remove
  };
}
