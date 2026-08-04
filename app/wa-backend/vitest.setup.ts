// Defaults de entorno para tests. env.ts evalúa required(...) al importarse;
// varios specs importan (transitivamente) ese módulo sin definir estas vars,
// por lo que el resultado dependía del orden de carga entre archivos.
// Aquí fijamos defaults seguros una sola vez; un test puede sobreescribirlos
// en su propio beforeEach.
const defaults: Record<string, string> = {
  API_BACKEND_URL: 'http://api-backend:4001',
  ABACKEND_INTERNAL_URL: 'http://abackend:4001',
  MEDIA_BASE_URL: 'http://minio:9000',
  BAILEYS_INTERNAL_TOKEN: 'test-token',
};

for (const [key, value] of Object.entries(defaults)) {
  if (!process.env[key] || !process.env[key]?.trim()) {
    process.env[key] = value;
  }
}
