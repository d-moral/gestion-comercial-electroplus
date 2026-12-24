// ============================================================
// PRÉSTAMOS
// ============================================================
const $p = (id) => document.getElementById(`prestamo-${id}`);

function estadoPrestamo(p) {
    if (p.estado === 'anulado') return { clase: 'anulada', texto: 'Anulado' };
    if (p.saldo <= 0.005) return { clase: 'pagada', texto: 'Pagado' };
    return { clase: 'activa', texto: 'En curso' };
}

async function cargarBalancePrestamos() {
    const contenedor = document.getElementById('balance-prestamos');
    try {
        const res = await fetch('/api/prestamos/balance');
        if (!res.ok) throw new Error();
        const b = await res.json();
        contenedor.innerHTML = `
            <div><span class="etiqueta">Capital en la calle</span><strong>${dinero(b.capital_en_calle)}</strong></div>
            <div><span class="etiqueta">Falta cobrar</span><strong>${dinero(b.falta_cobrar)}</strong></div>
            <div><span class="etiqueta">Cobrado este mes</span><strong>${dinero(b.cobrado_mes)}</strong></div>
            <div><span class="etiqueta">Interés ganado este mes</span><strong>${dinero(b.interes_mes)}</strong></div>`;
    } catch (error) {
        contenedor.textContent = 'No se pudo cargar el balance.';
    }
}

async function cargarPrestamos() {
    cargarBalancePrestamos();
    const tbody = document.getElementById('tabla-prestamos');
    try {
        const filtro = filtroPrestamos;
        const res = await fetch(filtro ? `/api/prestamos?cliente_id=${filtro.id}` : '/api/prestamos');
        if (!res.ok) throw new Error();
        const prestamos = await res.json();

        const aviso = document.getElementById('prestamos-filtro');
        aviso.classList.toggle('hidden', !filtro);
        aviso.querySelector('span').textContent = filtro ? `Préstamos de ${filtro.nombre}.` : '';

        tbody.innerHTML = prestamos.length ? prestamos.map(p => {
                const estado = estadoPrestamo(p);
                return `
            <tr class="${p.estado === 'anulado' ? 'fila-anulada' : ''}">
                <td>${formatearFecha(p.fecha)}</td>
                <td>${escaparHtml(p.cliente_nombre)}</td>
                <td class="num">${dinero(p.monto)}</td>
                <td class="num">${p.porcentaje}%</td>
                <td class="num">${dinero(p.total)}</td>
                <td>${p.cantidad_cuotas} (${p.frecuencia})</td>
                <td class="num">${p.estado === 'anulado' ? '-' : dinero(p.saldo)}</td>
                <td><span class="badge ${estado.clase}">${estado.texto}</span></td>
                                <td class="acciones">
                    <button class="btn-link" data-accion="ver" data-id="${p.id}">Ver</button>
                                        ${p.estado === 'activo' && p.total_pagado === 0 ? `<button class="btn-link" data-accion="editar" data-id="${p.id}">Editar</button> <button class="btn-link peligro" data-accion="anular" data-id="${p.id}">Anular</button>` : ''}
                </td>
            </tr>`;
            }).join('')
            : '<tr><td colspan="9">Todavía no hay préstamos cargados.</td></tr>';
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="7">No se pudieron cargar los préstamos.</td></tr>';
    }
}

async function cargarClientesPrestamo(busqueda = '') {
    const select = $p('cliente');
    const params = new URLSearchParams({ pagina: 1, limite: 100, busqueda });
    try {
        const res = await fetch(`/api/clientes?${params}`);
        if (!res.ok) throw new Error();
        const { clientes } = await res.json();
        select.innerHTML = '<option value="">Elegí un cliente</option>' +
            clientes.map(c => `<option value="${c.id}">${escaparHtml(c.nombre)}</option>`).join('');
    } catch (error) {
        select.innerHTML = '<option value="">No se pudieron cargar los clientes</option>';
    }
}

function diasFijosPrestamo() {
    if (!$p('dias-activar').checked) return '';
    const frecuencia = $p('frecuencia').value;
    if (frecuencia === 'semanal') return $p('dia-semana').value;
    const dias = [$p('dia-1').value];
    if (frecuencia === 'quincenal') dias.push($p('dia-2').value);
    return dias.every(Boolean) ? dias.join(',') : '';
}

function actualizarCamposPrestamo() {
    const activo = $p('dias-activar').checked;
    const frecuencia = $p('frecuencia').value;
    $p('dias').classList.toggle('hidden', !activo);
    $p('campo-semana').classList.toggle('hidden', frecuencia !== 'semanal');
    $p('campo-dia-1').classList.toggle('hidden', frecuencia === 'semanal');
    $p('campo-dia-2').classList.toggle('hidden', frecuencia !== 'quincenal');
}

// Propone el primer vencimiento un período después de la fecha del préstamo
function sugerirVencimientoPrestamo() {
    const fecha = $p('fecha').value;
    if (!fecha) return;
    const frecuencia = $p('frecuencia').value;
    if (frecuencia === 'semanal') $p('primer').value = sumarDiasIso(fecha, 7);
    else if (frecuencia === 'quincenal') $p('primer').value = sumarDiasIso(fecha, 15);
    else $p('primer').value = sumarMesesIso(fecha, 1);
}

function recalcularPrestamo() {
    const centavos = Math.round((Number($p('monto').value) || 0) * 100);
    const porcentaje = Number($p('porcentaje').value) || 0;
    const cuotas = parseInt($p('cuotas').value, 10) || 0;
    const total = Math.round(centavos * (100 + porcentaje) / 100);
    const base = cuotas > 0 ? Math.floor(total / cuotas) : 0;

    $p('total-interes').textContent = dinero((total - centavos) / 100);
    $p('total-devolver').textContent = dinero(total / 100);
    $p('total-cuota').textContent = dinero(base / 100);
}

let prestamoEditandoId = null;

function abrirModalPrestamo() {
    prestamoEditandoId = null;
    document.querySelector('#modal-prestamo h3').textContent = 'Nuevo préstamo';
    document.getElementById('form-prestamo').reset();
    $p('error').classList.add('hidden');
    $p('fecha').value = hoyLocal();
    sugerirVencimientoPrestamo();
    actualizarCamposPrestamo();
    recalcularPrestamo();
    document.getElementById('modal-prestamo').classList.remove('hidden');
    return cargarClientesPrestamo();
}

async function abrirEdicionPrestamo(id) {
    try {
        const res = await fetch(`/api/prestamos/${id}`);
        if (!res.ok) throw new Error();
        const p = await res.json();

        document.getElementById('modal-detalle-prestamo').classList.add('hidden');
        await abrirModalPrestamo();
        prestamoEditandoId = p.id;
        document.querySelector('#modal-prestamo h3').textContent = 'Editar préstamo';

        const select = $p('cliente');
        select.value = p.cliente_id;
        if (!select.value) select.add(new Option(p.cliente_nombre, p.cliente_id, true, true));

        $p('fecha').value = p.fecha;
        $p('monto').value = p.monto;
        $p('porcentaje').value = p.porcentaje;
        $p('frecuencia').value = p.frecuencia;
        $p('cuotas').value = p.cuotas.length;
        $p('primer').value = p.cuotas[0].vencimiento;
        $p('observaciones').value = p.observaciones || '';

        if (p.dias_fijos) {
            const dias = p.dias_fijos.split(',');
            $p('dias-activar').checked = true;
            if (p.frecuencia === 'semanal') $p('dia-semana').value = dias[0];
            else {
                $p('dia-1').value = dias[0];
                $p('dia-2').value = dias[1] || '';
            }
        }
        actualizarCamposPrestamo();
        recalcularPrestamo();
    } catch (error) {
        alert('No se pudo abrir el préstamo para editar');
    }
}

function cerrarModalPrestamo() {
    document.getElementById('modal-prestamo').classList.add('hidden');
}

function errorPrestamo(mensaje) {
    $p('error').textContent = mensaje;
    $p('error').classList.remove('hidden');
}

async function guardarPrestamo(evento) {
    evento.preventDefault();
    $p('error').classList.add('hidden');

    if ($p('dias-activar').checked && !diasFijosPrestamo()) {
        return errorPrestamo('Completá los días fijos');
    }

    const boton = evento.submitter;
    boton.disabled = true;
    try {
        const res = await fetch(prestamoEditandoId ? `/api/prestamos/${prestamoEditandoId}` : '/api/prestamos', {
            method: prestamoEditandoId ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                cliente_id: $p('cliente').value,
                fecha: $p('fecha').value,
                monto: $p('monto').value,
                porcentaje: $p('porcentaje').value,
                frecuencia: $p('frecuencia').value,
                cantidad_cuotas: $p('cuotas').value,
                primer_vencimiento: $p('primer').value,
                dias_fijos: diasFijosPrestamo(),
                observaciones: $p('observaciones').value
            })
        });
        const data = await res.json();
        if (!res.ok) return errorPrestamo(data.error || 'No se pudo guardar');

        cerrarModalPrestamo();
        cargarPrestamos();
        refrescarCobrosSiCorresponde();
    } catch (error) {
        errorPrestamo('Sin conexión con el sistema');
    } finally {
        boton.disabled = false;
    }
}

document.getElementById('btn-nuevo-prestamo').addEventListener('click', abrirModalPrestamo);
document.getElementById('btn-cancelar-prestamo').addEventListener('click', cerrarModalPrestamo);
document.getElementById('form-prestamo').addEventListener('submit', guardarPrestamo);

['monto', 'porcentaje', 'cuotas'].forEach(id => $p(id).addEventListener('input', recalcularPrestamo));
$p('frecuencia').addEventListener('change', () => {
    actualizarCamposPrestamo();
    sugerirVencimientoPrestamo();
});
$p('fecha').addEventListener('change', sugerirVencimientoPrestamo);
$p('dias-activar').addEventListener('change', actualizarCamposPrestamo);

let temporizadorClientePrestamo;
$p('busqueda').addEventListener('input', (e) => {
    clearTimeout(temporizadorClientePrestamo);
    temporizadorClientePrestamo = setTimeout(() => cargarClientesPrestamo(e.target.value.trim()), 300);
});

// ---------- Detalle, pagos y anulación ----------
let prestamoDetalleId = null;

async function abrirDetallePrestamo(id) {
    prestamoDetalleId = id;
    const cuerpo = document.getElementById('detalle-prestamo-cuerpo');
    cuerpo.innerHTML = '<p class="vacio">Cargando...</p>';
    document.getElementById('modal-detalle-prestamo').classList.remove('hidden');

    try {
        const res = await fetch(`/api/prestamos/${id}`);
        if (!res.ok) throw new Error();
        const p = await res.json();
        const activo = p.estado === 'activo';
        const proxima = p.cuotas.find(c => c.saldo > 0);

        const cuotas = p.cuotas.map(c => `
            <tr>
                <td>${c.numero}</td>
                <td>${formatearFecha(c.vencimiento)}</td>
                <td class="num">${dinero(c.monto)}</td>
                <td class="num">${dinero(c.pagado)}</td>
                <td class="num">${dinero(c.saldo)}</td>
                <td><span class="badge ${c.estado}">${etiquetaCuota(c)}</span></td>
            </tr>`).join('');

        const pagos = p.pagos.map(g => `
            <tr class="${g.anulado ? 'fila-anulada' : ''}">
                <td>${formatearFecha(g.fecha)}</td>
                <td class="num">${dinero(g.monto)}</td>
                <td>${escaparHtml(g.metodo)}</td>
                <td class="acciones">${g.anulado ? 'Anulado'
            : `<button class="btn-link peligro" data-accion="anular-pago" data-id="${g.id}">Anular</button>`}</td>
            </tr>`).join('') || '<tr><td colspan="4" class="vacio">Todavía no hay pagos</td></tr>';

        const formulario = activo && p.saldo > 0 ? `
            <form id="form-pago-prestamo">
                <h4 class="subtitulo">Registrar pago</h4>
                <div class="fila-plan">
                    <label>Monto *
                        <input type="number" name="monto" class="input" min="0.01" step="0.01" value="${proxima.saldo.toFixed(2)}" required>
                    </label>
                    <label>Fecha
                        <input type="date" name="fecha" class="input" value="${hoyLocal()}" required>
                    </label>
                    <label>Forma de pago
                        <select name="metodo" class="input">
                            <option value="efectivo">Efectivo</option>
                            <option value="transferencia">Transferencia</option>
                            <option value="otro">Otro</option>
                        </select>
                    </label>
                </div>
                <button type="submit" class="btn">Registrar pago</button>
            </form>` : '';

        const estado = estadoPrestamo(p);
        const vencida = p.cuotas.find(c => c.estado === 'vencida');

        cuerpo.innerHTML = `
            <div class="detalle-grid">
                <div><span class="etiqueta">Cliente</span>${escaparHtml(p.cliente_nombre)}</div>
                <div><span class="etiqueta">Fecha</span>${formatearFecha(p.fecha)}</div>
                <div><span class="etiqueta">Teléfono</span>${escaparHtml(p.cliente_telefono || '-')}</div>
                <div><span class="etiqueta">Estado</span><span class="badge ${estado.clase}">${estado.texto}</span></div>
            </div>
            ${p.observaciones ? `<p class="detalle-obs">${escaparHtml(p.observaciones)}</p>` : ''}
            <div class="venta-totales">
                <div><span class="etiqueta">Prestado</span><strong>${dinero(p.monto)}</strong></div>
                <div><span class="etiqueta">Interés (${p.porcentaje}%)</span><strong>${dinero(p.total - p.monto)}</strong></div>
                <div><span class="etiqueta">A devolver</span><strong>${dinero(p.total)}</strong></div>
            </div>
            <div class="venta-totales venta-cobranza">
                <div><span class="etiqueta">Pagado</span><strong>${dinero(p.total_pagado)}</strong></div>
                <div><span class="etiqueta">Saldo</span><strong>${activo ? dinero(p.saldo) : '-'}</strong></div>
                <div><span class="etiqueta">Atraso</span><strong>${!activo ? '-' : (vencida ? `${vencida.dias_atraso} días` : 'Al día')}</strong></div>
            </div>

            <h4 class="subtitulo">Cuotas (${p.cuotas.filter(c => c.estado === 'pagada').length} de ${p.cuotas.length} pagadas, ${p.frecuencia})</h4>
            <div class="tabla-contenedor"><table class="tabla">
                <thead><tr><th>N°</th><th>Vencimiento</th><th class="num">Monto</th><th class="num">Pagado</th><th class="num">Saldo</th><th>Estado</th></tr></thead>
                <tbody>${cuotas}</tbody>
            </table></div>

            <h4 class="subtitulo">Pagos</h4>
            <div class="tabla-contenedor"><table class="tabla">
                <thead><tr><th>Fecha</th><th class="num">Monto</th><th>Forma</th><th></th></tr></thead>
                <tbody>${pagos}</tbody>
            </table></div>
            ${formulario}`;
    } catch (error) {
        cuerpo.innerHTML = '<p class="vacio">No se pudo cargar el préstamo</p>';
    }
}

// Ejecuta un cambio y refresca el detalle y la lista
async function enviarCambioPrestamo(url, opciones) {
    try {
        const res = await fetch(url, opciones);
        if (!res.ok) alert((await res.json()).error || 'No se pudo guardar');
        abrirDetallePrestamo(prestamoDetalleId);
        cargarPrestamos();
    } catch (error) {
        alert('Sin conexión con el sistema');
    }
}

async function anularPrestamo(id) {
    if (!confirm('¿Anular este préstamo?')) return;
    try {
        const res = await fetch(`/api/prestamos/${id}/anular`, { method: 'PATCH' });
        if (!res.ok) alert((await res.json()).error || 'No se pudo anular');
        cargarPrestamos();
    } catch (error) {
        alert('Sin conexión con el sistema');
    }
}

document.getElementById('tabla-prestamos').addEventListener('click', (e) => {
    const boton = e.target.closest('[data-accion]');
    if (!boton) return;
    if (boton.dataset.accion === 'ver') abrirDetallePrestamo(boton.dataset.id);
    if (boton.dataset.accion === 'editar') abrirEdicionPrestamo(boton.dataset.id);
    if (boton.dataset.accion === 'anular') anularPrestamo(boton.dataset.id);
});

document.getElementById('btn-cerrar-detalle-prestamo').addEventListener('click', () => {
    document.getElementById('modal-detalle-prestamo').classList.add('hidden');
});

document.getElementById('detalle-prestamo-cuerpo').addEventListener('click', (e) => {
    const boton = e.target.closest('[data-accion]');
    if (!boton) return;
    if (boton.dataset.accion === 'anular-pago' && confirm('¿Anular este pago?')) {
        enviarCambioPrestamo(`/api/prestamos/pagos/${boton.dataset.id}/anular`, { method: 'PATCH' });
    }
});

document.getElementById('detalle-prestamo-cuerpo').addEventListener('submit', (e) => {
    e.preventDefault();
    e.submitter.disabled = true;
    enviarCambioPrestamo(`/api/prestamos/${prestamoDetalleId}/pagos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(e.target)))
    });
});

// ---------- Clientes con préstamos ----------
let filtroPrestamos = null;
let deudoresPrestamo = [];

async function cargarDeudoresPrestamo() {
    const tbody = document.getElementById('tabla-deudores-prestamo');
    try {
        const res = await fetch('/api/prestamos/deudores');
        if (!res.ok) throw new Error();
        deudoresPrestamo = await res.json();

        document.querySelector('[data-tab="prestamos"]').textContent = `Con préstamos (${deudoresPrestamo.length})`;
        tbody.innerHTML = deudoresPrestamo.map(c => `
            <tr>
                <td>${escaparHtml(c.nombre)}</td>
                <td>${escaparHtml(c.telefono || '-')}</td>
                <td class="num">${c.prestamos}</td>
                <td class="num">${dinero(c.debe)}</td>
                <td><span class="badge ${c.dias_atraso > 0 ? 'vencida' : 'pagada'}">${c.dias_atraso > 0 ? `Atrasado ${c.dias_atraso} d` : 'Al día'}</span></td>
                <td class="acciones"><button class="btn-link" data-id="${c.id}">Ver préstamos</button></td>
            </tr>`).join('') || '<tr><td colspan="6">Nadie tiene préstamos pendientes.</td></tr>';
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="6">No se pudo cargar la lista.</td></tr>';
    }
}

document.querySelector('.tabs-clientes').addEventListener('click', (e) => {
    const tab = e.target.dataset.tab;
    if (!tab) return;
    document.querySelectorAll('[data-tab]').forEach(b => {
        b.className = b.dataset.tab === tab ? 'btn' : 'btn-secundario';
    });
    document.getElementById('clientes-todos').classList.toggle('tab-oculta', tab !== 'todos');
    document.getElementById('clientes-con-prestamos').classList.toggle('tab-oculta', tab !== 'prestamos');
});

document.getElementById('tabla-deudores-prestamo').addEventListener('click', (e) => {
    const boton = e.target.closest('[data-id]');
    if (!boton) return;
    filtroPrestamos = deudoresPrestamo.find(c => c.id === Number(boton.dataset.id));
    mostrarPanel('prestamos');
});

// Al entrar desde el menú o tocar "Ver todos" se quita el filtro
document.querySelector('.menu-item[data-panel="prestamos"]').addEventListener('click', () => {
    filtroPrestamos = null;
}, true);

document.querySelector('#prestamos-filtro button').addEventListener('click', () => {
    filtroPrestamos = null;
    cargarPrestamos();
});

// ---------- Préstamos desde Cobros ----------
document.getElementById('panel-cobros').addEventListener('click', (e) => {
    const boton = e.target.closest('button[data-accion="ver-prestamo"]');
    if (boton) abrirDetallePrestamo(boton.dataset.id);
});

document.getElementById('btn-cerrar-detalle-prestamo').addEventListener('click', refrescarCobrosSiCorresponde);

// ---------- Pestañas de Cobros ----------
document.getElementById('panel-cobros').addEventListener('click', (e) => {
    const tipo = e.target.dataset.cobros;
    if (tipo) seleccionarCobros(tipo);
});

document.getElementById('btn-cobros-prestamos').addEventListener('click', () => {
    tipoCobrosPedido = 'prestamo';
    mostrarPanel('cobros');
});