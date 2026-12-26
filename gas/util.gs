function metrics(user, req) {
  if (req.kind === 'muat') return rpc('metrics_muat', { p_warehouse: req.warehouse || null, p_from: req.from, p_to: req.to });
  if (req.kind === 'cuci') return rpc('metrics_cuci', { p_warehouse: req.warehouse || null, p_from: req.from, p_to: req.to });
  if (req.kind === 'ot')   return rpc('metrics_ot',   { p_warehouse: req.warehouse || null, p_from: req.from, p_to: req.to, p_jam_normal: req.jamNormal || 196 });
  throw new Error('Unknown metrics kind: ' + req.kind);
}
