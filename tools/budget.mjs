export function enforce(metrics, limits) {
  const failures = [];
  for (const [name, limit] of Object.entries(limits)) {
    const value = metrics[name];
    if (!Number.isFinite(value) || value < 0 || value > limit) {
      failures.push(name + ' measured=' + value + ' limit=' + limit + ' excess=' + (value - limit));
    }
  }
  if (failures.length) throw new Error(failures.join('\n'));
}
