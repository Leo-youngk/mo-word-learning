import { useEffect, useRef, useState } from 'react';
import { primeSound, playMasteredSound, playFuzzySound } from '../lib/sound';
import type { WordEntry } from '../types';
import { useWordImage } from '../hooks/useWordImage';
import SpeakButton from './SpeakButton';

export type ReviewVerdict = 'again' | 'fuzzy' | 'easy';

interface ReviewCardProps {
  entry: WordEntry;
  onVerdict: (verdict: ReviewVerdict) => void;
  disabled?: boolean;
}

const soundPrimingProps = {
  onPointerDown: primeSound,
  onTouchStart: primeSound,
  onMouseDown: primeSound,
};

const THRESHOLD = 84;

/**
 * 复习卡：先中文、后揭晓，三档判定。
 * 三档可以直接滑（左=忘了 / 上=模糊 / 右=会了），也可以点按钮；
 * 没揭晓时右滑会被弹回 —— 不看答案就判"会了"是自欺。
 */
export default function ReviewCard({ entry, onVerdict, disabled = false }: ReviewCardProps) {
  const [revealed, setRevealed] = useState(false);
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const [hint, setHint] = useState('');
  const cleanupRef = useRef<null | (() => void)>(null);
  const hintTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    cleanupRef.current?.();
    if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
  }, []);
  const imageUrl = useWordImage(revealed ? entry.word : undefined);
  const translation = entry.translations.map(t => `${t.type}. ${t.text}`).join('  ');

  const horizontal = drag ? Math.abs(drag.dx) > Math.abs(drag.dy) : false;
  const willAgain = horizontal && drag!.dx < -THRESHOLD;
  const willEasy = horizontal && drag!.dx > THRESHOLD;
  const willFuzzy = !horizontal && drag ? -drag.dy > THRESHOLD : false;

  function handleDown(event: React.PointerEvent<HTMLDivElement>) {
    if (disabled) return;
    // 按钮/输入上的按下交给它们自己，别被 setPointerCapture 抢走
    if ((event.target as HTMLElement).closest('button')) return;
    const start = { x: event.clientX, y: event.clientY };
    const target = event.currentTarget;
    try { target.setPointerCapture(event.pointerId); } catch { /* 合成事件可能不支持 */ }

    cleanupRef.current?.();

    const move = (e: PointerEvent) => {
      setDrag({ dx: e.clientX - start.x, dy: e.clientY - start.y });
    };
    const up = (e: PointerEvent) => {
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      cleanupRef.current = null;
      setDrag(null);

      const isHorizontal = Math.abs(dx) > Math.abs(dy);
      if (isHorizontal && dx < -THRESHOLD) { playFuzzySound(); onVerdict('again'); return; }
      if (isHorizontal && dx > THRESHOLD) {
        if (!revealed) {
          setHint('先看答案再判断');
          if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
          hintTimerRef.current = window.setTimeout(() => setHint(''), 1600);
          return;
        }
        playMasteredSound(); onVerdict('easy'); return;
      }
      if (!isHorizontal && -dy > THRESHOLD && revealed) { playFuzzySound(); onVerdict('fuzzy'); }
    };

    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
    cleanupRef.current = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
    };
  }

  const transform = drag
    ? `translate(${drag.dx}px, ${Math.min(drag.dy, 0)}px) rotate(${drag.dx / 26}deg)`
    : undefined;

  return (
    <div
      className={`card card-review ${revealed ? 'card-review--revealed' : 'card-review--hidden'}`}
      onPointerDown={handleDown}
      style={{ transform, transition: drag ? 'none' : 'transform .28s cubic-bezier(.2,.9,.2,1)' }}
    >
      <div className="card__content">
        {revealed && imageUrl && (
          <figure className="card-fig">
            <img src={imageUrl} alt="" loading="lazy" decoding="async" />
          </figure>
        )}

        <div className="card__inner">
          {!revealed ? (
            <div className="zh-block">
              <div className="card-review__enso" aria-hidden="true" />
              <p className="zh-block__word">{translation}</p>
              <p className="zh-block__hint">想一下英文，再揭晓</p>
            </div>
          ) : (
            <>
              <div className="card-review__word-row">
                <h2 className="card-review__word">{entry.word}</h2>
                <SpeakButton word={entry.word} />
              </div>
              {entry.phoneticUs && <p className="card-review__phonetic">{entry.phoneticUs}</p>}
              <p className="card-review__translation">{translation}</p>
              {entry.example && <p className="card-review__sentence-full">{entry.example.en}</p>}
            </>
          )}
        </div>

        {(willAgain || willEasy || willFuzzy) && (
          <div className={`swipe-badge swipe-badge--${willAgain ? 'again' : willEasy ? 'easy' : 'fuzzy'}`}>
            {willAgain ? '忘了' : willEasy ? '会了' : '模糊'}
          </div>
        )}
      </div>

      {hint && <p className="card__hint">{hint}</p>}

      {revealed ? (
        <div className="card__actions card__actions--split">
          <button className="btn card__pill-btn card__pill-btn--again" disabled={disabled}
            onClick={() => { playFuzzySound(); onVerdict('again'); }} {...soundPrimingProps}>
            忘了
          </button>
          <button className="btn card__pill-btn card__pill-btn--fuzzy" disabled={disabled}
            onClick={() => { playFuzzySound(); onVerdict('fuzzy'); }} {...soundPrimingProps}>
            模糊
          </button>
          <button className="btn card__pill-btn card__pill-btn--primary" disabled={disabled}
            onClick={() => { playMasteredSound(); onVerdict('easy'); }} {...soundPrimingProps}>
            会了
          </button>
        </div>
      ) : (
        <div className="card__actions">
          <button className="btn btn--secondary card-review__reveal" onClick={() => setRevealed(true)} disabled={disabled}>
            查看答案
          </button>
        </div>
      )}
    </div>
  );
}
