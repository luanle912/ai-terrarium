// The catalogue's office group: what stands in the office or hangs on its walls today (web/office-instances.js,
// web/office-draw.js). Today's look only; Task 6 of the phase-0 plan extends wall.window with its styles.
import { Catalog } from './catalog.js';
import { item } from './catalog-item.js';

const office = o => item({ group: 'office', ground: 'floor', ...o });
export const OFFICE_DEFS = [
  // a workstation: the desk on the back row, its chair on the front row (kept free), one seat and the monitor's light
  office({
    id: 'desk',
    size: [2, 2],
    mask: ['##', 'ss'],
    ground: 'both',
    height: 22,
    limit: 'desk',
    seats: [{ tile: [0, 1], pt: [1, 1.45] }],
    props: ['monitor'],
    label: 'desk',
    asset: 'office.desk',
  }),
  // the pot plant: a 0.4-tile box round the middle of its cell
  office({ id: 'pot', height: 24, limit: 'plant', label: 'plant.pot', asset: 'office.pot-plant' }),
  // the free-standing shelf against the back wall (SHELF: 0.9 x 0.4 tiles, 42 px)
  office({ id: 'shelf', height: 42, label: 'shelf', asset: 'office.shelf' }),
  // wall-mounted: they take no floor, so they block nothing
  office({
    id: 'clock',
    layer: 'mount',
    block: 'none',
    height: 18,
    flip: 'kit',
    label: 'clock',
    asset: 'office.clock',
  }),
  // the usage board: 78 px along the left wall from y 4.9 toward the back corner, 48 px tall, its foot 50 px up
  office({
    id: 'usage-board',
    size: [1, 5],
    mask: ['#', '#', '#', '#', '#'],
    layer: 'mount',
    block: 'none',
    height: 98,
    flip: 'kit',
    label: 'board.usage',
    asset: 'office.usage-board',
  }),
  // a window on the back wall: the sill runs 2.55 tiles from 0.2 past its x
  office({
    id: 'wall.window',
    size: [3, 1],
    mask: ['###'],
    layer: 'mount',
    block: 'none',
    height: 54,
    flip: 'kit',
    label: 'window',
    asset: 'office.window',
  }),
  // the EXIT door on the left wall: the kit stands at y 5.5, the leaf and the mat cover the next two rows
  office({
    id: 'door.exit',
    size: [1, 3],
    mask: ['#', '#', '#'],
    layer: 'mount',
    block: 'none',
    height: 44,
    flip: 'kit',
    label: 'door',
    asset: 'office.door',
  }),
];
Catalog.register(OFFICE_DEFS);
