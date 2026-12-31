# TuringCanvas

Draw, run and convert automata and grammars in the browser: <https://csabisoos.github.io/TuringCanvas/>

TuringCanvas is for students and teachers of formal languages. You draw the machine from your homework, run it step by step, convert it and hand it in. There is nothing to install, no account and no server. After the first visit it also works without a connection. Your files stay in your browser until you save a copy.

## What it does

| Area                | Included                                                                                                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Finite automata     | DFA, NFA, ε-NFA; run, step, test many words, computation tree; NFA to DFA, minimise, complete, compare; to a regular expression or a regular grammar                                                    |
| Pushdown automata   | nondeterministic runs with the stack; acceptance by final state, empty stack or both; to a grammar                                                                                                      |
| Turing machines     | 1 to 5 tapes, nondeterministic allowed; accepts on entering an accepting state                                                                                                                          |
| Mealy and Moore     | runs with output, conversion both ways                                                                                                                                                                  |
| Regular expressions | test words, step-by-step conversion to an ε-NFA                                                                                                                                                         |
| Grammars            | Chomsky type; remove ε-rules, unit rules and useless symbols; Chomsky normal form; LL(1), SLR(1) and CYK with tables, steps and parse tree; to a pushdown automaton, regular ones to a finite automaton |
| Pumping lemma       | games for regular and context-free languages                                                                                                                                                            |
| Files               | saved in the browser while you work; `.json`, JFLAP `.jff`, SVG, PNG, LaTeX (TikZ)                                                                                                                      |

The [user guide](docs/USER_GUIDE.md) explains how to use it. The page Help in the app says the same with examples.

## What it does not do

L-systems, Greibach normal form, LR(1), Turing machines from building blocks, the brute-force parser, the bottom-up conversion of a grammar to a pushdown automaton, accounts, sharing, translations.

## JFLAP files

`.jff` files can be opened and saved.

- Finite automata, pushdown automata and Turing machines with one tape are tested with files made by JFLAP.
- Mealy and Moore machines, several tapes, grammars and regular expressions follow the description of the format. They were **not** checked against files made by JFLAP.
- A `.jff` file cannot hold test words, notes, acceptance by empty stack, symbols with several letters, or signs with a backslash in expressions. A message names what was left out. The `.json` format keeps everything.

The LaTeX export was not compiled in the tests.

## Run it yourself

You need Node.js 22.

```bash
npm install
npm run dev
```

All checks at once (formatting, lint, types, unit tests, browser tests):

```bash
npx playwright install chromium
npm run check
```

A push to `main` runs the checks and publishes the app on GitHub Pages.

## For developers

[AGENTS.md](AGENTS.md) has the commands and rules, [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how the code is built.

## Licences

TuringCanvas is under the [MIT License](LICENSE). It also contains:

- STIX Two Text and STIX Two Math, SIL Open Font License 1.1: [licence](src/ui/theme/fonts/LICENSE-STIX.txt)
- PT Sans, ParaType Free Font License: [licence](src/ui/theme/fonts/LICENSE-PTSans.txt)
- JFLAP sample files of the OpenDSA project, MIT License, used only in tests: [licence](tests/fixtures/jflap/opendsa/OpenDSA-LICENSE.txt)

TuringCanvas is not connected with JFLAP or its authors.
