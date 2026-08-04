/** Carga un dato remoto sin reventar la UI cuando el backend responde 404 (perfil sin historial aun). */
export async function safeLoad<T>(
  fn: () => Promise<T>,
  set: (v: T) => void,
  setErr: (e: string | null) => void,
  setLoad: (v: boolean) => void,
) {
  try {
    set(await fn());
  } catch (e: unknown) {
    const status = (e as { response?: { status?: number } })?.response?.status;
    if (status !== 404) setErr(e instanceof Error ? e.message : "Error al cargar datos.");
  } finally {
    setLoad(false);
  }
}
