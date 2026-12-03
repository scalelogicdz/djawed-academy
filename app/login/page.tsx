'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import styles from './login.module.css';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await response.json();

    setLoading(false);

    if (!response.ok) {
      setError(data.error || 'البريد الإلكتروني أو كلمة المرور غير صحيحة');
      return;
    }

    router.push('/dashboard');
    router.refresh();
  }

  return (
    <section className={styles.scene} dir="rtl">
      <header className={styles.brand}>
        <img className={styles.logo} src="/djawed-logic-login-logo.png" alt="Djawed Logic" width={92} height={92} fetchPriority="high" />
        <h1 className={styles.title} dir="ltr">Djawed <span>Logic</span></h1>
        <p className={styles.subtitle}>أكاديميتك الخاصة لإتقان إعلانات ميتا</p>
      </header>
      <form onSubmit={handleLogin} className={styles.form}>
        <div className={styles.field}>
          <label htmlFor="login-email">البريد الإلكتروني</label>
          <div className={styles.inputWrap}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>
            <input id="login-email" type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" autoComplete="username" dir="ltr" />
          </div>
        </div>
        <div className={styles.field}>
          <label htmlFor="login-password">كلمة المرور</label>
          <div className={styles.inputWrap}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V6a4 4 0 0 1 8 0v4m-4 4v3" /></svg>
            <input id="login-password" type={showPassword?'text':'password'} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" dir="ltr" />
            <button className={styles.toggle} type="button" onClick={()=>setShowPassword(value=>!value)} aria-label={showPassword?'إخفاء كلمة المرور':'إظهار كلمة المرور'} aria-pressed={showPassword}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />{showPassword&&<path d="m3 3 18 18" />}</svg>
            </button>
          </div>
        </div>
        {error&&<p className={styles.error} role="alert">{error}</p>}
        <button type="submit" disabled={loading} className={styles.submit}>
          {loading?'جارٍ الدخول...':'تسجيل الدخول'}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6" /></svg>
        </button>
      </form>
      <footer className={styles.footer}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6l-8-3Z" /><path d="m8 12 3 3 5-6" /></svg>
        <span>هذه المنصة خاصة. إذا لم تكن لديك بيانات الدخول، تواصل معنا.</span>
      </footer>
    </section>
  );
}

