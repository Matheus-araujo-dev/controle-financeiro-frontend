interface InfoCardProps {
  icon: string;
  label: string;
  value: string;
  accent?: boolean;
}

/** Cartão de informação com ícone, rótulo e valor — usado nas telas de detalhe (CC-03). */
export function InfoCard({ icon, label, value, accent }: InfoCardProps) {
  return (
    <div className="bg-surface-container rounded-2xl p-4 flex items-start gap-3">
      <div className="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center shrink-0">
        <span className="material-symbols-outlined text-on-surface-variant" style={{ fontVariationSettings: "'FILL' 1" }} aria-hidden>
          {icon}
        </span>
      </div>
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-1">{label}</p>
        <p className={`text-sm font-bold truncate ${accent ? 'text-primary' : 'text-on-surface'}`}>{value}</p>
      </div>
    </div>
  );
}
