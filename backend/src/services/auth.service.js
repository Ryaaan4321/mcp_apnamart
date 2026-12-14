import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify, SignJWT } from 'jose';
import { InvalidTokenError } from '@modelcontextprotocol/sdk/server/auth/errors.js';
import { userRepository } from '../repositories/index.js';
import { config } from '../config/env.js';
import { BadRequestError, ConflictError } from '../errors/index.js';

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const actualBuf = scryptSync(String(password), salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone ?? null,
    createdAt: user.createdAt
  };
}

export async function signupUser({ name, email, phone, password }, repo = userRepository) {
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPhone = phone ? String(phone).trim() : null;
  const rawPassword = String(password || '');

  if (!cleanName || !cleanEmail || rawPassword.length < 6) {
    throw new BadRequestError('Name, valid email, and password (at least 6 characters) are required.');
  }
  const existing = await repo.findByEmail(cleanEmail);
  if (existing) {
    throw new ConflictError('An account with this email already exists.');
  }
  const user = await repo.create({
    id: `user_${randomUUID().replace(/-/g, '').slice(0, 12)}`,
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    passwordHash: hashPassword(rawPassword)
  });
  return sanitizeUser(user);
}

export async function loginUser({ email, password }, repo = userRepository) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawPassword = String(password || '');
  if (!cleanEmail || !rawPassword) {
    throw new BadRequestError('Email and password are required.');
  }
  const user = await repo.findByEmail(cleanEmail);
  if (!user || !verifyPassword(rawPassword, user.passwordHash)) {
    throw new BadRequestError('Invalid email or password.');
  }
  return sanitizeUser(user);
}

export async function mintUserTokens({
  user,
  clientId = 'apnamart-web',
  scopes = ['mcp'],
  resource,
  issuerUrl,
  jwtSecret
}) {
  const secretKey = new TextEncoder().encode(jwtSecret);
  const audience = resource || config.mcpAuth.resourceServerUrl;
  const issuer = new URL(issuerUrl || config.mcpAuth.publicBaseUrl).href;
  const scopeStr = Array.isArray(scopes) ? scopes.join(' ') : String(scopes || 'mcp');
  const accessToken = await new SignJWT({
    scope: scopeStr,
    client_id: clientId,
    email: user.email,
    name: user.name
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(secretKey);
  const refreshToken = await new SignJWT({
    type: 'refresh',
    scope: scopeStr,
    client_id: clientId,
    email: user.email,
    name: user.name
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(secretKey);
  return {
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: 3600,
    refresh_token: refreshToken,
    scope: scopeStr
  };
}

export function createSelfHostedTokenVerifier({
  issuerUrl,
  expectedAudience,
  jwtSecret
}) {
  const secretKey = new TextEncoder().encode(jwtSecret);
  const issuer = new URL(issuerUrl).href;

  return {
    async verifyAccessToken(token) {
      try {
        const { payload } = await jwtVerify(token, secretKey, {
          issuer: [issuer, issuer.replace(/\/$/, '')],
          audience: expectedAudience
        });
        if (!payload.sub || payload.type === 'refresh') {
          throw new InvalidTokenError('Invalid access token');
        }
        const scopes = typeof payload.scope === 'string'
          ? payload.scope.split(/\s+/).filter(Boolean)
          : [];
        const resource = Array.isArray(payload.aud) ? payload.aud[0] : payload.aud;
        return {
          token,
          clientId: String(payload.client_id || payload.sub),
          scopes,
          expiresAt: payload.exp,
          resource,
          extra: {
            userId: String(payload.sub),
            email: payload.email ? String(payload.email) : undefined,
            name: payload.name ? String(payload.name) : undefined
          }
        };
      } catch (err) {
        if (err instanceof InvalidTokenError) throw err;
        throw new InvalidTokenError(err?.message || 'Invalid or expired access token');
      }
    }
  };
}

export function createJwtTokenVerifier({
  issuerUrl,
  jwksUri,
  expectedAudience,
  jwks
}) {
  const issuer = new URL(issuerUrl).href;
  const keySet =
    jwks ||
    createRemoteJWKSet(
      new URL(jwksUri || new URL('.well-known/jwks.json', issuer).href)
    );

  return {
    async verifyAccessToken(token) {
      try {
        const { payload } = await jwtVerify(token, keySet, {
          issuer: [issuer, issuer.replace(/\/$/, '')],
          audience: expectedAudience
        });
        if (!payload.sub) {
          throw new InvalidTokenError('Token missing required subject (sub) claim');
        }
        const scopes = Array.isArray(payload.scp)
          ? payload.scp.map(String)
          : typeof payload.scope === 'string'
          ? payload.scope.split(/\s+/).filter(Boolean)
          : [];
        const resource = Array.isArray(payload.aud) ? payload.aud[0] : payload.aud;
        return {
          token,
          clientId: String(payload.client_id || payload.azp || payload.sub),
          scopes,
          expiresAt: payload.exp,
          resource,
          extra: {
            userId: String(payload.sub),
            email: payload.email ? String(payload.email) : undefined
          }
        };
      } catch (err) {
        if (err instanceof InvalidTokenError) {
          throw err;
        }
        throw new InvalidTokenError(err?.message || 'Invalid or expired access token');
      }
    }
  };
}
