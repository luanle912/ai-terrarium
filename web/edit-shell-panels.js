// The builder's building and zone panels (docs/plans/2026-11-20-island-builder-gd3-plan.md, Task 15), shown in the
// item panel's place (web/edit-props.js) when nothing is selected:
//   - the building panel, with Select or Floor, over a floor cell or pinned (state.pin: a click on its floor, or
//     Enter on the keyboard's cursor there, GĐ5 FW2 R3a, B9; it wins over the hover): the building (BuildShell's
//     buildings), its area in cells, a Raised floor switch (its level: EditTools level, LayoutOps.setLevel), its
//     flights of stairs and its doors;
//   - the zone panel, with Zone: the zone clicked (zonePick), its project chosen from the folder names of the sessions
//     on the island now and the projects the document already gives a zone (so one can be kept or taken off with no
//     session open), and "Unassign"; over a zone with no desk, "No desk in this zone yet".
// Each is a section of its own (data-section "building" / "zone"); its controls carry data-action="raised" and
// data-project (the name; "" unassigns).
//   EditShellPanels.focus(state) -> the building (Select, Floor) or the zone (Zone) under the pointer, -1 none: what
//                     the toolbar's render key holds (web/office-build.js buildUi), so the panel follows the pointer
//                     from one building to the next and renders no more often. O(1), allocates nothing.
//   EditShellPanels.pinned(state) -> the pinned building, -1 none (the builder's panel shows it with Select)
//   EditShellPanels.building(state) -> null | { k, area, lv, stairs, doors, pin }   (lv -1: of both levels; pin:
//                     the building is the pinned one)
//   EditShellPanels.zone(state, projects, open) -> null | { k, kind: 'none' | 'empty' | 'work', project, pick, list,
//                     open (a Set: the listed names with a session open) }
//   EditShellPanels.projects(host) -> string[]: the open sessions' project names (their departments: the folder of
//                     their cwd, web/office-agents.js addAgent), sorted, then host.recentProjects (the server's, from
//                     the session history, newest first), then the document's; each once. The open ones show (●).
//                     While building the sessions wait in host.pendingSnap (the newest snapshot): those,
//                     once there is one (a session opened or closed since Build mode began shows at once:
//                     Task 15 review M2)
//   EditShellPanels.panel(host, style) -> the panel, or null (the animals' panel then); the same element while what
//                     it shows is the same
import { tr } from './i18n.js';
import { h } from './office-scene.js';
import { cwdKey } from './office-util.js';

const tileOf = s => (s.hover && s.hover.tile) || null;
function focus(s) {
  const b = s.built,
    t = tileOf(s);
  if (!b) return -1;
  if (s.tool === 'zone') {
    if (s.zonePick) return s.zonePick.zone;
    return t && b.zoneAt ? b.zoneAt(t.x, t.y) : -1;
  }
  if ((s.tool !== 'select' && s.tool !== 'floor') || s.sel.length || !b.shell || !b.grid) return -1;
  // the pinned building first (GĐ5 FW2 R3a: a click or Enter on its floor), else the one under the pointer
  const p = s.pin ? b.grid.idx(s.pin.x, s.pin.y) : -1;
  if (p >= 0 && b.shell.bld[p] >= 0) return b.shell.bld[p];
  if (!t) return -1;
  const i = b.grid.idx(t.x, t.y);
  return i < 0 ? -1 : b.shell.bld[i];
}

// the pinned building (state.pin, GĐ5 FW2 R3a), -1 none: with Select it alone shows the panel (a hover would swap the
// inventory away as the pointer crosses the floors)
function pinned(s) {
  const b = s.built,
    i = s.pin && b && b.grid && b.shell ? b.grid.idx(s.pin.x, s.pin.y) : -1;
  return i >= 0 && !s.sel.length ? b.shell.bld[i] : -1;
}
function building(s) {
  if (s.tool === 'zone') return null;
  const k = focus(s),
    B = k >= 0 ? s.built.shell.buildings[k] : null;
  if (!B) return null;
  const i = s.pin ? s.built.grid.idx(s.pin.x, s.pin.y) : -1,
    pin = i >= 0 && s.built.shell.bld[i] === k;
  return { k, area: B.cells.length, lv: B.lv, stairs: B.stairs.length, doors: B.doors.length, pin };
}

function zone(s, projects = [], open = []) {
  if (s.tool !== 'zone') return null;
  const k = focus(s),
    z = k >= 0 && s.built.zones ? s.built.zones[k] : null;
  if (!z) return { k: -1, kind: 'none', project: null, pick: false, list: [], open: new Set() };
  if (!z.work) return { k, kind: 'empty', project: null, pick: false, list: [], open: new Set() };
  const pick = !!s.zonePick && s.zonePick.zone === k;
  return { k, kind: 'work', project: z.project ?? null, pick, list: pick ? projects : [], open: new Set(open) };
}

// The projects of the sessions open now (their departments), sorted, each once. While building the sessions wait in
// host.pendingSnap, the newest snapshot.
function opened(host) {
  const out = new Set(),
    snap = host.pendingSnap;
  if (snap && Array.isArray(snap.sessions))
    for (const q of snap.sessions) {
      // (a top session's department as addAgent names it)
      const own = q && !q.parentId && (q.project || cwdKey(q.cwd) || q.name);
      if (own) out.add(own);
    }
  else for (const a of host.agents || []) if (a && !a.gone && !a.leaving && !a.parent && a.dept) out.add(a.dept);
  return [...out].filter(p => typeof p === 'string' && p.length <= 64).sort();
}

// What the Zone tool offers: the open sessions' projects first, then the server's recent ones (names read from the
// session history, newest first), then the ones a zone of the document already has; each once, each at most 64 long
// (a longer name would be refused in the document).
function projects(host) {
  const out = new Set(opened(host)),
    s = host.edit;
  const recent = Array.isArray(host.recentProjects) ? host.recentProjects : [];
  for (const p of recent) if (typeof p === 'string' && p) out.add(p);
  for (const z of (s && s.draft && s.draft.zones) || []) if (z && typeof z.project === 'string') out.add(z.project);
  return [...out].filter(p => p.length <= 64);
}

const line = (text, key, extra = {}) => h('div', { key, style: { fontSize: 11, ...extra } }, text);
function buildingBody(host, m) {
  const raised = m.lv === 1;
  return [
    h('div', { key: 't', style: { fontSize: 10, color: '#ffd166' } }, tr('build.building')),
    line(tr('build.building.area', { n: String(m.area) }), 'a'),
    h(
      'label',
      { key: 'r', style: { display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 11 } },
      h('input', {
        type: 'checkbox',
        checked: raised,
        'data-action': 'raised',
        onChange: () => host.buildDo({ type: 'level', lv: raised ? 0 : 1 }),
      }),
      tr('build.building.raised'),
    ),
    line(tr('build.building.stairs', { n: String(m.stairs) }), 's'),
    line(tr('build.building.doors', { n: String(m.doors) }), 'd'),
    // (pinned by a click on its floor, or not yet: how to keep it while the pointer comes here, GĐ5 FW2 R3a)
    line(m.pin ? tr('build.building.pinned') : tr('build.building.pinHint'), 'p', { color: 'var(--muted)' }),
  ];
}
function zoneBody(host, m) {
  const out = [h('div', { key: 't', style: { fontSize: 10, color: '#ffd166' } }, tr('build.zone'))];
  if (m.kind === 'none') return [...out, line(tr('build.zone.hint'), 'h', { color: 'var(--muted)' })];
  if (m.kind === 'empty') return [...out, line(tr('build.zone.noDesk'), 'e', { color: '#ffd166' })];
  out.push(line(m.project ? tr('build.zone.project', { name: m.project }) : tr('build.zone.unassigned'), 'p'));
  if (!m.pick) return [...out, line(tr('build.zone.pick'), 'h', { color: 'var(--muted)' })];
  const opt = (name, key, on, live) =>
    h(
      'button',
      {
        key,
        className: 'btn' + (on ? ' btn-active' : ''),
        'aria-pressed': on,
        'data-project': name ?? '',
        ...(live ? { 'data-open': '1', title: tr('build.zone.open') } : {}),
        onClick: () => host.buildDo({ type: 'zone', project: name }),
        style: { padding: '3px 8px', fontSize: 11, textAlign: 'left', overflowWrap: 'anywhere' },
      },
      name == null ? tr('build.zone.unassign') : (live ? '\u25CF ' : '') + name,
    );
  if (!m.list.length) out.push(line(tr('build.zone.noProjects'), 'n', { color: 'var(--muted)' }));
  out.push(
    h(
      'div',
      { key: 'l', style: { display: 'flex', flexDirection: 'column', gap: 3 } },
      m.list.map(p => opt(p, 'p:' + p, p === m.project, m.open.has(p))),
      opt(null, 'none', m.project == null),
    ),
  );
  // (a name typed by hand: Enter assigns it; the panel's keys stay off while it has the focus, EditPanel.textEntry)
  out.push(
    h('input', {
      key: 'i',
      type: 'text',
      maxLength: 64,
      placeholder: tr('build.zone.typeName'),
      'aria-label': tr('build.zone.typeName'),
      'data-action': 'zone-name',
      onKeyDown: e => {
        if (e.key !== 'Enter') return;
        const name = String(e.target.value || '').trim();
        if (name) host.buildDo({ type: 'zone', project: name });
      },
      style: { fontSize: 11, padding: '3px 6px', width: '100%', boxSizing: 'border-box' },
    }),
  );
  return out;
}

function panel(host, style) {
  const s = host.edit;
  if (!s || s.sel.length) return null;
  const isZone = s.tool === 'zone';
  if (!isZone && focus(s) < 0) return null;
  const list = isZone ? projects(host) : null,
    m = isZone ? zone(s, list, opened(host)) : building(s),
    key = JSON.stringify(m),
    lang = tr('build.zone') + tr('build.building'),
    c = host.shellPanelEl;
  if (c && c.key === key && c.lang === lang) return c.el;
  const el = h(
    'div',
    {
      role: 'region',
      'aria-label': isZone ? tr('build.zone') : tr('build.building'),
      'data-section': isZone ? 'zone' : 'building',
      style,
    },
    ...(isZone ? zoneBody(host, m) : buildingBody(host, m)),
  );
  host.shellPanelEl = { key, lang, el };
  return el;
}

export const EditShellPanels = { focus, pinned, building, zone, projects, panel };
