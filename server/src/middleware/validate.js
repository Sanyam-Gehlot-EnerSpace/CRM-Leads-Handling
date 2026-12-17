/**
 * FILE: server/src/middleware/validate.js
 * PURPOSE (plain English): Acts like a bouncer at the door checking that incoming request data has the expected fields and formats before reaching business logic.
 * TECHNICAL NOTES: Takes a map of Zod schemas (`{ body, query, params }`), parses them, overwrites req properties with coerced values, and forwards ZodError on failure.
 */

/**
 * Creates Express middleware that validates request body, query, and/or params with Zod.
 * What: Parses configured request segments against their Zod schemas.
 * Why: Guarantees controllers receive clean, typed, trimmed inputs and rejects bad input consistently.
 * Returns: Express middleware `(req, res, next)`.
 */
export function validate(schemas) {
  return (req, _res, next) => {
    try {
      if (schemas.params) {
        req.params = schemas.params.parse(req.params);
      }
      if (schemas.query) {
        req.query = schemas.query.parse(req.query);
      }
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}
