/**
 * Express 4 ignores promises returned by route handlers, so an error thrown in
 * an async handler would leave the request hanging. This patch forwards a
 * rejected promise to next(error), the same way Express 5 does, so the app's
 * JSON error handler answers it. Required once, before any router is built.
 */
const Layer = require("express/lib/router/layer");

if (!Layer.prototype.__asyncPatched) {
  const original = Layer.prototype.handle_request;
  Layer.prototype.handle_request = function handleRequest(req, res, next) {
    const handler = this.handle;
    // Error-handling middleware (4 arguments) keeps Express's own behaviour.
    if (handler.length > 3) return original.call(this, req, res, next);
    try {
      const result = handler(req, res, next);
      if (result && typeof result.then === "function") result.catch(next);
    } catch (error) {
      next(error);
    }
  };
  Layer.prototype.__asyncPatched = true;
}
