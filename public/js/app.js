
function mostrarPanel(nombre) {
    document.querySelectorAll('.menu-item').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.panel === nombre);
    });
    document.querySelectorAll('.panel').forEach(panel => {
        panel.classList.toggle('active', panel.id === `panel-${nombre}`);
    });

    if (nombre === 'clientes') {
        cerrarCuentaCliente();
        cargarClientes();
        cargarDeudoresPrestamo();
    }
    if (nombre === 'ventas') cargarVentas();
    if (nombre === 'prestamos') cargarPrestamos();
    if (nombre === 'cobros') {
        const tipo = tipoCobrosPedido;
        tipoCobrosPedido = 'venta';
        return seleccionarCobros(tipo);
    }
    if (nombre === 'gastos') cargarGastos();
    if (nombre === 'inicio') cargarResumen();
    if (nombre === 'proveedores') cargarProveedores();
    if (nombre === 'backups') cargarBackups();
}

document.querySelectorAll('.menu-item').forEach(btn => {
    btn.addEventListener('click', () => mostrarPanel(btn.dataset.panel));
});

async function verificarSistema() {
    const indicador = document.getElementById('estado-sistema');
    try {
        const res = await fetch('/health');
        if (!res.ok) throw new Error('Respuesta no válida');
        indicador.textContent = 'Sistema conectado';
        indicador.className = 'estado ok';
    } catch (error) {
        indicador.textContent = 'Sin conexión';
        indicador.className = 'estado error';
    }
}

verificarSistema();

// ============================================================
// CLIENTES
// ============================================================
const estadoClientes = {
    pagina: 1,
    limite: 10,
    busqueda: '',
    lista: [],
    editandoId: null
};

function escaparHtml(texto) {
    const mapa = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(texto ?? '').replace(/[&<>"']/g, c => mapa[c]);
}

async function cargarClientes() {
    const tbody = document.getElementById('tabla-clientes');
    const params = new URLSearchParams({
        pagina: estadoClientes.pagina,
        limite: estadoClientes.limite,
        busqueda: estadoClientes.busqueda
    });

    try {
        const res = await fetch(`/api/clientes?${params}`);
        if (!res.ok) throw new Error('Error al cargar');
        const data = await res.json();

        estadoClientes.lista = data.clientes;

        if (data.clientes.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="vacio">No hay clientes para mostrar</td></tr>';
        } else {
            tbody.innerHTML = data.clientes.map(c => `
                <tr>
                    <td>${escaparHtml(c.nombre)}</td>
                    <td>${escaparHtml(c.dni || '-')}</td>
                    <td>${escaparHtml(c.telefono || '-')}</td>
                    <td>${escaparHtml(c.direccion || '-')}</td>
                    <td>${escaparHtml(c.notas || '-')}</td>
                    <td><button class="btn-link" data-accion="cuenta" data-id="${c.id}">Ver cuenta</button></td>
                    <td class="acciones">
                        <button class="btn-link" data-accion="editar" data-id="${c.id}">Editar</button>
                        <button class="btn-link peligro" data-accion="eliminar" data-id="${c.id}">Eliminar</button>
                    </td>
                </tr>
            `).join('');
        }

        document.getElementById('clientes-pagina-info').textContent =
            `Página ${data.pagina} de ${data.total_paginas} (${data.total} clientes)`;
        document.getElementById('clientes-anterior').disabled = data.pagina <= 1;
        document.getElementById('clientes-siguiente').disabled = data.pagina >= data.total_paginas;
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="5" class="vacio">Error al cargar los clientes</td></tr>';
    }
}

function abrirModalCliente(cliente = null) {
    estadoClientes.editandoId = cliente ? cliente.id : null;

    document.getElementById('modal-cliente-titulo').textContent =
        cliente ? 'Editar cliente' : 'Nuevo cliente';
    document.getElementById('cliente-nombre').value = cliente?.nombre || '';
    document.getElementById('cliente-dni').value = cliente?.dni || '';
    document.getElementById('cliente-telefono').value = cliente?.telefono || '';
    document.getElementById('cliente-direccion').value = cliente?.direccion || '';
    document.getElementById('cliente-notas').value = cliente?.notas || '';

    const error = document.getElementById('cliente-error');
    error.classList.add('hidden');
    error.textContent = '';

    document.getElementById('modal-cliente').classList.remove('hidden');
    document.getElementById('cliente-nombre').focus();
}

function cerrarModalCliente() {
    document.getElementById('modal-cliente').classList.add('hidden');
    estadoClientes.editandoId = null;
}

async function guardarCliente(evento) {
    evento.preventDefault();

    const cuerpo = {
        nombre: document.getElementById('cliente-nombre').value,
        dni: document.getElementById('cliente-dni').value,
        telefono: document.getElementById('cliente-telefono').value,
        direccion: document.getElementById('cliente-direccion').value,
        notas: document.getElementById('cliente-notas').value
    };

    const editando = estadoClientes.editandoId !== null;
    const url = editando ? `/api/clientes/${estadoClientes.editandoId}` : '/api/clientes';

    try {
        const res = await fetch(url, {
            method: editando ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cuerpo)
        });
        const data = await res.json();

        if (!res.ok) {
            const error = document.getElementById('cliente-error');
            error.textContent = data.error || 'No se pudo guardar el cliente';
            error.classList.remove('hidden');
            return;
        }

        cerrarModalCliente();
        cargarClientes();
    } catch (error) {
        const msg = document.getElementById('cliente-error');
        msg.textContent = 'Error de conexión con el servidor';
        msg.classList.remove('hidden');
    }
}

async function eliminarCliente(id) {
    const cliente = estadoClientes.lista.find(c => c.id === id);
    if (!cliente) return;

    if (!confirm(`¿Eliminar a ${cliente.nombre}? Se quita de la lista de clientes.`)) return;

    try {
        const res = await fetch(`/api/clientes/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Error al eliminar');

        // Si era el único de la página, volver a la anterior
        if (estadoClientes.lista.length === 1 && estadoClientes.pagina > 1) {
            estadoClientes.pagina--;
        }
        cargarClientes();
    } catch (error) {
        alert('No se pudo eliminar el cliente');
    }
}

// Eventos de clientes
document.getElementById('btn-nuevo-cliente').addEventListener('click', () => abrirModalCliente());
document.getElementById('btn-cancelar-cliente').addEventListener('click', cerrarModalCliente);
document.getElementById('form-cliente').addEventListener('submit', guardarCliente);

document.getElementById('modal-cliente').addEventListener('click', (e) => {
    if (e.target.id === 'modal-cliente') cerrarModalCliente();
});

document.getElementById('tabla-clientes').addEventListener('click', (e) => {
    const boton = e.target.closest('button[data-accion]');
    if (!boton) return;

    const id = parseInt(boton.dataset.id, 10);
    if (boton.dataset.accion === 'editar') {
        const cliente = estadoClientes.lista.find(c => c.id === id);
        if (cliente) abrirModalCliente(cliente);
    } else if (boton.dataset.accion === 'eliminar') {
        eliminarCliente(id);
    }
});

document.getElementById('clientes-anterior').addEventListener('click', () => {
    if (estadoClientes.pagina > 1) {
        estadoClientes.pagina--;
        cargarClientes();
    }
});

document.getElementById('clientes-siguiente').addEventListener('click', () => {
    estadoClientes.pagina++;
    cargarClientes();
});

let temporizadorBusquedaClientes;
document.getElementById('busqueda-clientes').addEventListener('input', (e) => {
    clearTimeout(temporizadorBusquedaClientes);
    temporizadorBusquedaClientes = setTimeout(() => {
        estadoClientes.busqueda = e.target.value.trim();
        estadoClientes.pagina = 1;
        cargarClientes();
    }, 300);
});



// ============================================================
// VENTAS
// ============================================================
const estadoVentas = {
    pagina: 1,
    limite: 10,
    desde: '',
    hasta: '',
    estado: '',
    lista: [],
    editandoId: null
};

const formatoMoneda = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });

function dinero(numero) {
    return formatoMoneda.format(Number(numero) || 0);
}

// Recibe 'YYYY-MM-DD' y devuelve 'DD/MM/YYYY' (sin pasar por Date, para evitar líos de zona horaria)
function formatearFecha(iso) {
    if (!iso) return '-';
    const [anio, mes, dia] = iso.split('-');
    return `${dia}/${mes}/${anio}`;
}

// Fecha de hoy en hora local (toISOString usaría UTC y puede dar el día siguiente de noche)
function hoyLocal() {
    const hoy = new Date();
    const mes = String(hoy.getMonth() + 1).padStart(2, '0');
    const dia = String(hoy.getDate()).padStart(2, '0');
    return `${hoy.getFullYear()}-${mes}-${dia}`;
}

async function cargarVentas() {
    const tbody = document.getElementById('tabla-ventas');
    const params = new URLSearchParams({
        pagina: estadoVentas.pagina,
        limite: estadoVentas.limite
    });
    if (estadoVentas.desde) params.set('desde', estadoVentas.desde);
    if (estadoVentas.hasta) params.set('hasta', estadoVentas.hasta);
    if (estadoVentas.estado) params.set('estado', estadoVentas.estado);

    try {
        const res = await fetch(`/api/ventas?${params}`);
        if (!res.ok) throw new Error('Error al cargar');
        const data = await res.json();

        estadoVentas.lista = data.ventas;

        if (data.ventas.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" class="vacio">No hay ventas para mostrar</td></tr>';
        } else {
            tbody.innerHTML = data.ventas.map(v => {
                const anulada = v.estado === 'anulada';
                return `
                <tr class="${anulada ? 'fila-anulada' : ''}">
                    <td>${formatearFecha(v.fecha)}</td>
                    <td>${escaparHtml(v.cliente_nombre)}</td>
                    <td class="num">${dinero(v.total_venta)}</td>
                    <td class="num">${anulada ? '-' : dinero(v.saldo)}</td>
                    <td class="num">${dinero(v.ganancia)}</td>
                                        <td><span class="badge ${anulada ? 'anulada' : (v.saldo <= 0.005 ? 'pagada' : 'activa')}">${anulada ? 'Anulada' : (v.saldo <= 0.005 ? 'Pagada' : 'Activa')}</span></td>
                    <td class="acciones">
                        <button class="btn-link" data-accion="ver" data-id="${v.id}">Ver</button>
                        <button class="btn-link" data-accion="remito" data-id="${v.id}">Remito</button>
                        ${(anulada || v.total_pagado > 0) ? '' : `<button class="btn-link" data-accion="editar" data-id="${v.id}">Editar</button>`}
                        ${anulada ? '' : `<button class="btn-link peligro" data-accion="anular" data-id="${v.id}">Anular</button>`}
                    </td>
                </tr>`;
            }).join('');
        }

        document.getElementById('ventas-pagina-info').textContent =
            `Página ${data.pagina} de ${data.total_paginas} (${data.total} ventas)`;
        document.getElementById('ventas-anterior').disabled = data.pagina <= 1;
        document.getElementById('ventas-siguiente').disabled = data.pagina >= data.total_paginas;
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="7" class="vacio">Error al cargar las ventas</td></tr>';
    }
}

// ---------- Nueva venta ----------
function filaItemHtml() {
    return `
        <div class="item-fila">
            <input type="text" class="input item-descripcion" placeholder="Descripción" maxlength="200">
            <input type="number" class="input item-cantidad" min="1" step="1" value="1">
            <input type="number" class="input item-costo" min="0" step="0.01" placeholder="0">
            <input type="number" class="input item-precio" min="0" step="0.01" placeholder="0">
            <button type="button" class="btn-link peligro item-quitar">Quitar</button>
        </div>`;
}

function agregarItemVenta() {
    const contenedor = document.getElementById('venta-items');
    contenedor.insertAdjacentHTML('beforeend', filaItemHtml());
    const filas = contenedor.querySelectorAll('.item-fila');
    filas[filas.length - 1].querySelector('.item-descripcion').focus();
}

function recalcularTotalesVenta() {
    let costo = 0;
    let venta = 0;
    document.querySelectorAll('#venta-items .item-fila').forEach(fila => {
        const cantidad = parseFloat(fila.querySelector('.item-cantidad').value) || 0;
        const precioCosto = parseFloat(fila.querySelector('.item-costo').value) || 0;
        const precioCliente = parseFloat(fila.querySelector('.item-precio').value) || 0;
        costo += cantidad * precioCosto;
        venta += cantidad * precioCliente;
    });
    document.getElementById('venta-total-venta').textContent = dinero(venta);
    document.getElementById('venta-total-costo').textContent = dinero(costo);
    document.getElementById('venta-total-ganancia').textContent = dinero(venta - costo);

    // Vista previa de las cuotas
    const vista = document.getElementById('venta-vista-cuotas');
    const cuotas = parseInt(document.getElementById('venta-cuotas').value, 10) || 1;
    const totalCent = Math.round(venta * 100);
    if (totalCent <= 0 || cuotas < 1) {
        vista.textContent = '';
        return;
    }
    const anticipoCent = Math.round((parseFloat(document.getElementById('venta-anticipo').value) || 0) * 100);
    if (anticipoCent > 0) {
        if (cuotas < 2) {
            vista.textContent = 'Con anticipo necesitás al menos 2 cuotas (el anticipo cuenta como la primera)';
        } else if (anticipoCent >= totalCent) {
            vista.textContent = 'El anticipo tiene que ser menor al total';
        } else {
            vista.textContent = `Anticipo de ${dinero(anticipoCent / 100)} + ${descripcionCuotas(totalCent - anticipoCent, cuotas - 1)}`;
        }
        return;
    }
    vista.textContent = descripcionCuotas(totalCent, cuotas);
}

function descripcionCuotas(totalCent, cuotas) {
    const base = Math.floor(totalCent / cuotas);
    const ultima = base + (totalCent - base * cuotas);
    if (cuotas === 1) return `1 cuota de ${dinero(totalCent / 100)}`;
    if (ultima === base) return `${cuotas} cuotas de ${dinero(base / 100)}`;
    return `${cuotas - 1} cuotas de ${dinero(base / 100)} y una última de ${dinero(ultima / 100)}`;
}

async function cargarOpcionesClientesVenta(busqueda = '') {
    const select = document.getElementById('venta-cliente');
    try {
        const params = new URLSearchParams({ limite: 20, busqueda });
        const res = await fetch(`/api/clientes?${params}`);
        if (!res.ok) throw new Error('Error al cargar clientes');
        const data = await res.json();

        select.innerHTML = data.clientes.length
            ? data.clientes.map(c =>
                `<option value="${c.id}">${escaparHtml(c.nombre)}${c.dni ? ' - ' + escaparHtml(c.dni) : ''}</option>`
            ).join('')
            : '<option value="">Sin resultados</option>';
    } catch (error) {
        select.innerHTML = '<option value="">Error al cargar clientes</option>';
    }
}

function abrirModalVenta() {
    estadoVentas.editandoId = null;
    document.getElementById('modal-venta-titulo').textContent = 'Nueva venta';
    document.getElementById('form-venta').reset();
    document.getElementById('venta-fecha').value = hoyLocal();
    document.getElementById('venta-primer-vencimiento').dataset.manual = 'false';
    sugerirPrimerVencimiento();
    actualizarCamposDiasFijos();
    actualizarVistaFechas();
    document.getElementById('venta-items').innerHTML = '';
    agregarItemVenta();
    recalcularTotalesVenta();
    cargarOpcionesClientesVenta('');

    const error = document.getElementById('venta-error');
    error.classList.add('hidden');
    error.textContent = '';

    document.getElementById('modal-venta').classList.remove('hidden');
}

function cerrarModalVenta() {
    document.getElementById('modal-venta').classList.add('hidden');
}

async function abrirEdicionVenta(id) {
    try {
        const res = await fetch(`/api/ventas/${id}`);
        if (!res.ok) throw new Error('No se pudo cargar la venta');
        const v = await res.json();

        if (v.estado !== 'activa' || v.total_pagado > 0) {
            alert('Esta venta ya tiene pagos registrados. Anulá los pagos primero para poder editarla.');
            return;
        }

        estadoVentas.editandoId = v.id;
        document.getElementById('modal-venta-titulo').textContent = 'Editar venta';
        document.getElementById('form-venta').reset();

        document.getElementById('venta-busqueda-cliente').value = '';
        document.getElementById('venta-cliente').innerHTML =
            `<option value="${v.cliente_id}">${escaparHtml(v.cliente_nombre)}</option>`;
        document.getElementById('venta-fecha').value = v.fecha;
        document.getElementById('venta-observaciones').value = v.observaciones || '';
        document.getElementById('venta-frecuencia').value = v.frecuencia;
        document.getElementById('venta-cuotas').value = v.cuotas.length;

        const primer = document.getElementById('venta-primer-vencimiento');
        document.getElementById('venta-anticipo').value = v.anticipo || '';
        // Con anticipo, la cuota 1 es el anticipo: el primer vencimiento es el de la cuota 2
        primer.value = v.cuotas.length ? v.cuotas[v.anticipo ? 1 : 0].vencimiento : v.fecha;
        primer.dataset.manual = 'true';
        cargarDiasFijosEnFormulario(v.frecuencia, v.dias_fijos);

        const contenedor = document.getElementById('venta-items');
        contenedor.innerHTML = '';
        v.items.forEach(item => {
            contenedor.insertAdjacentHTML('beforeend', filaItemHtml());
            const fila = contenedor.lastElementChild;
            fila.querySelector('.item-descripcion').value = item.descripcion;
            fila.querySelector('.item-cantidad').value = item.cantidad;
            fila.querySelector('.item-costo').value = item.precio_costo;
            fila.querySelector('.item-precio').value = item.precio_cliente;
        });
        recalcularTotalesVenta();

        const error = document.getElementById('venta-error');
        error.classList.add('hidden');
        error.textContent = '';

        document.getElementById('modal-venta').classList.remove('hidden');
    } catch (e) {
        alert('No se pudo abrir la venta para editar');
    }
}

function mostrarErrorVenta(mensaje) {
    const error = document.getElementById('venta-error');
    error.textContent = mensaje;
    error.classList.remove('hidden');
}

async function guardarVenta(evento) {
    evento.preventDefault();

    const items = [];
    document.querySelectorAll('#venta-items .item-fila').forEach(fila => {
        const descripcion = fila.querySelector('.item-descripcion').value.trim();
        const cantidad = fila.querySelector('.item-cantidad').value;
        const precioCosto = fila.querySelector('.item-costo').value;
        const precioCliente = fila.querySelector('.item-precio').value;

        // Las filas totalmente vacías se ignoran
        if (!descripcion && precioCliente === '' && precioCosto === '') return;

        items.push({
            descripcion,
            cantidad,
            precio_costo: precioCosto,
            precio_cliente: precioCliente
        });
    });

    const cuerpo = {
        cliente_id: document.getElementById('venta-cliente').value,
        fecha: document.getElementById('venta-fecha').value,
        observaciones: document.getElementById('venta-observaciones').value,
        frecuencia: document.getElementById('venta-frecuencia').value,
        cantidad_cuotas: document.getElementById('venta-cuotas').value,
        primer_vencimiento: document.getElementById('venta-primer-vencimiento').value,
        dias_fijos: diasFijosDelFormulario(),
        anticipo: document.getElementById('venta-anticipo').value,
        items
    };

    try {
        const editando = estadoVentas.editandoId !== null;
        const res = await fetch(editando ? `/api/ventas/${estadoVentas.editandoId}` : '/api/ventas', {
            method: editando ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cuerpo)
        });
        const data = await res.json();

        if (!res.ok) {
            mostrarErrorVenta(data.error || 'No se pudo guardar la venta');
            return;
        }

        cerrarModalVenta();
        if (!editando) estadoVentas.pagina = 1;
        estadoVentas.editandoId = null;
        cargarVentas();
    } catch (error) {
        mostrarErrorVenta('Error de conexión con el servidor');
    }
}

// ---------- Detalle y anulación ----------
function etiquetaCuota(c) {
    if (c.estado === 'pagada') return 'Pagada';
    if (c.estado === 'vencida') return `Vencida (${c.dias_atraso} d)`;
    return 'Pendiente';
}

let ventaDetalleActual = null;

async function abrirDetalleVenta(id) {
    ventaDetalleActual = id;
    estadoVentas.detalleId = id;
    const cuerpo = document.getElementById('detalle-venta-cuerpo');
    cuerpo.innerHTML = '<p class="vacio">Cargando...</p>';
    document.getElementById('modal-detalle-venta').classList.remove('hidden');

    try {
        const res = await fetch(`/api/ventas/${id}`);
        if (!res.ok) throw new Error('Error al cargar');
        const v = await res.json();
        const activa = v.estado === 'activa';

        const filasItems = v.items.map(item => `
            <tr>
                <td>${escaparHtml(item.descripcion)}</td>
                <td class="num">${item.cantidad}</td>
                <td class="num">${dinero(item.precio_costo)}</td>
                <td class="num">${dinero(item.precio_cliente)}</td>
                <td class="num">${dinero(item.cantidad * item.precio_cliente)}</td>
            </tr>
        `).join('');

        const filasCuotas = v.cuotas.map(c => `
            <tr>
                <td>${c.numero}</td>
                <td>${formatearFecha(c.vencimiento)}</td>
                <td class="num">${dinero(c.monto)}</td>
                <td class="num">${dinero(c.pagado)}</td>
                <td class="num">${dinero(c.saldo)}</td>
                <td><span class="badge ${c.estado}">${etiquetaCuota(c)}</span></td>
            </tr>
        `).join('');

        const filasPagos = v.pagos.length === 0
            ? '<tr><td colspan="5" class="vacio">Todavía no hay pagos registrados</td></tr>'
            : v.pagos.map(p => `
            <tr class="${p.anulado ? 'fila-anulada' : ''}">
                <td>${formatearFecha(p.fecha)}</td>
                <td class="num">${dinero(p.monto)}</td>
                <td>${escaparHtml(p.metodo)}</td>
                <td>${escaparHtml(p.observaciones || '')}</td>
                <td class="acciones">${p.anulado
                ? 'Anulado'
                : (activa ? `<button class="btn-link peligro" data-accion="anular-pago" data-id="${p.id}">Anular</button>` : '')}</td>
            </tr>
        `).join('');

        const proxima = v.cuotas.find(c => c.saldo > 0);
        const formularioPago = (activa && v.saldo > 0) ? `
            <form id="form-pago" class="form-pago" data-venta-id="${v.id}">
                <h4 class="subtitulo">Registrar pago</h4>
                <div class="fila-pago">
                    <label>Monto *
                        <input type="number" id="pago-monto" class="input" min="0.01" step="0.01"
                               value="${proxima ? proxima.saldo.toFixed(2) : ''}" required>
                    </label>
                    <label>Fecha
                        <input type="date" id="pago-fecha" class="input" value="${hoyLocal()}" required>
                    </label>
                    <label>Forma de pago
                        <select id="pago-metodo" class="input">
                            <option value="efectivo">Efectivo</option>
                            <option value="transferencia">Transferencia</option>
                            <option value="otro">Otro</option>
                        </select>
                    </label>
                    <label>Observaciones
                        <input type="text" id="pago-obs" class="input" maxlength="200">
                    </label>
                </div>
                <p id="pago-error" class="mensaje-error hidden"></p>
                <button type="submit" class="btn">Registrar pago</button>
            </form>` : '';

        cuerpo.innerHTML = `
            <div class="detalle-grid">
                <div><span class="etiqueta">Cliente</span>${escaparHtml(v.cliente_nombre)}</div>
                <div><span class="etiqueta">Fecha</span>${formatearFecha(v.fecha)}</div>
                <div><span class="etiqueta">Teléfono</span>${escaparHtml(v.cliente_telefono || '-')}</div>
                                <div><span class="etiqueta">Estado</span><span class="badge ${!activa ? 'anulada' : (v.saldo <= 0.005 ? 'pagada' : 'activa')}">${!activa ? 'Anulada' : (v.saldo <= 0.005 ? 'Pagada' : 'Activa')}</span></div>
            </div>
            ${v.observaciones ? `<p class="detalle-obs">${escaparHtml(v.observaciones)}</p>` : ''}
            <div class="tabla-contenedor">
                <table class="tabla">
                    <thead>
                    <tr>
                        <th>Descripción</th>
                        <th class="num">Cant.</th>
                        <th class="num">Costo</th>
                        <th class="num">Precio</th>
                        <th class="num">Subtotal</th>
                    </tr>
                    </thead>
                    <tbody>${filasItems}</tbody>
                </table>
            </div>
            <div class="venta-totales">
                <div><span class="etiqueta">Total vendido</span><strong>${dinero(v.total_venta)}</strong></div>
                <div><span class="etiqueta">Costo</span><strong>${dinero(v.total_costo)}</strong></div>
                <div><span class="etiqueta">Ganancia</span><strong>${dinero(v.ganancia)}</strong></div>
            </div>
            <div class="venta-totales venta-cobranza">
                <div><span class="etiqueta">Pagado</span><strong>${dinero(v.total_pagado)}</strong></div>
                <div><span class="etiqueta">Saldo</span><strong>${activa ? dinero(v.saldo) : '-'}</strong></div>
                <div><span class="etiqueta">Atraso</span><strong>${!activa ? '-' : (v.dias_atraso > 0 ? `${v.dias_atraso} días` : 'Al día')}</strong></div>
            </div>

            <h4 class="subtitulo">Cuotas (${v.cuotas_pagadas} de ${v.cuotas.length} pagadas, ${v.frecuencia})</h4>
            <div class="tabla-contenedor">
                <table class="tabla">
                    <thead>
                    <tr>
                        <th>N°</th>
                        <th>Vencimiento</th>
                        <th class="num">Monto</th>
                        <th class="num">Pagado</th>
                        <th class="num">Saldo</th>
                        <th>Estado</th>
                    </tr>
                    </thead>
                    <tbody>${filasCuotas}</tbody>
                </table>
            </div>

            <h4 class="subtitulo">Pagos</h4>
            <div class="tabla-contenedor">
                <table class="tabla">
                    <thead>
                    <tr>
                        <th>Fecha</th>
                        <th class="num">Monto</th>
                        <th>Forma</th>
                        <th>Observaciones</th>
                        <th></th>
                    </tr>
                    </thead>
                    <tbody>${filasPagos}</tbody>
                </table>
            </div>
            ${formularioPago}
        `;
    } catch (error) {
        cuerpo.innerHTML = '<p class="vacio">No se pudo cargar la venta</p>';
    }
}

async function anularVenta(id) {
    const venta = estadoVentas.lista.find(v => v.id === id);
    if (!venta) return;

    if (!confirm(`¿Anular la venta de ${venta.cliente_nombre} por ${dinero(venta.total_venta)}? No se puede deshacer.`)) return;

    try {
        const res = await fetch(`/api/ventas/${id}/anular`, { method: 'PATCH' });
        if (!res.ok) {
            const data = await res.json();
            alert(data.error || 'No se pudo anular la venta');
            return;
        }
        cargarVentas();
    } catch (error) {
        alert('No se pudo anular la venta');
    }
}

// Eventos de ventas
document.getElementById('btn-nueva-venta').addEventListener('click', abrirModalVenta);
document.getElementById('btn-cancelar-venta').addEventListener('click', cerrarModalVenta);
document.getElementById('form-venta').addEventListener('submit', guardarVenta);
document.getElementById('btn-agregar-item').addEventListener('click', agregarItemVenta);

document.getElementById('modal-venta').addEventListener('click', (e) => {
    if (e.target.id === 'modal-venta') cerrarModalVenta();
});

document.getElementById('venta-items').addEventListener('input', recalcularTotalesVenta);
document.getElementById('venta-items').addEventListener('click', (e) => {
    if (!e.target.classList.contains('item-quitar')) return;
    const filas = document.querySelectorAll('#venta-items .item-fila');
    if (filas.length <= 1) return; // siempre queda al menos una fila
    e.target.closest('.item-fila').remove();
    recalcularTotalesVenta();
});

let temporizadorBusquedaClienteVenta;
document.getElementById('venta-busqueda-cliente').addEventListener('input', (e) => {
    clearTimeout(temporizadorBusquedaClienteVenta);
    temporizadorBusquedaClienteVenta = setTimeout(() => {
        cargarOpcionesClientesVenta(e.target.value.trim());
    }, 300);
});

document.getElementById('btn-cerrar-detalle-venta').addEventListener('click', () => {
    document.getElementById('modal-detalle-venta').classList.add('hidden');
});
document.getElementById('modal-detalle-venta').addEventListener('click', (e) => {
    if (e.target.id === 'modal-detalle-venta') e.target.classList.add('hidden');
});

document.getElementById('tabla-ventas').addEventListener('click', (e) => {
    const boton = e.target.closest('button[data-accion]');
    if (!boton) return;

    const id = parseInt(boton.dataset.id, 10);
    if (boton.dataset.accion === 'ver') abrirDetalleVenta(id);
    else if (boton.dataset.accion === 'remito') abrirRemito(id);
    else if (boton.dataset.accion === 'editar') abrirEdicionVenta(id);
    else if (boton.dataset.accion === 'anular') anularVenta(id);
});

document.getElementById('ventas-anterior').addEventListener('click', () => {
    if (estadoVentas.pagina > 1) {
        estadoVentas.pagina--;
        cargarVentas();
    }
});

document.getElementById('ventas-siguiente').addEventListener('click', () => {
    estadoVentas.pagina++;
    cargarVentas();
});

function aplicarFiltrosVentas() {
    estadoVentas.desde = document.getElementById('filtro-ventas-desde').value;
    estadoVentas.hasta = document.getElementById('filtro-ventas-hasta').value;
    estadoVentas.estado = document.getElementById('filtro-ventas-estado').value;
    estadoVentas.pagina = 1;
    cargarVentas();
}

['filtro-ventas-desde', 'filtro-ventas-hasta', 'filtro-ventas-estado'].forEach(id => {
    document.getElementById(id).addEventListener('change', aplicarFiltrosVentas);
});

document.getElementById('btn-limpiar-filtros-ventas').addEventListener('click', () => {
    document.getElementById('filtro-ventas-desde').value = '';
    document.getElementById('filtro-ventas-hasta').value = '';
    document.getElementById('filtro-ventas-estado').value = '';
    aplicarFiltrosVentas();
});

// ============================================================
// CUOTAS Y PAGOS
// ============================================================
function sumarDiasIso(iso, dias) {
    const [a, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}

function sumarMesesIso(iso, meses) {
    const [a, m, d] = iso.split('-').map(Number);
    const destino = new Date(Date.UTC(a, m - 1 + meses, 1));
    const ultimoDia = new Date(Date.UTC(destino.getUTCFullYear(), destino.getUTCMonth() + 1, 0)).getUTCDate();
    destino.setUTCDate(Math.min(d, ultimoDia));
    return destino.toISOString().slice(0, 10);
}

function diaDeSemanaIso(iso) {
    const [a, m, d] = iso.split('-').map(Number);
    return ((new Date(Date.UTC(a, m - 1, d)).getUTCDay() + 6) % 7) + 1; // 1 = lunes ... 7 = domingo
}

function fechaDelMesIso(anio, mes, dia) {
    const ultimo = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
    return new Date(Date.UTC(anio, mes, Math.min(dia, ultimo))).toISOString().slice(0, 10);
}

// Misma lógica que el servidor: vencimientos en días fijos a partir de 'desde' (inclusive)
function fechasFijasIso(desde, frecuencia, dias, cantidad) {
    const fechas = [];
    if (frecuencia === 'semanal') {
        let f = desde;
        while (diaDeSemanaIso(f) !== dias[0]) f = sumarDiasIso(f, 1);
        for (let i = 0; i < cantidad; i++) fechas.push(sumarDiasIso(f, 7 * i));
        return fechas;
    }
    const [a, m] = desde.split('-').map(Number);
    let anio = a;
    let mes = m - 1;
    while (fechas.length < cantidad) {
        for (const dia of dias) {
            const f = fechaDelMesIso(anio, mes, dia);
            if (f >= desde && !fechas.includes(f) && fechas.length < cantidad) fechas.push(f);
        }
        mes++;
        if (mes > 11) { mes = 0; anio++; }
    }
    return fechas;
}

// Devuelve "5" (semanal), "10" (mensual), "1,20" (quincenal) o '' si no usa días fijos
function diasFijosDelFormulario() {
    if (!document.getElementById('venta-dias-fijos-activar').checked) return '';
    const frecuencia = document.getElementById('venta-frecuencia').value;
    if (frecuencia === 'semanal') return document.getElementById('venta-dia-semana').value;
    const dia1 = document.getElementById('venta-dia-mes-1').value;
    if (frecuencia === 'mensual') return dia1;
    return `${dia1},${document.getElementById('venta-dia-mes-2').value}`;
}

function actualizarCamposDiasFijos() {
    const activo = document.getElementById('venta-dias-fijos-activar').checked;
    const frecuencia = document.getElementById('venta-frecuencia').value;
    document.getElementById('venta-dias-fijos').classList.toggle('hidden', !activo);
    document.getElementById('dias-fijos-semana').classList.toggle('hidden', frecuencia !== 'semanal');
    document.getElementById('dias-fijos-mes-1').classList.toggle('hidden', frecuencia === 'semanal');
    document.getElementById('dias-fijos-mes-2').classList.toggle('hidden', frecuencia !== 'quincenal');
    document.getElementById('txt-dia-mes-1').textContent =
        frecuencia === 'quincenal' ? 'Primer día del mes' : 'Día del mes';
}

function actualizarVistaFechas() {
    const vista = document.getElementById('venta-vista-fechas');
    const frecuencia = document.getElementById('venta-frecuencia').value;
    const texto = diasFijosDelFormulario();
    const desde = document.getElementById('venta-primer-vencimiento').value;
    const conAnticipo = (parseFloat(document.getElementById('venta-anticipo').value) || 0) > 0;
    const cantidad = Math.min(parseInt(document.getElementById('venta-cuotas').value, 10) || 1, 60) - (conAnticipo ? 1 : 0);

    const dias = texto ? texto.split(',').map(Number) : [];
    const esperados = frecuencia === 'quincenal' ? 2 : 1;
    const maximo = frecuencia === 'semanal' ? 7 : 31;
    const completo = dias.length === esperados
        && dias.every(d => Number.isInteger(d) && d >= 1 && d <= maximo)
        && new Set(dias).size === dias.length;

    if (!texto || !desde || !completo || cantidad < 1) {
        vista.textContent = '';
        return;
    }
    const fechas = fechasFijasIso(desde, frecuencia, dias.sort((a, b) => a - b), cantidad);
    vista.textContent = `Vencimientos: ${fechas.slice(0, 6).map(formatearFecha).join(' · ')}${fechas.length > 6 ? ' …' : ''}`;
}

function cargarDiasFijosEnFormulario(frecuencia, diasFijos) {
    document.getElementById('venta-dias-fijos-activar').checked = !!diasFijos;
    if (diasFijos) {
        const dias = diasFijos.split(',');
        if (frecuencia === 'semanal') {
            document.getElementById('venta-dia-semana').value = dias[0];
        } else {
            document.getElementById('venta-dia-mes-1').value = dias[0];
            document.getElementById('venta-dia-mes-2').value = dias[1] || '';
        }
    }
    actualizarCamposDiasFijos();
    actualizarVistaFechas();
}

// Propone el primer vencimiento un período después de la venta (si no lo tocaste a mano)
function sugerirPrimerVencimiento() {
    const campo = document.getElementById('venta-primer-vencimiento');
    if (campo.dataset.manual === 'true') return;

    const fecha = document.getElementById('venta-fecha').value || hoyLocal();
    const frecuencia = document.getElementById('venta-frecuencia').value;

    // Con días fijos: busca el primer día que coincida desde el día siguiente a la venta
    if (document.getElementById('venta-dias-fijos-activar').checked) {
        campo.value = sumarDiasIso(fecha, 1);
        return;
    }

    if (frecuencia === 'semanal') campo.value = sumarDiasIso(fecha, 7);
    else if (frecuencia === 'quincenal') campo.value = sumarDiasIso(fecha, 15);
    else campo.value = sumarMesesIso(fecha, 1);
}

async function registrarPago(evento) {
    evento.preventDefault();
    const form = evento.target;
    const error = document.getElementById('pago-error');
    error.classList.add('hidden');

    const cuerpo = {
        venta_id: form.dataset.ventaId,
        monto: document.getElementById('pago-monto').value,
        fecha: document.getElementById('pago-fecha').value,
        metodo: document.getElementById('pago-metodo').value,
        observaciones: document.getElementById('pago-obs').value
    };

    try {
        const res = await fetch('/api/pagos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cuerpo)
        });
        const data = await res.json();

        if (!res.ok) {
            error.textContent = data.error || 'No se pudo registrar el pago';
            error.classList.remove('hidden');
            return;
        }

        abrirDetalleVenta(estadoVentas.detalleId);
        cargarVentas();
    } catch (e) {
        error.textContent = 'Error de conexión con el servidor';
        error.classList.remove('hidden');
    }
}

async function anularPago(id) {
    if (!confirm('¿Anular este pago? El saldo de la venta vuelve a subir.')) return;

    try {
        const res = await fetch(`/api/pagos/${id}/anular`, { method: 'PATCH' });
        if (!res.ok) {
            const data = await res.json();
            alert(data.error || 'No se pudo anular el pago');
            return;
        }
        abrirDetalleVenta(estadoVentas.detalleId);
        cargarVentas();
    } catch (error) {
        alert('No se pudo anular el pago');
    }
}

// Eventos del plan de pago (modal de nueva venta)
document.getElementById('venta-fecha').addEventListener('change', () => {
    sugerirPrimerVencimiento();
    actualizarVistaFechas();
});
document.getElementById('venta-frecuencia').addEventListener('change', () => {
    actualizarCamposDiasFijos();
    sugerirPrimerVencimiento();
    recalcularTotalesVenta();
    actualizarVistaFechas();
});
document.getElementById('venta-cuotas').addEventListener('input', () => {
    recalcularTotalesVenta();
    actualizarVistaFechas();
});
document.getElementById('venta-primer-vencimiento').addEventListener('input', (e) => {
    e.target.dataset.manual = 'true';
    actualizarVistaFechas();
});
document.getElementById('venta-dias-fijos-activar').addEventListener('change', () => {
    actualizarCamposDiasFijos();
    sugerirPrimerVencimiento();
    actualizarVistaFechas();
});
document.getElementById('venta-anticipo').addEventListener('input', () => {
    recalcularTotalesVenta();
    actualizarVistaFechas();
});
['venta-dia-semana', 'venta-dia-mes-1', 'venta-dia-mes-2'].forEach(id => {
    document.getElementById(id).addEventListener('input', actualizarVistaFechas);
});

// Eventos del detalle de venta (pagos)
document.getElementById('detalle-venta-cuerpo').addEventListener('submit', (e) => {
    if (e.target.id === 'form-pago') registrarPago(e);
});
document.getElementById('detalle-venta-cuerpo').addEventListener('click', (e) => {
    const boton = e.target.closest('button[data-accion="anular-pago"]');
    if (boton) anularPago(parseInt(boton.dataset.id, 10));
});



// ============================================================
// COBROS (agenda y deudores)
// ============================================================
function textoDias(cantidad) {
    return `${cantidad} ${cantidad === 1 ? 'día' : 'días'}`;
}

function cuandoVence(f, tipo) {
    if (tipo === 'atrasadas') return `<span class="atraso">${textoDias(f.dias)} de atraso</span>`;
    if (tipo === 'hoy') return 'Hoy';
    return `En ${textoDias(-f.dias)}`;
}

function tablaAgenda(cuotas, tipo, mensajeVacio) {
    if (cuotas.length === 0) {
        return `<p class="vacio-simple">${mensajeVacio}</p>`;
    }

    const filas = cuotas.map(f => `
        <tr>
            <td>${escaparHtml(f.cliente_nombre)}</td>
            <td>${escaparHtml(f.cliente_telefono || '-')}</td>
                        <td>${f.tipo === 'prestamo' ? 'Préstamo' : 'Venta'} #${f.origen_id} (cuota ${f.numero}/${f.total_cuotas})</td>
            <td>${formatearFecha(f.vencimiento)}</td>
            <td class="num">${dinero(f.saldo)}</td>
            <td>${cuandoVence(f, tipo)}</td>
            <td class="acciones">
                <button class="btn-link" data-accion="ver-${f.tipo}" data-id="${f.origen_id}">Ver / cobrar</button>
            </td>
        </tr>
    `).join('');

    return `
        <table class="tabla">
            <thead>
            <tr>
                <th>Cliente</th>
                <th>Teléfono</th>
                <th>Concepto</th>
                <th>Vence</th>
                <th class="num">Saldo</th>
                <th>Estado</th>
                <th></th>
            </tr>
            </thead>
            <tbody>${filas}</tbody>
        </table>`;
}

function tablaDeudores(clientes) {
    if (clientes.length === 0) {
        return '<p class="vacio-simple">Nadie tiene deuda pendiente</p>';
    }

    const filas = clientes.map(c => `
        <tr>
            <td>${escaparHtml(c.cliente_nombre)}</td>
            <td>${escaparHtml(c.cliente_telefono || '-')}</td>
            <td class="num">${c.ventas_con_deuda}</td>
            <td class="num">${dinero(c.deuda)}</td>
            <td class="num">${c.vencido > 0 ? `<span class="atraso">${dinero(c.vencido)}</span>` : dinero(0)}</td>
            <td>${c.dias_atraso > 0 ? `<span class="atraso">${textoDias(c.dias_atraso)}</span>` : 'Al día'}</td>
        </tr>
    `).join('');

    return `
        <table class="tabla">
            <thead>
            <tr>
                <th>Cliente</th>
                <th>Teléfono</th>
                <th class="num">Cuentas</th>
                <th class="num">Debe en total</th>
                <th class="num">Vencido</th>
                <th>Mayor atraso</th>
            </tr>
            </thead>
            <tbody>${filas}</tbody>
        </table>`;
}

let tipoCobros = 'venta';
let tipoCobrosPedido = 'venta'; // pestaña con la que se abre Cobros

function seleccionarCobros(tipo) {
    tipoCobros = tipo;
    document.querySelectorAll('[data-cobros]').forEach(b => {
        b.className = b.dataset.cobros === tipo ? 'btn' : 'btn-secundario';
    });
    return cargarCobros();
}

async function cargarCobros() {
    const resumen = document.getElementById('cobros-resumen');
    try {
        const [resAgenda, resDeudores] = await Promise.all([
            fetch(`/api/cobros/agenda?tipo=${tipoCobros}`),
            fetch(`/api/cobros/deudores?tipo=${tipoCobros}`)
        ]);
        if (!resAgenda.ok || !resDeudores.ok) throw new Error('Error al cargar');

        const agenda = await resAgenda.json();
        const deudores = await resDeudores.json();

        resumen.innerHTML = `
            <div><span class="etiqueta">Total por cobrar</span><strong>${dinero(deudores.total_deuda)}</strong></div>
            <div><span class="etiqueta">Vencido</span><strong>${dinero(agenda.atrasadas.total)}</strong></div>
            <div><span class="etiqueta">Vence hoy</span><strong>${dinero(agenda.vencen_hoy.total)}</strong></div>
            <div><span class="etiqueta">Próximos 7 días</span><strong>${dinero(agenda.proximos_7_dias.total)}</strong></div>
        `;

        document.getElementById('cobros-total-atrasadas').textContent = dinero(agenda.atrasadas.total);
        document.getElementById('cobros-total-hoy').textContent = dinero(agenda.vencen_hoy.total);
        document.getElementById('cobros-total-semana').textContent = dinero(agenda.proximos_7_dias.total);
        document.getElementById('cobros-total-deudores').textContent = dinero(deudores.total_deuda);

        document.getElementById('cobros-atrasadas').innerHTML =
            tablaAgenda(agenda.atrasadas.cuotas, 'atrasadas', 'No hay cuotas atrasadas');
        document.getElementById('cobros-hoy').innerHTML =
            tablaAgenda(agenda.vencen_hoy.cuotas, 'hoy', 'No hay cuotas que venzan hoy');
        document.getElementById('cobros-semana').innerHTML =
            tablaAgenda(agenda.proximos_7_dias.cuotas, 'semana', 'No hay cuotas que venzan en los próximos 7 días');
        document.getElementById('cobros-deudores').innerHTML = tablaDeudores(deudores.clientes);
    } catch (error) {
        resumen.innerHTML = '<span class="mensaje-error">Error al cargar los cobros</span>';
    }
}

// Eventos de cobros
document.getElementById('btn-actualizar-cobros').addEventListener('click', cargarCobros);

document.getElementById('panel-cobros').addEventListener('click', (e) => {
    const boton = e.target.closest('button[data-accion="ver-venta"]');
    if (boton) abrirDetalleVenta(parseInt(boton.dataset.id, 10));
});

// Al cerrar el detalle de una venta desde Cobros, se refresca la agenda (puede haber un pago nuevo)
function refrescarCobrosSiCorresponde() {
    if (document.getElementById('panel-cobros').classList.contains('active')) cargarCobros();
}
document.getElementById('btn-cerrar-detalle-venta').addEventListener('click', refrescarCobrosSiCorresponde);
document.getElementById('modal-detalle-venta').addEventListener('click', (e) => {
    if (e.target.id === 'modal-detalle-venta') refrescarCobrosSiCorresponde();
});



// ============================================================
// GASTOS
// ============================================================
const estadoGastos = {
    mes: '',
    lista: [],
    editandoId: null
};

async function cargarGastos() {
    if (!estadoGastos.mes) estadoGastos.mes = hoyLocal().slice(0, 7);
    document.getElementById('gastos-mes').value = estadoGastos.mes;

    const tbody = document.getElementById('tabla-gastos');
    try {
        const res = await fetch(`/api/gastos?mes=${estadoGastos.mes}`);
        if (!res.ok) throw new Error('Error al cargar');
        const data = await res.json();

        estadoGastos.lista = data.gastos;

        document.getElementById('gastos-total-mes').textContent = dinero(data.total);
        document.getElementById('gastos-cantidad').textContent =
            `${data.gastos.length} ${data.gastos.length === 1 ? 'gasto' : 'gastos'}`;

        if (data.gastos.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" class="vacio">No hay gastos en este mes</td></tr>';
            return;
        }

        // La lista viene ordenada por fecha; al terminar cada día con más de un gasto, se agrega su subtotal
        let html = '';
        data.gastos.forEach((g, i) => {
            html += `
                <tr>
                    <td>${formatearFecha(g.fecha)}</td>
                    <td>${escaparHtml(g.descripcion)}</td>
                    <td class="num">${dinero(g.monto)}</td>
                    <td class="acciones">
                        <button class="btn-link" data-accion="editar" data-id="${g.id}">Editar</button>
                        <button class="btn-link peligro" data-accion="eliminar" data-id="${g.id}">Eliminar</button>
                    </td>
                </tr>`;

            const siguiente = data.gastos[i + 1];
            if (!siguiente || siguiente.fecha !== g.fecha) {
                const delDia = data.gastos.filter(x => x.fecha === g.fecha);
                if (delDia.length > 1) {
                    const subtotal = delDia.reduce((acc, x) => acc + Math.round(x.monto * 100), 0) / 100;
                    html += `
                        <tr class="fila-subtotal">
                            <td colspan="2">Subtotal ${formatearFecha(g.fecha)}</td>
                            <td class="num">${dinero(subtotal)}</td>
                            <td></td>
                        </tr>`;
                }
            }
        });
        tbody.innerHTML = html;
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="4" class="vacio">Error al cargar los gastos</td></tr>';
    }
}

function abrirModalGasto(gasto = null) {
    estadoGastos.editandoId = gasto ? gasto.id : null;

    document.getElementById('modal-gasto-titulo').textContent = gasto ? 'Editar gasto' : 'Nuevo gasto';
    document.getElementById('gasto-descripcion').value = gasto?.descripcion || '';
    document.getElementById('gasto-monto').value = gasto ? gasto.monto : '';
    document.getElementById('gasto-fecha').value = gasto?.fecha || hoyLocal();

    const error = document.getElementById('gasto-error');
    error.classList.add('hidden');
    error.textContent = '';

    document.getElementById('modal-gasto').classList.remove('hidden');
    document.getElementById('gasto-descripcion').focus();
}

function cerrarModalGasto() {
    document.getElementById('modal-gasto').classList.add('hidden');
    estadoGastos.editandoId = null;
}

async function guardarGasto(evento) {
    evento.preventDefault();

    const cuerpo = {
        descripcion: document.getElementById('gasto-descripcion').value,
        monto: document.getElementById('gasto-monto').value,
        fecha: document.getElementById('gasto-fecha').value
    };

    const editando = estadoGastos.editandoId !== null;
    const url = editando ? `/api/gastos/${estadoGastos.editandoId}` : '/api/gastos';
    const error = document.getElementById('gasto-error');

    try {
        const res = await fetch(url, {
            method: editando ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cuerpo)
        });
        const data = await res.json();

        if (!res.ok) {
            error.textContent = data.error || 'No se pudo guardar el gasto';
            error.classList.remove('hidden');
            return;
        }

        cerrarModalGasto();
        // Si el gasto es de otro mes, se muestra ese mes para que se vea lo que se cargó
        estadoGastos.mes = data.fecha.slice(0, 7);
        cargarGastos();
    } catch (e) {
        error.textContent = 'Error de conexión con el servidor';
        error.classList.remove('hidden');
    }
}

async function eliminarGasto(id) {
    const gasto = estadoGastos.lista.find(g => g.id === id);
    if (!gasto) return;

    if (!confirm(`¿Eliminar el gasto "${gasto.descripcion}" por ${dinero(gasto.monto)}?`)) return;

    try {
        const res = await fetch(`/api/gastos/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Error al eliminar');
        cargarGastos();
    } catch (error) {
        alert('No se pudo eliminar el gasto');
    }
}

// Eventos de gastos
document.getElementById('btn-nuevo-gasto').addEventListener('click', () => abrirModalGasto());
document.getElementById('btn-cancelar-gasto').addEventListener('click', cerrarModalGasto);
document.getElementById('form-gasto').addEventListener('submit', guardarGasto);

document.getElementById('modal-gasto').addEventListener('click', (e) => {
    if (e.target.id === 'modal-gasto') cerrarModalGasto();
});

document.getElementById('gastos-mes').addEventListener('change', (e) => {
    if (!e.target.value) return;
    estadoGastos.mes = e.target.value;
    cargarGastos();
});

document.getElementById('tabla-gastos').addEventListener('click', (e) => {
    const boton = e.target.closest('button[data-accion]');
    if (!boton) return;

    const id = parseInt(boton.dataset.id, 10);
    if (boton.dataset.accion === 'editar') {
        const gasto = estadoGastos.lista.find(g => g.id === id);
        if (gasto) abrirModalGasto(gasto);
    } else if (boton.dataset.accion === 'eliminar') {
        eliminarGasto(id);
    }
});



// ============================================================
// RESUMEN (cierre del día / período)
// ============================================================
function etiquetaMetodo(metodo) {
    const etiquetas = { efectivo: 'Efectivo', transferencia: 'Transferencia', otro: 'Otro' };
    return etiquetas[metodo] || metodo;
}

async function cargarResumen() {
    const inputDesde = document.getElementById('resumen-desde');
    const inputHasta = document.getElementById('resumen-hasta');
    if (!inputDesde.value) inputDesde.value = hoyLocal();
    if (!inputHasta.value) inputHasta.value = hoyLocal();

    const contenido = document.getElementById('resumen-contenido');
    const params = new URLSearchParams({ desde: inputDesde.value, hasta: inputHasta.value });

    try {
        const res = await fetch(`/api/resumen?${params}`);
        const d = await res.json();

        if (!res.ok) {
            contenido.innerHTML = `<p class="mensaje-error">${escaparHtml(d.error || 'No se pudo calcular el resumen')}</p>`;
            return;
        }

        const periodo = d.desde === d.hasta
            ? formatearFecha(d.desde)
            : `${formatearFecha(d.desde)} al ${formatearFecha(d.hasta)}`;

        const metodos = d.cobros.por_metodo.length
            ? d.cobros.por_metodo.map(m => `${etiquetaMetodo(m.metodo)}: ${dinero(m.monto)}`).join(' · ')
            : 'No hubo cobros en el período';

        // Margen = ganancia de lo vendido sobre el total vendido (si no hubo ventas, no se calcula)
        const margen = d.ventas.total_vendido > 0
            ? (d.ventas.ganancia_vendida / d.ventas.total_vendido) * 100
            : null;
        const textoMargen = margen === null
            ? '-'
            : `${margen.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`;

        contenido.innerHTML = `
            <p class="resumen-periodo">${periodo}</p>

            <div class="resumen-principal">
                <div class="resumen-tarjeta">
                    <span class="etiqueta">Total vendido</span>
                    <strong>${dinero(d.ventas.total_vendido)}</strong>
                    <span class="resumen-detalle">${d.ventas.cantidad} ${d.ventas.cantidad === 1 ? 'venta' : 'ventas'}</span>
                </div>
                <div class="resumen-tarjeta">
                    <span class="etiqueta">Total cobrado</span>
                    <strong>${dinero(d.cobros.total_cobrado)}</strong>
                    <span class="resumen-detalle">${d.cobros.cantidad} ${d.cobros.cantidad === 1 ? 'pago' : 'pagos'}</span>
                </div>
            </div>
            <p class="nota-resumen">${metodos}</p>

            <h4 class="subtitulo">Rentabilidad de las ventas</h4>
            <div class="venta-totales">
                <div><span class="etiqueta">Costo</span><strong>${dinero(d.ventas.total_costo)}</strong></div>
                <div><span class="etiqueta">Ganancia bruta</span><strong>${dinero(d.ventas.ganancia_vendida)}</strong></div>
                <div><span class="etiqueta">Margen bruto</span><strong>${textoMargen}</strong></div>
            </div>
            <p class="nota-resumen">Ganancia de lo vendido en el período, antes de descontar gastos. El margen indica qué parte de cada peso vendido es ganancia.</p>

            <h4 class="subtitulo">Resultado de cobros y gastos</h4>
            <div class="venta-totales resumen-real ${d.ganancia_real < 0 ? 'negativo' : ''}">
                <div><span class="etiqueta">Ganancia cobrada</span><strong>${dinero(d.cobros.ganancia_cobrada)}</strong></div>
                <div><span class="etiqueta">Gastos registrados (${d.gastos.cantidad})</span><strong>- ${dinero(d.gastos.total)}</strong></div>
                <div><span class="etiqueta">Saldo del período</span><strong>${dinero(d.ganancia_real)}</strong></div>
            </div>
            <p class="nota-resumen">Es la ganancia de lo cobrado menos los gastos registrados. No significa necesariamente que ese dinero esté disponible en caja. Los gastos se cuentan desde que se registran, aunque todavía no se hayan pagado. Si una venta tiene un 40% de ganancia y el cliente pagó $1.000, se cuentan $400 de ganancia.</p>

                        <h4 class="subtitulo">Deuda total de clientes</h4>
            <div class="venta-totales venta-cobranza">
                <div><span class="etiqueta">Pendiente de cobro</span><strong>${dinero(d.deuda.total)}</strong></div>
                <div><span class="etiqueta">Deuda vencida</span><strong>${d.deuda.vencido > 0 ? `<span class="atraso">${dinero(d.deuda.vencido)}</span>` : dinero(0)}</strong></div>
                <div><span class="etiqueta">Clientes que deben</span><strong>${d.deuda.clientes}</strong></div>
                <div><span class="etiqueta">Ventas con saldo</span><strong>${d.deuda.ventas}</strong></div>
            </div>
            <p class="nota-resumen">Saldo pendiente de todas las ventas activas, a la fecha de hoy (no depende del período elegido).</p>
            <button type="button" id="btn-ver-deudores" class="btn-secundario">Consultar deudores</button>
        `;
    } catch (error) {
        contenido.innerHTML = '<p class="mensaje-error">Error al cargar el resumen</p>';
    }
}

// Eventos del resumen
['resumen-desde', 'resumen-hasta'].forEach(id => {
    document.getElementById(id).addEventListener('change', cargarResumen);
});

document.getElementById('btn-resumen-hoy').addEventListener('click', () => {
    document.getElementById('resumen-desde').value = hoyLocal();
    document.getElementById('resumen-hasta').value = hoyLocal();
    cargarResumen();
});

document.getElementById('btn-resumen-mes').addEventListener('click', () => {
    const hoy = hoyLocal();
    document.getElementById('resumen-desde').value = `${hoy.slice(0, 8)}01`;
    document.getElementById('resumen-hasta').value = hoy;
    cargarResumen();
});

// "Ver quién debe": lleva a Cobros y baja hasta el listado de deudores
document.getElementById('resumen-contenido').addEventListener('click', async (e) => {
    if (!e.target.closest('#btn-ver-deudores')) return;
    await mostrarPanel('cobros');
    document.getElementById('cobros-deudores').closest('.bloque-cobros').scrollIntoView({ behavior: 'smooth' });
});

// Inicio es el panel que se ve al abrir el sistema
cargarResumen();

// ============================================================
// REMITO (PDF)
// ============================================================
function abrirRemito(id) {
    window.open(`/api/ventas/${id}/remito`, '_blank');
}

document.getElementById('btn-remito-detalle').addEventListener('click', () => {
    if (ventaDetalleActual) abrirRemito(ventaDetalleActual);
});



// ============================================================
// PROVEEDORES Y COMPRAS
// ============================================================
const estadoProveedores = {
    lista: [],
    editandoId: null,
    proveedorActual: null, // proveedor cuyas compras se están viendo
    compras: [],
    editandoCompraId: null
};

async function cargarProveedores() {
    const tbody = document.getElementById('tabla-proveedores');
    try {
        const res = await fetch('/api/proveedores');
        if (!res.ok) throw new Error('Error al cargar');
        const data = await res.json();

        estadoProveedores.lista = data.proveedores;
        document.getElementById('proveedores-cantidad').textContent = data.proveedores.length;
        document.getElementById('proveedores-pendiente').textContent = dinero(data.total_pendiente);

        if (data.proveedores.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" class="vacio">Todavía no hay proveedores cargados</td></tr>';
            return;
        }

        tbody.innerHTML = data.proveedores.map(p => `
            <tr>
                <td>${escaparHtml(p.nombre)}</td>
                <td>${escaparHtml(p.telefono || '-')}</td>
                <td class="num">${p.cantidad_compras}</td>
                <td class="num">${dinero(p.total_comprado)}</td>
                <td class="num">${p.pendiente_pago > 0 ? `<span class="atraso">${dinero(p.pendiente_pago)}</span>` : dinero(0)}</td>
                <td>${p.ultima_compra ? formatearFecha(p.ultima_compra) : '-'}</td>
                <td class="acciones">
                    <button class="btn-link" data-accion="compras" data-id="${p.id}">Compras</button>
                    <button class="btn-link" data-accion="editar" data-id="${p.id}">Editar</button>
                    <button class="btn-link peligro" data-accion="eliminar" data-id="${p.id}">Eliminar</button>
                </td>
            </tr>
        `).join('');
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="7" class="vacio">Error al cargar los proveedores</td></tr>';
    }
}

// ---------- Alta / edición de proveedor ----------
function abrirModalProveedor(proveedor = null) {
    estadoProveedores.editandoId = proveedor ? proveedor.id : null;

    document.getElementById('modal-proveedor-titulo').textContent = proveedor ? 'Editar proveedor' : 'Nuevo proveedor';
    document.getElementById('proveedor-nombre').value = proveedor?.nombre || '';
    document.getElementById('proveedor-telefono').value = proveedor?.telefono || '';
    document.getElementById('proveedor-direccion').value = proveedor?.direccion || '';
    document.getElementById('proveedor-notas').value = proveedor?.notas || '';

    const error = document.getElementById('proveedor-error');
    error.classList.add('hidden');
    error.textContent = '';

    document.getElementById('modal-proveedor').classList.remove('hidden');
    document.getElementById('proveedor-nombre').focus();
}

function cerrarModalProveedor() {
    document.getElementById('modal-proveedor').classList.add('hidden');
    estadoProveedores.editandoId = null;
}

async function guardarProveedor(evento) {
    evento.preventDefault();

    const cuerpo = {
        nombre: document.getElementById('proveedor-nombre').value,
        telefono: document.getElementById('proveedor-telefono').value,
        direccion: document.getElementById('proveedor-direccion').value,
        notas: document.getElementById('proveedor-notas').value
    };

    const editando = estadoProveedores.editandoId !== null;
    const url = editando ? `/api/proveedores/${estadoProveedores.editandoId}` : '/api/proveedores';
    const error = document.getElementById('proveedor-error');

    try {
        const res = await fetch(url, {
            method: editando ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cuerpo)
        });
        const data = await res.json();

        if (!res.ok) {
            error.textContent = data.error || 'No se pudo guardar el proveedor';
            error.classList.remove('hidden');
            return;
        }

        cerrarModalProveedor();
        cargarProveedores();
    } catch (e) {
        error.textContent = 'Error de conexión con el servidor';
        error.classList.remove('hidden');
    }
}

async function eliminarProveedor(id) {
    const proveedor = estadoProveedores.lista.find(p => p.id === id);
    if (!proveedor) return;

    let mensaje = `¿Eliminar al proveedor "${proveedor.nombre}"?`;
    if (proveedor.pendiente_pago > 0) {
        mensaje += `\n\nOjo: tiene ${dinero(proveedor.pendiente_pago)} pendientes de pago.`;
    }
    if (!confirm(mensaje)) return;

    try {
        const res = await fetch(`/api/proveedores/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Error al eliminar');
        cargarProveedores();
    } catch (error) {
        alert('No se pudo eliminar el proveedor');
    }
}

// ---------- Compras de un proveedor ----------
async function cargarComprasProveedor() {
    const proveedor = estadoProveedores.proveedorActual;
    if (!proveedor) return;

    const tbody = document.getElementById('tabla-compras');
    try {
        const res = await fetch(`/api/proveedores/${proveedor.id}/compras`);
        if (!res.ok) throw new Error('Error al cargar');
        const data = await res.json();

        estadoProveedores.compras = data.compras;
        document.getElementById('compras-total').textContent = dinero(data.total);
        document.getElementById('compras-pendiente').textContent = dinero(data.pendiente);

        if (data.compras.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="vacio">Todavía no hay compras a este proveedor</td></tr>';
            return;
        }

        tbody.innerHTML = data.compras.map(c => `
            <tr>
                <td>${formatearFecha(c.fecha)}</td>
                <td>${escaparHtml(c.descripcion)}${c.observaciones ? `<br><small class="detalle-obs">${escaparHtml(c.observaciones)}</small>` : ''}</td>
                <td class="num">${dinero(c.monto)}</td>
                <td><span class="badge ${c.pagada ? '' : 'por-pagar'}">${c.pagada ? 'Pagada' : 'Pendiente'}</span></td>
                <td class="acciones">
                    <button class="btn-link" data-accion="${c.pagada ? 'desmarcar' : 'pagar'}" data-id="${c.id}">${c.pagada ? 'Marcar pendiente' : 'Marcar pagada'}</button>
                    <button class="btn-link" data-accion="editar" data-id="${c.id}">Editar</button>
                    <button class="btn-link peligro" data-accion="eliminar" data-id="${c.id}">Eliminar</button>
                </td>
            </tr>
        `).join('');
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="5" class="vacio">Error al cargar las compras</td></tr>';
    }
}

function abrirComprasProveedor(id) {
    const proveedor = estadoProveedores.lista.find(p => p.id === id);
    if (!proveedor) return;

    estadoProveedores.proveedorActual = proveedor;
    document.getElementById('modal-compras-titulo').textContent = `Compras a ${proveedor.nombre}`;
    document.getElementById('tabla-compras').innerHTML = '<tr><td colspan="5" class="vacio">Cargando...</td></tr>';
    document.getElementById('modal-compras').classList.remove('hidden');
    cargarComprasProveedor();
}

function cerrarComprasProveedor() {
    document.getElementById('modal-compras').classList.add('hidden');
    estadoProveedores.proveedorActual = null;
    cargarProveedores(); // refresca totales de la tabla principal
}

// ---------- Alta / edición de compra ----------
function abrirModalCompra(compra = null) {
    estadoProveedores.editandoCompraId = compra ? compra.id : null;

    document.getElementById('modal-compra-titulo').textContent = compra ? 'Editar compra' : 'Nueva compra';
    document.getElementById('compra-descripcion').value = compra?.descripcion || '';
    document.getElementById('compra-monto').value = compra ? compra.monto : '';
    document.getElementById('compra-fecha').value = compra?.fecha || hoyLocal();
    document.getElementById('compra-pagada').checked = compra ? compra.pagada : true;
    document.getElementById('compra-observaciones').value = compra?.observaciones || '';

    const error = document.getElementById('compra-error');
    error.classList.add('hidden');
    error.textContent = '';

    document.getElementById('modal-compra').classList.remove('hidden');
    document.getElementById('compra-descripcion').focus();
}

function cerrarModalCompra() {
    document.getElementById('modal-compra').classList.add('hidden');
    estadoProveedores.editandoCompraId = null;
}

async function guardarCompra(evento) {
    evento.preventDefault();
    if (!estadoProveedores.proveedorActual) return;

    const cuerpo = {
        proveedor_id: estadoProveedores.proveedorActual.id,
        descripcion: document.getElementById('compra-descripcion').value,
        monto: document.getElementById('compra-monto').value,
        fecha: document.getElementById('compra-fecha').value,
        pagada: document.getElementById('compra-pagada').checked,
        observaciones: document.getElementById('compra-observaciones').value
    };

    const editando = estadoProveedores.editandoCompraId !== null;
    const url = editando ? `/api/compras/${estadoProveedores.editandoCompraId}` : '/api/compras';
    const error = document.getElementById('compra-error');

    try {
        const res = await fetch(url, {
            method: editando ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cuerpo)
        });
        const data = await res.json();

        if (!res.ok) {
            error.textContent = data.error || 'No se pudo guardar la compra';
            error.classList.remove('hidden');
            return;
        }

        cerrarModalCompra();
        cargarComprasProveedor();
    } catch (e) {
        error.textContent = 'Error de conexión con el servidor';
        error.classList.remove('hidden');
    }
}

async function cambiarPagadaCompra(id, pagada) {
    try {
        const res = await fetch(`/api/compras/${id}/pagada`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pagada })
        });
        if (!res.ok) throw new Error('Error al actualizar');
        cargarComprasProveedor();
    } catch (error) {
        alert('No se pudo actualizar la compra');
    }
}

async function eliminarCompra(id) {
    const compra = estadoProveedores.compras.find(c => c.id === id);
    if (!compra) return;

    if (!confirm(`¿Eliminar la compra "${compra.descripcion}" por ${dinero(compra.monto)}?`)) return;

    try {
        const res = await fetch(`/api/compras/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Error al eliminar');
        cargarComprasProveedor();
    } catch (error) {
        alert('No se pudo eliminar la compra');
    }
}

// Eventos de proveedores
document.getElementById('btn-nuevo-proveedor').addEventListener('click', () => abrirModalProveedor());
document.getElementById('btn-cancelar-proveedor').addEventListener('click', cerrarModalProveedor);
document.getElementById('form-proveedor').addEventListener('submit', guardarProveedor);
document.getElementById('modal-proveedor').addEventListener('click', (e) => {
    if (e.target.id === 'modal-proveedor') cerrarModalProveedor();
});

document.getElementById('tabla-proveedores').addEventListener('click', (e) => {
    const boton = e.target.closest('button[data-accion]');
    if (!boton) return;

    const id = parseInt(boton.dataset.id, 10);
    if (boton.dataset.accion === 'compras') abrirComprasProveedor(id);
    else if (boton.dataset.accion === 'editar') {
        const proveedor = estadoProveedores.lista.find(p => p.id === id);
        if (proveedor) abrirModalProveedor(proveedor);
    } else if (boton.dataset.accion === 'eliminar') eliminarProveedor(id);
});

// Eventos de compras
document.getElementById('btn-cerrar-compras').addEventListener('click', cerrarComprasProveedor);
document.getElementById('modal-compras').addEventListener('click', (e) => {
    if (e.target.id === 'modal-compras') cerrarComprasProveedor();
});
document.getElementById('btn-nueva-compra').addEventListener('click', () => abrirModalCompra());
document.getElementById('btn-cancelar-compra').addEventListener('click', cerrarModalCompra);
document.getElementById('form-compra').addEventListener('submit', guardarCompra);
document.getElementById('modal-compra').addEventListener('click', (e) => {
    if (e.target.id === 'modal-compra') cerrarModalCompra();
});

document.getElementById('tabla-compras').addEventListener('click', (e) => {
    const boton = e.target.closest('button[data-accion]');
    if (!boton) return;

    const id = parseInt(boton.dataset.id, 10);
    if (boton.dataset.accion === 'pagar') cambiarPagadaCompra(id, true);
    else if (boton.dataset.accion === 'desmarcar') cambiarPagadaCompra(id, false);
    else if (boton.dataset.accion === 'editar') {
        const compra = estadoProveedores.compras.find(c => c.id === id);
        if (compra) abrirModalCompra(compra);
    } else if (boton.dataset.accion === 'eliminar') eliminarCompra(id);
});



// ============================================================
// COPIAS DE SEGURIDAD
// ============================================================
function formatearTamano(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString('es-AR', { maximumFractionDigits: 1 })} KB`;
    return `${(bytes / 1024 / 1024).toLocaleString('es-AR', { maximumFractionDigits: 1 })} MB`;
}

async function cargarBackups() {
    const tbody = document.getElementById('tabla-backups');
    try {
        const res = await fetch('/api/backups');
        if (!res.ok) throw new Error('Error al cargar');
        const data = await res.json();

        actualizarEstadoBackups(data);
        document.getElementById('backups-info').textContent =
            `Se hace una copia automática cuando pasan más de ${data.cada_horas} horas desde la última, y se guardan las últimas ${data.maximo}. ` +
            `Podés descargar cualquiera para guardarla aparte.`;

        if (data.backups.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" class="vacio">Todavía no hay copias. Tocá "Hacer copia ahora".</td></tr>';
            return;
        }

        tbody.innerHTML = data.backups.map(b => `
            <tr>
                <td>${formatearFecha(b.fecha)}</td>
                <td>${b.hora}</td>
                <td class="num">${formatearTamano(b.tamano_bytes)}</td>
                <td class="acciones">
                    <a class="btn-link" href="/api/backups/${encodeURIComponent(b.nombre)}/descargar">Descargar</a>
                    <button class="btn-link peligro" data-accion="restaurar" data-nombre="${escaparHtml(b.nombre)}" data-fecha="${b.fecha}" data-hora="${b.hora}">Restaurar</button>
                </td>
            </tr>
        `).join('');
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="4" class="vacio">Error al cargar las copias</td></tr>';
    }
}

async function hacerBackup() {
    const boton = document.getElementById('btn-hacer-backup');
    boton.disabled = true;
    boton.textContent = 'Haciendo copia...';

    try {
        const res = await fetch('/api/backups', { method: 'POST' });
        const data = await res.json();
        if (!res.ok) {
            alert(data.error || 'No se pudo hacer la copia');
        }
        cargarBackups();
    } catch (error) {
        alert('Error de conexión con el servidor');
    } finally {
        boton.disabled = false;
        boton.textContent = 'Hacer copia ahora';
    }
}

document.getElementById('btn-hacer-backup').addEventListener('click', hacerBackup);



// ---------- Estado de las copias y restauración ----------
function textoHace(ms) {
    const horas = Math.floor(ms / 3600000);
    if (horas < 1) return 'hace menos de 1 hora';
    if (horas < 24) return `hace ${horas} ${horas === 1 ? 'hora' : 'horas'}`;
    const dias = Math.floor(horas / 24);
    return `hace ${dias} ${dias === 1 ? 'día' : 'días'}`;
}

function actualizarEstadoBackups(data) {
    const aviso = document.getElementById('backups-estado');

    if (data.backups.length === 0) {
        aviso.className = 'aviso alerta';
        aviso.textContent = 'Todavía no hay ninguna copia de seguridad.';
        return;
    }

    const ultima = data.backups[0]; // la lista viene con la más nueva primero
    const edadMs = Date.now() - ultima.creado_ms;

    if (edadMs > 36 * 3600000) {
        aviso.className = 'aviso alerta';
        aviso.textContent = `¡Atención! La última copia es ${textoHace(edadMs)}. Tocá "Hacer copia ahora".`;
    } else {
        aviso.className = 'aviso';
        aviso.textContent = `Copias al día. Última copia ${textoHace(edadMs)} (${formatearFecha(ultima.fecha)} a las ${ultima.hora}).`;
    }
}

let backupARestaurar = null;
let restaurando = false;

function abrirModalRestaurar(nombre, fecha, hora) {
    backupARestaurar = nombre;
    document.querySelector('#restaurar-detalle strong').textContent =
        `Copia del ${formatearFecha(fecha)} a las ${hora}`;
    document.getElementById('restaurar-confirmacion').value = '';
    document.getElementById('btn-confirmar-restaurar').disabled = true;

    const error = document.getElementById('restaurar-error');
    error.classList.add('hidden');
    error.textContent = '';

    document.getElementById('modal-restaurar').classList.remove('hidden');
    document.getElementById('restaurar-confirmacion').focus();
}

function cerrarModalRestaurar() {
    if (restaurando) return;
    document.getElementById('modal-restaurar').classList.add('hidden');
    backupARestaurar = null;
}

async function confirmarRestaurar() {
    if (!backupARestaurar || restaurando) return;

    const botonConfirmar = document.getElementById('btn-confirmar-restaurar');
    const botonCancelar = document.getElementById('btn-cancelar-restaurar');
    const error = document.getElementById('restaurar-error');

    restaurando = true;
    botonConfirmar.disabled = true;
    botonCancelar.disabled = true;
    botonConfirmar.textContent = 'Restaurando... no cierres esta ventana';
    error.classList.add('hidden');

    try {
        const res = await fetch(`/api/backups/${encodeURIComponent(backupARestaurar)}/restaurar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ confirmacion: document.getElementById('restaurar-confirmacion').value.trim() })
        });
        const data = await res.json();

        if (!res.ok) {
            error.textContent = data.error || 'No se pudo restaurar la copia';
            error.classList.remove('hidden');
            return;
        }

        alert(`Restauración completa.\n\nAntes de restaurar se guardó una copia del estado anterior (${data.copia_previa}).`);
        location.reload();
    } catch (e) {
        error.textContent = 'Error de conexión con el servidor';
        error.classList.remove('hidden');
    } finally {
        restaurando = false;
        botonCancelar.disabled = false;
        botonConfirmar.textContent = 'Restaurar';
        botonConfirmar.disabled = document.getElementById('restaurar-confirmacion').value.trim() !== 'RESTAURAR';
    }
}

document.getElementById('tabla-backups').addEventListener('click', (e) => {
    const boton = e.target.closest('button[data-accion="restaurar"]');
    if (!boton) return;
    abrirModalRestaurar(boton.dataset.nombre, boton.dataset.fecha, boton.dataset.hora);
});

document.getElementById('restaurar-confirmacion').addEventListener('input', (e) => {
    document.getElementById('btn-confirmar-restaurar').disabled = e.target.value.trim() !== 'RESTAURAR';
});

document.getElementById('btn-cancelar-restaurar').addEventListener('click', cerrarModalRestaurar);
document.getElementById('btn-confirmar-restaurar').addEventListener('click', confirmarRestaurar);



// ============================================================
// ESTADO DE CUENTA DEL CLIENTE (dentro de Clientes)
// ============================================================
const estadoCuenta = { clienteId: null };

const FRECUENCIAS_TEXTO = { semanal: 'semanales', quincenal: 'quincenales', mensual: 'mensuales' };

function elementosListaClientes() {
    return document.querySelectorAll('#panel-clientes > .panel-encabezado, #panel-clientes > .tarjeta');
}

function cerrarCuentaCliente() {
    estadoCuenta.clienteId = null;
    document.getElementById('cuenta-cliente').classList.add('hidden');
    elementosListaClientes().forEach(el => el.classList.remove('hidden'));
}

async function abrirCuentaCliente(id) {
    estadoCuenta.clienteId = id;
    elementosListaClientes().forEach(el => el.classList.add('hidden'));
    document.getElementById('cuenta-cliente').classList.remove('hidden');
    document.getElementById('cuenta-contenido').innerHTML = '<p class="vacio-simple">Cargando...</p>';
    await cargarCuentaCliente();
}

function textoEstadoCuotaCuenta(c) {
    if (c.vencida) return `<span class="atraso">Vencida (${textoDias(c.dias_atraso)})</span>`;
    if (c.parcial) return 'Pagada en parte';
    return 'Pendiente';
}

async function cargarCuentaCliente() {
    const id = estadoCuenta.clienteId;
    if (!id) return;

    const contenido = document.getElementById('cuenta-contenido');
    try {
        const res = await fetch(`/api/cuentas/cliente/${id}`);
        const d = await res.json();

        if (!res.ok) {
            contenido.innerHTML = `<p class="mensaje-error">${escaparHtml(d.error || 'No se pudo cargar el estado de cuenta')}</p>`;
            return;
        }

        document.getElementById('cuenta-titulo').textContent = `Estado de cuenta - ${d.cliente.nombre}`;

        const datosCliente = [];
        if (d.cliente.dni) datosCliente.push(`DNI: ${d.cliente.dni}`);
        if (d.cliente.telefono) datosCliente.push(`Tel: ${d.cliente.telefono}`);
        if (d.cliente.direccion) datosCliente.push(d.cliente.direccion);

        const r = d.resumen;

        if (r.cantidad_ventas === 0) {
            contenido.innerHTML = `
                <div class="tarjeta">
                    <p class="nota-resumen">${escaparHtml(datosCliente.join(' · '))}</p>
                    <p class="vacio-simple">Este cliente todavía no tiene compras.</p>
                </div>`;
            return;
        }

        // ---- Cuotas pendientes ----
        const filasCuotas = d.cuotas_pendientes.map(c => `
            <tr>
                <td>Venta #${c.venta_id} (cuota ${c.numero}/${c.total_cuotas})</td>
                <td>${formatearFecha(c.vencimiento)}</td>
                <td class="num">${dinero(c.saldo)}</td>
                <td>${textoEstadoCuotaCuenta(c)}</td>
            </tr>
        `).join('');

        const tablaCuotas = d.cuotas_pendientes.length === 0
            ? '<p class="vacio-simple">No tiene cuotas pendientes. ¡Está al día!</p>'
            : `<table class="tabla">
                <thead>
                <tr><th>Venta</th><th>Vence</th><th class="num">Saldo</th><th>Estado</th></tr>
                </thead>
                <tbody>${filasCuotas}</tbody>
               </table>`;

        // ---- Compras ----
        const filasVentas = d.ventas.map(v => {
            const detalle = v.items.map(i => `${i.cantidad} × ${escaparHtml(i.descripcion)}`).join(', ');
            const plan = v.cantidad_cuotas === 1
                ? 'Pago único'
                : `${v.cantidad_cuotas} cuotas ${FRECUENCIAS_TEXTO[v.frecuencia] || ''}`;
            return `
                <tr>
                    <td>${formatearFecha(v.fecha)}</td>
                    <td>N° ${String(v.id).padStart(8, '0')}</td>
                    <td>${detalle}<br><small class="detalle-obs">${plan}</small></td>
                    <td class="num">${dinero(v.total_venta)}</td>
                    <td class="num">${dinero(v.total_pagado)}</td>
                    <td class="num">${v.saldo > 0 ? `<span class="atraso">${dinero(v.saldo)}</span>` : dinero(0)}</td>
                    <td class="acciones"><button class="btn-link" data-accion="ver-venta" data-id="${v.id}">Ver / cobrar</button></td>
                </tr>`;
        }).join('');

        // ---- Pagos ----
        const filasPagos = d.pagos.map(p => `
            <tr>
                <td>${formatearFecha(p.fecha)}</td>
                <td>Venta #${p.venta_id}</td>
                <td>${etiquetaMetodo(p.metodo)}</td>
                <td class="num">${dinero(p.monto)}</td>
            </tr>
        `).join('');

        const tablaPagos = d.pagos.length === 0
            ? '<p class="vacio-simple">Todavía no hizo ningún pago.</p>'
            : `<table class="tabla">
                <thead>
                <tr><th>Fecha</th><th>Venta</th><th>Forma de pago</th><th class="num">Monto</th></tr>
                </thead>
                <tbody>${filasPagos}</tbody>
               </table>`;

        contenido.innerHTML = `
            <div class="tarjeta">
                <p class="nota-resumen">${escaparHtml(datosCliente.join(' · '))}</p>
                <div class="venta-totales">
                    <div><span class="etiqueta">Total comprado (${r.cantidad_ventas} ${r.cantidad_ventas === 1 ? 'venta' : 'ventas'})</span><strong>${dinero(r.total_comprado)}</strong></div>
                    <div><span class="etiqueta">Pagado</span><strong>${dinero(r.total_pagado)}</strong></div>
                    <div><span class="etiqueta">Debe</span><strong>${dinero(r.debe)}</strong></div>
                    <div><span class="etiqueta">Vencido</span><strong>${r.vencido > 0 ? `<span class="atraso">${dinero(r.vencido)}</span>` : dinero(0)}</strong></div>
                </div>
                <p class="nota-resumen">${r.dias_atraso > 0 ? `Mayor atraso: ${textoDias(r.dias_atraso)}` : 'Sin atrasos'}</p>
            </div>

            <div class="tarjeta bloque-cobros">
                <h3 class="bloque-titulo">Cuotas pendientes</h3>
                <div class="tabla-contenedor">${tablaCuotas}</div>
            </div>

            <div class="tarjeta bloque-cobros">
                <h3 class="bloque-titulo">Compras</h3>
                <div class="tabla-contenedor">
                    <table class="tabla">
                        <thead>
                        <tr>
                            <th>Fecha</th>
                            <th>Remito</th>
                            <th>Qué compró</th>
                            <th class="num">Total</th>
                            <th class="num">Pagado</th>
                            <th class="num">Saldo</th>
                            <th></th>
                        </tr>
                        </thead>
                        <tbody>${filasVentas}</tbody>
                    </table>
                </div>
            </div>

            <div class="tarjeta bloque-cobros">
                <h3 class="bloque-titulo">Pagos recibidos</h3>
                <div class="tabla-contenedor">${tablaPagos}</div>
            </div>
        `;
    } catch (error) {
        contenido.innerHTML = '<p class="mensaje-error">Error al cargar el estado de cuenta</p>';
    }
}

// Eventos del estado de cuenta
document.getElementById('tabla-clientes').addEventListener('click', (e) => {
    const boton = e.target.closest('button[data-accion="cuenta"]');
    if (boton) abrirCuentaCliente(parseInt(boton.dataset.id, 10));
});

document.getElementById('btn-volver-clientes').addEventListener('click', cerrarCuentaCliente);

document.getElementById('cuenta-contenido').addEventListener('click', (e) => {
    const boton = e.target.closest('button[data-accion="ver-venta"]');
    if (boton) abrirDetalleVenta(parseInt(boton.dataset.id, 10));
});

// Al cerrar el detalle de una venta se refresca la cuenta (puede haber un pago nuevo)
function refrescarCuentaSiCorresponde() {
    if (estadoCuenta.clienteId && document.getElementById('panel-clientes').classList.contains('active')) {
        cargarCuentaCliente();
    }
}
document.getElementById('btn-cerrar-detalle-venta').addEventListener('click', refrescarCuentaSiCorresponde);
document.getElementById('modal-detalle-venta').addEventListener('click', (e) => {
    if (e.target.id === 'modal-detalle-venta') refrescarCuentaSiCorresponde();
});