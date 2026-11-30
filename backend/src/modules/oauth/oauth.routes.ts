import { Router, Request, Response, NextFunction } from 'express';
import { oauthService } from './oauth.service';
import { AppError } from '../../shared/errors/AppError';
import { env } from '../../config/env';
import jwt from 'jsonwebtoken';

const router = Router();

// Iniciar flujo OAuth - Google
router.get('/google', (req: Request, res: Response, next: NextFunction) => {
  const redirectUri = `${process.env.PUBLIC_URL || env.corsOrigins[0]}/auth/google/callback`;
  const googleAuthUrl = 'https://accounts.google.com/o/oauth2/v2/auth?' +
    new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID || '',
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      prompt: 'select_account',
    }).toString();
  res.redirect(googleAuthUrl);
});

// Callback de OAuth - Google
router.get('/google/callback', async (req: Request, res: Response, next: NextFunction) => {
  const code = req.query.code as string | undefined;
  if (!code) {
    throw AppError.badRequest('Código de autorización no recibido');
  }

  try {
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID || '',
        client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
        code,
        redirect_uri: `${process.env.PUBLIC_URL || env.corsOrigins[0]}/auth/google/callback`,
        grant_type: 'authorization_code',
      }),
    });

    const tokenData = (await tokenResponse.json()) as { access_token: string; expires_in?: number };
    if (!tokenData.access_token) {
      throw AppError.unauthorized('Error al obtener token de Google');
    }

    const userResponse = await fetch(`https://www.googleapis.com/oauth2/v2/userinfo?access_token=${tokenData.access_token}`);
    const userData = await userResponse.json();

    const internalToken = jwt.sign(
      { userId: (userData as any).id, email: (userData as any).email, role: 'user' } as jwt.JwtPayload,
      env.JWT_SECRET,
      { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
    ) as string;

    res.json({
      token: internalToken,
      user: {
        userId: (userData as any).id,
        email: (userData as any).email,
        name: (userData as any).name,
        role: 'user',
      },
    });
  } catch (error) {
    next(error);
  }
});

// Iniciar flujo OAuth - GitHub
router.get('/github', (req: Request, res: Response, next: NextFunction) => {
  const redirectUri = `${process.env.PUBLIC_URL || env.corsOrigins[0]}/auth/github/callback`;
  const githubAuthUrl = 'https://github.com/login/oauth/authorize?' +
    new URLSearchParams({
      client_id: process.env.GITHUB_CLIENT_ID || '',
      redirect_uri: redirectUri,
      scope: 'read:user user:email',
    }).toString();
  res.redirect(githubAuthUrl);
});

// Callback de OAuth - GitHub
router.get('/github/callback', async (req: Request, res: Response, next: NextFunction) => {
  const code = req.query.code as string | undefined;
  if (!code) {
    throw AppError.badRequest('Código de autorización no recibido');
  }

  try {
    const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { 'Accept': 'application/json' },
      body: new URLSearchParams({
        client_id: process.env.GITHUB_CLIENT_ID || '',
        client_secret: process.env.GITHUB_CLIENT_SECRET || '',
        code,
        redirect_uri: `${process.env.PUBLIC_URL || env.corsOrigins[0]}/auth/github/callback`,
      }),
    });

    const tokenData: any = await tokenResponse.json();
    const accessToken = tokenData.access_token;
    if (!accessToken) {
      throw AppError.unauthorized('Error al obtener token de GitHub');
    }

    const userResponse = await fetch('https://api.github.com/user', {
      headers: { Authorization: `token ${accessToken}` },
    });
    const userData: any = await userResponse.json();

    const emailsResponse = await fetch('https://api.github.com/user/emails', {
      headers: { Authorization: `token ${accessToken}` },
    });
    const emailsData = (await emailsResponse.json()) as any[];
    const primaryEmail = emailsData.find((e: { primary: boolean; email: string }) => e.primary)?.email || emailsData[0]?.email;

    const internalToken = jwt.sign(
      { userId: userData.id, email: primaryEmail, role: 'user' } as jwt.JwtPayload,
      env.JWT_SECRET,
      { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
    ) as string;

    res.json({
      token: internalToken,
      user: {
        userId: userData.id,
        email: primaryEmail,
        name: userData.name,
        role: 'user',
      },
    });
  } catch (error) {
    next(error);
  }
});

// Login/OAuth personal (para compatibilidad con tokens ctl_)
router.post('/custom', async (req: Request, res: Response, next: NextFunction) => {
  const { provider, accessToken, userId, userEmail, userName } = req.body;

  if (!provider || !accessToken || !userId || !userEmail) {
    throw AppError.badRequest('Faltan campos obligatorios: provider, accessToken, userId, userEmail');
  }

  try {
    const tokenResponse = await oauthService.exchangeToken({
      provider,
      accessToken,
      userId: String(userId),
      userEmail,
      userName,
    });

    res.json(tokenResponse);
  } catch (error) {
    next(error);
  }
});

export default router;