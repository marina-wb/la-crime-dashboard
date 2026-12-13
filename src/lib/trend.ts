// Time-series helpers for the "Now" view, the same methods as the course notebook (section 5):
// a centred moving average, a straight-line fit and an additive seasonal decomposition.

export function rolling(values: number[], window = 3): (number | null)[] {
  const half = Math.floor(window / 2);
  return values.map((_, i) => {
    if (i < half || i + half >= values.length) return null;
    const slice = values.slice(i - half, i + half + 1);
    return slice.reduce((a, b) => a + b, 0) / slice.length;
  });
}

// Least squares y = a + b·x over x = 0..n-1 (np.polyfit degree 1).
export function linearFit(values: number[]) {
  const n = values.length;
  const mx = (n - 1) / 2;
  const my = values.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  values.forEach((y, x) => {
    num += (x - mx) * (y - my);
    den += (x - mx) ** 2;
  });
  const slope = den ? num / den : 0;
  const intercept = my - slope * mx;
  return { slope, intercept, mean: my, at: (x: number) => intercept + slope * x };
}

// Classical additive decomposition with a 12-month period, like statsmodels' seasonal_decompose:
// trend = centred 2x12 moving average; seasonal = mean of (value - trend) per calendar month,
// shifted to sum to zero. Needs at least two full years.
export const MIN_MONTHS_FOR_SEASON = 24;
export function decompose(series: { month: string; n: number }[]) {
  if (series.length < MIN_MONTHS_FOR_SEASON) return null;
  const v = series.map((s) => s.n);
  const trend = v.map((_, i) => {
    if (i < 6 || i + 6 >= v.length) return null;
    let sum = (v[i - 6] + v[i + 6]) / 2;
    for (let k = -5; k <= 5; k++) sum += v[i + k];
    return sum / 12;
  });
  const byMonth = new Map<number, number[]>();
  series.forEach((s, i) => {
    const t = trend[i];
    if (t == null) return;
    const m = Number(s.month.slice(5, 7));
    byMonth.set(m, [...(byMonth.get(m) ?? []), s.n - t]);
  });
  const raw = Array.from({ length: 12 }, (_, i) => {
    const xs = byMonth.get(i + 1) ?? [];
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
  });
  const shift = raw.reduce((a, b) => a + b, 0) / 12;
  const seasonal = raw.map((x) => x - shift);
  return {
    trend,
    seasonal: seasonal.map((value, i) => ({ month: i + 1, value })),
    amplitude: Math.max(...seasonal) - Math.min(...seasonal),
  };
}

export const pctChange = (cur: number, prev: number) => (prev > 0 ? (cur / prev - 1) * 100 : null);
