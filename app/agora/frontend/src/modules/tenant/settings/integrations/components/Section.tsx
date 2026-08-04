export function Section({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon?: React.ComponentType<{ size?: number; className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-3">
        {Icon && <Icon size={13} className="text-primary" />}
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-primary">{title}</p>
      </div>
      {children}
    </div>
  );
}
