/**
 * Une seule boucle pour tout le site : défilement, puis état, puis image.
 * Le canvas et la page avancent ainsi dans la même image affichée.
 */
type Render = (now: number) => void;
let render: Render | null = null;

export const registerRender = (f: Render) => {
  render = f;
  return () => {
    if (render === f) render = null;
  };
};

export const runRender = (now: number) => render?.(now);
export const hasRender = () => render !== null;
