import { Response, Router } from 'express';
import { Prisma } from '@prisma/client';
import { authenticate, AuthRequest } from '../../middleware/auth';
import { requireRole } from '../../middleware/rbac';
import { AccountingError, parseDay } from './accounting.common';
import { AccountingService } from './accounting.service';
import { syncBooks } from './posting';
import { ReportScope, ReportsService } from './reports.service';

const router: Router = Router();

router.use(authenticate);
router.use(requireRole('ADMIN', 'MANAGER', 'SUPER_ADMIN'));
/** Things that shape the whole cafe's books are for the owner; managers work within their branches. */
const ownerOnly = requireRole('ADMIN', 'SUPER_ADMIN');

const handle =
    (action: (scope: ReportScope, req: AuthRequest) => Promise<unknown>, status = 200) =>
    async (req: AuthRequest, res: Response) => {
        try {
            if (!req.user?.tenantId) throw new AccountingError('Tenant context missing');
            const branchId = typeof req.query.branchId === 'string' && req.query.branchId !== 'all' ? req.query.branchId : undefined;
            const scope: ReportScope = {
                tenantId: req.user.tenantId,
                userId: req.user.id,
                allowedBranchIds: req.user.role === 'MANAGER' ? req.user.branchIds || [] : undefined,
                branchId,
            };
            res.status(status).json(await action(scope, req));
        } catch (error) {
            if (error instanceof AccountingError) return res.status(error.status).json({ error: error.message });
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
                return res.status(409).json({ error: 'That already exists' });
            console.error(error);
            res.status(500).json({ error: 'Something went wrong' });
        }
    };

/** Reports first catch up with anything sold, bought or changed since the last look. */
const report = (action: (scope: ReportScope, req: AuthRequest) => Promise<unknown>) =>
    handle(async (scope, req) => {
        if (!(await syncBooks(scope.tenantId))) throw new AccountingError('Set up accounting first', 409);
        return action(scope, req);
    });

const param = (req: AuthRequest, key: string) => String(req.params[key]);
const text = (req: AuthRequest, key: string) => (typeof req.query[key] === 'string' && req.query[key] ? String(req.query[key]) : undefined);
const period = (req: AuthRequest): [string, string] => {
    const from = parseDay(req.query.from, 'From');
    const to = parseDay(req.query.to, 'To');
    if (from > to) throw new AccountingError('The start of the period is after its end');
    return [from, to];
};

router.get('/settings', handle((scope) => AccountingService.settings(scope)));
router.post('/setup', ownerOnly, handle((scope, req) => AccountingService.setup(scope, req.body || {}), 201));
router.put('/settings', ownerOnly, handle((scope, req) => AccountingService.updateSettings(scope, req.body || {})));
router.put('/lock', ownerOnly, handle((scope, req) => AccountingService.lock(scope, req.body || {})));

router.get('/accounts', report((scope) => ReportsService.accounts(scope)));
router.post('/accounts', ownerOnly, handle((scope, req) => AccountingService.createAccount(scope, req.body || {}), 201));
router.put('/accounts/:id', ownerOnly, handle((scope, req) => AccountingService.updateAccount(scope, param(req, 'id'), req.body || {})));
router.get('/accounts/:id/ledger', report((scope, req) => ReportsService.ledger(scope, param(req, 'id'), ...period(req))));
router.get('/expense-categories', handle((scope) => AccountingService.expenseCategories(scope)));

router.get('/opening-balances', ownerOnly, handle((scope, req) => AccountingService.openingBalances(scope, req.query.branchId)));
router.put('/opening-balances', ownerOnly, handle((scope, req) => AccountingService.setOpeningBalances(scope, req.body || {})));

router.get('/journal', report((scope, req) =>
    ReportsService.journal(scope, {
        from: text(req, 'from') && parseDay(req.query.from, 'From'),
        to: text(req, 'to') && parseDay(req.query.to, 'To'),
        type: text(req, 'type'),
        search: text(req, 'search')?.trim().slice(0, 100),
        page: Math.min(Math.max(Math.trunc(Number(req.query.page)) || 1, 1), 100_000),
    })
));
router.post('/journal', ownerOnly, handle((scope, req) => AccountingService.createJournal(scope, req.body || {}), 201));
router.post('/journal/:id/reverse', ownerOnly, handle((scope, req) => AccountingService.reverse(scope, param(req, 'id')), 201));

router.post('/money', handle((scope, req) => AccountingService.recordMoney(scope, req.body || {}), 201));
router.get('/counts', report((scope) => ReportsService.counts(scope)));
router.post('/counts', handle((scope, req) => AccountingService.countMoney(scope, req.body || {}), 201));

router.get('/receivables', report((scope) => ReportsService.receivables(scope)));
router.post('/receivables/:id/write-off', ownerOnly, handle((scope, req) => AccountingService.writeOff(scope, param(req, 'id')), 201));
router.get('/payables', report((scope) => ReportsService.payables(scope)));

router.get('/overview', report((scope) => ReportsService.overview(scope)));
router.get('/reports/profit-loss', report((scope, req) => ReportsService.profitAndLoss(scope, ...period(req))));
router.get('/reports/balance-sheet', report((scope, req) => ReportsService.balanceSheet(scope, parseDay(req.query.to, 'As of'))));
router.get('/reports/cash-flow', report((scope, req) => ReportsService.cashFlow(scope, ...period(req))));
router.get('/reports/trial-balance', report((scope, req) => ReportsService.trialBalance(scope, ...period(req))));
router.get('/reports/vat', report((scope, req) => ReportsService.vat(scope, ...period(req))));

export default router;
