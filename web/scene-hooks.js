// What a module keeps that was worked out from the scene (web/office-scene.js), kept in step with the scene adopt()
// takes (docs/specs/2026-11-20-island-builder-design.md §5.3). A live binding follows a new scene by itself; a value a
// module computes from it (a list of the doors' wreaths, a table of the desks' places in px) does not. Two ways:
//   memoScene(fn)   a getter: fn() is worked out again on the first read after the scene changed (an identity check,
//                   nothing allocated, on every other read). For what is read now and then, or lazily.
//   onBuilt(fn)     fn(prev, next) runs inside adopt(), once per new scene: the module rebuilds its own `let`s (and
//                   exports, which importers see through their live bindings). For what is read every frame.
// Handlers run in the order they were added, which is the order the modules were evaluated in, so a module's imports
// have rebuilt before it. A memoScene getter read inside a handler is worked out at once for the new scene, so it must
// read nothing a later module's handler has yet to rebuild. This module imports nothing: art and life modules that
// must not import the scene can still ask which one is current (SceneHooks.scene()).
//
// TODO(phase 2: moving or adding desks and spots): not covered here, what each agent holds into the scene's lists
// (a.desk, a.idleSpot, a.path in web/office-agents.js) stays valid only while adopt() keeps the same layout.
const handlers = [];
let current;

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
};

// A getter of fn() worked out once per scene: the first call after an adopt() works it out again.
export function memoScene(fn) {
  let of = memoScene, // no scene is this
    value;
  return () => {
    if (of !== current) {
      value = fn();
      of = current;
    }
    return value;
  };
}
