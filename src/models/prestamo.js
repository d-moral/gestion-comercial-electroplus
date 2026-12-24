const pool = require('../db');
const { generarCuotas, calcularEstadoCuotas } = require('./venta');

const HOY_SQL = `(NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date`;
const PAGADO_SQL = `COALESCE((SELECT SUM(g.monto) FROM prestamo_pagos g WHERE g.prestamo_id = p.id AND g.anulado = FALSE), 0)`;

class Prestamo {
    static async listar({ clienteId } = {}) {
        const { rows } = await pool.query(
            `SELECT p.id, p.cliente_id, c.nombre AS cliente_nombre,
                    to_char(p.fecha, 'YYYY-MM-DD') AS fecha,
                    p.monto::FLOAT AS monto,
                    p.porcentaje::FLOAT AS porcentaje,
                    p.total::FLOAT AS total,
                    p.frecuencia, p.estado, p.observaciones,
                    (SELECT COUNT(*) FROM prestamo_cuotas q WHERE q.prestamo_id = p.id)::INT AS cantidad_cuotas,
                    ${PAGADO_SQL}::FLOAT AS total_pagado,
                    (CASE WHEN p.estado = 'anulado' THEN 0 ELSE p.total - ${PAGADO_SQL} END)::FLOAT AS saldo
             FROM prestamos p
             JOIN clientes c ON c.id = p.cliente_id
             WHERE $1::int IS NULL OR p.cliente_id = $1
             ORDER BY p.fecha DESC, p.id DESC`,
            [clienteId || null]
        );
        return rows;
    }

    static async balance() {
        const { rows } = await pool.query(
            `WITH activos AS (
                SELECT p.id, p.monto, p.total, ${PAGADO_SQL} AS pagado
                FROM prestamos p
                WHERE p.estado = 'activo'
             ),
             del_mes AS (
                SELECT g.monto, a.monto AS prestado, a.total
                FROM prestamo_pagos g
                JOIN activos a ON a.id = g.prestamo_id
                WHERE g.anulado = FALSE
                  AND date_trunc('month', g.fecha) = date_trunc('month', ${HOY_SQL})
             )
             SELECT
                COALESCE((SELECT SUM(monto * (total - pagado) / total) FROM activos), 0)::FLOAT AS capital_en_calle,
                COALESCE((SELECT SUM(total - pagado) FROM activos), 0)::FLOAT AS falta_cobrar,
                COALESCE((SELECT SUM(monto) FROM del_mes), 0)::FLOAT AS cobrado_mes,
                COALESCE((SELECT SUM(monto * (total - prestado) / total) FROM del_mes), 0)::FLOAT AS interes_mes`
        );
        return rows[0];
    }

    // Clientes con saldo en préstamos, con los días de la cuota impaga más vieja
    static async deudores() {
        const { rows } = await pool.query(
            `WITH saldos AS (
                SELECT p.id, p.cliente_id, p.total, ${PAGADO_SQL} AS pagado
                FROM prestamos p
                WHERE p.estado = 'activo'
             ),
             cuotas AS (
                SELECT prestamo_id, vencimiento,
                       SUM(monto) OVER (PARTITION BY prestamo_id ORDER BY numero) AS acumulado
                FROM prestamo_cuotas
             ),
             atrasos AS (
                SELECT s.cliente_id, s.total - s.pagado AS saldo,
                       COALESCE(${HOY_SQL} - (
                           SELECT MIN(q.vencimiento) FROM cuotas q
                           WHERE q.prestamo_id = s.id AND q.acumulado > s.pagado AND q.vencimiento < ${HOY_SQL}
                       ), 0) AS dias
                FROM saldos s
                WHERE s.total > s.pagado
             )
             SELECT c.id, c.nombre, c.telefono,
                    COUNT(*)::INT AS prestamos,
                    SUM(a.saldo)::FLOAT AS debe,
                    MAX(a.dias)::INT AS dias_atraso
             FROM atrasos a
             JOIN clientes c ON c.id = a.cliente_id
             GROUP BY c.id, c.nombre, c.telefono
             ORDER BY MAX(a.dias) DESC, c.nombre`
        );
        return rows;
    }

    // Solo sin pagos vigentes. Devuelve {} si se guardó, o { error }
    static async actualizar(id, { cliente_id, fecha, monto, porcentaje, observaciones, frecuencia, cantidad_cuotas, primer_vencimiento, dias_fijos }) {
        const montoCentavos = Math.round(monto * 100);
        const totalCentavos = Math.round(montoCentavos * (100 + porcentaje) / 100);

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            const { rows: actual } = await client.query(
                'SELECT estado FROM prestamos WHERE id = $1 FOR UPDATE',
                [id]
            );
            const { rows: pagos } = await client.query(
                'SELECT 1 FROM prestamo_pagos WHERE prestamo_id = $1 AND anulado = FALSE LIMIT 1',
                [id]
            );
            const { rows: clientes } = await client.query(
                'SELECT 1 FROM clientes WHERE id = $1 AND activo = TRUE',
                [cliente_id]
            );

            let error = null;
            if (actual.length === 0) error = 'Préstamo no encontrado';
            else if (actual[0].estado !== 'activo') error = 'No se puede editar un préstamo anulado';
            else if (pagos.length > 0) error = 'El préstamo tiene pagos. Anulalos primero para editarlo';
            else if (clientes.length === 0) error = 'Cliente no encontrado';

            if (error) {
                await client.query('ROLLBACK');
                return { error };
            }

            const { rows } = await client.query(
                `UPDATE prestamos
                 SET cliente_id = $2, fecha = COALESCE($3::date, fecha), monto = $4, porcentaje = $5,
                     total = $6, frecuencia = $7, dias_fijos = $8, observaciones = $9
                 WHERE id = $1
                 RETURNING to_char(fecha, 'YYYY-MM-DD') AS fecha`,
                [id, cliente_id, fecha, (montoCentavos / 100).toFixed(2), porcentaje,
                    (totalCentavos / 100).toFixed(2), frecuencia, dias_fijos, observaciones]
            );

            await client.query('DELETE FROM prestamo_cuotas WHERE prestamo_id = $1', [id]);
            const cuotas = generarCuotas(
                totalCentavos, cantidad_cuotas, frecuencia,
                primer_vencimiento || rows[0].fecha, dias_fijos, null, rows[0].fecha
            );
            for (const cuota of cuotas) {
                await client.query(
                    'INSERT INTO prestamo_cuotas (prestamo_id, numero, vencimiento, monto) VALUES ($1, $2, $3, $4)',
                    [id, cuota.numero, cuota.vencimiento, cuota.monto]
                );
            }

            await client.query('COMMIT');
            return {};
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    static async obtener(id) {
        const { rows } = await pool.query(
            `SELECT p.id, p.cliente_id, p.dias_fijos, c.nombre AS cliente_nombre, c.telefono AS cliente_telefono, p.estado, p.frecuencia, p.observaciones,
                    to_char(p.fecha, 'YYYY-MM-DD') AS fecha,
                    to_char(${HOY_SQL}, 'YYYY-MM-DD') AS hoy,
                    p.monto::FLOAT AS monto, p.porcentaje::FLOAT AS porcentaje, p.total::FLOAT AS total,
                    ${PAGADO_SQL}::FLOAT AS total_pagado
             FROM prestamos p
             JOIN clientes c ON c.id = p.cliente_id
             WHERE p.id = $1`,
            [id]
        );
        if (rows.length === 0) return null;
        const prestamo = rows[0];

        const { rows: cuotas } = await pool.query(
            `SELECT id, numero, to_char(vencimiento, 'YYYY-MM-DD') AS vencimiento,
                    (monto * 100)::BIGINT AS monto_centavos
             FROM prestamo_cuotas WHERE prestamo_id = $1 ORDER BY numero`,
            [id]
        );
        const { rows: pagos } = await pool.query(
            `SELECT id, to_char(fecha, 'YYYY-MM-DD') AS fecha, monto::FLOAT AS monto, metodo, anulado
             FROM prestamo_pagos WHERE prestamo_id = $1 ORDER BY fecha DESC, id DESC`,
            [id]
        );

        const activo = prestamo.estado === 'activo';
        return {
            ...prestamo,
            saldo: activo ? Math.round((prestamo.total - prestamo.total_pagado) * 100) / 100 : 0,
            cuotas: calcularEstadoCuotas(cuotas, Math.round(prestamo.total_pagado * 100), prestamo.hoy, activo),
            pagos
        };
    }

    // Devuelve {} si se guardó, o { error }
    static async registrarPago(id, { centavos, fecha, metodo }) {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // Bloquea el préstamo para que dos pagos simultáneos no superen el saldo
            const { rows } = await client.query(
                'SELECT estado, (total * 100)::BIGINT AS total FROM prestamos WHERE id = $1 FOR UPDATE',
                [id]
            );
            const { rows: suma } = await client.query(
                `SELECT COALESCE(SUM(monto * 100), 0)::BIGINT AS pagado
                 FROM prestamo_pagos WHERE prestamo_id = $1 AND anulado = FALSE`,
                [id]
            );

            let error = null;
            if (rows.length === 0) error = 'Préstamo no encontrado';
            else if (rows[0].estado !== 'activo') error = 'El préstamo está anulado';
            else if (centavos > Number(rows[0].total) - Number(suma[0].pagado)) error = 'El pago supera el saldo pendiente';

            if (error) {
                await client.query('ROLLBACK');
                return { error };
            }

            await client.query(
                `INSERT INTO prestamo_pagos (prestamo_id, monto, fecha, metodo)
                 VALUES ($1, $2, COALESCE($3::date, ${HOY_SQL}), $4)`,
                [id, (centavos / 100).toFixed(2), fecha, metodo]
            );
            await client.query('COMMIT');
            return {};
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    static async anularPago(pagoId) {
        const { rowCount } = await pool.query(
            'UPDATE prestamo_pagos SET anulado = TRUE WHERE id = $1 AND anulado = FALSE',
            [pagoId]
        );
        return rowCount > 0;
    }

    // Solo se puede anular un préstamo sin pagos vigentes
    static async anular(id) {
        const { rowCount } = await pool.query(
            `UPDATE prestamos p SET estado = 'anulado'
             WHERE p.id = $1 AND p.estado = 'activo' AND ${PAGADO_SQL} = 0`,
            [id]
        );
        return rowCount > 0;
    }

    // Devuelve el id creado, o null si el cliente no existe.
    static async crear({ cliente_id, fecha, monto, porcentaje, observaciones, frecuencia, cantidad_cuotas, primer_vencimiento, dias_fijos }) {
        const montoCentavos = Math.round(monto * 100);
        const totalCentavos = Math.round(montoCentavos * (100 + porcentaje) / 100);

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            const { rows: clientes } = await client.query(
                'SELECT id FROM clientes WHERE id = $1 AND activo = TRUE',
                [cliente_id]
            );
            if (clientes.length === 0) {
                await client.query('ROLLBACK');
                return null;
            }

            const { rows } = await client.query(
                `INSERT INTO prestamos (cliente_id, fecha, monto, porcentaje, total, frecuencia, dias_fijos, observaciones)
                 VALUES ($1, COALESCE($2::date, ${HOY_SQL}), $3, $4, $5, $6, $7, $8)
                 RETURNING id, to_char(fecha, 'YYYY-MM-DD') AS fecha`,
                [cliente_id, fecha, (montoCentavos / 100).toFixed(2), porcentaje,
                    (totalCentavos / 100).toFixed(2), frecuencia, dias_fijos, observaciones]
            );
            const { id, fecha: fechaPrestamo } = rows[0];

            const cuotas = generarCuotas(
                totalCentavos, cantidad_cuotas, frecuencia,
                primer_vencimiento || fechaPrestamo, dias_fijos, null, fechaPrestamo
            );
            for (const cuota of cuotas) {
                await client.query(
                    'INSERT INTO prestamo_cuotas (prestamo_id, numero, vencimiento, monto) VALUES ($1, $2, $3, $4)',
                    [id, cuota.numero, cuota.vencimiento, cuota.monto]
                );
            }

            await client.query('COMMIT');
            return id;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }
}

module.exports = Prestamo;