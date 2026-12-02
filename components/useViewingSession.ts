'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export default function useViewingSession(lessonId: string) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  const lease = useRef<string | null>(null);
  const generation = useRef(0);
  const startingRef = useRef(false);
  const resumeRequested = useRef(false);
  const releasePending = useRef<Promise<unknown> | null>(null);

  const release = useCallback((id: string) => {
    const request = fetch('/api/viewing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'stop', lessonId, leaseId: id }),
      keepalive: true,
      signal: AbortSignal.timeout(7000),
    }).catch(() => {});
    releasePending.current = request;
    void request.finally(() => {
      if (releasePending.current === request) releasePending.current = null;
    });
  }, [lessonId]);

  const stop = useCallback((message = '') => {
    generation.current++;
    const id = lease.current;
    lease.current = null;
    setUrl(null);
    setError(message);
    if (id) release(id);
  }, [release]);

  const start = useCallback(async function startSession(allowTakeover = true) {
    if (startingRef.current || document.visibilityState === 'hidden') return;
    resumeRequested.current = false;
    startingRef.current = true;
    setStarting(true);
    setError('');
    const run = ++generation.current;

    try {
      if (releasePending.current) await releasePending.current;
      if (run !== generation.current) return;

      const requestStart = (takeover = false) => fetch('/api/viewing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'start', lessonId, takeover }),
        signal: AbortSignal.timeout(10000),
      });

      let response = await requestStart();
      let data = await response.json();
      if (!response.ok && data.code === 'active' && allowTakeover) {
        if (run !== generation.current || !window.confirm('حسابك يشاهد درسًا في جلسة أخرى. هل تريد المتابعة هنا وإيقاف الجلسة الأخرى؟')) return;
        response = await requestStart(true);
        data = await response.json();
      }
      if (!response.ok) throw new Error(data.error || 'تعذّر بدء المشاهدة');
      if (run !== generation.current) {
        if (data.leaseId) release(data.leaseId);
        return;
      }
      lease.current = data.leaseId;
      setUrl(data.url);
    } catch (cause) {
      if (run === generation.current) {
        setError(cause instanceof Error && cause.name !== 'TimeoutError' ? cause.message : 'تعذّر الاتصال. حاول مجددًا.');
      }
    } finally {
      startingRef.current = false;
      setStarting(false);
      if (resumeRequested.current && document.visibilityState === 'visible') void startSession(false);
    }
  }, [lessonId, release]);

  useEffect(() => {
    function visibility() {
      if (document.visibilityState === 'hidden') {
        if (lease.current || startingRef.current) {
          resumeRequested.current = true;
          stop();
        }
      } else if (resumeRequested.current) {
        void start(false);
      }
    }

    function leave() {
      resumeRequested.current = false;
      stop();
    }

    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', leave);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', leave);
      resumeRequested.current = false;
      generation.current++;
      const id = lease.current;
      lease.current = null;
      if (id) release(id);
    };
  }, [release, start, stop]);

  useEffect(() => {
    const id = lease.current;
    if (!url || !id) return;
    let cancelled = false;
    let pending = false;

    async function heartbeat() {
      if (cancelled || pending || document.visibilityState === 'hidden') return;
      pending = true;
      try {
        const response = await fetch('/api/viewing', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'heartbeat', lessonId, leaseId: id }),
          signal: AbortSignal.timeout(7000),
          cache: 'no-store',
        });
        const data = await response.json();
        if (!cancelled && lease.current === id && !response.ok) stop(data.error || 'توقفت جلسة المشاهدة.');
      } catch {
        if (!cancelled && lease.current === id) stop('توقفت المشاهدة لتعذّر التحقق من الاتصال. أعد المحاولة.');
      } finally {
        pending = false;
      }
    }

    const timer = window.setInterval(heartbeat, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [url, lessonId, stop]);

  return { url, error, starting, start: () => start() };
}
