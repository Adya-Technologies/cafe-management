import { Router, Response } from 'express';
import { Prisma } from '@prisma/client';
import { authenticate, AuthRequest } from '../../middleware/auth';
import { requireRole } from '../../middleware/rbac';
import { OperationsError, OperationsService, Scope } from './operations.service';

const router: Router = Router();

router.use(authenticate);
router.use(requireRole('ADMIN', 'MANAGER', 'SUPER_ADMIN'));

const handle =
    (action: (scope: Scope, req: AuthRequest) => Promise<unknown>, successStatus = 200) =>
    async (req: AuthRequest, res: Response) => {
        try {
            if (!req.user?.tenantId) throw new OperationsError('Tenant context missing');
            const scope: Scope = {
                tenantId: req.user.tenantId,
                allowedBranchIds: req.user.role === 'MANAGER' ? req.user.branchIds || [] : undefined,
            };
            res.status(successStatus).json(await action(scope, req));
        } catch (error) {
            if (error instanceof OperationsError) return res.status(error.status).json({ error: error.message });
            if (error instanceof Prisma.PrismaClientKnownRequestError) {
                if (error.code === 'P2002') return res.status(409).json({ error: 'That already exists' });
                if (error.code === 'P2003')
                    return res.status(409).json({ error: 'This is still used by other records, so it cannot be deleted' });
            }
            console.error(error);
            res.status(500).json({ error: 'Something went wrong' });
        }
    };

const branchQuery = (req: AuthRequest) =>
    typeof req.query.branchId === 'string' && req.query.branchId !== 'all' ? req.query.branchId : undefined;
const param = (req: AuthRequest, key: string) => String(req.params[key]);

router.get('/customers', handle((scope, req) => OperationsService.customers(scope, branchQuery(req))));
router.get('/low-stock', handle((scope, req) => OperationsService.lowStock(scope, branchQuery(req))));
router.put(
    '/purchases/:id/status',
    handle((scope, req) => OperationsService.setPurchaseStatus(scope, param(req, 'id'), req.body?.status))
);

router.post('/units/suggest', handle((_scope, req) => OperationsService.suggestUnits(req.body || {})));
router.post(
    '/starter/:kind',
    handle((scope, req) => OperationsService.addStarterData(scope, param(req, 'kind'), req.body?.branchId), 201)
);

router.get('/:resource', handle((scope, req) => OperationsService.list(param(req, 'resource'), scope, branchQuery(req))));
router.post('/:resource', handle((scope, req) => OperationsService.create(param(req, 'resource'), scope, req.body || {}), 201));
router.put(
    '/:resource/:id',
    handle((scope, req) => OperationsService.update(param(req, 'resource'), scope, param(req, 'id'), req.body || {}))
);
router.delete('/:resource/:id', handle((scope, req) => OperationsService.remove(param(req, 'resource'), scope, param(req, 'id'))));

export default router;
