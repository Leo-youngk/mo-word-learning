import { primeSound, playMasteredSound, playFuzzySound } from '../lib/sound';
import type { WordEntry } from '../types';
import { useWordImage } from '../hooks/useWordImage';
import SpeakButton from './SpeakButton';

interface CardDisplayProps {
  entry: WordEntry;
  onNext: () => void;
  onStubborn: () => void;
  disabled?: boolean;
}

const soundPrimingProps = {
  onPointerDown: primeSound,
  onTouchStart: primeSound,
  onMouseDown: primeSound,
};

/**
 * 新词卡：只给一个「下一个」。第一次见一个词就问"模糊还是已掌握"是没有信息量的，
 * 「明天再考」是唯一有意义的负反馈，所以它留成一个低调的次按钮。
 */
export default function CardDisplay({ entry, onNext, onStubborn, disabled = false }: CardDisplayProps) {
  const imageUrl = useWordImage(entry.word);
  const translation = entry.translations.map(t => `${t.type}. ${t.text}`).join('  ');

  return (
    <div className="card card-display">
      <div className="card__content">
        {imageUrl && (
          <figure className="card-fig">
            <img src={imageUrl} alt="" loading="lazy" decoding="async" />
          </figure>
        )}
        <div className="card__inner">
          <div className="card-display__word-row">
            <h2 className="card-display__word">{entry.word}</h2>
            <SpeakButton word={entry.word} />
          </div>

          {entry.phoneticUs && <p className="card-display__phonetic">{entry.phoneticUs}</p>}

          <div className="card-display__translations">
            <p className="card-display__trans">{translation}</p>
          </div>

          <div className="card__divider" />

          {entry.example && (
            <div className="card-display__example">
              <p className="card-display__example-en">{entry.example.en}</p>
              <p className="card-display__example-zh">{entry.example.zh}</p>
            </div>
          )}

          {entry.phrases.length > 0 && (
            <div className="card-display__phrases">
              {entry.phrases.map((phrase, index) => (
                <p key={index} className="card-display__phrase">
                  <span className="card-display__phrase-en">{phrase.en}</span>
                  <span className="card-display__phrase-zh">{phrase.zh}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card__actions card__actions--split">
        <button
          className="btn btn--ghost card__pill-btn card__pill-btn--sub"
          onClick={() => { playFuzzySound(); onStubborn(); }}
          disabled={disabled}
          {...soundPrimingProps}
        >
          明天再考
        </button>
        <button
          className="btn btn--primary card__pill-btn card__pill-btn--primary"
          onClick={() => { playMasteredSound(); onNext(); }}
          disabled={disabled}
          {...soundPrimingProps}
        >
          下一个 ›
        </button>
      </div>
    </div>
  );
}
