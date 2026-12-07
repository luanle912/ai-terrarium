#!/usr/bin/env node
// The `terrarium` command: the same entry as `node server.js` (a subcommand runs and exits; none starts the server).
require('../server.js').cli(process.argv.slice(2)).then(code => { if (typeof code === 'number') process.exit(code); });
