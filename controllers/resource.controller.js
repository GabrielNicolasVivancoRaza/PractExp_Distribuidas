import * as Sentry from "@sentry/node";

export class ResourceController {
    // Simulates an operational failure: DB connection lost.
    // The error propagates via next(err) and is captured automatically by Sentry's Express handler.
    static getAlphaPrivateData(req, res, next) {
        try {
            throw new Error("Conexión perdida con la BDD");
        } catch (err) {
            return next(err);
        }
    }

    // Explicitly captures the exception with Sentry including user context tags.
    static getBetaPrivateData(req, res, next) {
        try {
            throw new Error("Error interno en service-beta");
        } catch (err) {
            Sentry.captureException(err, {
                tags: {
                    service: "service-beta",
                    user_id: req.user.sub,
                },
                extra: {
                    username: req.user.name,
                    endpoint: "/v1/service-beta/private",
                    timestamp: new Date().toISOString(),
                },
            });
            return next(err);
        }
    }
}
