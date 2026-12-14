import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const config = {
  port: parseInt(process.env.PORT || '4000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  mcpServerName: process.env.MCP_SERVER_NAME || 'apna-mart-mcp',
  mcpServerVersion: process.env.MCP_SERVER_VERSION || '1.0.0',
  logLevel: process.env.LOG_LEVEL || 'info',
  mcpAuth: {
    enabled: process.env.MCP_AUTH_ENABLED === 'true',
    publicBaseUrl: process.env.PUBLIC_BASE_URL || 'https://mcp-apnamart.onrender.com',
    resourceServerUrl: process.env.MCP_RESOURCE_URL || 'https://mcp-apnamart.onrender.com/mcp',
    jwtSecret: process.env.JWT_SECRET || 'apnamart-dev-jwt-secret-change-in-prod',
    issuerUrl: process.env.OAUTH_ISSUER_URL || '',
    jwksUri: process.env.OAUTH_JWKS_URI || '',
    authorizationEndpoint: process.env.OAUTH_AUTHORIZATION_ENDPOINT || '',
    tokenEndpoint: process.env.OAUTH_TOKEN_ENDPOINT || '',
    registrationEndpoint: process.env.OAUTH_REGISTRATION_ENDPOINT || '',
    requiredScopes: (process.env.OAUTH_REQUIRED_SCOPES || 'mcp')
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
  }
};
