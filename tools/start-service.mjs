// Levanta solo el servicio HTTP interno (panel + API para LuxInfinity),
// sin conectar el bot principal a WhatsApp. Útil para probar el panel y
// para operar varias instancias desde un proceso dedicado.
import 'dotenv/config';
import { startInternalApi } from '../lib/server/internal-api.js';
import { adminEnabled } from '../lib/server/admin-auth.js';
import { startTunnel } from '../lib/runtime/tunnel.js';

if (!adminEnabled() && !process.env.ZENBOT_SERVICE_TOKEN) {
  console.warn('[service] Sin ZENBOT_ADMIN_PASSWORD ni ZENBOT_SERVICE_TOKEN el servicio queda cerrado.');
}

const port = Number(process.env.ZENBOT_SERVICE_PORT || process.env.PORT) || 8787;
startInternalApi({ port });
startTunnel();

const shutdown = () => {
  console.log('\n[service] Cerrando servicio...');
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
