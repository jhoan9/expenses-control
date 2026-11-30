import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { AppError } from '../../shared/errors/AppError';
import { env } from '../../config/env';

export interface OAuthCredentials {
  provider: 'google' | 'github' | 'custom';
  accessToken: string;
  refreshToken?: string;
  userId: string;
  userEmail: string;
  userName?: string;
}

export interface OAuthTokenResponse {
  token: string;
  expiresIn: number;
  user: {
    userId: number;
    email: string;
    name?: string;
    role: string;
  };
}

export class OAuthService {
  async exchangeToken(credentials: OAuthCredentials): Promise<OAuthTokenResponse> {
    // Verificar el token del proveedor y crear un JWT interno
    try {
      let payload: { userId: string; email: string; name?: string };

      if (credentials.provider === 'google') {
        // Validar token de Google
        const googlePayload = await this.verifyGoogleToken(credentials.accessToken);
        payload = {
          userId: googlePayload.sub,
          email: googlePayload.email,
          name: googlePayload.name,
        };
      } else if (credentials.provider === 'github') {
        // Validar token de GitHub
        const githubPayload = await this.verifyGitHubToken(credentials.accessToken);
        payload = {
          userId: githubPayload.sub,
          email: githubPayload.email,
          name: githubPayload.name,
        };
      } else {
        // Custom OAuth - usar datos proporcionados
        payload = {
          userId: credentials.userId,
          email: credentials.userEmail,
          name: credentials.userName,
        };
      }

      const token = jwt.sign(
        {
          userId: payload.userId,
          email: payload.email,
          role: 'user',
        },
        env.JWT_SECRET,
        { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
      );

      return {
        token,
        expiresIn: env.JWT_EXPIRES_IN === '15m' ? 900 : 604800,
        user: {
          userId: Number(payload.userId),
          email: payload.email,
          name: payload.name,
          role: 'user',
        },
      };
    } catch (error) {
      throw new AppError('No se pudo validar el token OAuth', 401);
    }
  }

  private async verifyGoogleToken(accessToken: string): Promise<{ sub: string; email: string; name?: string }> {
    const url = `https://www.googleapis.com/oauth2/v2/userinfo?access_token=${accessToken}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error('Invalid Google token');
    const data = await response.json() as { id: string; email: string; name?: string };
    return { sub: data.id, email: data.email, name: data.name };
  }

  private async verifyGitHubToken(accessToken: string): Promise<{ sub: string; email: string; name?: string }> {
    const userResponse = await fetch('https://api.github.com/user', {
      headers: { Authorization: `token ${accessToken}` },
    });
    if (!userResponse.ok) throw new Error('Invalid GitHub token');
    const userData = await userResponse.json() as { id: number; name?: string; login: string };
    const emailsResponse = await fetch('https://api.github.com/user/emails', {
      headers: { Authorization: `token ${accessToken}` },
    });
    if (!emailsResponse.ok) throw new Error('Invalid GitHub emails endpoint');
    const emailsData = await emailsResponse.json() as { primary: boolean; email: string }[];
    const primaryEmail = emailsData.find((e) => e.primary)?.email || emailsData[0]?.email;

    return {
      sub: userData.id.toString(),
      email: primaryEmail || userData.login + '@github.com',
      name: userData.name || userData.login,
    };
  }

  async getUserInfo(token: string): Promise<{ userId: number; email: string; name?: string; role: string }> {
    try {
      const decoded = jwt.verify(token, env.JWT_SECRET) as {
        userId: number;
        email: string;
        role: string;
      };
      return {
        userId: decoded.userId,
        email: decoded.email,
        name: decoded.role ? undefined : decoded.email,
        role: decoded.role,
      };
    } catch {
      throw new AppError('Token inválido o expirado', 401);
    }
  }
}

export const oauthService = new OAuthService();