import { Router } from 'express';
import { OrderController } from './order.controller';
import { authenticate } from '../../middleware/auth';
import { requireRole } from '../../middleware/rbac';

const router: Router = Router();

// Public route for customers to create orders
router.post('/', OrderController.createOrderValidation, OrderController.createOrder);

// Public routes to get orders (for customer)
router.get('/device/:deviceId', OrderController.listOrdersByDevice);
router.get('/:id', OrderController.getOrder);
router.get('/:id/payment-qr', OrderController.getPaymentQr);

// Protected routes for staff
router.get(
    '/',
    authenticate,
    requireRole('ADMIN', 'MANAGER', 'SUPER_ADMIN','EMPLOYEE'),
    OrderController.listOrders
);

router.put(
    '/:id/status',
    authenticate,
    requireRole('ADMIN', 'MANAGER', 'SUPER_ADMIN','EMPLOYEE'),
    OrderController.updateOrderStatus
);

export default router;
