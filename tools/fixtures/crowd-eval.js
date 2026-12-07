// The crowd (GĐ5 Task 15): LayoutDefault.blank('m') with four desks on its lawn, 32 simulated agents and three
// sub-agents. Four sit; the other 28 have no desk and stand in groups of four, two or one (BuildStand.groups, GĐ5 Q5),
// holding their laptops. Its gate: a frame p50 ≤ 9 ms, p95 ≤ 12 ms, ≤ 45,000 canvas calls (tools/README.md).
// perf-frame.mjs --eval @tools/fixtures/crowd-eval.js, with --url http://localhost:<port>/?debug (useLayout is only
// there with ?debug). golden.mjs --eval takes only the document (its scenes bring their own 0 and 16 agents). A plain
// script, not a module: the await sits in an async function whose promise it returns.
(async () => {
  const doc = {
    v: 1,
    size: "m",
    floors: [],
    paths: [],
    cover: [],
    walls: [],
    items: [
      {"id":"desk.0","d":"desk","x":14,"y":2},
      {"id":"desk.1","d":"desk","x":16,"y":2},
      {"id":"desk.2","d":"desk","x":14,"y":5},
      {"id":"desk.3","d":"desk","x":16,"y":5},
    ],
    critters: {"dogs":0,"bears":0,"birds":false},
    zones: [],
    nextId: 1,
  };
  if (!window.__office || !__office.useLayout) throw new Error('load the page with ?debug');
  __office.useLayout(doc);
  __office.setState({ dataSource: 'sim', agentCount: 32 });
  await new Promise(r => setTimeout(r, 4000));
  // three sub-agents, each beside a seated parent (no desk is free: GĐ5 Q6, they stand by their parent's)
  // (golden.mjs runs this script for its document alone, its __office a stand-in with no agents)
  const o = __office;
  if (!o.agents) return 'crowd layout shown';
  const dads = o.agents.filter(a => !a.parent && !a.gone && !a.leaving && a.desk >= 0).slice(0, 3);
  for (const a of dads) o.spawnSub(a);
  await new Promise(r => setTimeout(r, 3000));
  const live = o.agents.filter(a => !a.gone);
  return `crowd shown: ${live.filter(a => !a.parent).length} agents, ${live.filter(a => a.parent).length} sub-agents`;
})()
