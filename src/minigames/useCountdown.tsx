import { useEffect, useRef, useState } from 'react';

/** Seconds remaining; calls onEnd once when it reaches zero. */
export function useCountdown(seconds: number, onEnd: () => void, running = true) {
  const [left, setLeft] = useState(seconds);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    if (!running) return;
    const started = Date.now();
    const id = setInterval(() => {
      const l = Math.max(0, seconds - (Date.now() - started) / 1000);
      setLeft(l);
      if (l <= 0) {
        clearInterval(id);
        end.current();
      }
    }, 100);
    return () => clearInterval(id);
  }, [seconds, running]);
  return left;
}

export function Timer({ left, total }: { left: number; total: number }) {
  return (
    <div className={`timer ${left < 6 ? 'timer--low' : ''}`}>
      <div className="timer__fill" style={{ width: `${(left / total) * 100}%` }} />
      <span>{Math.ceil(left)}s</span>
    </div>
  );
}
