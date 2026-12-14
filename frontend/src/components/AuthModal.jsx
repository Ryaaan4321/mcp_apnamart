import { useState } from 'react';
import { User, X, AlertCircle, LogOut, CheckCircle2 } from 'lucide-react';
import { api } from '../api/client.js';

export function AuthModal({ isOpen, onClose, user, onAuthSuccess, onLogout }) {
  const [mode, setMode] = useState('login'); // login | signup
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = mode === 'signup'
        ? await api.signup({ name, phone, email, password })
        : await api.login({ email, password });

      const authData = {
        user: res.data.user,
        accessToken: res.data.access_token
      };
      api.setStoredAuth(authData);
      onAuthSuccess(authData.user);
      setPassword('');
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/40 backdrop-blur-[2px] p-4">
      <div className="bg-white rounded-2xl border border-neutral-200 shadow-xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-[#1657EB]" />
            <h2 className="text-sm font-semibold text-neutral-900">
              {user ? 'Your Account' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {user ? (
          <div className="p-5 space-y-4">
            <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50/70 space-y-1.5 text-xs">
              <p className="text-sm font-semibold text-neutral-900">{user.name}</p>
              <p className="text-neutral-600">{user.email}</p>
              {user.phone && <p className="text-neutral-600">{user.phone}</p>}
              <div className="flex items-center gap-1.5 text-[#15803D] font-medium pt-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Cart synced to your Apna Mart account</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                api.logout();
                onLogout();
                onClose();
              }}
              className="w-full py-2.5 px-4 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign out</span>
            </button>
          </div>
        ) : (
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-neutral-100">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  mode === 'login'
                    ? 'bg-white text-neutral-900 shadow-xs'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError('');
                }}
                className={`py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  mode === 'signup'
                    ? 'bg-white text-neutral-900 shadow-xs'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                Create Account
              </button>
            </div>

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-100 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'signup' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Aman Sharma"
                      className="w-full px-3.5 py-2 text-sm border border-neutral-200 rounded-lg focus:border-[#1657EB] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Phone Number (optional)
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="9876543210"
                      className="w-full px-3.5 py-2 text-sm border border-neutral-200 rounded-lg focus:border-[#1657EB] outline-none"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="aman@example.com"
                  className="w-full px-3.5 py-2 text-sm border border-neutral-200 rounded-lg focus:border-[#1657EB] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full px-3.5 py-2 text-sm border border-neutral-200 rounded-lg focus:border-[#1657EB] outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 bg-[#15803D] hover:bg-[#166534] disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                {loading
                  ? mode === 'signup'
                    ? 'Creating account...'
                    : 'Signing in...'
                  : mode === 'signup'
                  ? 'Create Account'
                  : 'Sign In'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
