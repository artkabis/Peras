# Operators

## By precedence

From the tightest to the loosest. Operators on the same line have the same precedence and group from left to right.

| Operators         | Meaning                                                                                                                                                                                        |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `-x` `!x` `~x`    | negation, logical not, bitwise not                                                                                                                                                             |
| `*` `/` `%`       | multiplication, division, remainder                                                                                                                                                            |
| `+` `-`           | addition, subtraction; `+` also joins strings                                                                                                                                                  |
| `<<` `>>` `>>>`   | shifts; `>>` keeps the sign of a signed integer, `>>>` shifts zeros in and gives a `u32` (a `u64` from 64 bits), as TypeScript reads it ([decision 0079](../decisions/0079-unsigned-shift.md)) |
| `<` `<=` `>` `>=` | comparison                                                                                                                                                                                     |
| `==` `!=`         | equality                                                                                                                                                                                       |
| `&`               | bitwise and                                                                                                                                                                                    |
| `^`               | bitwise exclusive or                                                                                                                                                                           |
| `\|`              | bitwise or                                                                                                                                                                                     |
| `&&`              | logical and, short-circuit                                                                                                                                                                     |
| `\|\|`            | logical or, short-circuit                                                                                                                                                                      |

Both operands always have the same type: there is no implicit conversion ([E0210](../errors/E0210.md)). `==` compares what two values hold, not where they are: two structures are equal when their fields are, two arrays when their elements are, as two options, results, enumerations or tuples; `NaN` equals nothing, itself included. An operator that does not apply to its operands, such as `&&` on numbers, is refused ([E0221](../errors/E0221.md)).

## Rules that differ from JavaScript

| JavaScript                   | Peras                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------- |
| `===`, `!==`                 | do not exist: `==` and `!=` are already strict ([E0006](../errors/E0006.md))                      |
| `a < b < c`                  | refused: write `a < b && b < c` ([E0108](../errors/E0108.md))                                     |
| `a ? b : c`                  | does not exist: `match (a) { true => b, false => c }` gives a value ([E0106](../errors/E0106.md)) |
| `a ?? b`                     | does not exist: `a.unwrapOr(b)`, `b` evaluated only when needed ([E0106](../errors/E0106.md))     |
| `a ** b`                     | does not exist: `Math.pow(a, b)` ([E0106](../errors/E0106.md))                                    |
| `a == b` on two objects      | compares what they hold, where JavaScript compares which object they are                          |
| `x++` inside an expression   | `++` and `--` are statements only                                                                 |
| `x = y` inside an expression | assignment is a statement only                                                                    |

## Assignment

`=`, `+=`, `-=`, `*=`, `/=`, `%=`, `++`, `--` are statements; the bitwise and shift operators have no assignment form (`>>=`, `&=`… are refused by name, finding F360). Their target is a `let` variable, or a field of one ([E0205](../errors/E0205.md)).

## Borrow

`&x` passes a variable to an `inout` parameter, so that the change is visible at the call. <span class="status compiled">compiled</span>
