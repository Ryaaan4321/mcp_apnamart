import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const port = parseInt(process.env.PORT || '4000', 10);

export const config = {
  port,
  nodeEnv: process.env.NODE_ENV || 'development',
  mcpServerName: process.env.MCP_SERVER_NAME || 'apna-mart-mcp',
  mcpServerVersion: process.env.MCP_SERVER_VERSION || '1.0.0',
  logLevel: process.env.LOG_LEVEL || 'info',
  mcpAuth: {
    enabled: process.env.MCP_AUTH_ENABLED === 'true',
    publicBaseUrl: process.env.PUBLIC_BASE_URL || `http://localhost:${port}`,
    resourceServerUrl: process.env.MCP_RESOURCE_URL || `http://localhost:${port}/mcp`,
    jwtSecret: process.env.JWT_SECRET || 'apnamart-dev-jwt-secret-change-in-prod',
    requiredScopes: (process.env.OAUTH_REQUIRED_SCOPES || 'mcp')
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
  }
};
