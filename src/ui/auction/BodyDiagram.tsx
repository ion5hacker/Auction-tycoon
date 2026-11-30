import { t } from '../../i18n';
import type { Defect } from '../../core/lots/types';

/** Top-down body map: zones from balance.lots.defects.zones -> rects on a 60x110 grid. */
const ZONES: Record<string, [x: number, y: number, w: number, h: number]> = {
  front_bumper: [10, 0, 40, 10],
  left_fender: [0, 10, 10, 25],
  hood: [10, 10, 40, 25],
  right_fender: [50, 10, 10, 25],
  left_front_door: [0, 35, 10, 20],
  roof: [10, 35, 40, 40],
  right_front_door: [50, 35, 10, 20],
  left_rear_door: [0, 55, 10, 20],
  right_rear_door: [50, 55, 10, 20],
  trunk: [10, 75, 40, 25],
  rear_bumper: [10, 100, 40, 10],
};

export function BodyDiagram({ defects }: { defects: readonly Defect[] }) {
  const byZone = new Map<string, string[]>();
  for (const d of defects) byZone.set(d.zone, [...(byZone.get(d.zone) ?? []), d.code]);

  return (
    <svg class="body-diagram" viewBox="-4 -10 68 130" shape-rendering="crispEdges" role="img" aria-label={t('auction.sheet.defects')}>
      <text x="30" y="-3" class="bd-side" text-anchor="middle">{t('auction.sheet.front')}</text>
      {Object.entries(ZONES).map(([zone, [x, y, w, h]]) => {
        const codes = byZone.get(zone);
        return (
          <g key={zone} data-zone={zone} data-defective={codes ? 'true' : undefined}>
            <rect x={x} y={y} width={w} height={h} class={codes ? 'bd-zone bd-bad' : 'bd-zone'} />
            {codes && w >= 20 && (
              <text x={x + w / 2} y={y + h / 2 + 2} class="bd-code" text-anchor="middle">
                {codes.join(' ')}
              </text>
            )}
            {codes && w < 20 &&
              codes.map((code, i) => (
                <text key={i} x={x + w / 2} y={y + h / 2 + 2 + (i - (codes.length - 1) / 2) * 6} class="bd-code" text-anchor="middle">
                  {code}
                </text>
              ))}
          </g>
        );
      })}
      <text x="30" y="118" class="bd-side" text-anchor="middle">{t('auction.sheet.rear')}</text>
    </svg>
  );
}
