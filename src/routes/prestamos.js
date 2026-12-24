const express = require('express');
const router = express.Router();
const prestamoController = require('../controllers/prestamoController');

router.get('/', prestamoController.listar);
router.post('/', prestamoController.crear);
router.get('/balance', prestamoController.balance);
router.get('/deudores', prestamoController.deudores);
router.get('/:id', prestamoController.obtener);
router.put('/:id', prestamoController.actualizar);
router.post('/:id/pagos', prestamoController.registrarPago);
router.patch('/:id/anular', prestamoController.anular);
router.patch('/pagos/:pagoId/anular', prestamoController.anularPago);

module.exports = router;