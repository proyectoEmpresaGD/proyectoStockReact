// Solo presentación: el servidor vuelve a verificar el usuario y la cartera en cada petición.
const assignedCode = value => {
  if (typeof value !== 'string' && !(typeof value === 'number' && Number.isSafeInteger(value))) return '';
  const code = String(value).trim();
  return code.length <= 64 && !/^(?:null|undefined|\[\]|\{\})$/i.test(code) ? code : '';
};
export function commercialReportAccess(user) {
  const role = String(user?.role || '').trim().toLowerCase();
  const own = assignedCode(user?.codrepre);
  const team = Array.isArray(user?.codrepres) ? user.codrepres : typeof user?.codrepres === 'string' ? user.codrepres.replace(/[\[\]{}"]/g, '').split(',') : [];
  const teamCodes = [...new Set([own, ...team.map(assignedCode)].filter(Boolean))];
  const canCommercial = role === 'admin' || (role === 'comercial' && teamCodes.length > 0 && String(user?.username ?? '').trim().toUpperCase() !== 'DECOANDYOU');
  return { role, own, teamCodes, canCommercial, canAccounting: role === 'admin' };
}
