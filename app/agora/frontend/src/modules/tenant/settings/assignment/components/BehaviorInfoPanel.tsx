export function BehaviorInfoPanel() {
  return (
    <aside className="space-y-3 rounded-2xl border border-border bg-muted p-5 text-sm text-muted-foreground">
      <p className="font-medium text-foreground">Comportamiento</p>
      <ul className="space-y-2">
        <li><strong className="text-foreground">Manual:</strong> el thread queda en cola y solo se asigna manualmente.</li>
        <li><strong className="text-foreground">Claim:</strong> el thread queda libre para que un agente elegible lo tome.</li>
        <li><strong className="text-foreground">Round robin:</strong> si hay candidatos disponibles, el sistema reparte automáticamente.</li>
        <li><strong className="text-foreground">Sticky:</strong> intenta devolver el thread al último agente antes de repartirlo.</li>
        <li><strong className="text-foreground">Por número WhatsApp:</strong> restringe candidatos según <code>user_phone_access</code>.</li>
        <li><strong className="text-foreground">Fuera de horario:</strong> si hay calendario cargado, no se autoasigna y el thread queda en cola.</li>
      </ul>
    </aside>
  );
}
