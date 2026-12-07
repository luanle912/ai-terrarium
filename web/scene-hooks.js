// What a module keeps that was worked out from the scene (web/office-scene.js), kept in step with the scene adopt()
// takes (docs/specs/2026-11-20-island-builder-design.md §5.3). A live binding follows a new scene by itself; a value a
// module computes from it (a list of the doors' wreaths, a table of the desks' places in px) does not. Two ways:
//   memoScene(fn)   a getter: fn() is worked out once per scene, kept by scene (a WeakMap), so a scene adopted again
//                   (the hub's islands, each drawn with its own: SceneLayout.withBuilt) finds its value; an identity
//                   check, nothing allocated, while the scene stays the same. For what is read now and then, or lazily.
//   onBuilt(fn)     fn(prev, next) runs inside adopt(), once per new scene: the module rebuilds its own `let`s (and
//                   exports, which importers see through their live bindings). For what is read every frame.
// Handlers run in the order they were added, which is the order the modules were evaluated in, so a module's imports
// have rebuilt before it. A memoScene getter read inside a handler is worked out at once for the new scene, so it must
// read nothing a later module's handler has yet to rebuild. This module imports nothing: art and life modules that
// must not import the scene can still ask which one is current (SceneHooks.scene()).
//
// Not covered here, what each agent holds into the scene's lists (a.desk, a.idleSpot, a.stand, a.path): a new layout
// settles them by what they hold by id (a.deskId, a.spotKey: web/office-rebuilt.js layoutAdopted).
const handlers = [];
let current, adopter;

export const SceneHooks = {
  // fn(prev, next) is called on every adopt() after this one.
  onBuilt(fn) {
    handlers.push(fn);
    return fn;
  },
  // Called by adopt() (web/office-scene.js) once the new scene's bindings are in place.
  fire(prev, next) {
    current = next;
    for (const fn of handlers) fn(prev, next);
  },
  // The scene adopt() last took (undefined before the first one): a key for caches kept outside the scene's importers.
  scene: () => current,
  // adopt() itself, given by web/office-scene.js as it loads, for SceneLayout.withBuilt (which cannot import it)
  adopter(fn) {
    adopter = fn;
  },
  adopt: next => adopter(next),
};

// A getter of fn() worked out once per scene: the first call after an adopt() of a scene it has not seen works it out;
// back on one it has, it takes what it kept for it.
export function memoScene(fn) {
  const kept = new WeakMap();
  let of = memoScene, // no scene is this
    value;
  return () => {
    if (of !== current) {
      if (current === undefined) value = fn();
      else if (kept.has(current)) value = kept.get(current);
      else kept.set(current, (value = fn()));
      of = current;
    }
    return value;
  };
}
