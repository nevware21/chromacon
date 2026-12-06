// Node 22.18 and later strip the types of a .ts test when mocha first tries to import it, and warn as the package
// has no "type" (before mocha falls back to requiring it with ts-node), so turn the stripping off where it's on
module.exports = process.features.typescript ? { "experimental-strip-types": false } : {};
