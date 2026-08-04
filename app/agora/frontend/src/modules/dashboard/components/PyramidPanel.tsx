import React, { Suspense } from "react";
import type { PyramidRow } from "@/services/estadisticas.service";

const AGE_LABELS: Record<string, string> = {
  RANGO_18_24: "18-24",
  RANGO_25_34: "25-34",
  RANGO_35_44: "35-44",
  RANGO_45_54: "45-54",
  RANGO_55_64: "55-64",
  RANGO_65_PLUS: "65+",
  NO_DEFINIDO: "ND",
};

const AGE_ORDER = ["RANGO_65_PLUS", "RANGO_55_64", "RANGO_45_54", "RANGO_35_44", "RANGO_25_34", "RANGO_18_24", "NO_DEFINIDO"];

interface Props { pyramid: PyramidRow[]; loading: boolean }

type PyramidChartPoint = {
  name: string;
  Hombres: number;
  Mujeres: number;
  ND: number;
  _mujeresAbs: number;
};

const PyramidChart = React.lazy(async () => {
  const { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } = await import("recharts");

  return {
    default: ({ data, maxVal }: { data: PyramidChartPoint[]; maxVal: number }) => (
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={data} layout="vertical" barCategoryGap="20%" margin={{ left: 8, right: 16 }}>
          <XAxis
            type="number"
            domain={[-maxVal, maxVal]}
            tickFormatter={(v) => Math.abs(Number(v)).toString()}
            tick={{ fontSize: 11, fill: "rgb(var(--muted-foreground))" }}
          />
          <YAxis
            type="category"
            dataKey="name"
            tick={{ fontSize: 11, fill: "rgb(var(--muted-foreground))" }}
            width={36}
          />
          <Tooltip
            contentStyle={{ background: "rgb(var(--card))", border: "1px solid rgb(var(--border))", borderRadius: 8 }}
            labelStyle={{ color: "rgb(var(--foreground))" }}
            itemStyle={{ color: "rgb(var(--foreground))" }}
            formatter={(value, name) => [Math.abs(Number(value) || 0), String(name)]}
          />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, color: "rgb(var(--foreground))" }} />
          <Bar dataKey="Mujeres" fill="#FB923C" stackId="a" radius={[0, 0, 0, 0]} />
          <Bar dataKey="Hombres" fill="#F97316" stackId="b" radius={[0, 0, 0, 0]} />
          <Bar dataKey="ND" fill="#6B7280" stackId="c" radius={[0, 0, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    ),
  };
});

export const PyramidPanel: React.FC<Props> = ({ pyramid, loading }) => {
  const byAge: Record<string, { MASCULINO: number; FEMENINO: number; NO_IDENTIFICADO: number }> = {};

  for (const row of pyramid) {
    if (!byAge[row.age_range]) byAge[row.age_range] = { MASCULINO: 0, FEMENINO: 0, NO_IDENTIFICADO: 0 };
    const sex = row.sex as "MASCULINO" | "FEMENINO" | "NO_IDENTIFICADO";
    byAge[row.age_range][sex] = (byAge[row.age_range][sex] ?? 0) + row.count;
  }

  const data = AGE_ORDER
    .filter((k) => byAge[k])
    .map((k) => ({
      name: AGE_LABELS[k] ?? k,
      Hombres: byAge[k].MASCULINO,
      Mujeres: -(byAge[k].FEMENINO),
      ND: byAge[k].NO_IDENTIFICADO,
      _mujeresAbs: byAge[k].FEMENINO,
    }));

  const maxVal = Math.max(...data.flatMap((d) => [d.Hombres, d._mujeresAbs, d.ND]), 1);

  return (
    <div className="rounded-xl border border-border bg-card p-4 flex flex-col gap-4">
      <div>
        <p className="text-xs text-muted-foreground">Caracterización de leads</p>
        <h3 className="text-base font-semibold text-foreground">Pirámide por rango etario</h3>
      </div>

      {loading && <p className="text-sm text-muted-foreground py-8 text-center">Cargando...</p>}

      {!loading && data.length === 0 && (
        <p className="text-sm text-muted-foreground py-8 text-center">Sin datos de leads en el período</p>
      )}

      {!loading && data.length > 0 && (
        <Suspense fallback={<p className="text-sm text-muted-foreground py-8 text-center">Cargando gráfico...</p>}>
          <PyramidChart data={data} maxVal={maxVal} />
        </Suspense>
      )}
    </div>
  );
};
