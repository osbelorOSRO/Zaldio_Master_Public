import type { FcaMqttStatus } from "@/services/fcaConfig.service";

export function MqttStatusBadge({ status }: { status: FcaMqttStatus | null | undefined }) {
  if (!status || status.mqtt_connected === null || status.mqtt_connected === undefined) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">
        <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground" />
        Desconocido
      </span>
    );
  }
  if (status.event === 'cycling') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-[10px] font-semibold text-foreground">
        <span className="h-1.5 w-1.5 rounded-full bg-foreground animate-pulse" />
        Reconectando
      </span>
    );
  }
  if (status.mqtt_connected) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold text-primary">
        <span className="h-1.5 w-1.5 rounded-full bg-primary" />
        MQTT conectado
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">
      <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground" />
      MQTT desconectado
    </span>
  );
}
