const pool = require('../db');

// saldo de una cuota = min(monto, max(acumulado_hasta_esa_cuota - total_pagado, 0))
// "items" junta las cuotas de ventas y de préstamos con el mismo formato
const CUOTAS_SALDO_SQL = `
    WITH hoy AS (
        SELECT (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS d
    ),
    pagado AS (
        SELECT venta_id, SUM(monto) AS total
        FROM pagos
        WHERE anulado = FALSE
        GROUP BY venta_id
    ),
    cuotas_saldo AS (
        SELECT q.id,
               q.venta_id,
               q.numero,
               q.vencimiento,
               q.monto,
               LEAST(
                   q.monto,
                   GREATEST(
                       SUM(q.monto) OVER (PARTITION BY q.venta_id ORDER BY q.numero)
                           - COALESCE(p.total, 0),
                       0
                   )
               ) AS saldo
        FROM cuotas q
        JOIN ventas v ON v.id = q.venta_id AND v.estado = 'activa'
        LEFT JOIN pagado p ON p.venta_id = q.venta_id
    ),
    items AS (
        SELECT 'venta' AS tipo, cs.venta_id AS origen_id, v.cliente_id, cs.numero,
               (SELECT COUNT(*) FROM cuotas x WHERE x.venta_id = cs.venta_id)::INT AS total_cuotas,
               cs.vencimiento, cs.saldo
        FROM cuotas_saldo cs
        JOIN ventas v ON v.id = cs.venta_id

        UNION ALL

        SELECT 'prestamo', p.id, p.cliente_id, q.numero,
               (COUNT(*) OVER (PARTITION BY p.id))::INT,
               q.vencimiento,
               LEAST(
                   q.monto,
                   GREATEST(
                       SUM(q.monto) OVER (PARTITION BY p.id ORDER BY q.numero) - COALESCE(g.total, 0),
                       0
                   )
               )
        FROM prestamo_cuotas q
        JOIN prestamos p ON p.id = q.prestamo_id AND p.estado = 'activo'
        LEFT JOIN (
            SELECT prestamo_id, SUM(monto) AS total
            FROM prestamo_pagos
            WHERE anulado = FALSE
            GROUP BY prestamo_id
        ) g ON g.prestamo_id = p.id
    )
`;

class Cobro {
    // Cuotas con saldo pendiente que vencen hasta dentro de 7 días (incluye todas las atrasadas)
    static async agenda(tipo) {
        const { rows } = await pool.query(`
            ${CUOTAS_SALDO_SQL}
            SELECT i.tipo, i.origen_id, i.numero, i.total_cuotas,
                   to_char(i.vencimiento, 'YYYY-MM-DD') AS vencimiento,
                   i.saldo::FLOAT AS saldo,
                   (h.d - i.vencimiento)::INT AS dias,
                   c.id AS cliente_id,
                   c.nombre AS cliente_nombre,
                   c.telefono AS cliente_telefono,
                   to_char(h.d, 'YYYY-MM-DD') AS hoy
            FROM items i
            JOIN clientes c ON c.id = i.cliente_id
            CROSS JOIN hoy h
            WHERE i.saldo > 0
              AND i.vencimiento <= h.d + 7
              AND ($1::text IS NULL OR i.tipo = $1)
            ORDER BY i.vencimiento ASC, c.nombre ASC
        `, [tipo || null]);
        return rows;
    }

    // Una fila por cliente con deuda
    static async deudores(tipo) {
        const { rows } = await pool.query(`
            ${CUOTAS_SALDO_SQL}
            SELECT c.id AS cliente_id,
                   c.nombre AS cliente_nombre,
                   c.telefono AS cliente_telefono,
                   COUNT(DISTINCT (i.tipo, i.origen_id))::INT AS ventas_con_deuda,
                   SUM(i.saldo)::FLOAT AS deuda,
                   COALESCE(SUM(i.saldo) FILTER (WHERE i.vencimiento < h.d), 0)::FLOAT AS vencido,
                   COALESCE(MAX(h.d - i.vencimiento) FILTER (WHERE i.vencimiento < h.d), 0)::INT AS dias_atraso
            FROM items i
            JOIN clientes c ON c.id = i.cliente_id
            CROSS JOIN hoy h
            WHERE i.saldo > 0
              AND ($1::text IS NULL OR i.tipo = $1)
            GROUP BY c.id, c.nombre, c.telefono
            ORDER BY dias_atraso DESC, deuda DESC
        `, [tipo || null]);
        return rows;
    }
}

module.exports = Cobro;