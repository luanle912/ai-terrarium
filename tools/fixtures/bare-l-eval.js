// LayoutDefault.blank('l') as it stands at the phase 4b head: the bare island the golden base golden-gd4b-final-bare-l
// shows (tests/dock.test.mjs checks the document is blank('l')).
// perf-frame.mjs --eval @tools/fixtures/bare-l-eval.js, with --url http://localhost:<port>/?debug (useLayout is only
// there with ?debug). A plain script, not a module: the await sits in an async function whose promise it returns.
(async () => {
  const doc = {
    v: 1,
    size: "l",
    floors: [],
    paths: [],
    cover: [],
    walls: [],
    items: [],
    critters: {"dogs":0,"bears":0,"birds":false},
    zones: [],
    nextId: 1,
  };
  if (!window.__office || !__office.useLayout) throw new Error('load the page with ?debug');
  __office.useLayout(doc);
  __office.setState({ dataSource: 'sim', agentCount: 16 });
  await new Promise(r => setTimeout(r, 4000));
  return 'bare-l layout shown, 16 agents';
})()
