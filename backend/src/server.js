import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createApp } from './app.js';
import { config } from './config/env.js';
import { defaultLogger } from './logger/Logger.js';
import { createMcpServer } from './mcp/index.js';
import { runWithMcpContext } from './mcp/requestContext.js';
import { createMcpAuthSetup } from './mcp/auth/mcpOAuth.js';

const logger = defaultLogger.forContext('Server');
const app = createApp();
const mcpAuth = createMcpAuthSetup(config.mcpAuth);

app.use(mcpAuth.authPagesRouter);

if (mcpAuth.metadataRouter) {
  app.use(mcpAuth.metadataRouter);
  logger.info('MCP OAuth 2.1 Authorization & Resource Server enabled.');
}

function deriveCartId(req) {
  if (req.auth?.extra?.userId) {
    const cleanUser = String(req.auth.extra.userId).trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 56);
    if (cleanUser) return `user_${cleanUser}`;
  }

  const raw = req.query?.cartId || req.headers['x-cart-id'];
  if (raw) {
    const clean = String(raw).trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
    if (clean) return clean;
  }

  const ua = String(req.headers['user-agent'] || '').toLowerCase();
  if (ua.includes('vscode') || ua.includes('copilot')) return 'cart_vscode';
  if (ua.includes('claude')) return 'cart_claude';
  return 'default_user_cart';
}

// Stateless Streamable HTTP transport so Render restarts/redeploys never invalidate active Claude sessions.
app.post('/mcp', mcpAuth.bearerMiddleware, async (req, res) => {
  const sessionServer = createMcpServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined
  });
  const cartId = deriveCartId(req);

  res.on('close', () => {
    transport.close().catch(() => {});
    sessionServer.close().catch(() => {});
  });

  try {
    await runWithMcpContext({ cartId }, async () => {
      await sessionServer.connect(transport);
      await transport.handleRequest(req, res, req.body);
    });
  } catch (err) {
    logger.error('Error handling POST /mcp:', err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal server error' },
        id: null
      });
    }
  }
});

app.get('/mcp', mcpAuth.bearerMiddleware, (req, res) => {
  res.status(405).json({
    jsonrpc: '2.0',
    error: { code: -32000, message: 'Method not allowed.' },
    id: null
  });
});

app.delete('/mcp', mcpAuth.bearerMiddleware, (req, res) => {
  res.status(405).json({
    jsonrpc: '2.0',
    error: { code: -32000, message: 'Method not allowed.' },
    id: null
  });
});

const server = app.listen(config.port, () => {
  logger.info('=======================================================');
  logger.info(' Apna Mart Dual REST API & MCP Server is Live!');
  logger.info(` Port: ${config.port} | Mode: ${config.nodeEnv}`);
  logger.info(` REST Health: http://localhost:${config.port}/health`);
  logger.info(` REST API:    http://localhost:${config.port}/api/v1/products/search`);
  logger.info(` MCP HTTP:    http://localhost:${config.port}/mcp`);
  logger.info('=======================================================');
});

export default server;
