const Venta = require('../models/venta');
const { generarRemito } = require('../pdf/remito');

function idDesdeParams(req) {
    const id = parseInt(req.params.id, 10);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function textoOpcional(valor) {
    if (valor === undefined || valor === null) return null;
    const texto = String(valor).trim();
    return texto === '' ? null : texto;
}

function esVacio(valor) {
    return valor === undefined || valor === null || String(valor).trim() === '';
}

function validarItems(items) {
    if (!Array.isArray(items) || items.length === 0) {
        return { error: 'La venta debe tener al menos un ítem' };
    }

    const limpios = [];
    for (let i = 0; i < items.length; i++) {
        const item = items[i] || {};
        const n = i + 1;

        const descripcion = String(item.descripcion ?? '').trim();
        if (!descripcion) return { error: `Ítem ${n}: falta la descripción` };
        if (descripcion.length > 200) return { error: `Ítem ${n}: la descripción es demasiado larga` };

        const cantidad = Number(item.cantidad);
        if (!Number.isInteger(cantidad) || cantidad <= 0) {
            return { error: `Ítem ${n}: la cantidad debe ser un entero mayor a 0` };
        }

        if (esVacio(item.precio_cliente)) {
            return { error: `Ítem ${n}: falta el precio al cliente` };
        }
        const precioCliente = Number(item.precio_cliente);
        if (!Number.isFinite(precioCliente) || precioCliente < 0) {
            return { error: `Ítem ${n}: el precio al cliente no es válido` };
        }

        const precioCosto = esVacio(item.precio_costo) ? 0 : Number(item.precio_costo);
        if (!Number.isFinite(precioCosto) || precioCosto < 0) {
            return { error: `Ítem ${n}: el precio al costo no es válido` };
        }

        limpios.push({ descripcion, cantidad, precio_costo: precioCosto, precio_cliente: precioCliente });
    }
    return { items: limpios };
}

const FRECUENCIAS = ['semanal', 'quincenal', 'mensual'];
const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;

// Verifica que la fecha exista de verdad (rechaza 2026-02-31)
function fechaValida(iso) {
    if (!FECHA_ISO.test(iso)) return false;
    const fecha = new Date(`${iso}T00:00:00Z`);
    return !isNaN(fecha) && fecha.toISOString().slice(0, 10) === iso;
}

// Días fijos: semanal = día de la semana (1 lunes ... 7 domingo), mensual = un día del mes, quincenal = dos días del mes
function validarDiasFijos(frecuencia, valor) {
    const texto = textoOpcional(valor);
    if (!texto) return { valor: null };

    const dias = texto.split(',').map(d => Number(d.trim()));
    if (dias.some(d => !Number.isInteger(d))) return { error: 'Los días fijos no son válidos' };

    if (frecuencia === 'semanal') {
        if (dias.length !== 1 || dias[0] < 1 || dias[0] > 7) return { error: 'Elegí un día de la semana' };
    } else {
        const esperados = frecuencia === 'quincenal' ? 2 : 1;
        if (dias.length !== esperados || dias.some(d => d < 1 || d > 31)) {
            return {
                error: frecuencia === 'quincenal'
                    ? 'Ingresá los dos días del mes (entre 1 y 31)'
                    : 'Ingresá el día del mes (entre 1 y 31)'
            };
        }
        if (new Set(dias).size !== dias.length) return { error: 'Los dos días del mes deben ser distintos' };
    }
    return { valor: [...dias].sort((a, b) => a - b).join(',') };
}

function validarPlan(body) {
    const frecuencia = textoOpcional(body.frecuencia) || 'mensual';
    if (!FRECUENCIAS.includes(frecuencia)) {
        return { error: 'La frecuencia de pago no es válida' };
    }

    const cantidadCuotas = esVacio(body.cantidad_cuotas) ? 1 : Number(body.cantidad_cuotas);
    if (!Number.isInteger(cantidadCuotas) || cantidadCuotas < 1 || cantidadCuotas > 60) {
        return { error: 'La cantidad de cuotas debe ser un entero entre 1 y 60' };
    }

    const primerVencimiento = textoOpcional(body.primer_vencimiento);
    if (primerVencimiento && !fechaValida(primerVencimiento)) {
        return { error: 'La fecha del primer vencimiento no es válida' };
    }

    const diasFijos = validarDiasFijos(frecuencia, body.dias_fijos);
    if (diasFijos.error) return { error: diasFijos.error };

    let anticipo = null;
    if (!esVacio(body.anticipo)) {
        anticipo = Number(body.anticipo);
        if (!Number.isFinite(anticipo) || anticipo < 0) {
            return { error: 'El anticipo debe ser un monto válido' };
        }
        anticipo = anticipo > 0 ? Math.round(anticipo * 100) / 100 : null;
        if (anticipo && cantidadCuotas < 2) {
            return { error: 'Con anticipo necesitás al menos 2 cuotas (el anticipo cuenta como la primera)' };
        }
    }

    return { frecuencia, cantidadCuotas, primerVencimiento, diasFijos: diasFijos.valor, anticipo };
}

async function listar(req, res) {
    try {
        const limite = Math.min(Math.max(parseInt(req.query.limite, 10) || 10, 1), 100);
        const pagina = Math.max(parseInt(req.query.pagina, 10) || 1, 1);
        const clienteId = parseInt(req.query.cliente_id, 10) || null;
        const estado = ['activa', 'pagada', 'anulada'].includes(req.query.estado) ? req.query.estado : null;
        const desde = /^\d{4}-\d{2}-\d{2}$/.test(req.query.desde || '') ? req.query.desde : null;
        const hasta = /^\d{4}-\d{2}-\d{2}$/.test(req.query.hasta || '') ? req.query.hasta : null;

        const resultado = await Venta.listar({ clienteId, desde, hasta, estado, limite, pagina });
        res.json(resultado);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al listar ventas' });
    }
}

async function obtenerUna(req, res) {
    try {
        const id = idDesdeParams(req);
        if (!id) return res.status(400).json({ error: 'ID inválido' });

        const venta = await Venta.obtenerPorId(id);
        if (!venta) return res.status(404).json({ error: 'Venta no encontrada' });
        res.json(venta);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al obtener la venta' });
    }
}

async function crear(req, res) {
    try {
        const clienteId = parseInt(req.body.cliente_id, 10);
        if (!Number.isInteger(clienteId) || clienteId <= 0) {
            return res.status(400).json({ error: 'Seleccioná un cliente' });
        }

        const fecha = textoOpcional(req.body.fecha);
        if (fecha && !fechaValida(fecha)) {
            return res.status(400).json({ error: 'La fecha no es válida' });
        }

        const validacion = validarItems(req.body.items);
        if (validacion.error) {
            return res.status(400).json({ error: validacion.error });
        }

        const plan = validarPlan(req.body);
        if (plan.error) {
            return res.status(400).json({ error: plan.error });
        }

        const ventaId = await Venta.crear({
            cliente_id: clienteId,
            fecha,
            observaciones: textoOpcional(req.body.observaciones),
            items: validacion.items,
            frecuencia: plan.frecuencia,
            cantidad_cuotas: plan.cantidadCuotas,
            primer_vencimiento: plan.primerVencimiento,
            dias_fijos: plan.diasFijos,
            anticipo: plan.anticipo
        });

        if (!ventaId) {
            return res.status(404).json({ error: 'Cliente no encontrado' });
        }

        const venta = await Venta.obtenerPorId(ventaId);
        res.status(201).json(venta);
    } catch (error) {
        if (error.code === '22007' || error.code === '22008') {
            return res.status(400).json({ error: 'La fecha no es válida' });
        }
        if (error.esValidacion) return res.status(400).json({ error: error.message });
        console.error(error);
        res.status(500).json({ error: 'Error al crear la venta' });
    }
}

async function anular(req, res) {
    try {
        const id = idDesdeParams(req);
        if (!id) return res.status(400).json({ error: 'ID inválido' });

        const resultado = await Venta.anular(id);
        if (resultado.error === 'CON_PAGOS') {
            return res.status(409).json({ error: 'La venta tiene pagos registrados. Anulá los pagos primero.' });
        }
        if (resultado.error) {
            return res.status(404).json({ error: 'Venta no encontrada o ya anulada' });
        }
        res.json({ mensaje: 'Venta anulada' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al anular la venta' });
    }
}

async function remito(req, res) {
    try {
        const id = idDesdeParams(req);
        if (!id) return res.status(400).json({ error: 'ID inválido' });

        const venta = await Venta.obtenerPorId(id);
        if (!venta) return res.status(404).json({ error: 'Venta no encontrada' });

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="remito-${String(venta.id).padStart(8, '0')}.pdf"`);
        generarRemito(venta, res);
    } catch (error) {
        console.error(error);
        if (!res.headersSent) {
            res.status(500).json({ error: 'Error al generar el remito' });
        }
    }
}

async function actualizar(req, res) {
    try {
        const id = idDesdeParams(req);
        if (!id) return res.status(400).json({ error: 'ID inválido' });

        const clienteId = parseInt(req.body.cliente_id, 10);
        if (!Number.isInteger(clienteId) || clienteId <= 0) {
            return res.status(400).json({ error: 'Seleccioná un cliente' });
        }

        const fecha = textoOpcional(req.body.fecha);
        if (fecha && !fechaValida(fecha)) {
            return res.status(400).json({ error: 'La fecha no es válida' });
        }

        const validacion = validarItems(req.body.items);
        if (validacion.error) {
            return res.status(400).json({ error: validacion.error });
        }

        const plan = validarPlan(req.body);
        if (plan.error) {
            return res.status(400).json({ error: plan.error });
        }

        const resultado = await Venta.actualizar(id, {
            cliente_id: clienteId,
            fecha,
            observaciones: textoOpcional(req.body.observaciones),
            items: validacion.items,
            frecuencia: plan.frecuencia,
            cantidad_cuotas: plan.cantidadCuotas,
            primer_vencimiento: plan.primerVencimiento,
            dias_fijos: plan.diasFijos,
            anticipo: plan.anticipo
        });

        if (resultado.error === 'NO_ENCONTRADA') {
            return res.status(404).json({ error: 'Venta no encontrada' });
        }
        if (resultado.error === 'ANULADA') {
            return res.status(409).json({ error: 'No se puede editar una venta anulada' });
        }
        if (resultado.error === 'CON_PAGOS') {
            return res.status(409).json({ error: 'La venta tiene pagos registrados. Anulá los pagos primero para poder editarla.' });
        }
        if (resultado.error === 'CLIENTE') {
            return res.status(404).json({ error: 'Cliente no encontrado' });
        }

        const venta = await Venta.obtenerPorId(id);
        res.json(venta);
    } catch (error) {
        if (error.code === '22007' || error.code === '22008') {
            return res.status(400).json({ error: 'La fecha no es válida' });
        }
        if (error.esValidacion) return res.status(400).json({ error: error.message });
        console.error(error);
        res.status(500).json({ error: 'Error al actualizar la venta' });
    }
}

module.exports = { listar, obtenerUna, crear, actualizar, anular, remito, validarPlan, fechaValida, textoOpcional };