import { randomBytes, randomUUID } from 'node:crypto';
import { jwtVerify } from 'jose';
import {
  getOAuthProtectedResourceMetadataUrl,
  mcpAuthMetadataRouter,
  mcpAuthRouter
} from '@modelcontextprotocol/sdk/server/auth/router.js';
import { requireBearerAuth } from '@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js';
import { InvalidGrantError } from '@modelcontextprotocol/sdk/server/auth/errors.js';
import { config } from '../../config/env.js';
import {
  createJwtTokenVerifier,
  createSelfHostedTokenVerifier,
  mintUserTokens
} from '../../services/auth.service.js';
import { createAuthPagesRouter } from './authPages.js';

export function buildOAuthMetadata(mcpAuthConfig) {
  const issuer = new URL(mcpAuthConfig.issuerUrl);
  return {
    issuer: issuer.href,
    authorization_endpoint: mcpAuthConfig.authorizationEndpoint
      ? new URL(mcpAuthConfig.authorizationEndpoint).href
      : new URL('/authorize', issuer).href,
    token_endpoint: mcpAuthConfig.tokenEndpoint
      ? new URL(mcpAuthConfig.tokenEndpoint).href
      : new URL('/token', issuer).href,
    registration_endpoint: mcpAuthConfig.registrationEndpoint
      ? new URL(mcpAuthConfig.registrationEndpoint).href
      : undefined,
    response_types_supported: ['code'],
    code_challenge_methods_supported: ['S256'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    token_endpoint_auth_methods_supported: ['client_secret_post', 'none'],
    scopes_supported: mcpAuthConfig.requiredScopes || ['mcp']
  };
}

export function createSelfHostedOAuth(mcpAuthConfig = config.mcpAuth) {
  const registeredClients = new Map();
  const pendingAuthRequests = new Map();
  const authCodes = new Map();

  const issuerUrl = new URL(mcpAuthConfig.publicBaseUrl);
  const resourceServerUrl = new URL(mcpAuthConfig.resourceServerUrl);
  const jwtSecret = mcpAuthConfig.jwtSecret;
  const verifier = createSelfHostedTokenVerifier({
    issuerUrl: issuerUrl.href,
    expectedAudience: resourceServerUrl.href,
    jwtSecret
  });

  const provider = {
    clientsStore: {
      async getClient(clientId) {
        return registeredClients.get(clientId);
      },
      async registerClient(clientData) {
        const clientId = clientData.client_id || `client_${randomUUID().slice(0, 12)}`;
        const stored = {
          ...clientData,
          client_id: clientId,
          client_id_issued_at: Math.floor(Date.now() / 1000)
        };
        registeredClients.set(clientId, stored);
        return stored;
      }
    },

    async authorize(client, params, res) {
      const authReqId = randomBytes(16).toString('hex');
      pendingAuthRequests.set(authReqId, {
        clientId: client.client_id,
        redirectUri: params.redirectUri,
        codeChallenge: params.codeChallenge,
        state: params.state,
        scopes: params.scopes?.length ? params.scopes : mcpAuthConfig.requiredScopes,
        resource: params.resource?.href || resourceServerUrl.href,
        expiresAt: Date.now() + 10 * 60 * 1000
      });
      res.redirect(`/login?auth_req=${encodeURIComponent(authReqId)}`);
    },

    async challengeForAuthorizationCode(client, authorizationCode) {
      const record = authCodes.get(authorizationCode);
      if (!record || record.clientId !== client.client_id || record.expiresAt < Date.now()) {
        throw new InvalidGrantError('Invalid or expired authorization code');
      }
      return record.codeChallenge;
    },

    async exchangeAuthorizationCode(client, authorizationCode, _codeVerifier, redirectUri, resource) {
      const record = authCodes.get(authorizationCode);
      if (!record || record.clientId !== client.client_id || record.expiresAt < Date.now()) {
        throw new InvalidGrantError('Invalid or expired authorization code');
      }
      if (redirectUri && record.redirectUri !== redirectUri) {
        throw new InvalidGrantError('redirect_uri mismatch');
      }
      authCodes.delete(authorizationCode);

      return mintUserTokens({
        user: record.user,
        clientId: client.client_id,
        scopes: record.scopes,
        resource: resource?.href || record.resource,
        issuerUrl: issuerUrl.href,
        jwtSecret
      });
    },

    async exchangeRefreshToken(client, refreshToken, scopes, resource) {
      try {
        const secretKey = new TextEncoder().encode(jwtSecret);
        const { payload } = await jwtVerify(refreshToken, secretKey, {
          issuer: [issuerUrl.href, issuerUrl.href.replace(/\/$/, '')]
        });
        if (payload.type !== 'refresh' || !payload.sub) {
          throw new InvalidGrantError('Invalid refresh token');
        }
        return mintUserTokens({
          user: {
            id: String(payload.sub),
            email: String(payload.email || ''),
            name: String(payload.name || '')
          },
          clientId: client.client_id,
          scopes: scopes?.length ? scopes : String(payload.scope || 'mcp').split(/\s+/),
          resource: resource?.href || (Array.isArray(payload.aud) ? payload.aud[0] : payload.aud),
          issuerUrl: issuerUrl.href,
          jwtSecret
        });
      } catch {
        throw new InvalidGrantError('Invalid or expired refresh token');
      }
    },

    verifyAccessToken: verifier.verifyAccessToken
  };

  const authPagesRouter = createAuthPagesRouter({
    issuerUrl: issuerUrl.href,
    jwtSecret,
    onOAuthComplete(authReqId, user, res) {
      const pending = authReqId ? pendingAuthRequests.get(authReqId) : null;
      if (!pending || pending.expiresAt < Date.now()) {
        return false;
      }
      pendingAuthRequests.delete(authReqId);
      const code = randomBytes(24).toString('hex');
      authCodes.set(code, {
        user,
        clientId: pending.clientId,
        redirectUri: pending.redirectUri,
        codeChallenge: pending.codeChallenge,
        scopes: pending.scopes,
        resource: pending.resource,
        expiresAt: Date.now() + 5 * 60 * 1000
      });
      const target = new URL(pending.redirectUri);
      target.searchParams.set('code', code);
      if (pending.state) target.searchParams.set('state', pending.state);
      res.redirect(target.toString());
      return true;
    }
  });

  const oauthRouter = mcpAuthRouter({
    provider,
    issuerUrl,
    baseUrl: issuerUrl,
    resourceServerUrl,
    scopesSupported: mcpAuthConfig.requiredScopes,
    resourceName: 'Apna Mart MCP'
  });

  const bearerMiddleware = requireBearerAuth({
    verifier,
    requiredScopes: mcpAuthConfig.requiredScopes,
    resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(resourceServerUrl),
    expectedResource: resourceServerUrl.href
  });

  return { oauthRouter, authPagesRouter, bearerMiddleware, verifier };
}

export function createMcpAuthSetup(mcpAuthConfig = config.mcpAuth) {
  const selfHosted = createSelfHostedOAuth(mcpAuthConfig);

  if (!mcpAuthConfig?.enabled) {
    return {
      enabled: false,
      metadataRouter: null,
      authPagesRouter: selfHosted.authPagesRouter,
      bearerMiddleware: (_req, _res, next) => next()
    };
  }

  if (mcpAuthConfig.issuerUrl) {
    const resourceServerUrl = new URL(mcpAuthConfig.resourceServerUrl);
    const oauthMetadata = buildOAuthMetadata(mcpAuthConfig);
    const verifier = createJwtTokenVerifier({
      issuerUrl: mcpAuthConfig.issuerUrl,
      jwksUri: mcpAuthConfig.jwksUri,
      expectedAudience: resourceServerUrl.href
    });

    const metadataRouter = mcpAuthMetadataRouter({
      oauthMetadata,
      resourceServerUrl,
      scopesSupported: mcpAuthConfig.requiredScopes,
      resourceName: 'Apna Mart MCP'
    });

    const bearerMiddleware = requireBearerAuth({
      verifier,
      requiredScopes: mcpAuthConfig.requiredScopes,
      resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(resourceServerUrl),
      expectedResource: resourceServerUrl.href
    });

    return {
      enabled: true,
      metadataRouter,
      authPagesRouter: selfHosted.authPagesRouter,
      bearerMiddleware
    };
  }

  return {
    enabled: true,
    metadataRouter: selfHosted.oauthRouter,
    authPagesRouter: selfHosted.authPagesRouter,
    bearerMiddleware: selfHosted.bearerMiddleware
  };
}
