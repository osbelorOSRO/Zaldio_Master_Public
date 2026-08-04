import React from "react";

interface Props {
  onMouseDown: (e: React.MouseEvent) => void;
  onKeyDown?: (e: React.KeyboardEvent) => void;
}

export const ResizeHandle: React.FC<Props> = ({ onMouseDown, onKeyDown }) => (
  // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- splitter de mouse; el patron ARIA "window splitter" usa role=separator
  <div aria-label="Redimensionar panel"
    className="group relative z-10 w-[5px] shrink-0 cursor-col-resize bg-border transition-colors hover:bg-primary/50 active:bg-primary/70"
    onMouseDown={onMouseDown}
    onKeyDown={onKeyDown}
    role="separator"
    aria-orientation="vertical"
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- window splitter ARIA pattern requiere tabIndex en role=separator
    tabIndex={0}
    title="Arrastra para redimensionar (o usa las flechas izquierda/derecha)"
  >
    {/* área de hit más ancha que la visual */}
    <div className="absolute inset-y-0 -left-1.5 -right-1.5" />
    {/* grip visual */}
    <div className="absolute inset-y-0 left-0 right-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
      <div className="flex flex-col gap-[3px]">
        <div className="h-[3px] w-[3px] rounded-full bg-primary/70" />
        <div className="h-[3px] w-[3px] rounded-full bg-primary/70" />
        <div className="h-[3px] w-[3px] rounded-full bg-primary/70" />
        <div className="h-[3px] w-[3px] rounded-full bg-primary/70" />
        <div className="h-[3px] w-[3px] rounded-full bg-primary/70" />
      </div>
    </div>
  </div>
);
