import { Router } from 'express';
import { StaffController } from './staff.controller';
import { authenticate } from '../../middleware/auth';
import { requireRole } from '../../middleware/rbac';
import { OrderController } from '../order/order.controller';

const router: Router = Router();

// All staff routes require authentication and MANAGER/EMPLOYEE/ADMIN role
router.use(authenticate);
router.use(requireRole('ADMIN', 'MANAGER', 'EMPLOYEE', 'SUPER_ADMIN'));

// Get active orders for staff's branch
router.post('/orders', OrderController.createOrderValidation, OrderController.createOrder);

// Get active orders for staff's branch
router.get('/orders/active', StaffController.getActiveOrders);

// Get orders by status
router.get('/orders/status/:status', StaffController.getOrdersByStatus);

// Payments: orders still to be paid, recording a payment, undoing one, and a QR for any amount
router.get('/orders/unpaid', StaffController.getUnpaidOrders);
router.put('/orders/:id/payment', StaffController.recordPayment);
router.delete('/orders/:id/payment', requireRole('ADMIN', 'MANAGER', 'SUPER_ADMIN'), StaffController.undoPayment);
router.post('/payment-qr', StaffController.createPaymentQr);

// Complete an order
router.put('/orders/:id/complete', StaffController.completeOrder);

// Generate KOT
router.get('/orders/:id/kot', StaffController.generateKOT);

// Generate Bill
router.get('/orders/:id/bill', StaffController.generateBill);

// Notifications for shared items completed at other branches
router.get('/notifications/shared-items', StaffController.getSharedItemNotifications);
// Notifications for new orders in the current branch
router.get('/notifications/orders', StaffController.getOrderNotifications);

export default router;
