// Comprueba nombres de ficheros versionados, no lee ni imprime su contenido.
// No es un escáner de secretos ni inspecciona el historial de Git.
const { execFileSync } = require('node:child_process');

function isSensitivePath(file) {
  const normalized = file.replace(/\\/g, '/');
  const basename = normalized.split('/').pop().toLowerCase();
  const lower = normalized.toLowerCase();
  if ((basename === '.env' || basename.startsWith('.env.')) && basename !== '.env.example') return true;
  if (lower === 'server/clientes.json' || lower === 'server/productos.json') return true;
  if (/\.(?:pem|key|pfx|p12)$/.test(basename)) return true;
  if (/^(?:server\/)?[^/]+\.zip$/i.test(normalized)) return true;
  return false;
}

function checkTrackedFiles(cwd) {
  const tracked = execFileSync('git', ['ls-files', '-z', '--cached'], {
    cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
  });
  return [...new Set(tracked.split('\0').filter(Boolean).filter(isSensitivePath))].sort();
}

if (require.main === module) {
  try {
    const blocked = checkTrackedFiles(process.cwd());
    if (blocked.length) {
      console.error(`Se encontraron ${blocked.length} archivos sensibles versionados. Revisa localmente el índice de Git antes de compartir o publicar.`);
      // Mostrar únicamente rutas (escapadas), nunca contenido o credenciales.
      for (const file of blocked) console.error(JSON.stringify(file));
      process.exitCode = 1;
    } else {
      console.log('OK: no se encontraron archivos sensibles por nombre en el índice de Git. No verifica contenido ni historial.');
    }
  } catch {
    console.error('No se pudo consultar el índice de Git. Ejecuta desde un repositorio válido con Git instalado.');
    process.exitCode = 1;
  }
}
module.exports = { isSensitivePath, checkTrackedFiles };
