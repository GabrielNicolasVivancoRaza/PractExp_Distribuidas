export class ResourceController {
    static getAlphaPrivateData(req, res) {
        return res.status(200).json({
            service: 'service-alpha',
            message: 'Acceso concedido al Microservicio Alpha',
            user: {
                id: req.user.sub,
                name: req.user.name,
            },
            timestamp: new Date().toISOString(),
        });
    }

    static getBetaPrivateData(req, res) {
        return res.status(200).json({
            service: 'service-beta',
            message: 'Acceso concedido al Microservicio Beta',
            user: {
                id: req.user.sub,
                name: req.user.name,
            },
            timestamp: new Date().toISOString(),
        });
    }
}
