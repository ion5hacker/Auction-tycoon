import type { Tab } from '../store/gameStore';

/** 8x8 placeholders (see PLAN, art section); to be replaced by sprites via assets/sprites.json. */
const BITMAPS: Record<Tab | 'settings', string[]> = {
  settings: ['...##...', '.#.##.#.', '..####..', '###..###', '###..###', '..####..', '.#.##.#.', '...##...'],
  office: ['.######.', '.#....#.', '.#....#.', '.######.', '...##...', '..####..', '........', '........'],
  auction: ['..###...', '.#####..', '..###.#.', '...#.##.', '..#.##..', '.#.##...', '.##.....', '........'],
  garage: ['........', '..####..', '.######.', '########', '#.####.#', '########', '.##..##.', '........'],
  shipping: ['...#....', '...##...', '.######.', '########', '.######.', '........', '#.#.#.#.', '........'],
  orders: ['.######.', '.#....#.', '.#.##.#.', '.#....#.', '.#.##.#.', '.#....#.', '.######.', '........'],
  dealers: ['..####..', '..####..', '...##...', '.######.', '########', '##.##.##', '.#....#.', '.#....#.'],
};

export function Icon({ name }: { name: Tab | 'settings' }) {
  const rects: preact.JSX.Element[] = [];
  BITMAPS[name].forEach((row, y) =>
    [...row].forEach((c, x) => c === '#' && rects.push(<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />)),
  );
  return (
    <svg class="icon" viewBox="0 0 8 8" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">
      {rects}
    </svg>
  );
}
