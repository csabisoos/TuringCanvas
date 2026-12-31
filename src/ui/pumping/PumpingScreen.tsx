import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import {
  choosePump,
  chooseWord,
  isPumped,
  languageOf,
  languagesOf,
  MAX_EXPONENT,
  newGame,
  proofFor,
  pumpedParts,
  splitText,
  suggestWord,
  winningExponent,
  type Family,
  type Game,
  type Split,
} from '../../core/pumping/game';
import { useSessionStore } from '../../store/sessionStore';
import { Button } from '../components/Button';
import { Dialog } from '../components/Dialog';
import { Field } from '../components/Field';
import { Powers } from '../components/Powers';
import { Margin, MarginButton } from '../editor/Margin';
import { ResultBox } from '../run/ResultBar';

const start = (family: Family, id = ''): Game => newGame(family, id, Math.random);

export function PumpingScreen({ family }: { family: Family }): ReactElement {
  const [game, setGame] = useState(() => start(family));
  const [dialog, setDialog] = useState<'languages' | 'proof' | null>(null);
  const language = languageOf(game);
  const close = (): void => {
    setDialog(null);
  };
  return (
    <div className="relative flex min-h-0 flex-1">
      <Margin label="The four steps">
        <Quantifiers game={game} />
        <div className="mt-auto pt-8">
          <Button
            variant="outline"
            onClick={() => {
              setDialog('languages');
            }}
          >
            Choose another language
          </Button>
        </div>
      </Margin>
      <div className="min-w-0 flex-1 overflow-y-auto px-10 pt-6 pb-8 max-[700px]:px-4">
        <p className="mb-2 font-math text-xl min-[1100px]:hidden">
          L = <Powers text={language.name} />
        </p>
        {game.phase === 'word' ? (
          <WordStep
            key={`${game.languageId} ${game.m.toString()}`}
            game={game}
            onChange={setGame}
          />
        ) : (
          <PumpStep
            game={game}
            onChange={setGame}
            onProof={() => {
              setDialog('proof');
            }}
          />
        )}
        <div className="mt-8 min-[1100px]:hidden">
          <MarginButton>The four steps</MarginButton>
        </div>
      </div>
      {dialog === 'languages' && (
        <Dialog title="Choose a language" onClose={close}>
          <ul>
            {languagesOf(family).map(({ id, name }) => (
              <li key={id} className="border-t border-line">
                <button
                  type="button"
                  aria-current={id === language.id || undefined}
                  onClick={() => {
                    setGame(start(family, id));
                    close();
                    // On narrow screens it covers the game.
                    useSessionStore.setState({ marginOpen: false });
                  }}
                  className="min-h-11 w-full cursor-pointer rounded px-2 py-2 text-left font-math text-xl hover:bg-wash aria-current:font-semibold"
                >
                  <Powers text={name} />
                </button>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
      {dialog === 'proof' && <ProofDialog game={game} onClose={close} />}
    </div>
  );
}

/** The lemma as a game of four moves, and what was chosen in each. */
function Quantifiers({ game }: { game: Game }): ReactElement {
  const { family, m } = game;
  const isRegular = family === 'regular';
  const language = languageOf(game);
  const now = game.phase === 'word' ? 2 : 4;
  const steps: { text: ReactNode; value: string }[] = [
    {
      text: (
        <>
          for every <i>m</i>
        </>
      ),
      value: m.toString(),
    },
    {
      text: (
        <>
          there is a word <i>w</i>
        </>
      ),
      value: game.phase === 'word' ? '' : game.word,
    },
    {
      text: (
        <>
          for every split <i>{isRegular ? 'xyz' : 'uvxyz'}</i>
        </>
      ),
      value: game.phase === 'word' ? '' : splitText(game.split),
    },
    {
      text: (
        <>
          there is an <i>i</i>
        </>
      ),
      value: game.phase === 'result' ? game.i.toString() : '',
    },
  ];
  return (
    <>
      <h2 className="font-math text-2xl font-semibold">
        Show that L is not {isRegular ? 'regular' : 'context-free'}
      </h2>
      <p className="mt-2.5 font-math text-xl">
        L = <Powers text={language.name} />
      </p>
      <ol className="-mx-7 mt-5 font-math text-xl">
        {steps.map(({ text, value }, i) => (
          <li
            key={i}
            aria-current={i + 1 === now ? 'step' : undefined}
            className="flex min-h-9.5 items-baseline gap-3 px-7 py-1.5 aria-[current]:bg-spot aria-[current]:font-semibold aria-[current]:text-on-spot"
          >
            <span aria-hidden="true" className="w-5.5 flex-none text-right">
              {i + 1}
            </span>
            <span className="flex-none">{text}</span>
            <span data-value className="ml-auto min-w-0 text-right wrap-anywhere">
              {value}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-[15px] text-soft">
        You choose steps 2 and 4. The computer chooses 1 and 3. A split must have{' '}
        {isRegular ? '|xy| ≤ m and |y| ≥ 1' : '|vxy| ≤ m and |vy| ≥ 1'}.
      </p>
    </>
  );
}

const TITLE = 'font-math text-[38px] leading-tight font-medium max-[700px]:text-[28px]';

function WordStep({
  game,
  onChange,
}: {
  game: Extract<Game, { phase: 'word' }>;
  onChange: (game: Game) => void;
}): ReactElement {
  const [word, setWord] = useState('');
  return (
    <>
      <h1 className={TITLE}>Pick a word in L with at least {game.m} letters</h1>
      <form
        className="mt-8 max-w-[560px]"
        onSubmit={(event) => {
          event.preventDefault();
          const next = chooseWord(game, word.trim(), Math.random);
          onChange(next);
          // The field also reads the reason aloud.
          if (next.phase === 'word') event.currentTarget.querySelector('input')?.focus();
        }}
      >
        <Field
          label="Your word"
          math
          autoFocus
          value={word}
          error={game.problem}
          onChange={(next) => {
            setWord(next);
            if (game.problem !== null) onChange({ ...game, problem: null });
          }}
        />
        <div className="mt-4 flex flex-wrap gap-2.5">
          <Button type="submit" variant="primary">
            Use this word
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setWord(suggestWord(game));
              onChange({ ...game, problem: null });
            }}
          >
            Suggest a word
          </Button>
        </div>
      </form>
      <p className="mt-6 max-w-[65ch] text-soft">
        The computer then splits your word. A good word leaves L when it is pumped, however it is
        split.
      </p>
    </>
  );
}

function PumpStep({
  game,
  onChange,
  onProof,
}: {
  game: Exclude<Game, { phase: 'word' }>;
  onChange: (game: Game) => void;
  onProof: () => void;
}): ReactElement {
  const { family, languageId, m, word, split, i } = game;
  /** What is typed, if it is no number that can be used. */
  const [wrong, setWrong] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    field.current?.focus();
  }, []);
  const isRegular = family === 'regular';
  const round = { family, languageId, m };
  const set = (value: number): void => {
    setWrong(null);
    if (value !== i) onChange({ phase: 'pump', ...round, word, split, i: value });
    // The button of the direction switches itself off.
    if (value === 0 || value === MAX_EXPONENT) field.current?.focus();
  };
  const result = game.phase === 'result' ? game : null;
  const canWin = winningExponent(game) !== null;
  return (
    <>
      <h1 className={TITLE}>
        Pick i so that <Powers text={isRegular ? 'xy^iz' : 'uv^ixy^iz'} /> is not in L
      </h1>
      <h2 className="mt-8 mb-3 font-bold">The word, split by the computer</h2>
      <Letters family={family} parts={split.parts} />
      <form
        className="mt-7 flex flex-wrap items-center gap-2.5"
        onSubmit={(event) => {
          event.preventDefault();
          if (wrong === null) onChange(choosePump(game, i));
        }}
      >
        <label htmlFor="exponent" className="font-math text-xl">
          <i>i</i> <span aria-hidden="true">=</span>
        </label>
        <Button
          variant="outline"
          icon="minus"
          label="One less"
          disabled={i === 0}
          onClick={() => {
            set(i - 1);
          }}
        />
        <input
          ref={field}
          id="exponent"
          type="number"
          aria-label="i"
          min={0}
          max={MAX_EXPONENT}
          value={wrong ?? i.toString()}
          aria-invalid={wrong !== null || undefined}
          aria-describedby={wrong === null ? undefined : 'exponent-error'}
          onFocus={({ target }) => {
            target.select();
          }}
          onChange={({ target }) => {
            const value = Number(target.value);
            if (/^\d+$/.test(target.value) && value <= MAX_EXPONENT) {
              set(value);
              return;
            }
            setWrong(target.value);
            onChange({ phase: 'pump', ...round, word, split, i });
          }}
          className="h-10 w-16 [appearance:textfield] rounded border border-edge bg-paper text-center font-math text-xl pointer-coarse:h-11 [&::-webkit-inner-spin-button]:appearance-none"
        />
        <Button
          variant="outline"
          icon="plus"
          label="One more"
          disabled={i === MAX_EXPONENT}
          onClick={() => {
            set(i + 1);
          }}
        />
        <Button type="submit" variant={result ? 'outline' : 'primary'}>
          Check
        </Button>
        {wrong !== null && (
          <p id="exponent-error" role="alert" className="text-no">
            Type a whole number from 0 to {MAX_EXPONENT}.
          </p>
        )}
      </form>
      <h2 className="mt-7 mb-3 font-bold">Pumped word</h2>
      <Letters family={family} parts={pumpedParts(split, i)} />
      <div className="-mx-6 mt-7 max-[1099px]:-mx-4 max-[699px]:-mx-3">
        <ResultBox
          outcome={result && (result.won ? 'accepted' : 'rejected')}
          title={result?.won ? 'You win' : canWin ? 'Not this i' : 'You cannot win here'}
        >
          <span className="min-w-0 flex-[1_1_240px] wrap-anywhere">
            {result?.reason}
            {result?.won && ' You found an i for this split. A proof needs one for every split.'}
          </span>
        </ResultBox>
      </div>
      {result && (
        <div className="mt-3 flex flex-wrap gap-2.5">
          {!result.won && (
            <Button
              variant={canWin ? 'outline' : 'primary'}
              onClick={() => {
                onChange({ phase: 'word', ...round, problem: null });
              }}
            >
              Try another word
            </Button>
          )}
          <Button
            variant={result.won ? 'primary' : 'outline'}
            onClick={() => {
              onChange(start(family, languageId));
            }}
          >
            Play again
          </Button>
          <Button variant="outline" onClick={onProof}>
            See the full proof
          </Button>
        </div>
      )}
    </>
  );
}

/** One box for each letter, the pumped parts filled. The names stand below the middle of a part. */
function Letters({ family, parts }: { family: Family; parts: Split['parts'] }): ReactElement {
  const length = parts.reduce((n, p) => n + p.text.length, 0);
  const size =
    length > 24
      ? 'size-8 text-lg'
      : 'size-13.5 text-[28px] max-[700px]:size-10 max-[700px]:text-xl';
  const inWords = parts.map(({ name, text }) => `${name} is ${text || 'ε'}`).join(', ');
  return (
    <div role="img" aria-label={inWords}>
      <div className="flex flex-wrap gap-y-1 pl-px">
        {length === 0 && <span className="font-math text-xl">ε</span>}
        {parts.flatMap(({ name, text }) =>
          Array.from(text).map((letter, i) => (
            <div key={`${name}${i.toString()}`} className="-ml-px flex flex-col items-center">
              <span
                className={`flex items-center justify-center border border-ink font-math ${size} ${isPumped(family, name) ? 'bg-spot text-on-spot' : ''}`}
              >
                {letter}
              </span>
              <i className="h-7 font-math text-xl">
                {i === Math.floor((text.length - 1) / 2) && name}
              </i>
            </div>
          )),
        )}
      </div>
      {parts.some((p) => p.text === '') && (
        <p className="mt-1 font-math text-lg text-soft">
          {parts
            .filter((p) => p.text === '')
            .map((p) => `${p.name} = ε`)
            .join(', ')}
        </p>
      )}
    </div>
  );
}

function ProofDialog({ game, onClose }: { game: Game; onClose: () => void }): ReactElement {
  const { family, languageId } = game;
  const isRegular = family === 'regular';
  const kind = isRegular ? 'regular' : 'context-free';
  const { word, cases } = proofFor(family, languageId);
  const limits = isRegular ? '|xy| ≤ m and |y| ≥ 1' : '|vxy| ≤ m and |vy| ≥ 1';
  return (
    <Dialog title="Full proof" size="medium" onClose={onClose}>
      <div className="flex max-w-[65ch] flex-col gap-3.5">
        <p>
          Suppose that L = <Name text={languageOf(game).name} /> is {kind}. Then the lemma gives a
          number m, and every word of L with at least m letters has a split{' '}
          <Name text={isRegular ? 'w = xyz' : 'w = uvxyz'} /> with {limits} for which{' '}
          <Name text={isRegular ? 'xy^iz' : 'uv^ixy^iz'} /> is in L for every i ≥ 0.
        </p>
        <p>
          Take the word w = <Name text={word} />. It is in L and has at least m letters. Now look at
          every such split. For each there is an i that leads out of L:
        </p>
        <ol className="flex list-decimal flex-col gap-3 pl-6">
          {cases.map(({ condition, i, why }) => (
            <li key={condition}>
              <b>{condition}.</b> Take i = <span className="font-math text-lg">{i}</span>. {why}
            </li>
          ))}
        </ol>
        <p>
          So no split of w can be pumped, whatever m is. This contradicts the lemma, and it is
          proven that L is not {kind}.
        </p>
      </div>
    </Dialog>
  );
}

const Name = ({ text }: { text: string }): ReactElement => (
  <span className="font-math text-lg">
    <Powers text={text} />
  </span>
);
