# User guide

The page Help in the app has the same text with examples to try.

## Draw a machine

Choose what to define on the start screen.

- **State**: take the tool State and click on the drawing. The first state is the initial one.
- **Transition**: take the tool Transition and drag from one state to another, or click both. For a loop, click the same state twice. Type the label and press Enter.
- **Change something**: click a state to rename it, to make it initial or accepting, or to delete it. Double-click a label to edit it.

Undo takes back every change. The definition on the left always describes the drawing. On a narrow screen the button Definition opens it.

## Label transitions

| Machine                         | One label         | Means                                                 | Several labels                 |
| ------------------------------- | ----------------- | ----------------------------------------------------- | ------------------------------ |
| Finite automaton, Moore machine | `a`               | read a                                                | commas                         |
| Pushdown automaton              | `a, Z; aZ`        | read a, take Z from the stack, put aZ on it           | `\|` or new lines (Shift+Enter) |
| Turing machine                  | `0; 1, R`         | read 0, write 1, move right (L is left, S stays)      | `\|` or new lines (Shift+Enter) |
| Turing machine with two tapes   | `a, □; a, a, R, R` | what both tapes read; what both write, then both moves | `\|` or new lines (Shift+Enter) |
| Mealy machine                   | `0/1`             | read 0, write 1                                       | commas                         |

ε, λ or nothing means that nothing is read, taken or put. □ is an empty cell. In `aZ` the a is on top. A stack symbol with several letters stands in angle brackets: `<T1>`.

## Run and read the result

Type a word into Input. Run shows the result at once, Step through shows every step. An empty field is the empty word ε. Check, Test many runs a list of words.

| Machine            | Accepted                                                                                          | Rejected                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Finite automaton   | the input is read and the state is accepting                                                      | no branch does that                                        |
| Pushdown automaton | the input is read, and the state is accepting, the stack is empty, or both; the definition says which | no branch does that                                        |
| Turing machine     | it reaches an accepting state; the input need not be read                                         | it stops in another state, or repeats itself for ever      |

Mealy and Moore machines do not accept. They say Finished, or No transition if they get stuck.

**No result yet** means that the limit was reached before the machine stopped. The word is not rejected; you can let the machine go on.

## Convert and compare

The menu Convert lists what the open file can become. Every step is explained. The result opens as a new file, and yours stays as it is. Check, Compare with another file says whether two automata or expressions accept the same words, and shows a shortest word if they do not.

## Expressions and grammars

In expressions `r|s` or `r+s` means either one and `r*` zero or more times. ε is the empty word, ∅ is no word at all. A backslash makes a letter of a sign: `\*`.

In grammars each line has a variable on the left. Separate alternatives with `|`, and leave the right side empty for ε. The variable of the first line is the start symbol. Without spaces every character is a symbol; with spaces, as in `id + id`, symbols can have several letters.

## Files

Your files are saved in this browser while you work, and nowhere else. If you delete the data of this site, they are gone. File, Save a copy keeps one elsewhere.

File, Save as JFLAP writes a `.jff` file. A message names what such a file cannot hold. File also exports PNG, SVG and LaTeX.

## Keyboard

Help, Keyboard shortcuts lists them all. With the tool for states, Enter adds a state while the drawing has the focus. T on a state begins a transition, the arrow keys choose where it goes, and Enter adds it.
