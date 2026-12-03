const createKernel=require('./kernel');
// WorkerManager serializes handlers without closures. Embed the shared kernel,
// not a second implementation or references to CommonJS in the worker realm.
exports.handler=Function('return async function planetTerrain(p,job){const K=('+createKernel.toString()+')();return K.generate(p,job);}')();
