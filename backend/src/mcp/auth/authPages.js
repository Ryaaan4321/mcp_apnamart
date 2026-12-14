import express from 'express';
import { loginUser, mintUserTokens, signupUser } from '../../services/auth.service.js';

function esc(val) {
  return String(val ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderAuthHtml({ mode, authReqId = '', error = '', email = '' }) {
  const isSignup = mode === 'signup';
  const title = isSignup ? 'Create Apna Mart Account' : 'Sign in to Apna Mart';
  const actionPath = isSignup ? '/signup' : '/login';
  const altHref = isSignup
    ? `/login${authReqId ? `?auth_req=${encodeURIComponent(authReqId)}` : ''}`
    : `/signup${authReqId ? `?auth_req=${encodeURIComponent(authReqId)}` : ''}`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(title)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      background: #f3f4f6;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      color: #171717;
    }
    .card {
      width: 100%;
      max-width: 380px;
      background: #ffffff;
      border-radius: 16px;
      overflow: hidden;
      border: 1px solid #e5e7eb;
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08);
    }
    .banner {
      background: linear-gradient(180deg, #1657EB 0%, #1D4ED8 100%);
      color: #ffffff;
      padding: 20px;
    }
    .banner h1 { font-size: 18px; font-weight: 700; }
    .banner p { font-size: 12px; color: rgba(219, 234, 254, 0.92); margin-top: 4px; }
    .form { padding: 20px; display: flex; flex-direction: column; gap: 12px; }
    .err {
      padding: 10px 12px;
      border-radius: 8px;
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #b91c1c;
      font-size: 12px;
    }
    label { display: block; font-size: 12px; font-weight: 600; color: #404040; margin-bottom: 4px; }
    input {
      width: 100%;
      padding: 9px 11px;
      border: 1px solid #d4d4d4;
      border-radius: 8px;
      font-size: 13px;
      outline: none;
    }
    input:focus { border-color: #1657EB; }
    button {
      width: 100%;
      padding: 10px 14px;
      border: none;
      border-radius: 8px;
      background: #15803D;
      color: #ffffff;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      margin-top: 4px;
    }
    button:hover { background: #166534; }
    .switch { text-align: center; font-size: 12px; color: #525252; margin-top: 4px; }
    .switch a { color: #1657EB; font-weight: 600; text-decoration: none; }
  </style>
</head>
<body>
  <div class="card">
    <div class="banner">
      <h1>Apna Mart</h1>
      <p>${esc(authReqId ? 'Authorize MCP assistant access to your account' : title)}</p>
    </div>
    <form class="form" method="POST" action="${actionPath}">
      <input type="hidden" name="auth_req" value="${esc(authReqId)}" />
      ${error ? `<div class="err">${esc(error)}</div>` : ''}
      ${isSignup ? `
        <div>
          <label for="name">Full Name</label>
          <input id="name" name="name" type="text" required placeholder="Aman Sharma" />
        </div>
        <div>
          <label for="phone">Phone (optional)</label>
          <input id="phone" name="phone" type="tel" placeholder="9876543210" />
        </div>
      ` : ''}
      <div>
        <label for="email">Email</label>
        <input id="email" name="email" type="email" required value="${esc(email)}" placeholder="aman@example.com" />
      </div>
      <div>
        <label for="password">Password</label>
        <input id="password" name="password" type="password" required minlength="6" placeholder="At least 6 characters" />
      </div>
      <button type="submit">${isSignup ? 'Create Account & Continue' : 'Sign In & Continue'}</button>
      <div class="switch">
        ${isSignup ? 'Already have an account?' : "Don't have an account?"}
        <a href="${altHref}">${isSignup ? 'Sign in' : 'Sign up'}</a>
      </div>
    </form>
  </div>
</body>
</html>`;
}

export function createAuthPagesRouter({ issuerUrl, jwtSecret, onOAuthComplete }) {
  const router = express.Router();
  router.use(express.urlencoded({ extended: false }));

  router.get('/login', (req, res) => {
    res.type('html').send(renderAuthHtml({ mode: 'login', authReqId: String(req.query.auth_req || '') }));
  });

  router.post('/login', async (req, res) => {
    const authReqId = String(req.body?.auth_req || '');
    const email = String(req.body?.email || '');
    try {
      const user = await loginUser({ email, password: req.body?.password });
      if (onOAuthComplete(authReqId, user, res)) return;
      const tokens = await mintUserTokens({ user, issuerUrl, jwtSecret });
      res.json({ success: true, data: { user, ...tokens } });
    } catch (err) {
      if (req.is('application/json')) {
        res.status(err.statusCode || 400).json({ success: false, error: { message: err.message } });
        return;
      }
      res.status(400).type('html').send(renderAuthHtml({ mode: 'login', authReqId, email, error: err.message }));
    }
  });

  router.get('/signup', (req, res) => {
    res.type('html').send(renderAuthHtml({ mode: 'signup', authReqId: String(req.query.auth_req || '') }));
  });

  router.post('/signup', async (req, res) => {
    const authReqId = String(req.body?.auth_req || '');
    const email = String(req.body?.email || '');
    try {
      const user = await signupUser({
        name: req.body?.name,
        email,
        phone: req.body?.phone,
        password: req.body?.password
      });
      if (onOAuthComplete(authReqId, user, res)) return;
      const tokens = await mintUserTokens({ user, issuerUrl, jwtSecret });
      res.status(201).json({ success: true, data: { user, ...tokens } });
    } catch (err) {
      if (req.is('application/json')) {
        res.status(err.statusCode || 400).json({ success: false, error: { message: err.message } });
        return;
      }
      res.status(400).type('html').send(renderAuthHtml({ mode: 'signup', authReqId, email, error: err.message }));
    }
  });

  return router;
}
