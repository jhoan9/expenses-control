import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { env } from './config/env';
import { errorHandler } from './shared/middleware/error.middleware';
import { AppError } from './shared/errors/AppError';
import authRoutes from './modules/auth/auth.routes';
import usersRoutes from './modules/users/users.routes';
import accountsRoutes from './modules/accounts/accounts.routes';
import categoriesRoutes from './modules/categories/categories.routes';
import paymentMethodsRoutes from './modules/payment-methods/payment-methods.routes';
import incomeRoutes from './modules/income/income.routes';
import expensesRoutes from './modules/expenses/expenses.routes';
import budgetRoutes from './modules/budget/budget.routes';
import investmentsRoutes from './modules/investments/investments.routes';
import thirdPartyRoutes from './modules/third-party/third-party.routes';
import loansRoutes from './modules/loans/loans.routes';
import creditsRoutes from './modules/credits/credits.routes';
import reportsRoutes from './modules/reports/reports.routes';
import aiRoutes from './modules/ai/ai.routes';
import quickEntryRoutes from './modules/quick-entry/quick-entry.routes';
import integrationsRoutes from './modules/integrations/integrations.routes';
import oauthRoutes from './modules/oauth/oauth.routes';
import whatsappRoutes from './modules/whatsapp/whatsapp.routes';

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: (origin, callback) => {
      const allowed = env.corsOrigins;

      // Allow requests with no origin (curl, server-to-server) or wildcard
      if (!origin || allowed.includes('*') || allowed.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })
);

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: 'Too many requests, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  message: 'Too many login attempts, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 12,
  message: 'Demasiadas solicitudes al asistente. Espera un momento.',
  standardHeaders: true,
  legacyHeaders: false,
});

// Registro rápido desde el celular: suficiente para uso personal, frena abusos con un token filtrado
const quickLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  message: 'Demasiados registros seguidos. Espera un momento.',
  standardHeaders: true,
  legacyHeaders: false,
});

// Cuerpo crudo para verificar la firma de los webhooks de WhatsApp
const captureRawBody = (req: express.Request, _res: express.Response, buf: Buffer) => {
  (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
};

// El webhook va antes del limitador general: todos los mensajes llegan desde las IP de Meta
app.use('/api/whatsapp', express.json({ limit: '1mb', verify: captureRawBody }), whatsappRoutes);

app.use('/api/auth', authLimiter);
app.use('/api/quick', quickLimiter);
app.use('/api/ai', aiLimiter);
app.use('/api', limiter);

app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/oauth', oauthRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/accounts', accountsRoutes);
app.use('/api/categories', categoriesRoutes);
app.use('/api/payment-methods', paymentMethodsRoutes);
app.use('/api/income', incomeRoutes);
app.use('/api/expenses', expensesRoutes);
app.use('/api/budgets', budgetRoutes);
app.use('/api/investments', investmentsRoutes);
app.use('/api/third-party', thirdPartyRoutes);
app.use('/api/loans', loansRoutes);
app.use('/api/credits', creditsRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/quick', quickEntryRoutes);
app.use('/api/integrations', integrationsRoutes);

app.use('/api', (req, res, next) => {
  next(AppError.notFound('Endpoint not found'));
});

app.use(errorHandler);

export default app;
