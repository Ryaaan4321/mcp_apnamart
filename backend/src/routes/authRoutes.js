import { Router } from 'express';
import { config } from '../config/env.js';
import {
  createSelfHostedTokenVerifier,
  loginUser,
  mintUserTokens,
  signupUser
} from '../services/auth.service.js';

const router = Router();

router.post('/signup', async (req, res, next) => {
  try {
    const user = await signupUser(req.body || {});
    const tokens = await mintUserTokens({
      user,
      issuerUrl: config.mcpAuth.publicBaseUrl,
      jwtSecret: config.mcpAuth.jwtSecret
    });
    res.status(201).json({ success: true, data: { user, ...tokens } });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const user = await loginUser(req.body || {});
    const tokens = await mintUserTokens({
      user,
      issuerUrl: config.mcpAuth.publicBaseUrl,
      jwtSecret: config.mcpAuth.jwtSecret
    });
    res.json({ success: true, data: { user, ...tokens } });
  } catch (err) {
    next(err);
  }
});

router.get('/me', async (req, res) => {
  const authHeader = req.headers.authorization || '';
  const [type, token] = authHeader.split(' ');
  if (type?.toLowerCase() !== 'bearer' || !token) {
    res.status(401).json({ success: false, error: { message: 'Missing Bearer token' } });
    return;
  }

  try {
    const verifier = createSelfHostedTokenVerifier({
      issuerUrl: config.mcpAuth.publicBaseUrl,
      expectedAudience: config.mcpAuth.resourceServerUrl,
      jwtSecret: config.mcpAuth.jwtSecret
    });
    const authInfo = await verifier.verifyAccessToken(token);
    res.json({
      success: true,
      data: {
        user: {
          id: authInfo.extra.userId,
          email: authInfo.extra.email,
          name: authInfo.extra.name
        },
        scopes: authInfo.scopes
      }
    });
  } catch (err) {
    res.status(401).json({ success: false, error: { message: err.message } });
  }
});

export default router;
