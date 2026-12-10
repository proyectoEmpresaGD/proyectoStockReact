import { buildOrderHInvoiceExclusionSql } from './clientInvoiceSeriesAccess.js';

// Only server-derived portfolio values may be supplied here.
export function buildVisibleOrdersQuery({codclien, codrepres, canViewHInvoices = false, countOnly = false} = {}) {
    const params = [];
    const conditions = [];
    const scope = [];
    for (const [field, values] of [['codclien', codclien], ['codrepre', codrepres]]) {
        if (values === undefined) continue;
        if (!Array.isArray(values) || !values.length) { conditions.push('FALSE'); continue; }
        params.push(values);
        scope.push(`c.${field} = ANY($${params.length})`);
    }
    if (scope.length) conditions.push(`EXISTS (SELECT 1 FROM clientes c WHERE c.codclien = p.codclien AND ${scope.join(' AND ')})`);
    if (canViewHInvoices !== true) conditions.push(buildOrderHInvoiceExclusionSql('p'));
    // Preserve the original Set semantics, including a possible null identifier.
    const distinct = `SELECT DISTINCT p.npedventa FROM pedventa p${conditions.length ? ` WHERE ${conditions.join(' AND ')}` : ''}`;
    return {text: countOnly ? `SELECT COUNT(*)::integer AS total FROM (${distinct}) visible_orders` : distinct, params};
}
