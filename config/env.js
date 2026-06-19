import dotenv from 'dotenv';
import fs from 'fs';

dotenv.config();

function loadKey(envPath) {
    if (!envPath) return null;
    try {
        return fs.readFileSync(envPath, 'utf8');
    } catch {
        console.warn(`Advertencia: no se pudo cargar la llave en "${envPath}"`);
        return null;
    }
}

export const config = {
    PORT: process.env.PORT || 3000,
    JWT_SECRET: process.env.JWT_SECRET,
    PRIVATE_KEY: loadKey(process.env.PRIVATE_KEY_PATH),
    PUBLIC_KEY: loadKey(process.env.PUBLIC_KEY_PATH),
    ALGORITHM: process.env.JWT_ALGORITHM || 'HS256',
};
