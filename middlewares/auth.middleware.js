import { JwtService } from '../services/jwt.service.js';

export const authMiddleware = (req, res, next) => {
    const authHeader = req.headers['authorization'];

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Token no proporcionado' });
    }

    const token = authHeader.split(' ')[1];

    try {
        req.user = JwtService.verifyToken(token);
        next();
    } catch (err) {
        if (err.name === 'TokenExpiredError') {
            return res.status(401).json({ error: 'Token expirado', expiredAt: err.expiredAt });
        }
        if (err.name === 'JsonWebTokenError') {
            return res.status(403).json({ error: 'Firma o algoritmo inválido', detail: err.message });
        }
        if (err.name === 'NotBeforeError') {
            return res.status(403).json({ error: 'Token aún no válido', notBefore: err.date });
        }
        return res.status(403).json({ error: 'No autorizado' });
    }
};
