// semantic-release always installs @semantic-release/npm, which bundles the whole npm CLI.
// This repo never publishes to npm, so package.json swaps in this package instead.
throw new Error('npm publishing is off in this repo. See .releaserc.json.');
