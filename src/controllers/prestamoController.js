const Prestamo = require('../models/prestamo');
const { validarPlan, fechaValida, textoOpcional } = require('./ventaController');

async function listar(req, res) {
    try {
        const clienteId = parseInt(req.query.cliente_id, 10) || null;
        res.json(await Prestamo.listar({ clienteId }));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al listar préstamos' });
    }
}

// Valida el formulario (sirve para crear y editar)
function leerPrestamo(body) {
    const clienteId = parseInt(body.cliente_id, 10);
    if (!Number.isInteger(clienteId) || clienteId <= 0) return { error: 'Seleccioná un cliente' };

    const monto = Number(body.monto);
    if (!Number.isFinite(monto) || monto <= 0) return { error: 'Ingresá el monto prestado' };

    const texto = textoOpcional(body.porcentaje);
    const porcentaje = texto === null ? NaN : Number(texto);
    if (!Number.isFinite(porcentaje) || porcentaje < 0 || porcentaje > 1000) {
        return { error: 'Ingresá un porcentaje válido' };
    }

    const fecha = textoOpcional(body.fecha);
    if (fecha && !fechaValida(fecha)) return { error: 'La fecha no es válida' };

    const plan = validarPlan({ ...body, anticipo: null });
    if (plan.error) return { error: plan.error };

    return {
        datos: {
            cliente_id: clienteId,
            fecha,
            monto,
            porcentaje,
            observaciones: textoOpcional(body.observaciones),
            frecuencia: plan.frecuencia,
            cantidad_cuotas: plan.cantidadCuotas,
            primer_vencimiento: plan.primerVencimiento,
            dias_fijos: plan.diasFijos
        }
    };
}

async function crear(req, res) {
    try {
        const { error, datos } = leerPrestamo(req.body);
        if (error) return res.status(400).json({ error });

        const id = await Prestamo.crear(datos);
        if (!id) return res.status(404).json({ error: 'Cliente no encontrado' });
        res.status(201).json({ id });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al crear el préstamo' });
    }
}

async function actualizar(req, res) {
    try {
        const { error, datos } = leerPrestamo(req.body);
        if (error) return res.status(400).json({ error });

        const resultado = await Prestamo.actualizar(parseInt(req.params.id, 10) || 0, datos);
        if (resultado.error) return res.status(409).json({ error: resultado.error });
        res.json({ mensaje: 'Préstamo actualizado' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al editar el préstamo' });
    }
}

async function balance(req, res) {
    try {
        res.json(await Prestamo.balance());
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al calcular el balance' });
    }
}

async function deudores(req, res) {
    try {
        res.json(await Prestamo.deudores());
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al listar los préstamos por cliente' });
    }
}

async function obtener(req, res) {
    try {
        const prestamo = await Prestamo.obtener(parseInt(req.params.id, 10) || 0);
        if (!prestamo) return res.status(404).json({ error: 'Préstamo no encontrado' });
        res.json(prestamo);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al obtener el préstamo' });
    }
}

async function registrarPago(req, res) {
    try {
        const centavos = Math.round(Number(req.body.monto) * 100);
        if (!Number.isFinite(centavos) || centavos <= 0) {
            return res.status(400).json({ error: 'El monto debe ser mayor a 0' });
        }
        const fecha = textoOpcional(req.body.fecha);
        if (fecha && !fechaValida(fecha)) {
            return res.status(400).json({ error: 'La fecha no es válida' });
        }
        const metodo = textoOpcional(req.body.metodo) || 'efectivo';
        if (!['efectivo', 'transferencia', 'otro'].includes(metodo)) {
            return res.status(400).json({ error: 'La forma de pago no es válida' });
        }

        const resultado = await Prestamo.registrarPago(parseInt(req.params.id, 10) || 0, { centavos, fecha, metodo });
        if (resultado.error) return res.status(400).json({ error: resultado.error });
        res.status(201).json({ mensaje: 'Pago registrado' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al registrar el pago' });
    }
}

async function anularPago(req, res) {
    try {
        const ok = await Prestamo.anularPago(parseInt(req.params.pagoId, 10) || 0);
        if (!ok) return res.status(404).json({ error: 'Pago no encontrado o ya anulado' });
        res.json({ mensaje: 'Pago anulado' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al anular el pago' });
    }
}

async function anular(req, res) {
    try {
        const ok = await Prestamo.anular(parseInt(req.params.id, 10) || 0);
        if (!ok) return res.status(409).json({ error: 'No se puede anular: ya está anulado o tiene pagos' });
        res.json({ mensaje: 'Préstamo anulado' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al anular el préstamo' });
    }
}

module.exports = { listar, crear, actualizar, deudores, balance, obtener, registrarPago, anularPago, anular };