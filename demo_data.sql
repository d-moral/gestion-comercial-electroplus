-- ELECTROPLUS: datos de demostracion
-- IMPORTANTE: este script BORRA los registros existentes de las tablas del sistema.
-- Ejecutar solamente en una base de prueba/demo, nunca en la base real del comercio.
-- Las fechas se calculan respecto de CURRENT_DATE para que agenda y vencimientos
-- sigan siendo demostrables aunque se importe en otra fecha.

SET client_encoding = 'UTF8';

BEGIN;

TRUNCATE TABLE pagos, cuotas, venta_items, ventas, gastos, compras, proveedores, clientes
RESTART IDENTITY CASCADE;

-- CLIENTES
INSERT INTO clientes (id, nombre, dni, telefono, direccion, notas, activo) VALUES
(1, 'Juan Pérez', '30111222', '11-4567-1001', 'Av. San Martín 125, San Vicente', 'Cliente frecuente. Prefiere pagos semanales.', TRUE),
(2, 'María González', '28999888', '11-4567-1002', 'Belgrano 340, Alejandro Korn', 'Coordinar cobros por la tarde.', TRUE),
(3, 'Carlos Rodríguez', '33555444', '11-4567-1003', 'Mitre 820, Guernica', 'Tiene dos compras registradas.', TRUE),
(4, 'Sofía Fernández', '36777888', '11-4567-1004', 'Rivadavia 215, San Vicente', 'Cuenta al día.', TRUE),
(5, 'Pedro López', '31222333', '11-4567-1005', 'Italia 560, Glew', 'Compra de artículos para el hogar.', TRUE),
(6, 'Ana Martínez', '34888999', '11-4567-1006', 'Sarmiento 90, Guernica', 'Plan quincenal.', TRUE),
(7, 'Lucía Díaz', '32123456', '11-4567-1007', '25 de Mayo 145, San Vicente', 'Venta reciente.', TRUE),
(8, 'Diego Romero', '30987654', '11-4567-1008', 'Moreno 710, Alejandro Korn', 'Tiene una cuota próxima a vencer.', TRUE),
(9, 'Elena Torres', '35444555', '11-4567-1009', 'Laprida 430, Guernica', 'Cliente con venta anulada de ejemplo.', TRUE),
(10, 'Miguel Sánchez', '27888777', '11-4567-1010', 'French 155, Glew', 'Sin deuda pendiente.', TRUE),
(11, 'Carolina Ruiz', '36999111', '11-4567-1011', 'Alsina 600, San Vicente', 'Cliente incorporado para mostrar búsqueda.', TRUE),
(12, 'Roberto Gómez', '29888776', '11-4567-1012', 'Lavalle 275, Guernica', 'Registro inactivo de demostración.', FALSE);
SELECT setval(pg_get_serial_sequence('clientes','id'), (SELECT MAX(id) FROM clientes));

-- PROVEEDORES
INSERT INTO proveedores (id, nombre, telefono, direccion, notas, activo) VALUES
(1, 'Distribuidora del Sur', '11-4300-2001', 'Ruta 210 km 45, Guernica', 'Electrodomésticos y pequeños aparatos.', TRUE),
(2, 'Mayorista Hogar S.A.', '11-4300-2002', 'Parque Industrial, Burzaco', 'Artículos para el hogar.', TRUE),
(3, 'Comercial La Plata', '221-440-3003', 'Av. 44 1200, La Plata', 'Muebles y colchones.', TRUE),
(4, 'Tecnología Oeste', '11-4300-2004', 'Morón 850, Morón', 'Audio y tecnología.', TRUE),
(5, 'Proveedor Inactivo Demo', '11-4300-2005', 'Depósito central', 'Registro inactivo para mostrar estados.', FALSE);
SELECT setval(pg_get_serial_sequence('proveedores','id'), (SELECT MAX(id) FROM proveedores));

-- COMPRAS: se incluyen pagadas y pendientes.
INSERT INTO compras (id, proveedor_id, fecha, descripcion, monto, pagada, observaciones) VALUES
(1, 1, CURRENT_DATE - 18, 'Lote de ventiladores y pavas eléctricas', 385000, TRUE, 'Compra abonada por transferencia.'),
(2, 2, CURRENT_DATE - 12, 'Artículos de cocina y pequeños electrodomésticos', 246500, FALSE, 'Saldo pendiente con el proveedor.'),
(3, 3, CURRENT_DATE - 7, 'Colchones y mesas auxiliares', 512000, TRUE, 'Mercadería recibida.'),
(4, 4, CURRENT_DATE - 2, 'Parlantes y accesorios de audio', 178900, FALSE, 'Pendiente de pago.'),
(5, 1, CURRENT_DATE, 'Reposición de pavas eléctricas', 92500, TRUE, 'Reposición de stock.');
SELECT setval(pg_get_serial_sequence('compras','id'), (SELECT MAX(id) FROM compras));

-- GASTOS: varios días del mes para demostrar agrupación y subtotal diario.
INSERT INTO gastos (id, descripcion, monto, fecha) VALUES
(1, 'Alquiler del local', 280000, date_trunc('month', CURRENT_DATE)::date + 1),
(2, 'Electricidad', 48500, date_trunc('month', CURRENT_DATE)::date + 2),
(3, 'Internet y teléfono', 21900, date_trunc('month', CURRENT_DATE)::date + 2),
(4, 'Combustible y reparto', 32500, date_trunc('month', CURRENT_DATE)::date + 5),
(5, 'Limpieza del local', 14800, date_trunc('month', CURRENT_DATE)::date + 8),
(6, 'Flete de mercadería', 27500, date_trunc('month', CURRENT_DATE)::date + 10),
(7, 'Reparación de exhibidor', 36000, date_trunc('month', CURRENT_DATE)::date + 12),
(8, 'Papelería y administración', 9200, CURRENT_DATE);

-- VENTAS ACTIVAS Y UNA ANULADA.
-- Los totales de costo/venta coinciden con el detalle de artículos.
INSERT INTO ventas (id, cliente_id, fecha, observaciones, total_costo, total_venta, estado, frecuencia) VALUES
(1, 1, CURRENT_DATE - 42, 'Combo de electrodomésticos. Plan semanal.', 80000, 120000, 'activa', 'semanal'),
(2, 2, CURRENT_DATE - 24, 'Compra de cocina. Plan quincenal.', 55000, 85000, 'activa', 'quincenal'),
(3, 3, CURRENT_DATE - 75, 'Equipamiento para el hogar. Plan mensual.', 165000, 240000, 'activa', 'mensual'),
(4, 4, CURRENT_DATE - 45, 'Venta cancelada completamente.', 40000, 60000, 'activa', 'mensual'),
(5, 5, CURRENT_DATE - 14, 'Compra de artículos varios. Plan semanal.', 100000, 150000, 'activa', 'semanal'),
(6, 6, CURRENT_DATE - 5, 'Plan de pagos quincenal.', 60000, 95000, 'activa', 'quincenal'),
(7, 7, CURRENT_DATE - 1, 'Venta reciente con primer vencimiento hoy.', 42000, 68000, 'activa', 'mensual'),
(8, 8, CURRENT_DATE - 9, 'Compra con vencimiento dentro de la semana.', 72000, 110000, 'activa', 'mensual'),
(9, 9, CURRENT_DATE - 20, 'Venta anulada de demostración.', 30000, 45000, 'anulada', 'mensual'),
(10, 10, CURRENT_DATE - 60, 'Venta saldada para mostrar cuenta sin deuda.', 50000, 78000, 'activa', 'mensual'),
(11, 3, CURRENT_DATE - 3, 'Segunda compra del mismo cliente.', 25000, 39000, 'activa', 'quincenal');
SELECT setval(pg_get_serial_sequence('ventas','id'), (SELECT MAX(id) FROM ventas));

INSERT INTO venta_items (venta_id, descripcion, cantidad, precio_costo, precio_cliente) VALUES
(1, 'Pava eléctrica 1.7 L', 1, 18000, 28000),
(1, 'Ventilador de pie', 1, 42000, 62000),
(1, 'Licuadora', 1, 20000, 30000),
(2, 'Cocina de mesa', 1, 35000, 55000),
(2, 'Juego de ollas', 1, 20000, 30000),
(3, 'Heladera bajo mesada', 1, 125000, 180000),
(3, 'Microondas', 1, 40000, 60000),
(4, 'Pava eléctrica', 1, 16000, 24000),
(4, 'Ventilador', 1, 24000, 36000),
(5, 'Colchón 1 plaza', 1, 65000, 95000),
(5, 'Mesa auxiliar', 1, 35000, 55000),
(6, 'Licuadora', 1, 22000, 35000),
(6, 'Aspiradora', 1, 38000, 60000),
(7, 'Parlante Bluetooth', 1, 25000, 40000),
(7, 'Auriculares', 1, 17000, 28000),
(8, 'Ventilador industrial', 1, 72000, 110000),
(9, 'Equipo de audio', 1, 30000, 45000),
(10, 'Smart TV 32 pulgadas', 1, 50000, 78000),
(11, 'Pava eléctrica', 1, 11000, 17000),
(11, 'Sandwichera', 1, 14000, 22000);

-- CUOTAS: vencimientos pasados, hoy, próximos 7 días y futuros.
-- Todas las cuotas de cada venta suman exactamente el total vendido.
INSERT INTO cuotas (venta_id, numero, vencimiento, monto) VALUES
-- Venta 1: 6 semanales de $20.000; abonó $45.000 (dos cuotas y parte de la tercera).
(1,1,CURRENT_DATE - 35,20000),(1,2,CURRENT_DATE - 28,20000),(1,3,CURRENT_DATE - 21,20000),
(1,4,CURRENT_DATE - 14,20000),(1,5,CURRENT_DATE - 7,20000),(1,6,CURRENT_DATE,20000),
-- Venta 2: 5 quincenales de $17.000; abonó $17.000.
(2,1,CURRENT_DATE - 15,17000),(2,2,CURRENT_DATE,17000),(2,3,CURRENT_DATE + 15,17000),
(2,4,CURRENT_DATE + 30,17000),(2,5,CURRENT_DATE + 45,17000),
-- Venta 3: 12 mensuales de $20.000; abonó $80.000.
(3,1,CURRENT_DATE - 60,20000),(3,2,CURRENT_DATE - 30,20000),(3,3,CURRENT_DATE,20000),
(3,4,CURRENT_DATE + 30,20000),(3,5,CURRENT_DATE + 60,20000),(3,6,CURRENT_DATE + 90,20000),
(3,7,CURRENT_DATE + 120,20000),(3,8,CURRENT_DATE + 150,20000),(3,9,CURRENT_DATE + 180,20000),
(3,10,CURRENT_DATE + 210,20000),(3,11,CURRENT_DATE + 240,20000),(3,12,CURRENT_DATE + 270,20000),
-- Venta 4: 3 mensuales; totalmente pagada.
(4,1,CURRENT_DATE - 30,20000),(4,2,CURRENT_DATE,20000),(4,3,CURRENT_DATE + 30,20000),
-- Venta 5: 5 semanales; primera cuota pagada.
(5,1,CURRENT_DATE - 7,30000),(5,2,CURRENT_DATE,30000),(5,3,CURRENT_DATE + 7,30000),
(5,4,CURRENT_DATE + 14,30000),(5,5,CURRENT_DATE + 21,30000),
-- Venta 6: 5 quincenales sin pagos.
(6,1,CURRENT_DATE + 2,19000),(6,2,CURRENT_DATE + 17,19000),(6,3,CURRENT_DATE + 32,19000),
(6,4,CURRENT_DATE + 47,19000),(6,5,CURRENT_DATE + 62,19000),
-- Venta 7: 4 mensuales; primer vencimiento hoy.
(7,1,CURRENT_DATE,17000),(7,2,CURRENT_DATE + 30,17000),(7,3,CURRENT_DATE + 60,17000),(7,4,CURRENT_DATE + 90,17000),
-- Venta 8: 5 mensuales; primer vencimiento dentro de la semana.
(8,1,CURRENT_DATE + 5,22000),(8,2,CURRENT_DATE + 35,22000),(8,3,CURRENT_DATE + 65,22000),
(8,4,CURRENT_DATE + 95,22000),(8,5,CURRENT_DATE + 125,22000),
-- Venta 9 anulada: cuotas conservadas para ver el estado anulado.
(9,1,CURRENT_DATE - 10,15000),(9,2,CURRENT_DATE + 20,15000),(9,3,CURRENT_DATE + 50,15000),
-- Venta 10: 4 cuotas, totalmente pagada.
(10,1,CURRENT_DATE - 45,19500),(10,2,CURRENT_DATE - 15,19500),(10,3,CURRENT_DATE + 15,19500),(10,4,CURRENT_DATE + 45,19500),
-- Venta 11: 3 quincenales sin pagos.
(11,1,CURRENT_DATE + 4,13000),(11,2,CURRENT_DATE + 19,13000),(11,3,CURRENT_DATE + 34,13000);

-- PAGOS: parciales, completos, distintos medios y un pago anulado.
INSERT INTO pagos (id, venta_id, monto, fecha, metodo, observaciones, anulado) VALUES
(1,1,25000,CURRENT_DATE - 30,'efectivo','Primer pago parcial.',FALSE),
(2,1,20000,CURRENT_DATE - 20,'transferencia','Segundo pago.',FALSE),
(3,2,17000,CURRENT_DATE - 10,'efectivo','Primera cuota abonada.',FALSE),
(4,3,40000,CURRENT_DATE - 40,'transferencia','Pago de dos cuotas.',FALSE),
(5,3,40000,CURRENT_DATE - 5,'efectivo','Segundo pago registrado.',FALSE),
(6,4,60000,CURRENT_DATE - 10,'transferencia','Cancelación total de la venta.',FALSE),
(7,5,30000,CURRENT_DATE - 3,'efectivo','Primera cuota abonada.',FALSE),
(8,10,78000,CURRENT_DATE - 20,'transferencia','Cancelación total.',FALSE),
(9,1,5000,CURRENT_DATE - 18,'efectivo','Ejemplo de pago anulado.',TRUE);
SELECT setval(pg_get_serial_sequence('pagos','id'), (SELECT MAX(id) FROM pagos));

SELECT setval(pg_get_serial_sequence('gastos','id'), (SELECT MAX(id) FROM gastos));

COMMIT;

-- Comprobaciones rápidas posteriores a la carga:
-- SELECT COUNT(*) AS clientes FROM clientes;
-- SELECT COUNT(*) AS ventas, SUM(total_venta) AS total_vendido FROM ventas WHERE estado='activa';
-- SELECT COUNT(*) AS cuotas FROM cuotas;
-- SELECT COUNT(*) AS pagos_activos FROM pagos WHERE anulado=FALSE;
